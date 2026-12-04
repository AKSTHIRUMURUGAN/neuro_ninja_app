package com.neuroninja.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

/**
 * Foreground Service (FOREGROUND_SERVICE_MICROPHONE) for background wake-word
 * responsiveness when enabled by the user. Holds a lightweight PARTIAL_WAKE_LOCK
 * so openWakeWord keeps listening even when the screen turns off.
 */
class NinjaWakeWordService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null
  companion object {
    const val CHANNEL_ID = "neuroninja_wakeword"
    const val NOTIFICATION_ID = 4092
    const val ACTION_STOP = "com.neuroninja.app.STOP_WAKEWORD_SERVICE"

    fun start(context: Context) {
      val intent = Intent(context, NinjaWakeWordService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, NinjaWakeWordService::class.java))
    }
  }

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    try {
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NeuroNinja::WakeWordLock").apply {
        setReferenceCounted(false)
        acquire()
      }
    } catch (_: Exception) {}
  }

  override fun onDestroy() {
    try {
      if (wakeLock?.isHeld == true) wakeLock?.release()
    } catch (_: Exception) {}
    wakeLock = null
    super.onDestroy()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopSelf()
      return START_NOT_STICKY
    }
    return START_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (nm.getNotificationChannel(CHANNEL_ID) == null) {
        val ch = NotificationChannel(
          CHANNEL_ID,
          "NeuroNinja Wake-Word Listener",
          NotificationManager.IMPORTANCE_LOW
        ).apply {
          description = "Keeps local offline wake-word active in the background."
          setShowBadge(false)
        }
        nm.createNotificationChannel(ch)
      }
    }
  }

  private fun buildNotification(): Notification {
    val openIntent = Intent(this, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val openPending = PendingIntent.getActivity(
      this,
      0,
      openIntent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    val stopIntent = Intent(this, NinjaWakeWordService::class.java).apply {
      action = ACTION_STOP
    }
    val stopPending = PendingIntent.getService(
      this,
      1,
      stopIntent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    val largeIcon = android.graphics.BitmapFactory.decodeResource(resources, R.drawable.ic_notification_logo_color)
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("NeuroNinja Wake-Word Active")
      .setContentText("Listening locally (100% offline)")
      .setSmallIcon(R.drawable.ic_notification_ninja)
      .setColor(0xFF00E699.toInt())
      .setLargeIcon(largeIcon)
      .setContentIntent(openPending)
      .addAction(0, "Stop", stopPending)
      .setOngoing(true)
      .build()
  }
}
