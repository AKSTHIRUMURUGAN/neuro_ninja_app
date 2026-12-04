package expo.modules.appblocker

import android.content.Context
import android.os.SystemClock
import android.util.Log

class SwipeFilterEngine(
  private val context: Context,
  private val onReelCommitted: (packageName: String, totalToday: Int, sessionCount: Int) -> Unit
) {
  companion object {
    private const val TAG = "SwipeFilterEngine"
    // Fling debounce: ignore repeated scroll packets within 700ms of a swipe gesture
    private const val FLING_DEBOUNCE_MS = 700L
    // Brainrot-grade view threshold: require at least 1500ms dwell time on a video to count as watched
    private const val MIN_DWELL_THRESHOLD_MS = 1500L
  }

  private var lastSwipeTimeMs = 0L
  private var videoDwellStartTimeMs = 0L
  private var sessionReelsCount = 0
  private var currentTrackedPackage: String? = null

  fun resetSession(packageName: String) {
    currentTrackedPackage = packageName
    sessionReelsCount = 0
    lastSwipeTimeMs = SystemClock.elapsedRealtime()
    videoDwellStartTimeMs = SystemClock.elapsedRealtime()
  }

  /**
   * Process an incoming vertical scroll event on a confirmed short-video surface.
   * Returns true if a genuine reel was committed, false if debounced or under threshold.
   */
  fun onScrollEvent(packageName: String): Boolean {
    val now = SystemClock.elapsedRealtime()

    // 1. Fling Burst Suppression: Ignore multiple scroll packets fired by a single swipe fling
    if (now - lastSwipeTimeMs < FLING_DEBOUNCE_MS) {
      return false
    }

    // 2. Calculate dwell time spent on the preceding reel
    val dwellTime = now - videoDwellStartTimeMs

    // 3. Brainrot Threshold: Fast flick skips (< 1.5s) are treated as accidental flings or search skips
    if (dwellTime >= MIN_DWELL_THRESHOLD_MS) {
      lastSwipeTimeMs = now
      videoDwellStartTimeMs = now
      sessionReelsCount++

      // Increment persistent counter in SharedPreferences
      val totalToday = AppBlockerPrefs.incrementTodayReelsCount(context)

      Log.d(
        TAG,
        "Authentic Reel Counted! Session: $sessionReelsCount, Today: $totalToday, Dwell: ${dwellTime}ms"
      )

      onReelCommitted(packageName, totalToday, sessionReelsCount)
      return true
    } else {
      // User rapidly swiped through without watching; update last swipe time to debounce next fling
      lastSwipeTimeMs = now
      videoDwellStartTimeMs = now
      Log.d(TAG, "Swipe skipped (dwell ${dwellTime}ms < threshold ${MIN_DWELL_THRESHOLD_MS}ms)")
      return false
    }
  }

  fun getSessionCount(): Int = sessionReelsCount
}
