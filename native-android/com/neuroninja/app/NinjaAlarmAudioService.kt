package com.neuroninja.app

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.util.Log

object NinjaAlarmAudioService {
  private const val TAG = "NinjaAlarmAudio"
  private var mediaPlayer: MediaPlayer? = null
  private var focusRequest: AudioFocusRequest? = null

  fun start(context: Context, soundId: String?) {
    stop(context)
    try {
      val appCtx = context.applicationContext
      val audioManager = appCtx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()

      if (audioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
          .setAudioAttributes(attrs)
          .setAcceptsDelayedFocusGain(false)
          .build()
        audioManager.requestAudioFocus(req)
        focusRequest = req
      }

      val resName = when (soundId) {
        "digital_pulse", "gentle_rise", "sensei_call", "zen_bell" -> soundId
        else -> "zen_bell"
      }
      val resId = appCtx.resources.getIdentifier(resName, "raw", appCtx.packageName)
      if (resId == 0) {
        Log.w(TAG, "Raw alarm audio resource not found for $resName")
        return
      }

      val player = MediaPlayer()
      player.setAudioAttributes(attrs)
      player.setDataSource(appCtx, Uri.parse("android.resource://${appCtx.packageName}/$resId"))
      player.isLooping = true
      player.prepare()
      player.start()
      mediaPlayer = player
    } catch (e: Exception) {
      Log.e(TAG, "Failed to start native alarm audio: ${e.message}")
    }
  }

  fun stop(context: Context) {
    try {
      mediaPlayer?.let { mp ->
        if (mp.isPlaying) mp.stop()
        mp.release()
      }
      mediaPlayer = null

      val audioManager = context.applicationContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      if (audioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        focusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
      }
      focusRequest = null
    } catch (e: Exception) {
      Log.w(TAG, "Error stopping alarm audio: ${e.message}")
    }
  }
}

