package com.neuroninja.app

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.nio.FloatBuffer
import kotlin.math.max
import kotlin.math.sqrt

/**
 * 3-stage openWakeWord ONNX inference engine (Apache 2.0) with competitor-grade
 * false-positive suppression:
 *  - 80 Hz High-Pass IIR filter + Adaptive Noise Floor + Strict RMS Speech Gate
 *  - Background-mean centering (vec - bgMean) to remove speech_embedding DC anisotropy
 *  - Contrastive negative-class margin (top-3 posScore - max negScore)
 *  - 2-frame (160ms) sustained hit verification for Custom Voice Match (10-30 samples)
 */
class OpenWakeWordEngine(private val modelDir: File) {
  companion object {
    const val CHUNK_SAMPLES = 1280 // 80ms at 16kHz
    const val MAX_CUSTOM_SAMPLES = 30
    private const val MEL_BINS = 32
    private const val MEL_WINDOW = 76
    private const val EMBED_DIM = 96
    private const val EMBED_WINDOW = 16
    private const val EMBED_LEN = EMBED_WINDOW * EMBED_DIM // 1536
    private const val COOLDOWN_MS = 1800L
    private const val PRE_ROLL_CAPACITY = 32000 // 2.0s @ 16kHz
    private const val MIN_SPEECH_RMS = 0.012f

    @Volatile
    var globalThreshold: Float = 0.45f

    @Volatile
    var detectorMode: String = "auto" // "auto" | "builtin" | "custom" | "both"

    /** 1st-order 80 Hz High-Pass IIR filter at 16kHz (removes fan/AC/wind rumble). */
    fun applyHighPassFilter(pcm: ShortArray, count: Int = pcm.size): FloatArray {
      val out = FloatArray(count)
      val alpha = 0.969f
      var prevX = 0f
      var prevY = 0f
      for (i in 0 until count) {
        val x = pcm[i].toFloat()
        val y = alpha * (prevY + x - prevX)
        prevX = x
        prevY = y
        out[i] = y
      }
      return out
    }

    /** Compute normalized RMS [0..1] of a 16-bit PCM slice. */
    fun computeRms(pcm: FloatArray, start: Int = 0, len: Int = pcm.size - start): Float {
      if (len <= 0) return 0f
      var sum = 0.0
      val end = (start + len).coerceAtMost(pcm.size)
      for (i in start until end) {
        val norm = pcm[i] / 32768.0
        sum += norm * norm
      }
      return sqrt(sum / (end - start)).toFloat()
    }

    /**
     * Extract an L2-normalized [16 * 96] speech embedding from a ~1.5-2.0s PCM recording
     * centered around the loudest speech region.
     */
    fun extractEmbeddingFromPcm(modelDir: File, pcm: ShortArray): FloatArray? {
      val melFile = File(modelDir, "melspectrogram.onnx")
      val embFile = File(modelDir, "embedding_model.onnx")
      if (!melFile.exists() || !embFile.exists()) return null

      val filtered = applyHighPassFilter(pcm, pcm.size)
      val targetSamples = CHUNK_SAMPLES * 18 // 1.44s
      var startSample = 0
      if (filtered.size > targetSamples) {
        var bestEnergy = -1.0
        var bestIdx = 0
        var i = 0
        while (i + targetSamples <= filtered.size) {
          var energy = 0.0
          for (j in i until i + targetSamples step 4) {
            val v = filtered[j].toDouble()
            energy += v * v
          }
          if (energy > bestEnergy) {
            bestEnergy = energy
            bestIdx = i
          }
          i += CHUNK_SAMPLES
        }
        startSample = bestIdx
      }

      val sliceEnd = (startSample + targetSamples).coerceAtMost(filtered.size)
      return runMelAndEmbedding(melFile, embFile, filtered, startSample, sliceEnd)
    }

    /**
     * Extract multiple overlapping [16 * 96] embeddings from a 2s room-noise / ambient
     * recording, returning (negSamples, bgMean).
     */
    fun extractNegativeCalibration(
      modelDir: File,
      pcm: ShortArray
    ): Pair<List<FloatArray>, FloatArray>? {
      val melFile = File(modelDir, "melspectrogram.onnx")
      val embFile = File(modelDir, "embedding_model.onnx")
      if (!melFile.exists() || !embFile.exists()) return null

      val filtered = applyHighPassFilter(pcm, pcm.size)
      val windowSamples = CHUNK_SAMPLES * 16
      val negs = ArrayList<FloatArray>(6)
      var offset = 0
      while (offset + windowSamples <= filtered.size && negs.size < 6) {
        val vec = runMelAndEmbedding(melFile, embFile, filtered, offset, offset + windowSamples)
        if (vec != null) negs.add(vec)
        offset += CHUNK_SAMPLES * 2
      }
      if (negs.isEmpty()) {
        val single = runMelAndEmbedding(melFile, embFile, filtered, 0, filtered.size) ?: return null
        negs.add(single)
      }

      val mean = FloatArray(EMBED_LEN)
      for (n in negs) {
        for (i in 0 until EMBED_LEN) mean[i] += n[i]
      }
      val inv = 1.0f / negs.size.toFloat()
      for (i in 0 until EMBED_LEN) mean[i] *= inv
      return Pair(negs, mean)
    }

    private fun runMelAndEmbedding(
      melFile: File,
      embFile: File,
      filteredAudio: FloatArray,
      startSample: Int,
      sliceEnd: Int
    ): FloatArray? {
      val env = OrtEnvironment.getEnvironment()
      val opts = OrtSession.SessionOptions().apply { setIntraOpNumThreads(1) }
      val melSession = env.createSession(melFile.absolutePath, opts)
      val embSession = env.createSession(embFile.absolutePath, opts)
      try {
        val melInName = melSession.inputNames.first()
        val embInName = embSession.inputNames.first()
        val melBuf = ArrayList<FloatArray>(128)
        val embBuf = ArrayList<FloatArray>(32)
        repeat(MEL_WINDOW) { melBuf.add(FloatArray(MEL_BINS)) }

        var offset = startSample
        while (offset + CHUNK_SAMPLES <= sliceEnd) {
          val chunkFloats = filteredAudio.copyOfRange(offset, offset + CHUNK_SAMPLES)
          OnnxTensor.createTensor(env, FloatBuffer.wrap(chunkFloats), longArrayOf(1, CHUNK_SAMPLES.toLong())).use { melIn ->
            melSession.run(mapOf(melInName to melIn)).use { melRes ->
              val rawMel = flattenFloatsStatic(melRes[0].value)
              val numFrames = rawMel.size / MEL_BINS
              for (f in 0 until numFrames) {
                val frame = FloatArray(MEL_BINS) { b -> rawMel[f * MEL_BINS + b] / 10.0f + 2.0f }
                melBuf.add(frame)
              }
              while (melBuf.size > MEL_WINDOW + 16) melBuf.removeAt(0)
            }
          }

          val mStart = melBuf.size - MEL_WINDOW
          val embInArr = FloatArray(MEL_WINDOW * MEL_BINS)
          for (r in 0 until MEL_WINDOW) {
            System.arraycopy(melBuf[mStart + r], 0, embInArr, r * MEL_BINS, MEL_BINS)
          }
          OnnxTensor.createTensor(
            env,
            FloatBuffer.wrap(embInArr),
            longArrayOf(1, MEL_WINDOW.toLong(), MEL_BINS.toLong(), 1)
          ).use { embIn ->
            embSession.run(mapOf(embInName to embIn)).use { embRes ->
              val vec = flattenFloatsStatic(embRes[0].value)
              if (vec.size >= EMBED_DIM) {
                embBuf.add(vec.copyOfRange(0, EMBED_DIM))
              }
            }
          }
          offset += CHUNK_SAMPLES
        }

        if (embBuf.isEmpty()) return null
        while (embBuf.size < EMBED_WINDOW) {
          embBuf.add(0, FloatArray(EMBED_DIM))
        }
        val tailStart = embBuf.size - EMBED_WINDOW
        val flat = FloatArray(EMBED_LEN)
        for (r in 0 until EMBED_WINDOW) {
          System.arraycopy(embBuf[tailStart + r], 0, flat, r * EMBED_DIM, EMBED_DIM)
        }
        return l2Normalize(flat)
      } finally {
        try { melSession.close() } catch (_: Exception) {}
        try { embSession.close() } catch (_: Exception) {}
      }
    }

    fun l2Normalize(vec: FloatArray): FloatArray {
      var sum = 0.0
      for (v in vec) sum += v * v
      val norm = sqrt(sum).toFloat().coerceAtLeast(1e-6f)
      return FloatArray(vec.size) { i -> vec[i] / norm }
    }

    fun centerAndNormalize(vec: FloatArray, mean: FloatArray): FloatArray {
      val diff = FloatArray(vec.size) { i -> vec[i] - mean[i] }
      return l2Normalize(diff)
    }

    private fun flattenFloatsStatic(value: Any?): FloatArray {
      val out = ArrayList<Float>()
      fun walk(v: Any?) {
        when (v) {
          is FloatArray -> for (x in v) out.add(x)
          is Array<*> -> for (item in v) walk(item)
          is Number -> out.add(v.toFloat())
        }
      }
      walk(value)
      return out.toFloatArray()
    }
  }

  private val env: OrtEnvironment = OrtEnvironment.getEnvironment()
  private val melSession: OrtSession
  private val embSession: OrtSession
  private val wakeSession: OrtSession?
  private val melInputName: String
  private val embInputName: String
  private val wakeInputName: String?

  val wakeLabel: String
  private var customPhrase: String? = null
  private var rawCustomSamples: List<FloatArray> = emptyList()
  private var centeredCustomSamples: List<FloatArray> = emptyList()
  private var centeredNegSamples: List<FloatArray> = emptyList()
  private var bgMean: FloatArray = FloatArray(EMBED_LEN)
  private var hasExplicitBgMean = false

  // Adaptive room noise floor + high-pass filter state
  private var noiseFloorRms = 0.008f
  private var hpPrevX = 0f
  private var hpPrevY = 0f

  private val melBuffer = ArrayList<FloatArray>(128)
  private val embBuffer = ArrayList<FloatArray>(32)
  private val pendingPcm = ShortArray(CHUNK_SAMPLES)
  private var pendingCount = 0

  private val preRollRing = ShortArray(PRE_ROLL_CAPACITY)
  private var preRollWritePos = 0
  private var preRollFilled = 0

  private var lastTriggerMs = 0L
  private var consecutiveCustomHits = 0
  private var consecutiveBuiltinHits = 0
  private var lastScoreEmitMs = 0L

  init {
    val melFile = File(modelDir, "melspectrogram.onnx")
    val embFile = File(modelDir, "embedding_model.onnx")
    if (!melFile.exists() || !embFile.exists()) {
      throw IllegalStateException("Missing melspectrogram.onnx or embedding_model.onnx in ${modelDir.absolutePath}")
    }

    val wakeFile = File(modelDir, "hi_ninja.onnx").takeIf { it.exists() }
      ?: File(modelDir, "hey_jarvis_v0.1.onnx").takeIf { it.exists() }
      ?: modelDir.listFiles()?.firstOrNull {
        it.name.endsWith(".onnx") &&
          it.name != "melspectrogram.onnx" &&
          it.name != "embedding_model.onnx" &&
          it.name != "silero_vad.onnx"
      }

    loadCustomProfile()

    if (wakeFile == null && centeredCustomSamples.isEmpty()) {
      throw IllegalStateException("No openWakeWord classifier .onnx or custom_wake_profile.json found in ${modelDir.absolutePath}")
    }

    wakeLabel = when {
      centeredCustomSamples.isNotEmpty() && detectorMode != "builtin" ->
        (customPhrase ?: "HI_NINJA").uppercase().replace(' ', '_')
      wakeFile?.name?.contains("ninja", ignoreCase = true) == true -> "HI_NINJA"
      wakeFile?.name?.contains("jarvis", ignoreCase = true) == true -> "HEY_JARVIS"
      wakeFile?.name?.contains("alexa", ignoreCase = true) == true -> "ALEXA"
      wakeFile != null -> wakeFile.nameWithoutExtension.uppercase()
      else -> (customPhrase ?: "HI_NINJA").uppercase().replace(' ', '_')
    }

    val opts = OrtSession.SessionOptions().apply {
      setIntraOpNumThreads(1)
    }
    melSession = env.createSession(melFile.absolutePath, opts)
    embSession = env.createSession(embFile.absolutePath, opts)
    wakeSession = wakeFile?.let { env.createSession(it.absolutePath, opts) }

    melInputName = melSession.inputNames.first()
    embInputName = embSession.inputNames.first()
    wakeInputName = wakeSession?.inputNames?.first()

    repeat(MEL_WINDOW) { melBuffer.add(FloatArray(MEL_BINS)) }
    repeat(EMBED_WINDOW) { embBuffer.add(FloatArray(EMBED_DIM)) }
  }

  fun loadCustomProfile() {
    val profileFile = File(modelDir, "custom_wake_profile.json")
    if (!profileFile.exists()) {
      customPhrase = null
      rawCustomSamples = emptyList()
      centeredCustomSamples = emptyList()
      centeredNegSamples = emptyList()
      bgMean = FloatArray(EMBED_LEN)
      hasExplicitBgMean = false
      return
    }
    try {
      val json = JSONObject(profileFile.readText())
      val phrase = json.optString("phrase", "Hi Ninja").trim().ifBlank { "Hi Ninja" }
      val arr = json.optJSONArray("samples") ?: JSONArray()
      val posList = ArrayList<FloatArray>(arr.length().coerceAtMost(MAX_CUSTOM_SAMPLES))
      for (i in 0 until arr.length().coerceAtMost(MAX_CUSTOM_SAMPLES)) {
        val vecArr = arr.getJSONArray(i)
        if (vecArr.length() == EMBED_LEN) {
          val f = FloatArray(EMBED_LEN) { j -> vecArr.getDouble(j).toFloat() }
          posList.add(l2Normalize(f))
        }
      }

      val negArr = json.optJSONArray("negSamples") ?: JSONArray()
      val negList = ArrayList<FloatArray>(negArr.length())
      for (i in 0 until negArr.length()) {
        val vecArr = negArr.getJSONArray(i)
        if (vecArr.length() == EMBED_LEN) {
          val f = FloatArray(EMBED_LEN) { j -> vecArr.getDouble(j).toFloat() }
          negList.add(l2Normalize(f))
        }
      }

      val bgArr = json.optJSONArray("bgMean")
      val meanVec = FloatArray(EMBED_LEN)
      if (bgArr != null && bgArr.length() == EMBED_LEN) {
        for (j in 0 until EMBED_LEN) meanVec[j] = bgArr.getDouble(j).toFloat()
        hasExplicitBgMean = true
      } else if (negList.isNotEmpty()) {
        for (n in negList) {
          for (j in 0 until EMBED_LEN) meanVec[j] += n[j]
        }
        val inv = 1f / negList.size.toFloat()
        for (j in 0 until EMBED_LEN) meanVec[j] *= inv
        hasExplicitBgMean = true
      } else {
        hasExplicitBgMean = false
      }

      customPhrase = phrase
      rawCustomSamples = posList
      bgMean = meanVec
      rebuildCenteredVectors()
      centeredNegSamples = negList.map { centerAndNormalize(it, bgMean) }
    } catch (_: Exception) {
      customPhrase = null
      rawCustomSamples = emptyList()
      centeredCustomSamples = emptyList()
      centeredNegSamples = emptyList()
    }
  }

  private fun rebuildCenteredVectors() {
    centeredCustomSamples = rawCustomSamples.map { centerAndNormalize(it, bgMean) }
  }

  fun feedPcm(
    pcm16: ShortArray,
    count: Int,
    onScoreTelemetry: ((score: Float, label: String) -> Unit)? = null
  ): String? {
    var idx = 0
    while (idx < count) {
      val s = pcm16[idx]
      preRollRing[preRollWritePos] = s
      preRollWritePos = (preRollWritePos + 1) % PRE_ROLL_CAPACITY
      if (preRollFilled < PRE_ROLL_CAPACITY) preRollFilled++

      pendingPcm[pendingCount++] = s
      if (pendingCount == CHUNK_SAMPLES) {
        pendingCount = 0
        val hit = processExactChunk(pendingPcm, onScoreTelemetry)
        if (hit != null) return hit
      }
      idx++
    }
    return null
  }

  fun processChunk(pcm16: ShortArray, count: Int): String? = feedPcm(pcm16, count, null)

  private fun processExactChunk(
    chunk: ShortArray,
    onScoreTelemetry: ((score: Float, label: String) -> Unit)?
  ): String? {
    // 1. 80 Hz High-Pass filter to strip fan/AC/handling rumble
    val audioFloats = FloatArray(CHUNK_SAMPLES)
    val alpha = 0.969f
    for (i in 0 until CHUNK_SAMPLES) {
      val x = chunk[i].toFloat()
      val y = alpha * (hpPrevY + x - hpPrevX)
      hpPrevX = x
      hpPrevY = y
      audioFloats[i] = y
    }

    val chunkRms = computeRms(audioFloats, 0, CHUNK_SAMPLES)
    val speechGateRms = max(MIN_SPEECH_RMS, noiseFloorRms * 2.2f)
    val isSpeechActive = chunkRms >= speechGateRms
    if (!isSpeechActive) {
      // Adapt room noise floor slowly during silence
      noiseFloorRms = (0.95f * noiseFloorRms + 0.05f * chunkRms).coerceIn(0.002f, 0.05f)
    }

    // 2. Mel-spectrogram
    OnnxTensor.createTensor(env, FloatBuffer.wrap(audioFloats), longArrayOf(1, CHUNK_SAMPLES.toLong())).use { melIn ->
      melSession.run(mapOf(melInputName to melIn)).use { melRes ->
        val rawMel = flattenFloatsStatic(melRes[0].value)
        val numFrames = rawMel.size / MEL_BINS
        for (f in 0 until numFrames) {
          val frame = FloatArray(MEL_BINS) { b -> rawMel[f * MEL_BINS + b] / 10.0f + 2.0f }
          melBuffer.add(frame)
        }
        while (melBuffer.size > MEL_WINDOW + 16) {
          melBuffer.removeAt(0)
        }
      }
    }

    if (melBuffer.size < MEL_WINDOW) return null

    // 3. Speech Embedding from latest 76 mel frames -> [1, 76, 32, 1]
    val startIdx = melBuffer.size - MEL_WINDOW
    val embInBuf = FloatArray(MEL_WINDOW * MEL_BINS)
    for (r in 0 until MEL_WINDOW) {
      System.arraycopy(melBuffer[startIdx + r], 0, embInBuf, r * MEL_BINS, MEL_BINS)
    }

    OnnxTensor.createTensor(
      env,
      FloatBuffer.wrap(embInBuf),
      longArrayOf(1, MEL_WINDOW.toLong(), MEL_BINS.toLong(), 1)
    ).use { embIn ->
      embSession.run(mapOf(embInputName to embIn)).use { embRes ->
        val embVec = flattenFloatsStatic(embRes[0].value)
        if (embVec.size >= EMBED_DIM) {
          embBuffer.add(embVec.copyOfRange(0, EMBED_DIM))
          if (embBuffer.size > EMBED_WINDOW) {
            embBuffer.removeAt(0)
          }
        }
      }
    }

    if (embBuffer.size < EMBED_WINDOW) return null

    val wakeInBuf = FloatArray(EMBED_LEN)
    for (r in 0 until EMBED_WINDOW) {
      System.arraycopy(embBuffer[r], 0, wakeInBuf, r * EMBED_DIM, EMBED_DIM)
    }

    // Passively learn room silence DC bias if user skipped explicit calibration
    if (!isSpeechActive && !hasExplicitBgMean) {
      val normSilent = l2Normalize(wakeInBuf)
      for (i in 0 until EMBED_LEN) {
        bgMean[i] = 0.98f * bgMean[i] + 0.02f * normSilent[i]
      }
      if (centeredCustomSamples.isNotEmpty()) {
        rebuildCenteredVectors()
      }
    }

    val mode = detectorMode
    val hasCustom = centeredCustomSamples.isNotEmpty()
    val useBuiltin = (mode == "builtin" || mode == "both" || (mode == "auto" && !hasCustom)) && wakeSession != null && wakeInputName != null
    val useCustom = (mode == "custom" || mode == "both" || (mode == "auto" && hasCustom)) && hasCustom

    var builtinScore = 0f
    if (useBuiltin) {
      OnnxTensor.createTensor(
        env,
        FloatBuffer.wrap(wakeInBuf),
        longArrayOf(1, EMBED_WINDOW.toLong(), EMBED_DIM.toLong())
      ).use { wakeIn ->
        wakeSession!!.run(mapOf(wakeInputName!! to wakeIn)).use { wakeRes ->
          val out = flattenFloatsStatic(wakeRes[0].value)
          if (out.isNotEmpty()) builtinScore = out[0]
        }
      }
    }

    var customScore = 0f
    if (useCustom && isSpeechActive) {
      val centeredLive = centerAndNormalize(l2Normalize(wakeInBuf), bgMean)

      // Top-3 average positive cosine similarity across 10-30 enrolled samples
      val topK = FloatArray(3) { -1f }
      for (sample in centeredCustomSamples) {
        var dot = 0f
        for (i in 0 until EMBED_LEN) dot += centeredLive[i] * sample[i]
        if (dot > topK[0]) {
          topK[2] = topK[1]
          topK[1] = topK[0]
          topK[0] = dot
        } else if (dot > topK[1]) {
          topK[2] = topK[1]
          topK[1] = dot
        } else if (dot > topK[2]) {
          topK[2] = dot
        }
      }
      var validCount = 0
      var posSum = 0f
      for (v in topK) {
        if (v > -0.5f) {
          posSum += v
          validCount++
        }
      }
      val posScore = if (validCount > 0) posSum / validCount else 0f

      // Max negative similarity (ambient/silence)
      var negScore = 0.18f
      for (neg in centeredNegSamples) {
        var dot = 0f
        for (i in 0 until EMBED_LEN) dot += centeredLive[i] * neg[i]
        if (dot > negScore) negScore = dot
      }

      // Contrastive calibrated confidence [0..1]: 0% on silence/random speech, 75-95% on match
      customScore = ((posScore - negScore) / 0.45f).coerceIn(0f, 1f)
    }

    val threshold = globalThreshold.coerceIn(0.25f, 0.85f)
    val customThreshold = (0.55f + (threshold - 0.45f) * 0.55f).coerceIn(0.42f, 0.82f)

    val activeScore = if (useCustom && (!useBuiltin || customScore >= builtinScore)) customScore else builtinScore
    val activeLabel = if (useCustom && (!useBuiltin || customScore >= builtinScore)) {
      (customPhrase ?: "HI_NINJA").uppercase().replace(' ', '_')
    } else {
      wakeLabel
    }

    val now = System.currentTimeMillis()
    if (onScoreTelemetry != null && (now - lastScoreEmitMs) >= 240L) {
      lastScoreEmitMs = now
      onScoreTelemetry(activeScore, activeLabel)
    }

    if (useBuiltin && builtinScore >= threshold) {
      consecutiveBuiltinHits++
    } else {
      consecutiveBuiltinHits = 0
    }

    if (useCustom && isSpeechActive && customScore >= customThreshold) {
      consecutiveCustomHits++
    } else {
      consecutiveCustomHits = 0
    }

    val builtinTriggered = consecutiveBuiltinHits >= 1
    val customTriggered = consecutiveCustomHits >= 2 // 2 sustained 80ms frames (160ms)

    if ((builtinTriggered || customTriggered) && (now - lastTriggerMs) > COOLDOWN_MS) {
      lastTriggerMs = now
      consecutiveBuiltinHits = 0
      consecutiveCustomHits = 0
      return if (customTriggered) (customPhrase ?: "HI_NINJA").uppercase().replace(' ', '_') else wakeLabel
    }
    return null
  }

  fun release() {
    try { melSession.close() } catch (_: Exception) {}
    try { embSession.close() } catch (_: Exception) {}
    try { wakeSession?.close() } catch (_: Exception) {}
  }
}
