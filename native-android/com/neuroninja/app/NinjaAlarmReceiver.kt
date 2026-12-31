package com.neuroninja.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat

class NinjaAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val alarmId = intent.getStringExtra("alarmId") ?: "alarm_default"
    val label = intent.getStringExtra("label") ?: "Ninja Wakeup Mission"
    val mission = intent.getStringExtra("mission") ?: "math"
    val soundId = intent.getStringExtra("soundId") ?: "zen_bell"

    Log.d(TAG, "Alarm received: $alarmId ($label) mission=$mission")

    val powerManager = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val wakeLock = powerManager?.newWakeLock(
      PowerManager.PARTIAL_WAKE_LOCK,
      "NeuroNinja:AlarmWakeLock"
    )
    wakeLock?.acquire(15_000L)

    try {
      NinjaAlarmAudioService.start(context, soundId)

      val ringUri = Uri.parse(
        "neuroninja://alarms/ring?alarmId=${Uri.encode(alarmId)}&mission=${Uri.encode(mission)}&label=${Uri.encode(label)}&soundId=${Uri.encode(soundId)}"
      )

      val launchIntent = Intent(Intent.ACTION_VIEW, ringUri, context, MainActivity::class.java).apply {
        addFlags(
          Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_CLEAR_TOP or
          Intent.FLAG_ACTIVITY_SINGLE_TOP
        )
      }

      val fullScreenPendingIntent = PendingIntent.getActivity(
        context,
        alarmId.hashCode(),
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      val notifManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          "NeuroNinja Mission Alarms",
          NotificationManager.IMPORTANCE_HIGH
        ).apply {
          description = "Urgent wake-up alarms with mission challenges"
          setSound(null, null) // Audio handled by NinjaAlarmAudioService on STREAM_ALARM
          enableVibration(true)
          lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
          setBypassDnd(true)
        }
        notifManager.createNotificationChannel(channel)
      }

      val canPostNotif =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) ==
            android.content.pm.PackageManager.PERMISSION_GRANTED
        } else {
          true
        }

      if (!canPostNotif || !notifManager.areNotificationsEnabled()) {
        Log.w(TAG, "POST_NOTIFICATIONS denied or disabled for app — alarm notification will be suppressed by Android!")
      }

      val largeIcon = android.graphics.BitmapFactory.decodeResource(context.resources, R.drawable.ic_notification_logo_color)
      val notification = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_notification_ninja)
        .setColor(0xFF00E699.toInt())
        .setLargeIcon(largeIcon)
        .setContentTitle(label)
        .setContentText("Tap to complete your $mission wake-up mission")
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setAutoCancel(true)
        .setOngoing(true)
        .setFullScreenIntent(fullScreenPendingIntent, true)
        .setContentIntent(fullScreenPendingIntent)
        .build()

      if (canPostNotif) {
        notifManager.notify(alarmId.hashCode(), notification)
      }

      try {
        context.startActivity(launchIntent)
      } catch (e: Exception) {
        Log.w(TAG, "Direct startActivity blocked; fullScreenIntent posted: ${e.message}")
      }
    } finally {
      if (wakeLock?.isHeld == true) {
        wakeLock.release()
      }
    }
  }

  companion object {
    private const val TAG = "NinjaAlarmReceiver"
    private const val CHANNEL_ID = "neuroninja_alarms"
  }
}

