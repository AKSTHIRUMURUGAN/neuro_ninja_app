package com.neuroninja.app

import android.util.Log
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.languageid.LanguageIdentification
import com.google.mlkit.nl.languageid.LanguageIdentificationOptions
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.Translator
import com.google.mlkit.nl.translate.TranslatorOptions
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.LinkedHashMap
import java.util.concurrent.ConcurrentHashMap
import kotlin.coroutines.resume

/**
 * Production-ready on-device ML Kit translation engine.
 * - Supports: en, ta, hi, te, kn, bn (explicitly rejects ml with UNSUPPORTED_LANGUAGE)
 * - Bounded LRU cache of max 2 active Translator clients (closes evicted clients)
 * - Per-pair Mutex serialization so concurrent calls never race on the same model
 * - Wi-Fi-only downloads by default; mobile data only with explicit user consent
 */
class LocalTranslatorEngine {
  companion object {
    private const val TAG = "LocalTranslatorEngine"
    private const val MAX_ACTIVE_CLIENTS = 2
    val SUPPORTED_CODES = setOf("en", "ta", "hi", "te", "kn", "bn")
  }

  private val cacheLock = Any()
  private val activeTranslators = object : LinkedHashMap<String, Translator>(4, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Translator>?): Boolean {
      if (size > MAX_ACTIVE_CLIENTS) {
        try {
          eldest?.value?.close()
          Log.d(TAG, "Evicted & closed translator client: ${eldest?.key}")
        } catch (_: Throwable) {}
        return true
      }
      return false
    }
  }

  private val pairMutexes = ConcurrentHashMap<String, Mutex>()
  private val modelManager = RemoteModelManager.getInstance()
  private val langIdClient by lazy {
    LanguageIdentification.getClient(
      LanguageIdentificationOptions.Builder()
        .setConfidenceThreshold(0.35f)
        .build()
    )
  }

  private fun mutexFor(key: String): Mutex = pairMutexes.getOrPut(key) { Mutex() }

  fun isLanguageSupported(code: String): Boolean {
    val norm = normalizeCode(code)
    return SUPPORTED_CODES.contains(norm) && TranslateLanguage.fromLanguageTag(norm) != null
  }

  fun normalizeCode(raw: String): String {
    return raw.trim().lowercase().substringBefore('-').substringBefore('_')
  }

  private fun getOrCreateTranslator(source: String, target: String): Translator {
    val key = "$source-$target"
    synchronized(cacheLock) {
      activeTranslators[key]?.let { return it }
      val srcLang = TranslateLanguage.fromLanguageTag(source)
        ?: throw IllegalArgumentException("UNSUPPORTED_LANGUAGE:$source")
      val tgtLang = TranslateLanguage.fromLanguageTag(target)
        ?: throw IllegalArgumentException("UNSUPPORTED_LANGUAGE:$target")
      val options = TranslatorOptions.Builder()
        .setSourceLanguage(srcLang)
        .setTargetLanguage(tgtLang)
        .build()
      val client = Translation.getClient(options)
      activeTranslators[key] = client
      return client
    }
  }

  suspend fun identifyLanguage(text: String): Pair<String, Double> =
    suspendCancellableCoroutine { cont ->
      if (text.isBlank()) {
        cont.resume(Pair("und", 0.0))
        return@suspendCancellableCoroutine
      }
      langIdClient.identifyPossibleLanguages(text)
        .addOnSuccessListener { results ->
          val best = results.firstOrNull { it.languageTag != "und" } ?: results.firstOrNull()
          if (best != null) {
            cont.resume(Pair(normalizeCode(best.languageTag), best.confidence.toDouble()))
          } else {
            cont.resume(Pair("und", 0.0))
          }
        }
        .addOnFailureListener {
          cont.resume(Pair("und", 0.0))
        }
    }

  suspend fun getDownloadedModels(): List<String> =
    suspendCancellableCoroutine { cont ->
      modelManager.getDownloadedModels(TranslateRemoteModel::class.java)
        .addOnSuccessListener { models ->
          val codes = models.mapNotNull { m ->
            val tag = m.language.lowercase()
            if (SUPPORTED_CODES.contains(tag)) tag else null
          }.sorted()
          cont.resume(codes)
        }
        .addOnFailureListener {
          cont.resume(emptyList())
        }
    }

  suspend fun deleteModel(code: String): Result<Boolean> {
    val norm = normalizeCode(code)
    if (!isLanguageSupported(norm)) {
      return Result.failure(IllegalArgumentException("UNSUPPORTED_LANGUAGE:$norm"))
    }
    val translateLang = TranslateLanguage.fromLanguageTag(norm)
      ?: return Result.failure(IllegalArgumentException("UNSUPPORTED_LANGUAGE:$norm"))
    val model = TranslateRemoteModel.Builder(translateLang).build()
    // Evict any cached client using this language before deleting
    synchronized(cacheLock) {
      val iter = activeTranslators.entries.iterator()
      while (iter.hasNext()) {
        val entry = iter.next()
        if (entry.key.startsWith("$norm-") || entry.key.endsWith("-$norm")) {
          try { entry.value.close() } catch (_: Throwable) {}
          iter.remove()
        }
      }
    }
    return suspendCancellableCoroutine { cont ->
      modelManager.deleteDownloadedModel(model)
        .addOnSuccessListener { cont.resume(Result.success(true)) }
        .addOnFailureListener { err -> cont.resume(Result.failure(err)) }
    }
  }

  suspend fun downloadModel(
    source: String,
    target: String,
    allowCellular: Boolean
  ): Result<Boolean> {
    val src = normalizeCode(source)
    val tgt = normalizeCode(target)
    if (!isLanguageSupported(src)) {
      return Result.failure(IllegalArgumentException("UNSUPPORTED_LANGUAGE:$src"))
    }
    if (!isLanguageSupported(tgt)) {
      return Result.failure(IllegalArgumentException("UNSUPPORTED_LANGUAGE:$tgt"))
    }
    val key = "$src-$tgt"
    return mutexFor(key).withLock {
      val translator = try {
        getOrCreateTranslator(src, tgt)
      } catch (e: Throwable) {
        return@withLock Result.failure(e)
      }
      val condBuilder = DownloadConditions.Builder()
      if (!allowCellular) {
        condBuilder.requireWifi()
      }
      suspendCancellableCoroutine { cont ->
        translator.downloadModelIfNeeded(condBuilder.build())
          .addOnSuccessListener { cont.resume(Result.success(true)) }
          .addOnFailureListener { err -> cont.resume(Result.failure(err)) }
      }
    }
  }

  suspend fun translate(text: String, source: String, target: String): Result<String> {
    val trimmed = text.trim()
    if (trimmed.isEmpty()) return Result.success("")
    val src = normalizeCode(source)
    val tgt = normalizeCode(target)
    if (src == tgt) return Result.success(trimmed)
    if (!isLanguageSupported(src)) {
      return Result.failure(IllegalArgumentException("UNSUPPORTED_LANGUAGE:$src"))
    }
    if (!isLanguageSupported(tgt)) {
      return Result.failure(IllegalArgumentException("UNSUPPORTED_LANGUAGE:$tgt"))
    }

    // Fail fast if required models are not already downloaded on disk
    val downloaded = getDownloadedModels().toSet()
    val missing = buildList {
      if (src != "en" && !downloaded.contains(src)) add(src)
      if (tgt != "en" && !downloaded.contains(tgt)) add(tgt)
    }
    if (missing.isNotEmpty()) {
      return Result.failure(IllegalStateException("MODEL_NOT_DOWNLOADED:${missing.joinToString(",")}"))
    }

    val key = "$src-$tgt"
    return mutexFor(key).withLock {
      val translator = try {
        getOrCreateTranslator(src, tgt)
      } catch (e: Throwable) {
        return@withLock Result.failure(e)
      }
      suspendCancellableCoroutine { cont ->
        translator.translate(trimmed)
          .addOnSuccessListener { out -> cont.resume(Result.success(out)) }
          .addOnFailureListener { err -> cont.resume(Result.failure(err)) }
      }
    }
  }

  fun close() {
    synchronized(cacheLock) {
      activeTranslators.values.forEach {
        try { it.close() } catch (_: Throwable) {}
      }
      activeTranslators.clear()
    }
    try {
      langIdClient.close()
    } catch (_: Throwable) {}
  }
}
