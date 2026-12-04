package com.neuroninja.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class NinjaVoiceModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var speechRecognizer: SpeechRecognizer? = null
  private val mainHandler = Handler(Looper.getMainLooper())
  private var activePromise: Promise? = null

  override fun getName(): String = "NinjaVoiceModule"

  @ReactMethod
  fun isAvailable(promise: Promise) {
    mainHandler.post {
      try {
        val available = SpeechRecognizer.isRecognitionAvailable(reactContext)
        promise.resolve(available)
      } catch (e: Exception) {
        promise.resolve(false)
      }
    }
  }

  @ReactMethod
  fun startListening(locale: String?, promise: Promise) {
    val hasPerm = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED

    if (!hasPerm) {
      promise.reject("E_AUDIO_PERMISSION", "Microphone permission not granted")
      return
    }

    mainHandler.post {
      try {
        if (!SpeechRecognizer.isRecognitionAvailable(reactContext)) {
          promise.reject("E_NOT_AVAILABLE", "Speech recognition is not available on this device")
          return@post
        }

        cleanupRecognizer()
        activePromise = promise

        val recognizer = SpeechRecognizer.createSpeechRecognizer(reactContext)
        speechRecognizer = recognizer

        recognizer.setRecognitionListener(object : RecognitionListener {
          override fun onReadyForSpeech(params: Bundle?) {
            emitEvent("NinjaVoiceReady", null)
          }

          override fun onBeginningOfSpeech() {}

          override fun onRmsChanged(rmsdB: Float) {}

          override fun onBufferReceived(buffer: ByteArray?) {}

          override fun onEndOfSpeech() {
            emitEvent("NinjaVoiceEnd", null)
          }

          override fun onError(error: Int) {
            val message = mapSpeechError(error)
            emitEvent("NinjaVoiceError", message)
            activePromise?.reject("E_SPEECH_$error", message)
            activePromise = null
            cleanupRecognizer()
          }

          override fun onResults(results: Bundle?) {
            val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val best = matches?.firstOrNull()?.trim().orEmpty()
            emitEvent("NinjaVoiceResult", best)
            activePromise?.resolve(best)
            activePromise = null
            cleanupRecognizer()
          }

          override fun onPartialResults(partialResults: Bundle?) {
            val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val partial = matches?.firstOrNull()?.trim().orEmpty()
            if (partial.isNotEmpty()) {
              emitEvent("NinjaVoicePartial", partial)
            }
          }

          override fun onEvent(eventType: Int, params: Bundle?) {}
        })

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(
            RecognizerIntent.EXTRA_LANGUAGE_MODEL,
            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
          )
          putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
          putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
          if (!locale.isNullOrBlank()) {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
          }
        }

        recognizer.startListening(intent)
      } catch (e: Exception) {
        activePromise?.reject("E_VOICE_START", e.message ?: "Failed to start voice recognition", e)
        activePromise = null
        cleanupRecognizer()
      }
    }
  }

  @ReactMethod
  fun stopListening(promise: Promise) {
    mainHandler.post {
      try {
        speechRecognizer?.stopListening()
        promise.resolve(true)
      } catch (e: Exception) {
        promise.resolve(false)
      }
    }
  }

  @ReactMethod
  fun cancelListening(promise: Promise) {
    mainHandler.post {
      try {
        activePromise?.reject("E_CANCELLED", "Voice recognition cancelled")
        activePromise = null
        cleanupRecognizer()
        promise.resolve(true)
      } catch (e: Exception) {
        promise.resolve(false)
      }
    }
  }

  private fun cleanupRecognizer() {
    try {
      speechRecognizer?.destroy()
    } catch (_: Exception) {
    } finally {
      speechRecognizer = null
    }
  }

  private fun emitEvent(eventName: String, payload: String?) {
    if (!reactContext.hasActiveReactInstance()) return
    val map = Arguments.createMap().apply {
      if (payload != null) {
        putString("value", payload)
      }
    }
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(eventName, map)
  }

  private fun mapSpeechError(errorCode: Int): String = when (errorCode) {
    SpeechRecognizer.ERROR_AUDIO -> "Audio recording error"
    SpeechRecognizer.ERROR_CLIENT -> "Client side error"
    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission required"
    SpeechRecognizer.ERROR_NETWORK -> "Network error"
    SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network timeout"
    SpeechRecognizer.ERROR_NO_MATCH -> "No speech recognized. Try again."
    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Speech recognizer busy"
    SpeechRecognizer.ERROR_SERVER -> "Server error"
    SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech input detected"
    else -> "Speech recognition error ($errorCode)"
  }
}
