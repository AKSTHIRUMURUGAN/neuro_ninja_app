package expo.modules.appblocker

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.util.Log
import android.view.accessibility.AccessibilityEvent

class NinjaAccessibilityService : AccessibilityService() {
  companion object {
    private const val TAG = "NinjaAccessibility"
    @Volatile
    var isRunning: Boolean = false
      private set

    @Volatile
    var activeInstance: NinjaAccessibilityService? = null
      private set
  }

  private var reelTrackerEngine: ReelTrackerEngine? = null
  private var reelDetectionWorker: ReelDetectionWorker? = null
  private var surgicalReelsBlocker: SurgicalReelsBlocker? = null

  override fun onServiceConnected() {
    super.onServiceConnected()
    isRunning = true
    activeInstance = this
    Log.d(TAG, "NinjaAccessibilityService connected with Zero-Jank ReelDetectionWorker")

    try {
      val dm = resources.displayMetrics
      ShortVideoDetector.updateDisplayMetrics(dm.widthPixels, dm.heightPixels)
    } catch (e: Exception) {
      Log.w(TAG, "Could not fetch display metrics", e)
    }

    reelTrackerEngine = ReelTrackerEngine(this) { pkg, totalToday, sessionCount ->
      FloatingHudManager.recordReelWatched(pkg, totalToday, sessionCount)
    }

    reelDetectionWorker = ReelDetectionWorker(
      serviceProvider = { activeInstance },
      onReelCandidateDetected = { pkg, signature ->
        reelTrackerEngine?.onReelCandidate(pkg, signature)
      },
      onSafeSurfaceDetected = { pkg ->
        reelTrackerEngine?.cancelPendingDwell()
      },
      onModalStateChanged = { pkg, isOpen ->
        if (isOpen) {
          reelTrackerEngine?.onModalOpened(pkg)
        } else {
          reelTrackerEngine?.onModalClosed(pkg)
        }
      }
    )

    surgicalReelsBlocker = SurgicalReelsBlocker(this)
    FloatingHudManager.getOrCreate(this)

    refreshServiceScope(this)
  }

  fun refreshServiceScope(context: android.content.Context = this) {
    try {
      val info = serviceInfo ?: AccessibilityServiceInfo()
      val isShieldOn = AppBlockerPrefs.isShieldEnabled(context)
      val isReelsGuardOn = AppBlockerPrefs.isSurgicalReelsBlockEnabled(context) ||
        AppBlockerPrefs.isFloatingHudEnabled(context)
      val blocked = AppBlockerPrefs.getBlockedPackages(context)

      if (!isShieldOn && !isReelsGuardOn) {
        // Idle minimal footprint: only listen to banking packages (for instant GPay auto-pause) + our app.
        val idlePkgs = mutableSetOf(context.packageName)
        idlePkgs.addAll(AppBlockerPrefs.BANKING_PACKAGES)
        info.eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
        info.feedbackType = AccessibilityServiceInfo.FEEDBACK_GENERIC
        info.notificationTimeout = 100
        info.flags = 0
        info.packageNames = idlePkgs.toTypedArray()
        serviceInfo = info
        Log.d(TAG, "refreshServiceScope: idle (only ${context.packageName} + banking auto-pause)")
        return
      }

      info.eventTypes = AccessibilityEvent.TYPE_VIEW_SCROLLED or
        AccessibilityEvent.TYPE_VIEW_SELECTED or
        AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or
        AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
      info.feedbackType = AccessibilityServiceInfo.FEEDBACK_GENERIC
      info.notificationTimeout = 100
      info.flags = AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS or
        AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS
      info.packageNames = getMonitoredPackages(context)
      serviceInfo = info
      Log.d(TAG, "refreshServiceScope: active packages=${info.packageNames?.joinToString(",")}")
    } catch (e: Exception) {
      Log.w(TAG, "Failed to refresh AccessibilityServiceInfo scope", e)
    }
  }

  fun getMonitoredPackages(context: android.content.Context = this): Array<String> {
    val result = mutableSetOf<String>()
    if (AppBlockerPrefs.isSurgicalReelsBlockEnabled(context) || AppBlockerPrefs.isFloatingHudEnabled(context)) {
      result.add("com.google.android.youtube")
      result.add("com.instagram.android")
    }
    if (AppBlockerPrefs.isShieldEnabled(context)) {
      result.addAll(AppBlockerPrefs.getBlockedPackages(context))
    }
    // Include banking/UPI packages solely so TYPE_WINDOW_STATE_CHANGED triggers immediate disableSelf() on GPay entry.
    result.addAll(AppBlockerPrefs.BANKING_PACKAGES)
    result.add(context.packageName)
    return result.toTypedArray()
  }

  private var lastMonitoredPackage: String? = null
  private var lastRecyclerFromIndex: Int = -1
  private var lastRecyclerToIndex: Int = -1

  private fun resetRecyclerIndices() {
    lastRecyclerFromIndex = -1
    lastRecyclerToIndex = -1
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    val pkg = event.packageName?.toString() ?: return

    // 0. Intercept our own app: ONLY hide floating HUD if user actually opened our full MainActivity screen
    if (pkg == packageName || pkg == "com.neuroninja.app") {
      val isRealActivity = event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
        (event.className?.toString()?.contains("MainActivity") == true || AppForegroundTracker.isMainActivityResumed)
      if (isRealActivity) {
        FloatingHudManager.instance?.hide()
        EyeProtectionOverlayManager.syncForForegroundPackage(this, packageName)
        OverlayManager.instance?.hide()
        if (lastMonitoredPackage != null) {
          reelTrackerEngine?.resetSession(lastMonitoredPackage ?: pkg)
          reelDetectionWorker?.cancelPending()
          lastMonitoredPackage = null
        }
        AppBlockerService.notifyWindowStateChanged(this, packageName)
      }
      return
    }

    // 0b. Banking & Financial Apps 0ms Immediate Bypass & Safety Intercept
    if (PaymentAppSecurityController.isBankingApp(pkg)) {
      FloatingHudManager.instance?.hide()
      EyeProtectionOverlayManager.syncForForegroundPackage(this, pkg)
      OverlayManager.instance?.hide()
      if (lastMonitoredPackage != null) {
        reelTrackerEngine?.resetSession(lastMonitoredPackage ?: pkg)
        reelDetectionWorker?.cancelPending()
        lastMonitoredPackage = null
      }
      PaymentAppSecurityController.onBankingAppForeground(this, pkg)
      return
    }

    // 0c. Transient OS components (System UI, Keyboards, Autofill, Volume panels, Dialogs)
    if (pkg == "android" || pkg.contains("systemui") || pkg.contains("inputmethod") || pkg.contains("autofill")) {
      return
    }

    val isShieldOn = AppBlockerPrefs.isShieldEnabled(this)
    val isReelsGuardOn = AppBlockerPrefs.isSurgicalReelsBlockEnabled(this) ||
      AppBlockerPrefs.isFloatingHudEnabled(this)
    if (!isShieldOn && !isReelsGuardOn) {
      return
    }

    val isBlockedApp = isShieldOn && (pkg in AppBlockerPrefs.getBlockedPackages(this))
    val isReelsApp = isReelsGuardOn &&
      (pkg == "com.google.android.youtube" || pkg == "com.instagram.android")
    val isCandidateApp = isBlockedApp || isReelsApp

    if (!isCandidateApp) {
      if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
        EyeProtectionOverlayManager.syncForForegroundPackage(this, pkg)
        if (lastMonitoredPackage != null) {
          reelTrackerEngine?.resetSession(lastMonitoredPackage ?: pkg)
          FloatingHudManager.instance?.resetSession(lastMonitoredPackage ?: pkg)
          reelDetectionWorker?.cancelPending()
          lastMonitoredPackage = null
        }
        AppBlockerService.notifyWindowStateChanged(this, pkg)
      }
      return
    }

    lastMonitoredPackage = pkg

    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      AppBlockerService.notifyWindowStateChanged(this, pkg)
    }

    if (AppBlockerService.instance == null &&
      AppBlockerPrefs.isFloatingHudEnabled(this) &&
      (pkg == "com.google.android.youtube" || pkg == "com.instagram.android")
    ) {
      android.os.Handler(android.os.Looper.getMainLooper()).post {
        FloatingHudManager.getOrCreate(this).show(pkg)
      }
    }

    // 1. Surgical Reels / Shorts auto-block check
    if (AppBlockerPrefs.isSurgicalReelsBlockEnabled(this)) {
      surgicalReelsBlocker?.interceptShortVideo(pkg)
      return
    }

    // 2. Event Routing
    when (event.eventType) {
      AccessibilityEvent.TYPE_VIEW_SCROLLED -> {
        val source = try { event.source } catch (_: Exception) { null }
        val eventClass = event.className?.toString() ?: ""
        val root = try { rootInActiveWindow } catch (_: Exception) { null }
        val isShortScroll = ShortVideoDetector.isValidShortVideoScroll(pkg, source, eventClass, root)
        Log.d(TAG, "TYPE_VIEW_SCROLLED in $pkg: isShortScroll=$isShortScroll, sourceId=${source?.viewIdResourceName}, class=$eventClass")
        ShortVideoDetector.recycleNode(source)

        if (isShortScroll) {
          reelDetectionWorker?.startWatcherIfNeeded(pkg)
          reelTrackerEngine?.onPhysicalScroll(pkg)
          reelDetectionWorker?.scheduleInspect(pkg)
        } else if (ShortVideoDetector.isFastModalActive(pkg, root)) {
          reelTrackerEngine?.onModalOpened(pkg)
        }
        ShortVideoDetector.recycleNode(root)
      }

      AccessibilityEvent.TYPE_VIEW_SELECTED -> {
        // Media player tick / item selection: inspect settled content WITHOUT canceling dwell timer
        reelDetectionWorker?.scheduleInspect(pkg)
      }

      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> {
        resetRecyclerIndices()
        AppBlockerService.notifyWindowStateChanged(this, pkg)
        // Inspect settled window immediately on background thread
        reelDetectionWorker?.inspectNow(pkg)
      }

      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> {
        val eventClass = event.className?.toString()?.lowercase() ?: ""
        val isModalOpen = reelDetectionWorker?.isModalCurrentlyOpen() == true
        if (!isModalOpen &&
          pkg.contains("youtube") &&
          ShortVideoDetector.activeShortVideoPackage == pkg &&
          (eventClass.contains("recyclerview") || eventClass.contains("viewpager"))
        ) {
          val fromIdx = event.fromIndex
          val toIdx = event.toIndex
          val itemCount = event.itemCount
          if (fromIdx >= 0 && toIdx >= 0 && itemCount > 1) {
            if (lastRecyclerFromIndex != -1 &&
              (fromIdx != lastRecyclerFromIndex || toIdx != lastRecyclerToIndex)
            ) {
              Log.d(
                TAG,
                "Recycler index shift in $pkg: ($lastRecyclerFromIndex,$lastRecyclerToIndex) -> ($fromIdx,$toIdx)"
              )
              reelTrackerEngine?.onPhysicalScroll(pkg)
            }
            lastRecyclerFromIndex = fromIdx
            lastRecyclerToIndex = toIdx
          }
        } else if (isModalOpen) {
          resetRecyclerIndices()
        }
        // Throttled background inspection so watcher self-recovers and detects Litho/SeekBar updates
        reelDetectionWorker?.scheduleContentChangedInspect(pkg)
      }
    }
  }

  override fun onInterrupt() {
    Log.d(TAG, "NinjaAccessibilityService interrupted")
  }

  override fun onDestroy() {
    super.onDestroy()
    isRunning = false
    activeInstance = null
    try {
      reelDetectionWorker?.quit()
    } catch (e: Exception) {
      Log.w(TAG, "Error quitting reelDetectionWorker", e)
    }
    reelDetectionWorker = null
    reelTrackerEngine = null
    surgicalReelsBlocker = null
    Log.d(TAG, "NinjaAccessibilityService destroyed")
  }
}
