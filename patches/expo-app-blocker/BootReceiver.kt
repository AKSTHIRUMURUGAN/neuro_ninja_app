package expo.modules.appblocker

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.util.Log

class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
      val appCtx = context.applicationContext
      // Clear monotonic elapsedRealtime() unlock/grace deadlines from prior boot
      AppBlockerPrefs.clearPackageUnlocks(appCtx)
      if (AppBlockerPrefs.shouldRunForegroundService(appCtx)) {
        Log.d(TAG, "BootReceiver: BOOT_COMPLETED received, shield active -> starting service")
        AppBlockerService.start(appCtx)
      } else {
        Log.d(TAG, "BootReceiver: BOOT_COMPLETED received, lock disabled -> skipping foreground service")
      }

      // Re-cycle NotificationListenerService component to force Android to rebind after boot
      try {
        val component = ComponentName(appCtx, NinjaNotificationListener::class.java)
        val pm = appCtx.packageManager
        pm.setComponentEnabledSetting(
          component,
          PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
          PackageManager.DONT_KILL_APP
        )
        pm.setComponentEnabledSetting(
          component,
          PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
          PackageManager.DONT_KILL_APP
        )
        Log.d(TAG, "Successfully triggered NotificationListener re-bind after boot")
      } catch (e: Exception) {
        Log.w(TAG, "Failed to re-bind NotificationListener on boot: ${e.message}")
      }
    }
  }

  companion object {
    private const val TAG = "ExpoAppBlocker"
  }
}
