package com.neuroninja.app

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.UUID

class NinjaTranslateModule(
  private val reactCtx: ReactApplicationContext
) : ReactContextBaseJavaModule(reactCtx) {

  private val mainHandler = Handler(Looper.getMainLooper())
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val engine = LocalTranslatorEngine()

  private var speechRecognizer: SpeechRecognizer? = null
  private var tts: TextToSpeech? = null
  private var ttsReady = false
  private var pendingTtsCallback: (() -> Unit)? = null

  override fun getName(): String = "NinjaTranslateModule"

  private fun emitEvent(name: String, params: com.facebook.react.bridge.WritableMap) {
    try {
      if (reactCtx.hasActiveReactInstance()) {
        reactCtx
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit(name, params)
      }
    } catch (_: Throwable) {}
  }

  private fun parseLocale(tag: String): Locale {
    val parts = tag.trim().replace('_', '-').split('-')
    return if (parts.size >= 2) Locale(parts[0], parts[1].uppercase()) else Locale(parts[0])
  }

  private fun ensureTts(onReady: () -> Unit) {
    if (tts != null && ttsReady) {
      onReady()
      return
    }
    pendingTtsCallback = onReady
    if (tts != null) return
    mainHandler.post {
      try {
        tts = TextToSpeech(reactCtx) { status ->
          ttsReady = status == TextToSpeech.SUCCESS
          if (ttsReady) {
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
              override fun onStart(utteranceId: String?) {}
              override fun onDone(utteranceId: String?) {
                val map = Arguments.createMap().apply { putString("utteranceId", utteranceId ?: "") }
                emitEvent("NinjaTranslateTtsDone", map)
              }
              @Deprecated("Deprecated in Java")
              override fun onError(utteranceId: String?) {
                val map = Arguments.createMap().apply { putString("utteranceId", utteranceId ?: "") }
                emitEvent("NinjaTranslateTtsDone", map)
              }
            })
          }
          val cb = pendingTtsCallback
          pendingTtsCallback = null
          cb?.invoke()
        }
      } catch (_: Throwable) {
        val cb = pendingTtsCallback
        pendingTtsCallback = null
        cb?.invoke()
      }
    }
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for RN NativeEventEmitter
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for RN NativeEventEmitter
  }

  @ReactMethod
  fun isLanguageSupported(code: String, promise: Promise) {
    promise.resolve(engine.isLanguageSupported(code))
  }

  @ReactMethod
  fun identifyLanguage(text: String, promise: Promise) {
    scope.launch {
      try {
        val (code, confidence) = engine.identifyLanguage(text)
        val map = Arguments.createMap().apply {
          putString("code", code)
          putDouble("confidence", confidence)
        }
        promise.resolve(map)
      } catch (e: Throwable) {
        promise.reject("LANG_ID_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun getDownloadedModels(promise: Promise) {
    scope.launch {
      try {
        val list = engine.getDownloadedModels()
        val arr = Arguments.createArray()
        list.forEach { arr.pushString(it) }
        promise.resolve(arr)
      } catch (e: Throwable) {
        promise.reject("MODEL_LIST_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun downloadModel(source: String, target: String, allowCellular: Boolean, promise: Promise) {
    val src = engine.normalizeCode(source)
    val tgt = engine.normalizeCode(target)
    if (!engine.isLanguageSupported(src)) {
      promise.reject("UNSUPPORTED_LANGUAGE", "Language not supported by ML Kit: $src")
      return
    }
    if (!engine.isLanguageSupported(tgt)) {
      promise.reject("UNSUPPORTED_LANGUAGE", "Language not supported by ML Kit: $tgt")
      return
    }

    // Fail fast if offline or on mobile data when allowCellular is false
    // (WorkManager would otherwise stay ENQUEUED forever and hang the UI spinner!)
    val cm = reactCtx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
    val activeNet = cm?.activeNetwork
    val caps = if (activeNet != null) cm.getNetworkCapabilities(activeNet) else null
    val hasInternet = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
    val isWifiOrUnmetered = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) == true ||
      caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    if (!hasInternet) {
      promise.reject("NO_INTERNET", "No internet connection. Connect to Wi-Fi or mobile data and retry.")
      return
    }
    if (!allowCellular && !isWifiOrUnmetered) {
      promise.reject(
        "WIFI_REQUIRED",
        "You are on mobile data. Check \"Allow mobile data download\" or connect to Wi-Fi."
      )
      return
    }

    val workName = "nn_mlkit_dl_${src}_${tgt}"
    val constraints = Constraints.Builder()
      .setRequiredNetworkType(if (allowCellular) NetworkType.CONNECTED else NetworkType.UNMETERED)
      .build()
    val request = OneTimeWorkRequestBuilder<TranslationModelDownloadWorker>()
      .setConstraints(constraints)
      .setInputData(
        workDataOf(
          TranslationModelDownloadWorker.KEY_SOURCE to src,
          TranslationModelDownloadWorker.KEY_TARGET to tgt,
          TranslationModelDownloadWorker.KEY_ALLOW_CELLULAR to allowCellular
        )
      )
      .build()

    val wm = WorkManager.getInstance(reactCtx)
    wm.enqueueUniqueWork(workName, ExistingWorkPolicy.REPLACE, request)

    mainHandler.post {
      emitEvent(
        "NinjaTranslateModelEvent",
        Arguments.createMap().apply {
          putString("source", src)
          putString("target", tgt)
          putString("status", "queued")
          putDouble("progress", 0.12)
          putString("message", "Starting download...")
        }
      )
      val live = wm.getWorkInfoByIdLiveData(request.id)
      val observer = object : androidx.lifecycle.Observer<WorkInfo?> {
        override fun onChanged(value: WorkInfo?) {
          if (value == null) return
          when (value.state) {
            WorkInfo.State.RUNNING -> {
              emitEvent(
                "NinjaTranslateModelEvent",
                Arguments.createMap().apply {
                  putString("source", src)
                  putString("target", tgt)
                  putString("status", "downloading")
                  putDouble("progress", 0.45)
                  putString("message", "Downloading offline model (~30 MB)...")
                }
              )
            }
            WorkInfo.State.SUCCEEDED -> {
              live.removeObserver(this)
              emitEvent(
                "NinjaTranslateModelEvent",
                Arguments.createMap().apply {
                  putString("source", src)
                  putString("target", tgt)
                  putString("status", "installed")
                  putDouble("progress", 1.0)
                  putString("message", "Installed!")
                }
              )
              promise.resolve(true)
            }
            WorkInfo.State.FAILED, WorkInfo.State.CANCELLED -> {
              live.removeObserver(this)
              val msg = value.outputData.getString(TranslationModelDownloadWorker.KEY_ERROR)
                ?: "Download failed or waiting for Wi-Fi"
              emitEvent(
                "NinjaTranslateModelEvent",
                Arguments.createMap().apply {
                  putString("source", src)
                  putString("target", tgt)
                  putString("status", "failed")
                  putDouble("progress", 0.0)
                  putString("error", msg)
                }
              )
              promise.reject("MODEL_DOWNLOAD_ERROR", msg)
            }
            else -> {}
          }
        }
      }
      live.observeForever(observer)
    }
  }

  @ReactMethod
  fun deleteModel(code: String, promise: Promise) {
    scope.launch {
      val res = engine.deleteModel(code)
      if (res.isSuccess) {
        promise.resolve(true)
      } else {
        promise.reject("MODEL_DELETE_ERROR", res.exceptionOrNull()?.message ?: "Delete failed")
      }
    }
  }

  @ReactMethod
  fun translate(text: String, source: String, target: String, promise: Promise) {
    scope.launch {
      val res = engine.translate(text, source, target)
      if (res.isSuccess) {
        promise.resolve(res.getOrDefault(""))
      } else {
        val msg = res.exceptionOrNull()?.message ?: "TRANSLATION_FAILED"
        val code = when {
          msg.startsWith("UNSUPPORTED_LANGUAGE") -> "UNSUPPORTED_LANGUAGE"
          msg.startsWith("MODEL_NOT_DOWNLOADED") -> "MODEL_NOT_DOWNLOADED"
          else -> "TRANSLATION_FAILED"
        }
        promise.reject(code, msg)
      }
    }
  }

  @ReactMethod
  fun getVoiceSupport(localeTag: String, promise: Promise) {
    val onDeviceAsr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      try {
        SpeechRecognizer.isOnDeviceRecognitionAvailable(reactCtx)
      } catch (_: Throwable) {
        false
      }
    } else {
      false
    }
    ensureTts {
      val locale = parseLocale(localeTag)
      val ttsStatus = if (!ttsReady || tts == null) {
        "unsupported"
      } else {
        when (tts?.isLanguageAvailable(locale)) {
          TextToSpeech.LANG_AVAILABLE,
          TextToSpeech.LANG_COUNTRY_AVAILABLE,
          TextToSpeech.LANG_COUNTRY_VAR_AVAILABLE -> "available"
          TextToSpeech.LANG_MISSING_DATA -> "missing_data"
          else -> "unsupported"
        }
      }
      promise.resolve(
        Arguments.createMap().apply {
          putBoolean("onDeviceAsrAvailable", onDeviceAsr)
          putString("ttsStatus", ttsStatus)
        }
      )
    }
  }

  @ReactMethod
  fun startListening(localeTag: String, promise: Promise) {
    val hasMic = ContextCompat.checkSelfPermission(
      reactCtx,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED
    if (!hasMic) {
      promise.reject("MIC_PERMISSION_DENIED", "Microphone permission is required for voice input.")
      return
    }

    mainHandler.post {
      try {
        speechRecognizer?.destroy()
        speechRecognizer = null

        var isTrueOffline = false
        val recognizer = if (
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
          SpeechRecognizer.isOnDeviceRecognitionAvailable(reactCtx)
        ) {
          isTrueOffline = true
          SpeechRecognizer.createOnDeviceSpeechRecognizer(reactCtx)
        } else if (SpeechRecognizer.isRecognitionAvailable(reactCtx)) {
          SpeechRecognizer.createSpeechRecognizer(reactCtx)
        } else {
          promise.reject("ASR_UNAVAILABLE", "Speech recognition is not available on this device.")
          return@post
        }

        speechRecognizer = recognizer
        recognizer.setRecognitionListener(object : RecognitionListener {
          override fun onReadyForSpeech(params: Bundle?) {
            emitEvent(
              "NinjaTranslateSpeechReady",
              Arguments.createMap().apply {
                putBoolean("isTrueOffline", isTrueOffline)
                putString("locale", localeTag)
              }
            )
          }
          override fun onBeginningOfSpeech() {}
          override fun onRmsChanged(rmsdB: Float) {}
          override fun onBufferReceived(buffer: ByteArray?) {}
          override fun onEndOfSpeech() {}
          override fun onError(error: Int) {
            emitEvent(
              "NinjaTranslateSpeechError",
              Arguments.createMap().apply {
                putInt("code", error)
                putBoolean("isTrueOffline", isTrueOffline)
              }
            )
          }
          override fun onResults(results: Bundle?) {
            val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val text = matches?.firstOrNull() ?: ""
            emitEvent(
              "NinjaTranslateSpeechFinal",
              Arguments.createMap().apply {
                putString("text", text)
                putBoolean("isTrueOffline", isTrueOffline)
              }
            )
          }
          override fun onPartialResults(partialResults: Bundle?) {
            val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val text = matches?.firstOrNull() ?: ""
            if (text.isNotEmpty()) {
              emitEvent(
                "NinjaTranslateSpeechPartial",
                Arguments.createMap().apply {
                  putString("text", text)
                  putBoolean("isTrueOffline", isTrueOffline)
                }
              )
            }
          }
          override fun onEvent(eventType: Int, params: Bundle?) {}
        })

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(RecognizerIntent.EXTRA_LANGUAGE, localeTag)
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
          putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
          if (!isTrueOffline) {
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
          }
        }
        recognizer.startListening(intent)
        promise.resolve(
          Arguments.createMap().apply {
            putBoolean("isTrueOffline", isTrueOffline)
          }
        )
      } catch (e: Throwable) {
        promise.reject("ASR_START_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun stopListening(promise: Promise) {
    mainHandler.post {
      try {
        speechRecognizer?.stopListening()
      } catch (_: Throwable) {}
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun speak(text: String, localeTag: String, promise: Promise) {
    if (text.isBlank()) {
      promise.resolve(false)
      return
    }
    ensureTts {
      if (!ttsReady || tts == null) {
        promise.reject("TTS_UNAVAILABLE", "Android TextToSpeech is unavailable.")
        return@ensureTts
      }
      val locale = parseLocale(localeTag)
      val availability = tts?.isLanguageAvailable(locale) ?: TextToSpeech.LANG_NOT_SUPPORTED
      if (availability == TextToSpeech.LANG_MISSING_DATA) {
        promise.reject("TTS_MISSING_DATA", "Voice data not installed for $localeTag")
        return@ensureTts
      }
      if (availability < TextToSpeech.LANG_AVAILABLE) {
        promise.reject("TTS_UNSUPPORTED", "TTS language not supported: $localeTag")
        return@ensureTts
      }
      tts?.language = locale
      val utteranceId = "nn_tr_${UUID.randomUUID()}"
      tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun stopSpeaking(promise: Promise) {
    try {
      tts?.stop()
    } catch (_: Throwable) {}
    promise.resolve(true)
  }

  @ReactMethod
  fun openTtsInstallSettings(promise: Promise) {
    try {
      val intent = Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (e: Throwable) {
      promise.resolve(false)
    }
  }

  override fun invalidate() {
    super.invalidate()
    mainHandler.post {
      try { speechRecognizer?.destroy() } catch (_: Throwable) {}
      speechRecognizer = null
      try { tts?.shutdown() } catch (_: Throwable) {}
      tts = null
      ttsReady = false
    }
    engine.close()
    scope.cancel()
  }
}
