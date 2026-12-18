package com.neuroninja.app

import android.Manifest
import android.app.ActivityManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.ToneGenerator
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.StatFs
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineNemoEncDecCtcModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineSenseVoiceModelConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsKokoroModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.ZipInputStream
import kotlin.math.sqrt

class NinjaOfflineSpeechModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext), ComponentCallbacks2 {

  companion object {
    private const val IDLE_UNLOAD_DELAY_MS = 90_000L
    private const val LOW_RAM_THRESHOLD_BYTES = 4_500_000_000L
  }

  private val ttsExecutor = Executors.newSingleThreadExecutor()
  private val sttExecutor = Executors.newSingleThreadExecutor()
  private val kwsExecutor = Executors.newSingleThreadExecutor()
  private val ioExecutor = Executors.newCachedThreadPool()
  private val mainHandler = Handler(Looper.getMainLooper())

  private var cachedTtsDir: String? = null
  private var cachedTts: OfflineTts? = null
  private var activeAudioTrack: AudioTrack? = null
  private val isSpeaking = AtomicBoolean(false)

  private var cachedSttDir: String? = null
  private var cachedRecognizer: OfflineRecognizer? = null
  private var cachedSttVad: Vad? = null
  private val isListening = AtomicBoolean(false)

  private var cachedKwsDir: String? = null
  private var cachedSpotter: KeywordSpotter? = null
  private var cachedKwsVad: Vad? = null
  private val isWakeWordActive = AtomicBoolean(false)
  private val isBargeInActive = AtomicBoolean(false)
  private var activeFocusRequest: AudioFocusRequest? = null
  @Volatile private var ignoreDeviceMediaAudio: Boolean = true
  @Volatile private var lastSpeakerMediaMs: Long = 0L
  private var inCommunicationMode = false
  private var useNnapi: Boolean = false

  private val idleUnloadRunnable = Runnable {
    if (!isSpeaking.get() && !isListening.get() && !isWakeWordActive.get() && !isBargeInActive.get()) {
      releaseCachedModels()
    }
  }

  override fun getName(): String = "NinjaOfflineSpeechModule"

  override fun initialize() {
    super.initialize()
    try {
      reactContext.applicationContext.registerComponentCallbacks(this)
    } catch (_: Exception) {}
  }

  @ReactMethod
  fun addListener(eventName: String?) {}

  @ReactMethod
  fun removeListeners(count: Int) {}

  @ReactMethod
  fun isSherpaAvailable(promise: Promise) {
    promise.resolve(true)
  }

  @ReactMethod
  fun setHardwareAcceleration(enableNnapi: Boolean, promise: Promise) {
    useNnapi = enableNnapi
    releaseCachedModels()
    promise.resolve(true)
  }

  @ReactMethod
  fun getVoicePacksBaseDir(promise: Promise) {
    val dir = File(reactContext.filesDir, "voice_packs")
    if (!dir.exists()) dir.mkdirs()
    promise.resolve(dir.absolutePath)
  }

  private fun hasTokensFile(dir: File): Boolean =
    dir.exists() && (dir.listFiles()?.any { it.name == "tokens.txt" || it.name.endsWith("-tokens.txt") } == true)

  @ReactMethod
  fun inspectPackDir(packDir: String, promise: Promise) {
    try {
      val root = File(packDir)
      val hasOnnxHere = root.exists() && hasTokensFile(root) &&
        (root.listFiles()?.any { it.name.endsWith(".onnx") } == true)
      val sttSub = File(root, "stt")
      val ttsSub = File(root, "tts")
      val hasStt = hasOnnxHere || (hasTokensFile(sttSub) &&
        (sttSub.listFiles()?.any { it.name.endsWith(".onnx") } == true))
      val hasTts = hasOnnxHere || (hasTokensFile(ttsSub) &&
        (ttsSub.listFiles()?.any { it.name.endsWith(".onnx") } == true))
      val hasOww = root.exists() && File(root, "melspectrogram.onnx").exists() && File(root, "embedding_model.onnx").exists()
      val hasKws = hasOww || (root.exists() && hasTokensFile(root) &&
        (root.listFiles()?.any { it.name.contains("encoder") && it.name.endsWith(".onnx") } == true))
      val ggufFile = root.listFiles()?.firstOrNull { it.name.endsWith(".gguf") && it.length() > 1024L * 1024L }
      val resolvedSttDir = if (sttSub.exists()) sttSub.absolutePath else root.absolutePath
      val resolvedTtsDir = if (ttsSub.exists()) ttsSub.absolutePath else root.absolutePath
      val map = Arguments.createMap().apply {
        putBoolean("exists", root.exists())
        putBoolean("hasStt", hasStt)
        putBoolean("hasTts", hasTts)
        putBoolean("hasKws", hasKws)
        putBoolean("hasLlm", ggufFile != null)
        putString("sttDir", resolvedSttDir)
        putString("ttsDir", resolvedTtsDir)
        if (ggufFile != null) putString("llmPath", ggufFile.absolutePath)
      }
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_INSPECT_PACK", e.message, e)
    }
  }

  @ReactMethod
  fun speakOffline(text: String, ttsDir: String, speed: Double, speakerId: Int, promise: Promise) {
    if (text.isBlank()) {
      promise.resolve(false)
      return
    }
    cancelIdleUnload()
    ttsExecutor.execute {
      try {
        if (isLowRamDevice()) {
          releaseRecognizerOnly()
        }
        // Allow AudioTrack hardware buffer to drain cleanly before releasing
        if (isSpeaking.get()) {
          Thread.sleep(220)
        }
        stopAudioTrackInternal()
        isSpeaking.set(true)

        val tts = getOrCreateTts(ttsDir)
        val sampleRate = tts.sampleRate().takeIf { it > 0 } ?: 22050
        val minBuf = AudioTrack.getMinBufferSize(
          sampleRate,
          AudioFormat.CHANNEL_OUT_MONO,
          AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(4096)

        val track = AudioTrack.Builder()
          .setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(
                if (inCommunicationMode) AudioAttributes.USAGE_VOICE_COMMUNICATION
                else AudioAttributes.USAGE_ASSISTANT
              )
              .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
              .build()
          )
          .setAudioFormat(
            AudioFormat.Builder()
              .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
              .setSampleRate(sampleRate)
              .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
              .build()
          )
          .setBufferSizeInBytes(minBuf)
          .setTransferMode(AudioTrack.MODE_STREAM)
          .build()

        track.setVolume(AudioTrack.getMaxVolume())
        activeAudioTrack = track
        track.play()

        val sentences = VoiceTextNormalizer.splitIntoSentences(text)
        val spd = speed.toFloat().coerceIn(0.5f, 2.0f)

        for (sentence in sentences) {
          if (!isSpeaking.get()) break
          tts.generateWithCallback(sentence, speakerId, spd) { chunk ->
            if (!isSpeaking.get()) return@generateWithCallback 0
            if (chunk.isNotEmpty()) {
              val pcm = ShortArray(chunk.size) { i ->
                (chunk[i].coerceIn(-1.0f, 1.0f) * Short.MAX_VALUE).toInt().toShort()
              }
              track.write(pcm, 0, pcm.size)
            }
            1
          }
        }

        // Allow AudioTrack hardware buffer to drain cleanly before releasing
        if (isSpeaking.get()) {
          Thread.sleep(220)
        }
        stopAudioTrackInternal()
        isSpeaking.set(false)
        scheduleIdleUnload()
        promise.resolve(true)
      } catch (e: Exception) {
        isSpeaking.set(false)
        // Allow AudioTrack hardware buffer to drain cleanly before releasing
        if (isSpeaking.get()) {
          Thread.sleep(220)
        }
        stopAudioTrackInternal()
        scheduleIdleUnload()
        promise.reject("E_OFFLINE_TTS", e.message ?: "Offline TTS failed", e)
      }
    }
  }

  @ReactMethod
  fun stopSpeaking(promise: Promise) {
    isSpeaking.set(false)
    stopAudioTrackInternal()
    scheduleIdleUnload()
    promise.resolve(true)
  }

  @ReactMethod
  fun startOfflineListening(sttDir: String, vadModelPath: String?, promise: Promise) {
    val hasPerm = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED

    if (!hasPerm) {
      promise.reject("E_AUDIO_PERMISSION", "Microphone permission not granted")
      return
    }

    if (isListening.getAndSet(true)) {
      promise.reject("E_BUSY", "Already listening")
      return
    }

    cancelIdleUnload()
    sttExecutor.execute {
      var audioRecord: AudioRecord? = null
      try {
        Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
        if (isLowRamDevice()) {
          releaseTtsOnly()
        }

        val recognizer = getOrCreateRecognizer(sttDir)
        val vad = if (!vadModelPath.isNullOrBlank() && File(vadModelPath).exists()) {
          getOrCreateSttVad(vadModelPath)
        } else {
          null
        }
        vad?.reset()

        val sampleRate = 16000
        val minBuf = AudioRecord.getMinBufferSize(
          sampleRate,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(4096)

        val source = if (AcousticEchoCanceler.isAvailable()) {
          MediaRecorder.AudioSource.VOICE_COMMUNICATION
        } else {
          MediaRecorder.AudioSource.VOICE_RECOGNITION
        }
        audioRecord = AudioRecord(
          source,
          sampleRate,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT,
          minBuf * 2
        )

        if (audioRecord.state != AudioRecord.STATE_INITIALIZED) {
          throw IllegalStateException("AudioRecord failed to initialize")
        }

        val aec = attachEchoCanceler(audioRecord.audioSessionId)
        val ns = attachNoiseSuppressor(audioRecord.audioSessionId)

        val maxSamples = sampleRate * 20
        val allSamples = ArrayList<Float>(sampleRate * 8)
        // Strict 512-sample chunks (32ms @ 16kHz) matching SileroVad windowSize = 512
        val readBuf = ShortArray(512)
        var speechStarted = false
        var silenceMs = 0L
        var lastPartialDecodeMs = 0L
        val maxDurationMs = 15_000L
        val startMs = System.currentTimeMillis()

        audioRecord.startRecording()
        emitEvent("NinjaOfflineSpeechReady", null)

        while (isListening.get() && (System.currentTimeMillis() - startMs) < maxDurationMs) {
          val n = audioRecord.read(readBuf, 0, readBuf.size)
          if (n <= 0) continue

          val floats = FloatArray(n) { i -> readBuf[i] / 32768.0f }
          if (allSamples.size + n <= maxSamples) {
            for (f in floats) allSamples.add(f)
          }

          val frameMs = (n * 1000L) / sampleRate
          val isSpeechFrame = if (vad != null && n == 512) {
            try {
              vad.acceptWaveform(floats)
              vad.isSpeechDetected()
            } catch (_: Exception) {
              var sumSq = 0.0
              for (f in floats) sumSq += f * f
              sqrt(sumSq / n) > 0.018
            }
          } else {
            var sumSq = 0.0
            for (f in floats) sumSq += f * f
            sqrt(sumSq / n) > 0.018
          }

          if (isSpeechFrame) {
            speechStarted = true
            silenceMs = 0L
            val nowMs = System.currentTimeMillis()
            if (
              nowMs - lastPartialDecodeMs >= 1500L &&
              allSamples.size in (sampleRate / 2)..(sampleRate * 6)
            ) {
              lastPartialDecodeMs = nowMs
              val partialStream = recognizer.createStream()
              partialStream.acceptWaveform(allSamples.toFloatArray(), sampleRate)
              recognizer.decode(partialStream)
              val partial = recognizer.getResult(partialStream).text.trim()
              partialStream.release()
              if (partial.isNotEmpty()) {
                emitEvent("NinjaOfflineSpeechPartial", partial)
              }
            }
          } else if (speechStarted) {
            silenceMs += frameMs
            if (silenceMs >= 850L) break
          }
        }

        try { aec?.release() } catch (_: Exception) {}
        try { ns?.release() } catch (_: Exception) {}
        try {
          audioRecord.stop()
        } catch (_: Exception) {}
        audioRecord.release()
        audioRecord = null
        isListening.set(false)

        if (allSamples.isEmpty()) {
          scheduleIdleUnload()
          promise.resolve("")
          return@execute
        }

        val stream = recognizer.createStream()
        stream.acceptWaveform(allSamples.toFloatArray(), sampleRate)
        recognizer.decode(stream)
        val text = recognizer.getResult(stream).text.trim()
        stream.release()

        emitEvent("NinjaOfflineSpeechResult", text)
        scheduleIdleUnload()
        promise.resolve(text)
      } catch (e: Exception) {
        isListening.set(false)
        try {
          audioRecord?.release()
        } catch (_: Exception) {}
        scheduleIdleUnload()
        val msg = e.message ?: "Offline STT failed"
        emitEvent("NinjaOfflineSpeechError", msg)
        promise.reject("E_OFFLINE_STT", msg, e)
      }
    }
  }

  @ReactMethod
  fun stopOfflineListening(promise: Promise) {
    isListening.set(false)
    promise.resolve(true)
  }

  /**
   * Manifest-driven, HTTP Range-resumable downloader with StatFs disk guard,
   * per-file SHA-256 verification, atomic staging swap, and smoke test.
   */
  private fun validatePackDownloadUrl(rawUrl: String): URL {
    val parsed = URL(rawUrl)
    if (!parsed.protocol.equals("https", ignoreCase = true)) {
      throw SecurityException("Pack downloads require HTTPS: ${parsed.protocol}")
    }
    val host = parsed.host.lowercase()
    val allowed = host == "huggingface.co" ||
      host.endsWith(".huggingface.co") ||
      host == "github.com" ||
      host == "objects.githubusercontent.com" ||
      host == "neuroninja.vercel.app"
    if (!allowed) {
      throw SecurityException("Untrusted pack download host: $host")
    }
    return parsed
  }

  @ReactMethod
  fun downloadModularPack(
    packId: String,
    capability: String,
    filesJson: String,
    expectedTotalBytes: Double,
    destDir: String,
    promise: Promise
  ) {
    ioExecutor.execute {
      if (!Regex("^[a-zA-Z0-9_-]{1,80}$").matches(packId)) {
        promise.reject("ERR_INVALID_PACK_ID", "Invalid packId")
        return@execute
      }
      val packsRoot = File(reactContext.filesDir, "voice_packs")
      val packsRootCanonical = packsRoot.canonicalPath
      val stagingDir = File(packsRoot, ".staging/$packId")
      val stagingCanonical = stagingDir.canonicalPath
      try {
        val stat = StatFs(reactContext.filesDir.absolutePath)
        val requiredBytes = (expectedTotalBytes.toLong().coerceAtLeast(10_000_000L) * 2.2).toLong()
        if (stat.availableBytes < requiredBytes) {
          throw IllegalStateException("Insufficient storage space. Free at least ${requiredBytes / (1024 * 1024)} MB.")
        }

        if (!stagingDir.exists()) stagingDir.mkdirs()

        val filesArr = JSONArray(filesJson)
        var totalExpected = 0L
        for (i in 0 until filesArr.length()) {
          totalExpected += filesArr.getJSONObject(i).optLong("size", 0L)
        }
        if (totalExpected <= 0L) totalExpected = expectedTotalBytes.toLong().coerceAtLeast(1L)

        var accumulatedBytes = 0L
        var lastPct = -1

        for (i in 0 until filesArr.length()) {
          val obj = filesArr.getJSONObject(i)
          val relName = obj.getString("name")
          val url = obj.getString("url")
          val sha = obj.optString("sha256", "")

          val partFile = File(stagingDir, "$relName.part")
          val finalFile = File(stagingDir, relName)
          if (!partFile.canonicalPath.startsWith(stagingCanonical + File.separator) ||
            !finalFile.canonicalPath.startsWith(stagingCanonical + File.separator)
          ) {
            throw SecurityException("Blocked unsafe manifest path: $relName")
          }
          finalFile.parentFile?.mkdirs()

          if (sha.isNotBlank() && finalFile.exists() && finalFile.length() > 0L) {
            val cachedSha = computeFileSha256(finalFile)
            if (cachedSha.equals(sha.trim(), ignoreCase = true)) {
              accumulatedBytes += finalFile.length()
              val pct = ((accumulatedBytes * 100L) / totalExpected).toInt().coerceIn(0, 100)
              emitMap("NinjaVoicePackProgress", Arguments.createMap().apply {
                putString("packId", packId)
                putInt("progress", pct)
              })
              continue
            } else {
              finalFile.delete()
            }
          }

          val existingLen = if (partFile.exists()) partFile.length() else 0L
          var currentUrl = validatePackDownloadUrl(url).toString()
          var conn: HttpURLConnection? = null
          var hops = 0
          while (hops < 6) {
            val validatedUrl = validatePackDownloadUrl(currentUrl)
            val c = (validatedUrl.openConnection() as HttpURLConnection).apply {
              connectTimeout = 20_000
              readTimeout = 30_000
              instanceFollowRedirects = false
              setRequestProperty("User-Agent", "NeuroNinja/1.0 (Android)")
              if (existingLen > 0L && hops == 0) {
                setRequestProperty("Range", "bytes=$existingLen-")
              }
            }
            c.connect()
            val status = c.responseCode
            if (status in listOf(301, 302, 303, 307, 308)) {
              val loc = c.getHeaderField("Location")
              c.disconnect()
              if (loc.isNullOrBlank()) throw IllegalStateException("Empty redirect for $relName")
              currentUrl = validatePackDownloadUrl(URL(validatedUrl, loc).toString()).toString()
              hops++
            } else {
              conn = c
              break
            }
          }
          val activeConn = conn ?: throw IllegalStateException("Too many redirects for $relName")
          val code = activeConn.responseCode
          if (code !in 200..299 && code != 416) {
            activeConn.disconnect()
            throw IllegalStateException("HTTP $code downloading $relName")
          }

          val isAppend = code == 206 && existingLen > 0L
          if (code != 416) {
            BufferedInputStream(activeConn.inputStream).use { input ->
              FileOutputStream(partFile, isAppend).use { output ->
                val buf = ByteArray(16 * 1024)
                var read: Int
                while (input.read(buf).also { read = it } != -1) {
                  output.write(buf, 0, read)
                  accumulatedBytes += read
                  val pct = ((accumulatedBytes * 100L) / totalExpected).toInt().coerceIn(0, 100)
                  if (pct != lastPct && (pct % 5 == 0 || pct == 100)) {
                    lastPct = pct
                    val map = Arguments.createMap().apply {
                      putString("packId", packId)
                      putInt("progress", pct)
                    }
                    emitMap("NinjaVoicePackProgress", map)
                  }
                }
              }
            }
          }
          activeConn.disconnect()

          if (sha.isNotBlank()) {
            val actualSha = computeFileSha256(partFile)
            if (!actualSha.equals(sha.trim(), ignoreCase = true)) {
              partFile.delete()
              throw SecurityException("SHA-256 mismatch for $relName")
            }
          }

          if (finalFile.exists()) finalFile.delete()
          if (!partFile.renameTo(finalFile)) {
            partFile.copyTo(finalFile, overwrite = true)
            partFile.delete()
          }
        }

        // Atomic swap from staging to final destination (confined to voice_packs)
        val targetDir = File(destDir)
        if (!targetDir.canonicalPath.startsWith(packsRootCanonical + File.separator)) {
          throw SecurityException("Blocked unsafe destDir outside voice_packs")
        }
        if (targetDir.exists()) targetDir.deleteRecursively()
        targetDir.parentFile?.mkdirs()
        if (!stagingDir.renameTo(targetDir)) {
          stagingDir.copyRecursively(targetDir, overwrite = true)
          stagingDir.deleteRecursively()
        }

        // Smoke test model loading
        when (capability) {
          "tts" -> getOrCreateTts(targetDir.absolutePath)
          "stt" -> getOrCreateRecognizer(targetDir.absolutePath)
          "vad" -> getOrCreateSttVad(File(targetDir, "silero_vad.onnx").absolutePath)
          "kws" -> {
            if (File(targetDir, "melspectrogram.onnx").exists()) {
              OpenWakeWordEngine(targetDir).release()
            } else {
              getOrCreateKeywordSpotter(targetDir.absolutePath)
            }
          }
          "llm" -> {
            val hasGguf = targetDir.listFiles()?.any { it.name.endsWith(".gguf") && it.length() > 1024L * 1024L } == true
            if (!hasGguf) throw IllegalStateException("Downloaded LLM file is missing or incomplete")
          }
        }

        promise.resolve(targetDir.absolutePath)
      } catch (e: Exception) {
        promise.reject("E_PACK_DOWNLOAD", e.message ?: "Failed to install modular pack", e)
      }
    }
  }

  @ReactMethod
  fun downloadAndInstallPack(
    packId: String,
    downloadUrl: String,
    expectedSha256: String?,
    destDir: String,
    promise: Promise
  ) {
    ioExecutor.execute {
      var tempFile: File? = null
      try {
        val targetDir = File(destDir)
        if (!targetDir.exists()) targetDir.mkdirs()

        tempFile = File(reactContext.cacheDir, "voice_pack_${packId}.zip")
        val existingLen = if (tempFile.exists()) tempFile.length() else 0L
        var currentZipUrl = validatePackDownloadUrl(downloadUrl).toString()
        var conn: HttpURLConnection? = null
        var hops = 0
        while (hops < 6) {
          val validated = validatePackDownloadUrl(currentZipUrl)
          val c = (validated.openConnection() as HttpURLConnection).apply {
            connectTimeout = 20_000
            readTimeout = 30_000
            instanceFollowRedirects = false
            if (existingLen > 0L && hops == 0) {
              setRequestProperty("Range", "bytes=$existingLen-")
            }
          }
          c.connect()
          val status = c.responseCode
          if (status in listOf(301, 302, 303, 307, 308)) {
            val loc = c.getHeaderField("Location")
            c.disconnect()
            if (loc.isNullOrBlank()) throw IllegalStateException("Empty redirect for $packId")
            currentZipUrl = validatePackDownloadUrl(URL(validated, loc).toString()).toString()
            hops++
          } else {
            conn = c
            break
          }
        }
        val activeZipConn = conn ?: throw IllegalStateException("Too many redirects for $packId")
        val code = activeZipConn.responseCode
        if (code !in 200..299 && code != 416) {
          activeZipConn.disconnect()
          throw IllegalStateException("HTTP $code downloading pack")
        }

        val isAppend = code == 206 && existingLen > 0L
        val totalBytes = (activeZipConn.contentLengthLong.coerceAtLeast(1L) + if (isAppend) existingLen else 0L)
        var downloaded = if (isAppend) existingLen else 0L
        var lastPct = -1

        if (code != 416) {
          BufferedInputStream(activeZipConn.inputStream).use { input ->
            FileOutputStream(tempFile, isAppend).use { output ->
              val buf = ByteArray(16 * 1024)
              var read: Int
              while (input.read(buf).also { read = it } != -1) {
                output.write(buf, 0, read)
                downloaded += read
                val pct = ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                if (pct != lastPct && (pct % 5 == 0 || pct == 100)) {
                  lastPct = pct
                  val map = Arguments.createMap().apply {
                    putString("packId", packId)
                    putInt("progress", pct)
                  }
                  emitMap("NinjaVoicePackProgress", map)
                }
              }
            }
          }
        }
        activeZipConn.disconnect()

        if (!expectedSha256.isNullOrBlank()) {
          val actualSha = computeFileSha256(tempFile)
          if (!actualSha.equals(expectedSha256.trim(), ignoreCase = true)) {
            tempFile.delete()
            throw SecurityException("SHA-256 checksum mismatch for $packId")
          }
        }

        val canonicalDest = targetDir.canonicalPath
        ZipInputStream(BufferedInputStream(FileInputStream(tempFile))).use { zis ->
          var entry = zis.nextEntry
          val buf = ByteArray(16 * 1024)
          while (entry != null) {
            val outFile = File(targetDir, entry.name)
            if (!outFile.canonicalPath.startsWith(canonicalDest + File.separator)) {
              throw SecurityException("Blocked unsafe zip entry: ${entry.name}")
            }
            if (entry.isDirectory) {
              outFile.mkdirs()
            } else {
              outFile.parentFile?.mkdirs()
              FileOutputStream(outFile).use { fos ->
                var r: Int
                while (zis.read(buf).also { r = it } != -1) {
                  fos.write(buf, 0, r)
                }
              }
            }
            zis.closeEntry()
            entry = zis.nextEntry
          }
        }

        tempFile.delete()
        promise.resolve(targetDir.absolutePath)
      } catch (e: Exception) {
        promise.reject("E_PACK_DOWNLOAD", e.message ?: "Failed to install voice pack", e)
      }
    }
  }

  @ReactMethod
  fun runVoiceBenchmark(ttsDir: String?, sttDir: String?, promise: Promise) {
    ttsExecutor.execute {
      try {
        val result = Arguments.createMap()
        if (!ttsDir.isNullOrBlank() && File(ttsDir).exists()) {
          val t0 = System.currentTimeMillis()
          var ttfaMs = -1L
          val tts = getOrCreateTts(ttsDir)
          val sampleRate = tts.sampleRate().takeIf { it > 0 } ?: 22050
          var totalSamples = 0
          tts.generateWithCallback("NeuroNinja offline voice benchmark ready.", 0, 1.0f) { chunk ->
            if (ttfaMs < 0L) ttfaMs = System.currentTimeMillis() - t0
            totalSamples += chunk.size
            1
          }
          val totalMs = (System.currentTimeMillis() - t0).coerceAtLeast(1L)
          val audioMs = ((totalSamples * 1000.0) / sampleRate).coerceAtLeast(1.0)
          result.putDouble("ttsTtfaMs", ttfaMs.toDouble())
          result.putDouble("ttsTotalMs", totalMs.toDouble())
          result.putDouble("ttsRtf", totalMs / audioMs)
        }
        if (!sttDir.isNullOrBlank() && File(sttDir).exists()) {
          val s0 = System.currentTimeMillis()
          getOrCreateRecognizer(sttDir)
          result.putDouble("sttLoadMs", (System.currentTimeMillis() - s0).toDouble())
        }
        val mi = getMemoryInfo()
        result.putDouble("availRamMb", (mi.availMem / (1024 * 1024)).toDouble())
        result.putInt("threads", optimalThreads(isStt = true))
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("E_BENCHMARK", e.message, e)
      }
    }
  }

  @ReactMethod
  fun warmUpModels(ttsDir: String?, sttDir: String?, promise: Promise) {
    ttsExecutor.execute {
      try {
        if (!ttsDir.isNullOrBlank() && File(ttsDir).exists()) {
          getOrCreateTts(ttsDir)
        }
        if (!sttDir.isNullOrBlank() && File(sttDir).exists() && !isLowRamDevice()) {
          getOrCreateRecognizer(sttDir)
        }
        promise.resolve(true)
      } catch (_: Exception) {
        promise.resolve(false)
      }
    }
  }

  @ReactMethod
  fun deletePackDir(destDir: String, promise: Promise) {
    ioExecutor.execute {
      try {
        isSpeaking.set(false)
        isListening.set(false)
        isWakeWordActive.set(false)
        releaseCachedModels()
        val dir = File(destDir)
        if (dir.exists()) dir.deleteRecursively()
        val staging = File(File(reactContext.filesDir, "voice_packs/.staging"), dir.name)
        if (staging.exists()) staging.deleteRecursively()
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("E_PACK_DELETE", e.message, e)
      }
    }
  }

  private fun optimalThreads(isStt: Boolean): Int {
    val cores = Runtime.getRuntime().availableProcessors()
    return if (isStt) (cores / 2).coerceIn(2, 4) else 2
  }

  private fun getMemoryInfo(): ActivityManager.MemoryInfo {
    val am = reactContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    return ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
  }

  private fun isLowRamDevice(): Boolean = getMemoryInfo().totalMem < LOW_RAM_THRESHOLD_BYTES

  private fun computeFileSha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { fis ->
      val buf = ByteArray(16 * 1024)
      var r: Int
      while (fis.read(buf).also { r = it } != -1) {
        digest.update(buf, 0, r)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun getOrCreateTts(ttsDir: String): OfflineTts {
    if (cachedTts != null && cachedTtsDir == ttsDir) return cachedTts!!
    releaseTtsOnly()

    val dir = File(ttsDir)
    val tokens = File(dir, "tokens.txt").absolutePath
    val lexicon = File(dir, "lexicon.txt").takeIf { it.exists() }?.absolutePath ?: ""
    val dataDir = File(dir, "espeak-ng-data").takeIf { it.exists() }?.absolutePath ?: ""
    val voicesBin = File(dir, "voices.bin").takeIf { it.exists() }?.absolutePath ?: ""
    val onnxFile = dir.listFiles()?.firstOrNull { it.name.endsWith(".onnx") }?.absolutePath
      ?: throw IllegalStateException("No .onnx TTS model found in $ttsDir")

    val buildTts = { providerName: String ->
      val modelConfig = OfflineTtsModelConfig().apply {
        if (voicesBin.isNotEmpty()) {
          kokoro = OfflineTtsKokoroModelConfig().apply {
            model = onnxFile
            voices = voicesBin
            this.tokens = tokens
            this.dataDir = dataDir
          }
        } else {
          vits = OfflineTtsVitsModelConfig().apply {
            model = onnxFile
            this.tokens = tokens
            this.lexicon = lexicon
            this.dataDir = dataDir
          }
        }
        numThreads = optimalThreads(isStt = false)
        provider = providerName
        debug = false
      }
      OfflineTts(null, OfflineTtsConfig().apply { model = modelConfig })
    }

    val tts = if (useNnapi) {
      try {
        buildTts("nnapi")
      } catch (_: Exception) {
        buildTts("cpu")
      }
    } else {
      buildTts("cpu")
    }

    cachedTts = tts
    cachedTtsDir = ttsDir
    return tts
  }

  private fun getOrCreateRecognizer(sttDir: String): OfflineRecognizer {
    if (cachedRecognizer != null && cachedSttDir == sttDir) return cachedRecognizer!!
    releaseRecognizerOnly()

    val dir = File(sttDir)
    val files = dir.listFiles()?.toList().orEmpty()
    val tokens = files.firstOrNull { it.name == "tokens.txt" || it.name.endsWith("-tokens.txt") }?.absolutePath
      ?: File(dir, "tokens.txt").absolutePath

    val encoder = files.firstOrNull { it.name.contains("encoder") && it.name.endsWith(".onnx") }
    val decoder = files.firstOrNull { it.name.contains("decoder") && it.name.endsWith(".onnx") }
    val joiner = files.firstOrNull { it.name.contains("joiner") && it.name.endsWith(".onnx") }
    val singleModel = files.firstOrNull { it.name.endsWith(".onnx") }

    val buildRec = { providerName: String ->
      val modelCfg = OfflineModelConfig().apply {
        if (encoder != null && decoder != null && joiner != null) {
          transducer = OfflineTransducerModelConfig().apply {
            this.encoder = encoder.absolutePath
            this.decoder = decoder.absolutePath
            this.joiner = joiner.absolutePath
          }
        } else if (encoder != null && decoder != null) {
          whisper = OfflineWhisperModelConfig().apply {
            this.encoder = encoder.absolutePath
            this.decoder = decoder.absolutePath
            this.language = "en"
            this.task = "transcribe"
          }
        } else if (singleModel != null) {
          if (singleModel.name.contains("sense", ignoreCase = true)) {
            senseVoice = OfflineSenseVoiceModelConfig().apply {
              model = singleModel.absolutePath
            }
          } else {
            nemo = OfflineNemoEncDecCtcModelConfig().apply {
              model = singleModel.absolutePath
            }
          }
        } else {
          throw IllegalStateException("No ONNX STT model files found in $sttDir")
        }
        this.tokens = tokens
        numThreads = optimalThreads(isStt = true)
        provider = providerName
        debug = false
      }

      val isTransducer = encoder != null && decoder != null && joiner != null
      val recConfig = OfflineRecognizerConfig().apply {
        featConfig = FeatureConfig().apply {
          sampleRate = 16000
          featureDim = 80
        }
        modelConfig = modelCfg
        decodingMethod = if (isTransducer) "modified_beam_search" else "greedy_search"
        if (isTransducer) {
          maxActivePaths = 4
        }
      }
      OfflineRecognizer(null, recConfig)
    }

    val rec = if (useNnapi) {
      try {
        buildRec("nnapi")
      } catch (_: Exception) {
        buildRec("cpu")
      }
    } else {
      buildRec("cpu")
    }

    cachedRecognizer = rec
    cachedSttDir = sttDir
    return rec
  }

  @ReactMethod
  fun startWakeWordListening(kwsDir: String, vadModelPath: String?, promise: Promise) {
    val hasPerm = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED

    if (!hasPerm) {
      promise.resolve(false)
      return
    }

    if (isListening.get() || isWakeWordActive.getAndSet(true)) {
      promise.resolve(false)
      return
    }

    cancelIdleUnload()
    promise.resolve(true)

    kwsExecutor.execute {
      var audioRecord: AudioRecord? = null
      var stream: com.k2fsa.sherpa.onnx.OnlineStream? = null
      var aec: AcousticEchoCanceler? = null
      var ns: NoiseSuppressor? = null
      try {
        Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
        val kwsFileDir = File(kwsDir)
        val useOww = File(kwsFileDir, "melspectrogram.onnx").exists() && File(kwsFileDir, "embedding_model.onnx").exists()
        var owwEngine: OpenWakeWordEngine? = null
        val spotter = if (useOww) {
          owwEngine = OpenWakeWordEngine(kwsFileDir)
          null
        } else {
          getOrCreateKeywordSpotter(kwsDir)
        }

        val sampleRate = 16000
        val minBuf = AudioRecord.getMinBufferSize(
          sampleRate,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(8192)

        // Use VOICE_RECOGNITION for passive wake-word (VOICE_COMMUNICATION attenuates far-field speech on Motorola)
        audioRecord = AudioRecord(
          MediaRecorder.AudioSource.VOICE_RECOGNITION,
          sampleRate,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT,
          minBuf * 2
        )
        if (audioRecord.state != AudioRecord.STATE_INITIALIZED) {
          owwEngine?.release()
          isWakeWordActive.set(false)
          emitEvent("NinjaWakeWordError", "AudioRecord failed to initialize")
          return@execute
        }

        try {
          if (AcousticEchoCanceler.isAvailable()) {
            aec = AcousticEchoCanceler.create(audioRecord.audioSessionId)?.apply { enabled = true }
          }
          if (NoiseSuppressor.isAvailable()) {
            ns = NoiseSuppressor.create(audioRecord.audioSessionId)?.apply { enabled = true }
          }
        } catch (_: Exception) {}

        val chunkLen = if (useOww) OpenWakeWordEngine.CHUNK_SAMPLES else 512
        val readBuf = ShortArray(chunkLen)
        if (spotter != null) {
          stream = spotter.createStream()
        }
        var frameCounter = 0
        var lastMediaUiEmitMs = 0L
        val am = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        audioRecord.startRecording()
        android.util.Log.i("NinjaKWS", "Wake-word AudioRecord started (useOww=$useOww, label=${owwEngine?.wakeLabel ?: "sherpa"})")

        while (isWakeWordActive.get() && !isListening.get() && !isBargeInActive.get()) {
          val n = audioRecord.read(readBuf, 0, readBuf.size)
          if (n <= 0) continue

          val speakerBusy = ignoreDeviceMediaAudio &&
            !isHeadsetConnectedInternal() &&
            (isSpeaking.get() || isDeviceSpeakerMediaActive(am))
          val nowLoop = System.currentTimeMillis()
          if (speakerBusy) {
            lastSpeakerMediaMs = nowLoop
          }
          if (speakerBusy || (ignoreDeviceMediaAudio && !isHeadsetConnectedInternal() && (nowLoop - lastSpeakerMediaMs) < 550L)) {
            if ((nowLoop - lastMediaUiEmitMs) >= 500L) {
              lastMediaUiEmitMs = nowLoop
              emitEvent("NinjaWakeWordScore", "0|MEDIA_PAUSED")
            }
            continue
          }

          frameCounter++
          if (frameCounter % (if (useOww) 4 else 12) == 0) {
            var sumSq = 0.0
            for (i in 0 until n) {
              val f = readBuf[i] / 32768.0f
              sumSq += f * f
            }
            val rmsPct = (sqrt(sumSq / n) * 450.0).toInt().coerceIn(0, 100)
            emitEvent("NinjaWakeWordLevel", rmsPct.toString())
          }

          if (owwEngine != null) {
            val kw = owwEngine.feedPcm(readBuf, n) { score, label ->
              val pct = (score * 100f).toInt().coerceIn(0, 100)
              emitEvent("NinjaWakeWordScore", "$pct|$label")
            }
            if (kw != null) {
              android.util.Log.i("NinjaKWS", "openWakeWord detected: $kw")
              isWakeWordActive.set(false)
              playWakeChimeInternal()
              bringAppToFrontIfBackgrounded()
              emitEvent("NinjaWakeWordDetected", kw)
              break
            }
          } else if (spotter != null && stream != null) {
            val floats = FloatArray(n) { i -> readBuf[i] / 32768.0f }
            stream.acceptWaveform(floats, sampleRate)
            while (spotter.isReady(stream)) {
              spotter.decode(stream)
            }
            val kw = spotter.getResult(stream).keyword
            if (kw.isNotBlank()) {
              android.util.Log.i("NinjaKWS", "Wake-word detected: $kw")
              spotter.reset(stream)
              isWakeWordActive.set(false)
              playWakeChimeInternal()
              bringAppToFrontIfBackgrounded()
              emitEvent("NinjaWakeWordDetected", kw)
              break
            }
          }
        }
        try { owwEngine?.release() } catch (_: Exception) {}
      } catch (e: Exception) {
        android.util.Log.e("NinjaKWS", "Wake-word error: ${e.message}", e)
        isWakeWordActive.set(false)
        emitEvent("NinjaWakeWordError", e.message ?: "Wake-word listener error")
      } finally {
        try { aec?.release() } catch (_: Exception) {}
        try { ns?.release() } catch (_: Exception) {}
        try { stream?.release() } catch (_: Exception) {}
        try { audioRecord?.stop() } catch (_: Exception) {}
        try { audioRecord?.release() } catch (_: Exception) {}
        isWakeWordActive.set(false)
      }
    }
  }

  @ReactMethod
  fun stopWakeWordListening(promise: Promise) {
    isWakeWordActive.set(false)
    promise.resolve(true)
  }

  private fun getOrCreateKeywordSpotter(kwsDir: String): KeywordSpotter {
    if (cachedSpotter != null && cachedKwsDir == kwsDir) {
      return cachedSpotter!!
    }
    cachedSpotter?.release()
    cachedSpotter = null
    cachedKwsDir = null

    val dir = File(kwsDir)
    val files = dir.listFiles()?.toList() ?: emptyList()
    val encoder = files.firstOrNull { it.name.contains("encoder") && it.name.endsWith(".onnx") }?.absolutePath
      ?: throw IllegalStateException("Missing KWS encoder in $kwsDir")
    val decoder = files.firstOrNull { it.name.contains("decoder") && it.name.endsWith(".onnx") }?.absolutePath
      ?: throw IllegalStateException("Missing KWS decoder in $kwsDir")
    val joiner = files.firstOrNull { it.name.contains("joiner") && it.name.endsWith(".onnx") }?.absolutePath
      ?: throw IllegalStateException("Missing KWS joiner in $kwsDir")
    val tokens = files.firstOrNull { it.name == "tokens.txt" }?.absolutePath
      ?: throw IllegalStateException("Missing KWS tokens.txt in $kwsDir")

    val kwFile = File(dir, "keywords.txt")
    val existingKw = if (kwFile.exists()) kwFile.readText() else ""
    if (!kwFile.exists() || kwFile.length() == 0L || !existingKw.contains(":2.8")) {
      kwFile.writeText(
        "▁HI ▁NEW RO :2.8 #0.08 @HI_NEURO_NINJA\n" +
        "▁HI ▁NE UR O :2.8 #0.08 @HI_NEURO_NINJA\n" +
        "▁HI ▁NINE J A :2.8 #0.08 @HI_NINJA\n" +
        "▁HI ▁ N IN J A :2.8 #0.08 @HI_NINJA\n" +
        "▁HE Y ▁NINE J A :2.8 #0.08 @HEY_NINJA\n" +
        "▁HE Y ▁ N IN J A :2.8 #0.08 @HEY_NINJA\n" +
        "▁OKAY ▁NEW RO :2.5 #0.10 @OKAY_NEURO\n" +
        "▁OKAY ▁COM P U TER :1.8 #0.18 @OKAY_COMPUTER\n"
      )
    }

    val cfg = KeywordSpotterConfig().apply {
      featConfig = FeatureConfig().apply {
        sampleRate = 16000
        featureDim = 80
      }
      modelConfig = OnlineModelConfig().apply {
        transducer = OnlineTransducerModelConfig().apply {
          this.encoder = encoder
          this.decoder = decoder
          this.joiner = joiner
        }
        this.tokens = tokens
        numThreads = 1
        provider = "cpu"
        modelType = ""
        debug = false
      }
      keywordsFile = kwFile.absolutePath
      keywordsScore = 2.5f
      keywordsThreshold = 0.08f
    }

    return KeywordSpotter(null, cfg).also {
      cachedSpotter = it
      cachedKwsDir = kwsDir
    }
  }

  private fun isHeadsetConnectedInternal(): Boolean {
    return try {
      val am = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any {
          it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
          it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
          it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
          it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
          it.type == AudioDeviceInfo.TYPE_USB_HEADSET ||
          (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && it.type == AudioDeviceInfo.TYPE_BLE_HEADSET)
        }
      } else {
        @Suppress("DEPRECATION")
        am.isWiredHeadsetOn || am.isBluetoothA2dpOn || am.isBluetoothScoOn
      }
    } catch (_: Exception) {
      false
    }
  }

  private fun playWakeChimeInternal() {
    try {
      val tg = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 70)
      tg.startTone(ToneGenerator.TONE_PROP_BEEP2, 160)
      Handler(Looper.getMainLooper()).postDelayed({
        try { tg.release() } catch (_: Exception) {}
      }, 260)
    } catch (_: Exception) {}
  }

  private fun bringAppToFrontIfBackgrounded() {
    try {
      val intent = android.content.Intent(reactContext, MainActivity::class.java).apply {
        addFlags(
          android.content.Intent.FLAG_ACTIVITY_NEW_TASK or
            android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP or
            android.content.Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
        )
      }
      reactContext.startActivity(intent)
    } catch (_: Exception) {}
  }

  @ReactMethod
  fun playWakeChime(promise: Promise) {
    playWakeChimeInternal()
    promise.resolve(true)
  }

  @ReactMethod
  fun setWakeWordSensitivity(threshold: Double, promise: Promise) {
    OpenWakeWordEngine.globalThreshold = threshold.toFloat().coerceIn(0.25f, 0.85f)
    promise.resolve(true)
  }

  @ReactMethod
  fun setWakeWordMode(mode: String, promise: Promise) {
    OpenWakeWordEngine.detectorMode = mode
    promise.resolve(true)
  }

  private fun capturePcmForEnrollment(durationMs: Int): Pair<ShortArray, Int> {
    val sampleRate = 16000
    val clampedMs = durationMs.coerceIn(1200, 3000)
    val totalSamples = (sampleRate * clampedMs) / 1000
    val minBuf = AudioRecord.getMinBufferSize(
      sampleRate,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT
    ).coerceAtLeast(8192)

    val audioRecord = AudioRecord(
      MediaRecorder.AudioSource.VOICE_RECOGNITION,
      sampleRate,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
      minBuf * 2
    )
    if (audioRecord.state != AudioRecord.STATE_INITIALIZED) {
      try { audioRecord.release() } catch (_: Exception) {}
      throw IllegalStateException("AudioRecord failed to initialize")
    }

    var aec: AcousticEchoCanceler? = null
    var ns: NoiseSuppressor? = null
    try {
      try {
        if (AcousticEchoCanceler.isAvailable()) {
          aec = AcousticEchoCanceler.create(audioRecord.audioSessionId)?.apply { enabled = true }
        }
        if (NoiseSuppressor.isAvailable()) {
          ns = NoiseSuppressor.create(audioRecord.audioSessionId)?.apply { enabled = true }
        }
      } catch (_: Exception) {}

      val captured = ShortArray(totalSamples)
      var offset = 0
      val chunk = ShortArray(1280)
      audioRecord.startRecording()
      while (offset < totalSamples) {
        val toRead = (totalSamples - offset).coerceAtMost(chunk.size)
        val n = audioRecord.read(chunk, 0, toRead)
        if (n <= 0) continue
        System.arraycopy(chunk, 0, captured, offset, n)
        offset += n

        var sumSq = 0.0
        for (i in 0 until n) {
          val f = chunk[i] / 32768.0f
          sumSq += f * f
        }
        val rmsPct = (sqrt(sumSq / n) * 450.0).toInt().coerceIn(0, 100)
        emitEvent("NinjaWakeWordLevel", rmsPct.toString())
      }

      val filtered = OpenWakeWordEngine.applyHighPassFilter(captured, captured.size)
      val rms = OpenWakeWordEngine.computeRms(filtered)
      val rmsPct = (rms * 450.0).toInt().coerceIn(0, 100)
      return Pair(captured, rmsPct)
    } finally {
      try { aec?.release() } catch (_: Exception) {}
      try { ns?.release() } catch (_: Exception) {}
      try { audioRecord.stop() } catch (_: Exception) {}
      try { audioRecord.release() } catch (_: Exception) {}
    }
  }

  @ReactMethod
  fun recordCustomWakeSample(owwDir: String, durationMs: Int, promise: Promise) {
    val hasPerm = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED
    if (!hasPerm) {
      promise.reject("E_MIC_PERMISSION", "Microphone permission is required.")
      return
    }

    val wasActive = isWakeWordActive.getAndSet(false)
    ioExecutor.execute {
      try {
        if (wasActive) Thread.sleep(160)
        val (captured, rmsPct) = capturePcmForEnrollment(durationMs)
        val vec = OpenWakeWordEngine.extractEmbeddingFromPcm(File(owwDir), captured)
          ?: throw IllegalStateException("Could not extract openWakeWord embedding. Ensure openWakeWord is downloaded.")

        val arr = JSONArray()
        for (v in vec) arr.put(v.toDouble())
        val map = Arguments.createMap().apply {
          putString("embeddingJson", arr.toString())
          putInt("rmsPct", rmsPct)
        }
        promise.resolve(map)
      } catch (e: Exception) {
        promise.reject("E_RECORD_WAKE_SAMPLE", e.message, e)
      }
    }
  }

  @ReactMethod
  fun recordRoomNoiseCalibration(owwDir: String, durationMs: Int, promise: Promise) {
    val hasPerm = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED
    if (!hasPerm) {
      promise.reject("E_MIC_PERMISSION", "Microphone permission is required.")
      return
    }

    val wasActive = isWakeWordActive.getAndSet(false)
    ioExecutor.execute {
      try {
        if (wasActive) Thread.sleep(160)
        val (captured, rmsPct) = capturePcmForEnrollment(durationMs.coerceIn(1600, 2500))
        val cal = OpenWakeWordEngine.extractNegativeCalibration(File(owwDir), captured)
          ?: throw IllegalStateException("Could not calibrate room noise. Ensure openWakeWord is downloaded.")

        val negArr = JSONArray()
        for (vec in cal.first) {
          val inner = JSONArray()
          for (v in vec) inner.put(v.toDouble())
          negArr.put(inner)
        }
        val bgArr = JSONArray()
        for (v in cal.second) bgArr.put(v.toDouble())

        val map = Arguments.createMap().apply {
          putString("negSamplesJson", negArr.toString())
          putString("bgMeanJson", bgArr.toString())
          putInt("rmsPct", rmsPct)
        }
        promise.resolve(map)
      } catch (e: Exception) {
        promise.reject("E_ROOM_CALIBRATION", e.message, e)
      }
    }
  }

  @ReactMethod
  fun saveCustomWakeProfile(
    owwDir: String,
    phrase: String,
    samplesJson: String,
    negSamplesJson: String?,
    bgMeanJson: String?,
    append: Boolean,
    promise: Promise
  ) {
    try {
      val dir = File(owwDir)
      if (!dir.exists()) dir.mkdirs()
      val profileFile = File(dir, "custom_wake_profile.json")
      val existing = if (profileFile.exists()) {
        try { JSONObject(profileFile.readText()) } catch (_: Exception) { JSONObject() }
      } else {
        JSONObject()
      }

      val incomingArr = JSONArray(samplesJson)
      val mergedSamples = JSONArray()
      if (append) {
        val prevSamples = existing.optJSONArray("samples") ?: JSONArray()
        for (i in 0 until prevSamples.length()) {
          if (mergedSamples.length() < OpenWakeWordEngine.MAX_CUSTOM_SAMPLES) {
            mergedSamples.put(prevSamples.get(i))
          }
        }
      }
      for (i in 0 until incomingArr.length()) {
        if (mergedSamples.length() < OpenWakeWordEngine.MAX_CUSTOM_SAMPLES) {
          mergedSamples.put(incomingArr.get(i))
        }
      }

      val out = JSONObject().apply {
        put("phrase", phrase.trim().ifBlank { "Hi Ninja" })
        put("samples", mergedSamples)
        if (!negSamplesJson.isNullOrBlank()) {
          put("negSamples", JSONArray(negSamplesJson))
        } else if (existing.has("negSamples")) {
          put("negSamples", existing.getJSONArray("negSamples"))
        }
        if (!bgMeanJson.isNullOrBlank()) {
          put("bgMean", JSONArray(bgMeanJson))
        } else if (existing.has("bgMean")) {
          put("bgMean", existing.getJSONArray("bgMean"))
        }
        put("updatedAt", System.currentTimeMillis())
      }
      profileFile.writeText(out.toString())
      promise.resolve(mergedSamples.length())
    } catch (e: Exception) {
      promise.reject("E_SAVE_WAKE_PROFILE", e.message, e)
    }
  }

  @ReactMethod
  fun getCustomWakeProfile(owwDir: String, promise: Promise) {
    try {
      val f = File(owwDir, "custom_wake_profile.json")
      if (!f.exists()) {
        promise.resolve(null)
        return
      }
      val json = JSONObject(f.readText())
      val map = Arguments.createMap().apply {
        putString("phrase", json.optString("phrase", "Hi Ninja"))
        putInt("sampleCount", json.optJSONArray("samples")?.length() ?: 0)
        putInt("maxSamples", OpenWakeWordEngine.MAX_CUSTOM_SAMPLES)
        putBoolean("hasNoiseCalibration", json.has("bgMean") || (json.optJSONArray("negSamples")?.length() ?: 0) > 0)
      }
      promise.resolve(map)
    } catch (_: Exception) {
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun clearCustomWakeProfile(owwDir: String, promise: Promise) {
    try {
      val f = File(owwDir, "custom_wake_profile.json")
      if (f.exists()) f.delete()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_CLEAR_WAKE_PROFILE", e.message, e)
    }
  }

  @ReactMethod
  fun setBackgroundWakeWordService(enabled: Boolean, promise: Promise) {
    try {
      if (enabled) {
        NinjaWakeWordService.start(reactContext)
      } else {
        NinjaWakeWordService.stop(reactContext)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_WAKE_SERVICE", e.message, e)
    }
  }

  @ReactMethod
  fun openBatteryOptimizationSettings(promise: Promise) {
    try {
      val intent = android.content.Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
        addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_BATTERY_SETTINGS", e.message, e)
    }
  }

  @ReactMethod
  fun isHeadsetConnected(promise: Promise) {
    promise.resolve(isHeadsetConnectedInternal())
  }

  private fun isDeviceSpeakerMediaActive(am: AudioManager): Boolean {
    return try {
      if (am.isMusicActive) return true
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        am.activePlaybackConfigurations.any { cfg ->
          val usage = cfg.audioAttributes.usage
          usage == AudioAttributes.USAGE_MEDIA ||
            usage == AudioAttributes.USAGE_GAME ||
            usage == AudioAttributes.USAGE_ASSISTANT ||
            usage == AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY
        }
      } else {
        false
      }
    } catch (_: Exception) {
      false
    }
  }

  @ReactMethod
  fun setIgnoreDeviceMediaAudio(enabled: Boolean, promise: Promise) {
    ignoreDeviceMediaAudio = enabled
    promise.resolve(true)
  }

  @ReactMethod
  fun setCommunicationAudioMode(enabled: Boolean, promise: Promise) {
    try {
      inCommunicationMode = enabled
      val am = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      if (enabled) {
        am.mode = AudioManager.MODE_IN_COMMUNICATION
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          if (!isHeadsetConnectedInternal()) {
            val speaker = am.availableCommunicationDevices.firstOrNull {
              it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
            }
            if (speaker != null) am.setCommunicationDevice(speaker)
          }
        } else {
          @Suppress("DEPRECATION")
          am.isSpeakerphoneOn = !isHeadsetConnectedInternal()
        }
      } else {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          am.clearCommunicationDevice()
        } else {
          @Suppress("DEPRECATION")
          am.isSpeakerphoneOn = false
        }
        am.mode = AudioManager.MODE_NORMAL
      }
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun requestAssistantAudioFocus(promise: Promise) {
    try {
      val am = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
          .setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_ASSISTANT)
              .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
              .build()
          )
          .setAcceptsDelayedFocusGain(false)
          .build()
        activeFocusRequest = req
        am.requestAudioFocus(req)
      } else {
        @Suppress("DEPRECATION")
        am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
      }
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun abandonAssistantAudioFocus(promise: Promise) {
    try {
      val am = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        activeFocusRequest?.let { am.abandonAudioFocusRequest(it) }
        activeFocusRequest = null
      } else {
        @Suppress("DEPRECATION")
        am.abandonAudioFocus(null)
      }
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun startBargeInMonitor(vadModelPath: String?, promise: Promise) {
    val hasPerm = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED

    if (!hasPerm || isListening.get() || isWakeWordActive.get() || isBargeInActive.getAndSet(true)) {
      promise.resolve(false)
      return
    }

    promise.resolve(true)
    kwsExecutor.execute {
      var audioRecord: AudioRecord? = null
      var aec: AcousticEchoCanceler? = null
      var ns: NoiseSuppressor? = null
      try {
        Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
        val vad = if (!vadModelPath.isNullOrBlank() && File(vadModelPath).exists()) {
          getOrCreateKwsVad(vadModelPath)
        } else {
          null
        }
        vad?.reset()

        val sampleRate = 16000
        val minBuf = AudioRecord.getMinBufferSize(
          sampleRate,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(4096)

        val source = if (AcousticEchoCanceler.isAvailable()) {
          MediaRecorder.AudioSource.VOICE_COMMUNICATION
        } else {
          MediaRecorder.AudioSource.VOICE_RECOGNITION
        }
        audioRecord = AudioRecord(
          source,
          sampleRate,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT,
          minBuf * 2
        )
        if (audioRecord.state != AudioRecord.STATE_INITIALIZED) {
          isBargeInActive.set(false)
          return@execute
        }

        aec = attachEchoCanceler(audioRecord.audioSessionId)
        ns = attachNoiseSuppressor(audioRecord.audioSessionId)

        val readBuf = ShortArray(512)
        var consecutiveSpeechFrames = 0
        audioRecord.startRecording()

        while (isBargeInActive.get() && !isListening.get()) {
          val n = audioRecord.read(readBuf, 0, readBuf.size)
          if (n <= 0) continue
          val floats = FloatArray(n) { i -> readBuf[i] / 32768.0f }

          val isSpeech = if (vad != null && n == 512) {
            try {
              vad.acceptWaveform(floats)
              vad.isSpeechDetected()
            } catch (_: Exception) {
              var sumSq = 0.0
              for (f in floats) sumSq += f * f
              sqrt(sumSq / n) > 0.045
            }
          } else {
            var sumSq = 0.0
            for (f in floats) sumSq += f * f
            sqrt(sumSq / n) > 0.045
          }

          if (isSpeech) {
            consecutiveSpeechFrames++
            // ~160ms sustained user speech interrupts AI TTS (Full-Duplex Barge-In)
            if (consecutiveSpeechFrames >= 5) {
              isBargeInActive.set(false)
              isSpeaking.set(false)
              // Allow AudioTrack hardware buffer to drain cleanly before releasing
        if (isSpeaking.get()) {
          Thread.sleep(220)
        }
        stopAudioTrackInternal()
              emitEvent("NinjaBargeInDetected", "user_speech")
              break
            }
          } else {
            consecutiveSpeechFrames = 0
          }
        }
      } catch (_: Exception) {
        isBargeInActive.set(false)
      } finally {
        try { aec?.release() } catch (_: Exception) {}
        try { ns?.release() } catch (_: Exception) {}
        try { audioRecord?.stop() } catch (_: Exception) {}
        try { audioRecord?.release() } catch (_: Exception) {}
        isBargeInActive.set(false)
      }
    }
  }

  @ReactMethod
  fun stopBargeInMonitor(promise: Promise) {
    isBargeInActive.set(false)
    promise.resolve(true)
  }

  private fun attachEchoCanceler(sessionId: Int): AcousticEchoCanceler? =
    try {
      if (AcousticEchoCanceler.isAvailable()) {
        AcousticEchoCanceler.create(sessionId)?.apply { enabled = true }
      } else null
    } catch (_: Exception) {
      null
    }

  private fun attachNoiseSuppressor(sessionId: Int): NoiseSuppressor? =
    try {
      if (NoiseSuppressor.isAvailable()) {
        NoiseSuppressor.create(sessionId)?.apply { enabled = true }
      } else null
    } catch (_: Exception) {
      null
    }

  private fun createVadInstance(vadModelPath: String): Vad {
    val vadConfig = VadModelConfig().apply {
      sileroVadModelConfig = SileroVadModelConfig().apply {
        model = vadModelPath
        threshold = 0.5f
        minSilenceDuration = 0.35f
        minSpeechDuration = 0.18f
        windowSize = 512
      }
      sampleRate = 16000
      numThreads = 1
    }
    return Vad(null, vadConfig)
  }

  private fun getOrCreateSttVad(vadModelPath: String): Vad {
    cachedSttVad?.let { return it }
    return createVadInstance(vadModelPath).also { cachedSttVad = it }
  }

  private fun getOrCreateKwsVad(vadModelPath: String): Vad {
    cachedKwsVad?.let { return it }
    return createVadInstance(vadModelPath).also { cachedKwsVad = it }
  }

  private fun stopAudioTrackInternal() {
    try {
      activeAudioTrack?.pause()
      activeAudioTrack?.flush()
      activeAudioTrack?.release()
    } catch (_: Exception) {
    } finally {
      activeAudioTrack = null
    }
  }

  private fun releaseTtsOnly() {
    cachedTts?.release()
    cachedTts = null
    cachedTtsDir = null
  }

  private fun releaseRecognizerOnly() {
    cachedRecognizer?.release()
    cachedRecognizer = null
    cachedSttDir = null
  }

  private fun releaseCachedModels() {
    releaseTtsOnly()
    releaseRecognizerOnly()
    cachedSpotter?.release()
    cachedSpotter = null
    cachedKwsDir = null
    cachedSttVad?.release()
    cachedSttVad = null
    cachedKwsVad?.release()
    cachedKwsVad = null
  }

  private fun cancelIdleUnload() {
    mainHandler.removeCallbacks(idleUnloadRunnable)
  }

  private fun scheduleIdleUnload() {
    mainHandler.removeCallbacks(idleUnloadRunnable)
    mainHandler.postDelayed(idleUnloadRunnable, IDLE_UNLOAD_DELAY_MS)
  }

  override fun onTrimMemory(level: Int) {
    if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW && !isSpeaking.get() && !isListening.get()) {
      releaseCachedModels()
    }
  }

  override fun onConfigurationChanged(newConfig: Configuration) {}

  override fun onLowMemory() {
    if (!isSpeaking.get() && !isListening.get()) {
      releaseCachedModels()
    }
  }

  private fun emitEvent(eventName: String, payload: String?) {
    val map = Arguments.createMap().apply {
      if (payload != null) putString("value", payload)
    }
    emitMap(eventName, map)
  }

  private fun emitMap(eventName: String, map: com.facebook.react.bridge.WritableMap) {
    if (!reactContext.hasActiveReactInstance()) return
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(eventName, map)
  }

  override fun invalidate() {
    cancelIdleUnload()
    try {
      reactContext.applicationContext.unregisterComponentCallbacks(this)
    } catch (_: Exception) {}
    isSpeaking.set(false)
    isListening.set(false)
    isWakeWordActive.set(false)
    isBargeInActive.set(false)
    stopAudioTrackInternal()
    releaseCachedModels()
    super.invalidate()
  }
}
