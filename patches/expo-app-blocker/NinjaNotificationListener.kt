package expo.modules.appblocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import androidx.core.app.NotificationCompat

class NinjaNotificationListener : NotificationListenerService() {
  companion object {
    private const val TAG = "NinjaNotification"
    private const val SUMMARY_CHANNEL_ID = "neuroninja_suppressed_summary"
    private const val SUMMARY_NOTIFICATION_ID = 8801

    @Volatile
    var isConnected: Boolean = false
      private set

    @Volatile
    var instance: NinjaNotificationListener? = null
      private set

    fun cancelAllHeldNotifications(context: Context) {
      SuppressedNotificationStore.clearAll(context)
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      manager?.cancel(SUMMARY_NOTIFICATION_ID)
      AppBlockerService.instance?.updateForegroundNotification()
    }

    fun removeHeldNotification(context: Context, id: String) {
      SuppressedNotificationStore.removeNotification(context, id)
      instance?.updateConsolidatedSummaryNotification()
      AppBlockerService.instance?.updateForegroundNotification()
    }
  }

  override fun onListenerConnected() {
    super.onListenerConnected()
    isConnected = true
    instance = this
    Log.d(TAG, "NinjaNotificationListener connected")
    // Retroactively suppress any active notifications matching firewall rules
    suppressExistingNotifications()
  }

  private fun suppressExistingNotifications() {
    try {
      val active = activeNotifications ?: return
      for (sbn in active) {
        onNotificationPosted(sbn)
      }
    } catch (e: Exception) {
      Log.w(TAG, "Error checking existing notifications: ${e.message}")
    }
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    isConnected = false
    instance = null
    Log.d(TAG, "NinjaNotificationListener disconnected")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      try {
        requestRebind(android.content.ComponentName(this, NinjaNotificationListener::class.java))
        Log.d(TAG, "Requested rebind for NinjaNotificationListener")
      } catch (e: Exception) {
        Log.w(TAG, "Failed to request rebind: ${e.message}")
      }
    }
  }

  override fun onDestroy() {
    super.onDestroy()
    isConnected = false
    instance = null
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val pkg = sbn.packageName ?: return

    // Never intercept or suppress our own notifications
    if (pkg == packageName) return

    // Skip ongoing non-cancelable notifications (e.g. active calls, media playback, USB debugging)
    if (sbn.isOngoing) return

    // Record genuine notification count for Digital Wellbeing analytics (deduplicated by sbn.key)
    AppBlockerPrefs.recordNotificationPosted(this, pkg, sbn.key)

    // Critical system packages and user VIP packages are never suppressed
    val vipPackages = AppBlockerPrefs.getVipPackages(this)
    if (pkg in vipPackages || isSystemCrucialPackage(pkg)) {
      Log.d(TAG, "Bypassing VIP / Crucial notification from: $pkg")
      return
    }

    // Check if notification filtering is enabled and if app is in blocked list or suppress-all mode
    val blockedPackages = AppBlockerPrefs.getBlockedPackages(this)
    val isFilterEnabled = AppBlockerPrefs.isNotificationFilterEnabled(this)
    val suppressAllNonVip = AppBlockerPrefs.isSuppressAllNonVip(this)

    val shouldSuppress = isFilterEnabled && (suppressAllNonVip || pkg in blockedPackages)

    if (shouldSuppress) {
      // 1. Instantly cancel/suppress notification from system tray (0ms sound & banner suppression)
      try {
        cancelNotification(sbn.key)
        Log.d(TAG, "Successfully suppressed notification from: $pkg (key: ${sbn.key})")
      } catch (e: Exception) {
        try {
          cancelNotification(sbn.packageName, sbn.tag, sbn.id)
        } catch (e2: Exception) {
          Log.e(TAG, "Error cancelling notification for $pkg: ${e.message}")
        }
      }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        try {
          snoozeNotification(sbn.key, 24L * 60 * 60 * 1000L)
        } catch (e: Exception) {
          // ignore snooze fallback
        }
      }

      // 2. Extract title, body, subtext
      val extras = sbn.notification?.extras
      val title = extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
      val text = extras?.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim()
        ?: extras?.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
      val subText = extras?.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim() ?: ""

      // If both title and text are blank, ignore
      if (title.isBlank() && text.isBlank()) return

      val appLabel = try {
        val pm = packageManager
        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
      } catch (e: Exception) {
        pkg
      }

      val notifId = "${pkg}_${sbn.id}_${sbn.postTime}"

      // 3. Persist into SuppressedNotificationStore
      SuppressedNotificationStore.addNotification(
        context = this,
        id = notifId,
        packageName = pkg,
        appName = appLabel,
        title = if (title.isNotBlank()) title else appLabel,
        body = text,
        subText = subText,
        postTime = sbn.postTime
      )

      // 4. Update the single quiet summary notification
      updateConsolidatedSummaryNotification()
    }
  }

  private fun isSystemCrucialPackage(pkg: String): Boolean {
    val lower = pkg.lowercase()
    return lower.contains("telecom") ||
      lower.contains("dialer") ||
      lower.contains("incallui") ||
      lower.contains("emergency") ||
      lower.contains("alarm") ||
      lower.contains("deskclock") ||
      lower == "android" ||
      lower == "com.android.systemui" ||
      lower == "com.android.server.telecom" ||
      lower == "com.android.phone" ||
      lower == "com.google.android.dialer" ||
      lower == "com.google.android.deskclock" ||
      lower == "com.motorola.mobiledialer" ||
      lower == "com.samsung.android.dialer"
  }

  fun updateConsolidatedSummaryNotification() {
    val items = SuppressedNotificationStore.getNotifications(this)
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

    // If AppBlockerService is running, update its foreground notification directly to avoid duplicate notifications
    val blockerService = AppBlockerService.instance
    if (blockerService != null) {
      manager?.cancel(SUMMARY_NOTIFICATION_ID)
      blockerService.updateForegroundNotification()
      return
    }

    if (items.isEmpty()) {
      manager?.cancel(SUMMARY_NOTIFICATION_ID)
      return
    }

    createSummaryChannelIfNeeded()

    val count = items.size
    val distinctApps = items.map { it.appName }.distinct().size

    val title = "NeuroNinja Focus Guard"
    val text = if (distinctApps <= 1) {
      val singleApp = items.firstOrNull()?.appName ?: "App"
      "$count notifications held from $singleApp • Tap to review"
    } else {
      "$count notifications held across $distinctApps apps • Tap to review"
    }

    val deepLinkIntent = Intent(
      Intent.ACTION_VIEW,
      Uri.parse("neuroninja://notifications")
    ).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }

    val pendingIntent = PendingIntent.getActivity(
      this,
      SUMMARY_NOTIFICATION_ID,
      deepLinkIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val smallIcon = NotificationBrandHelper.getSmallIconRes(this)
    val largeIcon = NotificationBrandHelper.getLargeLogoBitmap(this)

    val notificationBuilder = NotificationCompat.Builder(this, SUMMARY_CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(text)
      .setSmallIcon(smallIcon)
      .setColor(Color.parseColor("#00E699"))
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setOngoing(false)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)

    if (largeIcon != null) {
      notificationBuilder.setLargeIcon(largeIcon)
    }

    manager?.notify(SUMMARY_NOTIFICATION_ID, notificationBuilder.build())
  }

  private fun createSummaryChannelIfNeeded() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val channel = NotificationChannel(
        SUMMARY_CHANNEL_ID,
        "Held Notifications Digest",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Consolidated summary of held notifications from blocked apps"
        setShowBadge(true)
      }
      manager.createNotificationChannel(channel)
    }
  }
}
