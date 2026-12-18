package expo.modules.appblocker

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * Quick Settings Tile ("NeuroNinja Guard") allowing 1-tap pause for GPay/UPI
 * or 1-tap jump to Accessibility Settings to resume Reels & Shorts Guard.
 */
class NinjaQuickTileService : TileService() {

  override fun onStartListening() {
    super.onStartListening()
    refreshTileState()
  }

  override fun onClick() {
    super.onClick()
    val runAction = Runnable {
      val isActive = NinjaAccessibilityService.isRunning
      if (isActive) {
        val strictProtected = AppBlockerPrefs.isStudyLockActive(this) ||
          AppBlockerPrefs.isCurrentTimeInCurfew(this) ||
          AppBlockerPrefs.getParentalPinHash(this) != "0000"
        if (strictProtected) {
          val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          if (launch != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
              val pending = PendingIntent.getActivity(
                this, 9011, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
              )
              startActivityAndCollapse(pending)
            } else {
              @Suppress("DEPRECATION")
              startActivityAndCollapse(launch)
            }
          }
          return@Runnable
        }
        PaymentAppSecurityController.pauseAccessibilityForPayment(this)
        refreshTileState(forceInactive = true)
      } else {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
          val pending = PendingIntent.getActivity(
            this,
            9010,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
          )
          startActivityAndCollapse(pending)
        } else {
          @Suppress("DEPRECATION")
          startActivityAndCollapse(intent)
        }
      }
    }
    if (isLocked) {
      unlockAndRun(runAction)
    } else {
      runAction.run()
    }
  }

  private fun refreshTileState(forceInactive: Boolean = false) {
    val tile = qsTile ?: return
    val isActive = !forceInactive && NinjaAccessibilityService.isRunning
    tile.state = if (isActive) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
    tile.label = if (isActive) "Guard ON" else "Guard Paused"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      tile.subtitle = if (isActive) "Tap to pause for GPay" else "Tap to resume"
    }
    tile.updateTile()
  }
}
