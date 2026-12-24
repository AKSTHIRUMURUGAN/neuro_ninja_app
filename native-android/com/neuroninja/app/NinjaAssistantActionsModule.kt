package com.neuroninja.app

import android.app.NotificationManager
import android.app.SearchManager
import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Environment
import android.os.StatFs
import android.os.SystemClock
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.MediaStore
import android.provider.Settings
import android.view.KeyEvent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class NinjaAssistantActionsModule(
  private val reactCtx: ReactApplicationContext
) : ReactContextBaseJavaModule(reactCtx) {

  override fun getName(): String = "NinjaAssistantActionsModule"

  @ReactMethod
  fun playMediaSearch(query: String, provider: String, promise: Promise) {
    try {
      val pkg = when (provider) {
        "spotify" -> "com.spotify.music"
        "youtube_music" -> "com.google.android.apps.youtube.music"
        "youtube" -> "com.google.android.youtube"
        else -> null
      }
      val intent = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).apply {
        putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
        putExtra(SearchManager.QUERY, query)
        if (pkg != null) setPackage(pkg)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun controlMedia(action: String, promise: Promise) {
    try {
      val audio = reactCtx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      val keyCode = when (action) {
        "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
        "resume" -> KeyEvent.KEYCODE_MEDIA_PLAY
        "stop" -> KeyEvent.KEYCODE_MEDIA_STOP
        "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
        "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
        else -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
      }
      val now = SystemClock.uptimeMillis()
      audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
      audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun setVolumePercent(pct: Int, promise: Promise) {
    try {
      val audio = reactCtx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
      val target = ((pct.coerceIn(0, 100) / 100.0) * max).toInt()
      audio.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun adjustVolume(direction: String, promise: Promise) {
    try {
      val audio = reactCtx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      val flag = when (direction) {
        "up" -> AudioManager.ADJUST_RAISE
        "down" -> AudioManager.ADJUST_LOWER
        "mute" -> AudioManager.ADJUST_MUTE
        else -> AudioManager.ADJUST_SAME
      }
      audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, flag, AudioManager.FLAG_SHOW_UI)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun setFlashlight(on: Boolean, promise: Promise) {
    try {
      val cm = reactCtx.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      val id = cm.cameraIdList.firstOrNull()
      if (id == null) {
        promise.resolve(false)
        return
      }
      cm.setTorchMode(id, on)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun setTimer(seconds: Int, label: String, promise: Promise) {
    try {
      val intent = Intent(AlarmClock.ACTION_SET_TIMER).apply {
        putExtra(AlarmClock.EXTRA_LENGTH, seconds.coerceAtLeast(1))
        putExtra(AlarmClock.EXTRA_MESSAGE, label)
        putExtra(AlarmClock.EXTRA_SKIP_UI, true)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun getBatteryPercent(promise: Promise) {
    try {
      val bm = reactCtx.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
      val pct = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
      promise.resolve(pct)
    } catch (_: Exception) {
      promise.resolve(-1)
    }
  }

  @ReactMethod
  fun openSystemSetting(target: String, promise: Promise) {
    try {
      val action = when (target) {
        "bluetooth" -> Settings.ACTION_BLUETOOTH_SETTINGS
        "display" -> Settings.ACTION_DISPLAY_SETTINGS
        "sound" -> Settings.ACTION_SOUND_SETTINGS
        "battery" -> Intent.ACTION_POWER_USAGE_SUMMARY
        "airplane" -> Settings.ACTION_AIRPLANE_MODE_SETTINGS
        "location" -> Settings.ACTION_LOCATION_SOURCE_SETTINGS
        "hotspot" -> Settings.ACTION_WIRELESS_SETTINGS
        "data" -> Settings.ACTION_DATA_ROAMING_SETTINGS
        "battery_saver" -> Settings.ACTION_BATTERY_SAVER_SETTINGS
        "accessibility" -> Settings.ACTION_ACCESSIBILITY_SETTINGS
        "apps" -> Settings.ACTION_APPLICATION_SETTINGS
        "date" -> Settings.ACTION_DATE_SETTINGS
        else -> Settings.ACTION_WIFI_SETTINGS
      }
      val intent = Intent(action).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openCamera(front: Boolean, captureMode: String, promise: Promise) {
    try {
      val primaryAction = when (captureMode) {
        "video" -> MediaStore.INTENT_ACTION_VIDEO_CAMERA
        "photo" -> MediaStore.ACTION_IMAGE_CAPTURE
        else -> MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA
      }
      val actions = listOf(primaryAction, MediaStore.ACTION_IMAGE_CAPTURE)
      for (action in actions) {
        try {
          val intent = Intent(action).apply {
            if (front) {
              putExtra("android.intent.extras.CAMERA_FACING", 1)
              putExtra("android.intent.extras.LENS_FACING_FRONT", 1)
              putExtra("android.intent.extra.USE_FRONT_CAMERA", true)
            }
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          if (intent.resolveActivity(reactCtx.packageManager) != null) {
            reactCtx.startActivity(intent)
            promise.resolve(true)
            return
          }
        } catch (_: Exception) {
          // Try next fallback action
        }
      }
      promise.resolve(false)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun setRingerMode(mode: String, promise: Promise) {
    try {
      val nm = reactCtx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (!nm.isNotificationPolicyAccessGranted && mode == "silent") {
        val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactCtx.startActivity(intent)
        promise.resolve(false)
        return
      }
      val audio = reactCtx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      audio.ringerMode = when (mode) {
        "silent" -> AudioManager.RINGER_MODE_SILENT
        "vibrate" -> AudioManager.RINGER_MODE_VIBRATE
        else -> AudioManager.RINGER_MODE_NORMAL
      }
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun setDnd(on: Boolean, promise: Promise) {
    try {
      val nm = reactCtx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (!nm.isNotificationPolicyAccessGranted) {
        val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactCtx.startActivity(intent)
        promise.resolve(false)
        return
      }
      nm.setInterruptionFilter(
        if (on) NotificationManager.INTERRUPTION_FILTER_PRIORITY
        else NotificationManager.INTERRUPTION_FILTER_ALL
      )
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun setBrightness(pct: Int, mode: String, promise: Promise) {
    try {
      if (!Settings.System.canWrite(reactCtx)) {
        val intent = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS).apply {
          data = Uri.parse("package:${reactCtx.packageName}")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactCtx.startActivity(intent)
        promise.resolve(false)
        return
      }
      val resolver = reactCtx.contentResolver
      if (mode == "auto") {
        Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC)
      } else {
        Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
        val current = Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS, 128)
        val nextVal = when {
          pct in 0..100 -> ((pct / 100.0) * 255).toInt().coerceIn(10, 255)
          mode == "up" -> (current + 45).coerceIn(10, 255)
          mode == "down" -> (current - 45).coerceIn(10, 255)
          else -> current
        }
        Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS, nextVal)
      }
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun getStorageInfo(promise: Promise) {
    try {
      val stat = StatFs(Environment.getDataDirectory().path)
      val gb = 1024.0 * 1024.0 * 1024.0
      val map = Arguments.createMap().apply {
        putDouble("freeGb", stat.availableBytes / gb)
        putDouble("totalGb", stat.totalBytes / gb)
      }
      promise.resolve(map)
    } catch (_: Exception) {
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun openGallery(promise: Promise) {
    try {
      val intent = Intent(Intent.ACTION_VIEW, MediaStore.Images.Media.EXTERNAL_CONTENT_URI).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun addCalendarEvent(title: String, promise: Promise) {
    try {
      val intent = Intent(Intent.ACTION_INSERT).apply {
        data = CalendarContract.Events.CONTENT_URI
        putExtra(CalendarContract.Events.TITLE, title)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun composeEmail(to: String, subject: String, body: String, promise: Promise) {
    try {
      val intent = Intent(Intent.ACTION_SENDTO).apply {
        data = Uri.parse("mailto:")
        putExtra(Intent.EXTRA_EMAIL, arrayOf(to))
        putExtra(Intent.EXTRA_SUBJECT, subject)
        putExtra(Intent.EXTRA_TEXT, body)
        setPackage("com.google.android.gm")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      try {
        val fallback = Intent(Intent.ACTION_SENDTO).apply {
          data = Uri.parse("mailto:")
          putExtra(Intent.EXTRA_EMAIL, arrayOf(to))
          putExtra(Intent.EXTRA_SUBJECT, subject)
          putExtra(Intent.EXTRA_TEXT, body)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactCtx.startActivity(fallback)
        promise.resolve(true)
      } catch (_: Exception) {
        promise.resolve(false)
      }
    }
  }
}
