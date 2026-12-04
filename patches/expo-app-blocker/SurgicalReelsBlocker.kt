package expo.modules.appblocker

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.widget.Toast

class SurgicalReelsBlocker(private val service: AccessibilityService) {
  companion object {
    private const val TAG = "SurgicalReelsBlocker"
    private const val BACK_DEBOUNCE_MS = 1800L
  }

  private var lastBlockTimeMs = 0L
  private val mainHandler = Handler(Looper.getMainLooper())

  fun interceptShortVideo(packageName: String): Boolean {
    val now = SystemClock.elapsedRealtime()
    if (now - lastBlockTimeMs < BACK_DEBOUNCE_MS) {
      return false
    }
    lastBlockTimeMs = now

    Log.d(TAG, "Surgically blocking short video in $packageName via GLOBAL_ACTION_BACK")

    // 1. Perform Global Back to exit Reels/Shorts container immediately
    service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)

    // 2. Intimate user with non-intrusive toast
    mainHandler.post {
      try {
        Toast.makeText(
          service,
          "🥷 NeuroNinja: Reels & Shorts blocked! Regular app features remain accessible.",
          Toast.LENGTH_SHORT
        ).show()
      } catch (e: Exception) {
        Log.w(TAG, "Toast skipped", e)
      }
    }

    return true
  }
}
