package expo.modules.appblocker

import android.animation.ValueAnimator
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast

class FloatingHudManager(private val context: Context) {
  companion object {
    private const val TAG = "FloatingHudManager"
    @Volatile
    var instance: FloatingHudManager? = null
      private set

    fun getOrCreate(context: Context): FloatingHudManager {
      return instance ?: FloatingHudManager(context.applicationContext)
    }

    fun recordGlobalScroll(packageName: String) {
      instance?.recordScroll(packageName)
    }

    fun recordReelWatched(packageName: String, totalToday: Int, sessionCount: Int) {
      instance?.recordReel(packageName, totalToday, sessionCount)
    }
  }

  init {
    instance = this
  }

  private val windowManager: WindowManager =
    context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
  private val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
  private val handler = Handler(Looper.getMainLooper())

  private var rootView: FrameLayout? = null
  private var pillLayout: LinearLayout? = null
  private var cardLayout: LinearLayout? = null
  private var mascotIconView: ImageView? = null
  private var mascotIconRing: GradientDrawable? = null
  private var timerText: TextView? = null
  private var scrollsText: TextView? = null
  private var scrollDivider: View? = null
  private var brainStateText: TextView? = null
  private var remainingText: TextView? = null
  private var pillBackground: GradientDrawable? = null
  private var cardBackground: GradientDrawable? = null

  // Card view elements
  private var cardSubText: TextView? = null
  private var cardKageQuote: TextView? = null
  private var cardBrainProgressBar: ProgressBar? = null
  private var cardBrainPercentText: TextView? = null
  private var breathStatusText: TextView? = null
  private var eyeShieldBtn: TextView? = null
  private var lowDopamineBtn: TextView? = null
  private var autoShieldTriggeredThisSession: Boolean = false

  private var currentPackage: String? = null
  private var currentAppName: String = ""
  private var sessionSeconds: Int = 0
  private var scrollCount: Int = 0
  private var activePassPackage: String? = null
  private var todayReelsCount: Int = 0
  private var isExpanded: Boolean = false
  private var isBreathing: Boolean = false

  // Active foreground session tracking (never counts away/screen-off time)
  private var activeSessionPackage: String? = null
  private var pausedPackage: String? = null
  private var pausedAtMs: Long = 0L
  private var pausedSessionSeconds: Int = 0
  private var pausedScrollCount: Int = 0
  private var lastMonitoredActiveMs: Long = 0L

  // Draggable state
  private var initialX: Int = 0
  private var initialY: Int = 0
  private var initialTouchX: Float = 0f
  private var initialTouchY: Float = 0f
  private var touchStartTime: Long = 0L
  private var isTicking: Boolean = false

  private val idleDimRunnable = Runnable {
    rootView?.animate()?.alpha(0.62f)?.setDuration(350L)?.start()
  }

  private fun wakeHudAlpha() {
    handler.removeCallbacks(idleDimRunnable)
    rootView?.animate()?.alpha(1.0f)?.setDuration(180L)?.start()
    handler.postDelayed(idleDimRunnable, 6000L)
  }

  private fun pulseMilestoneIfNeeded(count: Int) {
    if (count > 0 && count % 10 == 0) {
      rootView?.animate()
        ?.scaleX(1.09f)
        ?.scaleY(1.09f)
        ?.setDuration(160L)
        ?.withEndAction {
          rootView?.animate()?.scaleX(1.0f)?.scaleY(1.0f)?.setDuration(220L)?.start()
        }
        ?.start()
    }
  }

  private fun clampToSafeBounds(params: WindowManager.LayoutParams) {
    val dm = context.resources.displayMetrics
    val maxX = (dm.widthPixels / 2) - dp(40f)
    params.x = params.x.coerceIn(-maxX, maxX)
    val minY = dp(8f)
    val maxY = (dm.heightPixels - dp(120f)).coerceAtLeast(minY)
    params.y = params.y.coerceIn(minY, maxY)
  }

  private val tickRunnable = object : Runnable {
    override fun run() {
      if (!isTicking || rootView == null) {
        isTicking = false
        return
      }
      onSecondTick()
      handler.postDelayed(this, 1000L)
    }
  }

  fun isShowing(): Boolean = rootView != null

  fun refreshFromPrefs() {
    if (rootView != null) {
      handler.post { updateDisplay() }
    }
  }

  private fun isOurAppForeground(): Boolean = AppForegroundTracker.isMainActivityResumed

  fun show(packageName: String) {
    if (packageName == context.packageName || packageName.contains("neuroninja") || packageName == "com.neuroninja.app" || isOurAppForeground()) {
      hide()
      return
    }

    if (packageName in AppBlockerPrefs.BANKING_PACKAGES ||
      packageName.contains("walletnfcrel") ||
      packageName.contains("paisa.user") ||
      packageName.contains("phonepe") ||
      packageName.contains("paytm") ||
      packageName.contains("upi")
    ) {
      EyeProtectionOverlayManager.hide(context)
      hide()
      return
    }
    EyeProtectionOverlayManager.syncForForegroundPackage(context, packageName)

    if (!AppBlockerPrefs.isFloatingHudEnabled(context)) {
      hide()
      return
    }

    val now = SystemClock.elapsedRealtime()
    val isSameActive = (activeSessionPackage == packageName && rootView != null)
    val isRecentResume = (pausedPackage == packageName && (now - pausedAtMs) < 15_000L)

    if (!isSameActive) {
      activeSessionPackage = packageName
      if (isRecentResume) {
        sessionSeconds = pausedSessionSeconds
        scrollCount = pausedScrollCount
      } else {
        sessionSeconds = 0
        scrollCount = 0
      }
      pausedPackage = null
    }
    lastMonitoredActiveMs = now

    if (rootView != null) {
      if (currentPackage != packageName) {
        currentPackage = packageName
        currentAppName = resolveAppName(packageName)
        activePassPackage = null
        sessionSeconds = 0
        scrollCount = 0
      }
      todayReelsCount = AppBlockerPrefs.getTodayReelsCount(context)
      if (!isTicking) {
        isTicking = true
        handler.removeCallbacks(tickRunnable)
        handler.postDelayed(tickRunnable, 1000L)
      }
      updateDisplay()
      return
    }

    currentPackage = packageName
    currentAppName = resolveAppName(packageName)
    todayReelsCount = AppBlockerPrefs.getTodayReelsCount(context)
    isExpanded = false
    isBreathing = false

    if (!Settings.canDrawOverlays(context)) {
      hide()
      return
    }

    try {
      val view = buildHudView()
      val params = buildLayoutParams()
      clampToSafeBounds(params)
      windowManager.addView(view, params)
      rootView = view
      wakeHudAlpha()
      isTicking = true
      handler.removeCallbacks(tickRunnable)
      handler.post(tickRunnable)
      Log.d(TAG, "Floating Reels Guardian HUD displayed for $packageName")
    } catch (e: Exception) {
      Log.e(TAG, "Failed to show Floating HUD", e)
    }
  }

  fun hide() {
    isTicking = false
    handler.removeCallbacks(tickRunnable)
    handler.removeCallbacks(idleDimRunnable)
    lastMonitoredActiveMs = SystemClock.elapsedRealtime()
    if (currentPackage != null) {
      pausedPackage = currentPackage
      pausedAtMs = lastMonitoredActiveMs
      pausedSessionSeconds = sessionSeconds
      pausedScrollCount = scrollCount
    }
    val view = rootView ?: return
    try {
      windowManager.removeView(view)
      Log.d(TAG, "Floating HUD removed")
    } catch (e: Exception) {
      Log.e(TAG, "Failed to remove Floating HUD view", e)
    }
    rootView = null
    pillLayout = null
    cardLayout = null
    currentPackage = null
    activePassPackage = null
  }

  fun resetSession(packageName: String? = null) {
    if (packageName == null || packageName == activeSessionPackage) {
      activeSessionPackage = null
      pausedPackage = null
      pausedAtMs = 0L
      pausedSessionSeconds = 0
      pausedScrollCount = 0
      sessionSeconds = 0
      scrollCount = 0
      activePassPackage = null
      autoShieldTriggeredThisSession = false
      if (!AppBlockerPrefs.isAllAppChildShieldEnabled(context)) {
        EyeProtectionOverlayManager.hide(context)
      }
    }
  }

  fun recordScroll(packageName: String) {
    // Legacy fallback
    if (rootView == null || currentPackage != packageName) return
    handler.post {
      scrollCount++
      checkAutoEyeShield(packageName)
      updateDisplay()
    }
  }

  fun recordReel(packageName: String, totalToday: Int, sessionCount: Int) {
    if (packageName == context.packageName || packageName.contains("neuroninja") || packageName == "com.neuroninja.app") {
      return
    }
    handler.post {
      if (rootView == null) {
        show(packageName)
      }
      scrollCount = sessionCount
      todayReelsCount = totalToday
      checkAutoEyeShield(packageName)
      updateDisplay()
      vibrateTactile(45)
      checkAlertNudge()
    }
  }

  private fun checkAutoEyeShield(packageName: String) {
    if (autoShieldTriggeredThisSession) return
    if (!AppBlockerPrefs.isAutoShieldOnScrollLimit(context)) return
    val limit = AppBlockerPrefs.getAutoShieldScrollLimit(context)
    val isDaily = AppBlockerPrefs.getAutoShieldLimitScope(context) == "daily"
    val currentCount = if (isDaily) todayReelsCount else scrollCount
    if (currentCount >= limit) {
      autoShieldTriggeredThisSession = true
      EyeProtectionOverlayManager.setAutoDoomscrollActive(context, packageName)
      vibrateTactile(120)
      try {
        val label = if (isDaily) "Daily limit" else "Session limit"
        Toast.makeText(
          context,
          "🧠 $label ($limit reels) reached — Grayscale Shield ON for this app",
          Toast.LENGTH_LONG
        ).show()
      } catch (_: Exception) {}
    }
  }

  private fun isDeviceInteractiveAndUnlocked(): Boolean {
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    if (pm != null && !pm.isInteractive) return false
    val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
    if (km != null && km.isKeyguardLocked) return false
    return true
  }

  private fun onSecondTick() {
    if (isOurAppForeground() || !isDeviceInteractiveAndUnlocked()) {
      hide()
      return
    }
    val activeWinPkg = try {
      NinjaAccessibilityService.activeInstance?.rootInActiveWindow?.packageName?.toString()
    } catch (_: Exception) {
      null
    }
    val serviceFg = AppBlockerService.instance?.getLastDetectedForeground()
    val detectedFg = activeWinPkg ?: serviceFg
    if (
      detectedFg != null &&
      detectedFg != currentPackage &&
      detectedFg != "com.android.systemui" &&
      detectedFg != "android"
    ) {
      if (PaymentAppSecurityController.isBankingApp(detectedFg)) {
        PaymentAppSecurityController.onBankingAppForeground(context, detectedFg)
      }
      hide()
      return
    }

    val now = SystemClock.elapsedRealtime()
    lastMonitoredActiveMs = now
    val pkg = currentPackage ?: ""
    if (pkg.isNotBlank() && AppBlockerPrefs.getRemainingUnlockSeconds(context, pkg) > 0L) {
      val isBlockedPkg = pkg in AppBlockerPrefs.getBlockedPackages(context)
      if (!isBlockedPkg || AppBlockerService.instance == null) {
        AppBlockerPrefs.consumeInAppMs(context, pkg, 1000L)
      }
    }
    sessionSeconds += 1
    todayReelsCount = AppBlockerPrefs.getTodayReelsCount(context)
    updateDisplay()
  }

  private fun checkAlertNudge() {
    val alertScrolls = AppBlockerPrefs.getDoomscrollAlertScrolls(context)
    if (alertScrolls > 0 && scrollCount > 0 && scrollCount % alertScrolls == 0) {
      // Periodic break vibration alert (ReelCounter parity)
      vibrateTactile(160)
    }
  }

  private fun vibrateTactile(durationMs: Long) {
    val v = vibrator ?: return
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        v.vibrate(VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE))
      } else {
        @Suppress("DEPRECATION")
        v.vibrate(durationMs)
      }
    } catch (e: Exception) {
      Log.w(TAG, "Vibration skipped", e)
    }
  }

  private fun getAccessibilityHealth(): String {
    if (NinjaAccessibilityService.isRunning || NinjaAccessibilityService.activeInstance != null) {
      return "active"
    }
    return try {
      val enabledServices = Settings.Secure.getString(
        context.contentResolver,
        Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
      ) ?: ""
      if (enabledServices.contains(context.packageName)) "unbound" else "disabled"
    } catch (_: Exception) {
      "disabled"
    }
  }

  private fun isAccessibilityEnabled(): Boolean = getAccessibilityHealth() != "disabled"

  private fun formatDuration(totalSeconds: Int): String {
    val safe = totalSeconds.coerceAtLeast(0)
    val h = safe / 3600
    val m = (safe % 3600) / 60
    val s = safe % 60
    return if (h > 0) {
      String.format("%d:%02d:%02d", h, m, s)
    } else {
      String.format("%02d:%02d", m, s)
    }
  }

  private fun updateDisplay() {
    val pkg = currentPackage ?: ""
    val remainingSec = if (pkg.isNotBlank()) AppBlockerPrefs.getRemainingUnlockSeconds(context, pkg) else 0L

    val timerStr: String
    if (remainingSec > 0) {
      activePassPackage = pkg
      timerStr = formatDuration(remainingSec.toInt())
      timerText?.text = timerStr
      val timerColor = when {
        remainingSec < 30 -> Color.parseColor("#EF4444")
        remainingSec < 120 -> Color.parseColor("#F59E0B")
        else -> Color.parseColor("#00E699")
      }
      timerText?.setTextColor(timerColor)
      val rm = remainingSec / 60
      remainingText?.text = if (rm >= 60) "⏳ ${rm / 60}h ${rm % 60}m left" else "⏳ ${rm}m left"
    } else {
      if (activePassPackage == pkg && pkg.isNotBlank()) {
        activePassPackage = null
        handler.post {
          try {
            Toast.makeText(context, "⏳ Time's Up! Focus pass has expired.", Toast.LENGTH_LONG).show()
          } catch (_: Exception) {}
        }
        hide()
        AppBlockerService.instance?.enforceBlock(pkg, BlockReason.EXPIRED)
        return
      }
      timerStr = formatDuration(sessionSeconds)
      timerText?.text = timerStr
      timerText?.setTextColor(Color.WHITE)
      remainingText?.text = if (AppBlockerPrefs.getActiveDareStatus(context) == "ACTIVE") "⚡ Dare Active" else "⚡ Guardian"
    }
    val platformCount = AppBlockerPrefs.getPlatformShortCount(context, pkg)
    val unitLabel = AppBlockerPrefs.getPlatformShortLabel(pkg, platformCount)

    val isDareActive = AppBlockerPrefs.getActiveDareStatus(context) == "ACTIVE"
    val dareStake = AppBlockerPrefs.getActiveDareStake(context)
    val dareTarget = AppBlockerPrefs.getActiveDareTarget(context)
    var dareOverrideColor: Int? = null

    val showScrolls = AppBlockerPrefs.isHudShowScrollCounterEnabled(context)
    if (isDareActive && dareStake > 0) {
      scrollDivider?.visibility = View.VISIBLE
      scrollsText?.visibility = View.VISIBLE
      if (todayReelsCount > dareTarget) {
        mascotIconRing?.setStroke(dp(1.8f), Color.parseColor("#EF4444"))
        scrollsText?.text = "₹$dareStake FORFEIT"
        scrollsText?.setTextColor(Color.parseColor("#EF4444"))
        dareOverrideColor = Color.parseColor("#EF4444")
      } else {
        val remaining = dareTarget - todayReelsCount
        val color = if (remaining <= 2) Color.parseColor("#EF4444") else Color.parseColor("#F59E0B")
        mascotIconRing?.setStroke(dp(1.8f), color)
        scrollsText?.text = "₹$dareStake ($todayReelsCount/$dareTarget)"
        scrollsText?.setTextColor(color)
        dareOverrideColor = color
      }
    } else if (!showScrolls) {
      scrollDivider?.visibility = View.GONE
      scrollsText?.visibility = View.GONE
    } else {
      scrollDivider?.visibility = View.VISIBLE
      scrollsText?.visibility = View.VISIBLE
      val accHealth = getAccessibilityHealth()
      if (accHealth == "disabled") {
        mascotIconRing?.setStroke(dp(1.8f), Color.parseColor("#F59E0B"))
        scrollsText?.text = "Shield Off"
        scrollsText?.setTextColor(Color.parseColor("#F59E0B"))
      } else if (accHealth == "unbound") {
        mascotIconRing?.setStroke(dp(1.8f), Color.parseColor("#F59E0B"))
        scrollsText?.text = "Re-bind"
        scrollsText?.setTextColor(Color.parseColor("#F59E0B"))
      } else {
        val dailyCap = AppBlockerPrefs.getReelDailyBudget(context)
        scrollsText?.text = if (dailyCap > 0) "$platformCount/$dailyCap $unitLabel" else "$platformCount $unitLabel"
        scrollsText?.setTextColor(Color.parseColor("#CBD5E1"))
      }
    }

    // Brain State % Calculation (BrainPal Parity)
    val brainScore = AppBlockerPrefs.getBrainStateScore(context)
    brainStateText?.text = "${brainScore}%"

    // Threat level & Mascot coloring (Doomy Parity)
    val (mascot, borderColor, quote) = when {
      isDareActive && todayReelsCount > dareTarget -> Triple(
        "!",
        Color.parseColor("#EF4444"),
        "DARE BREACHED: ₹$dareStake forfeited. Reclaim your discipline."
      )
      scrollCount >= 40 || todayReelsCount >= 50 -> Triple(
        "!",
        Color.parseColor("#EF4444"), // Crimson Critical
        "High scroll load detected. Pause for 10s breath."
      )
      scrollCount >= 20 || todayReelsCount >= 30 -> Triple(
        "•",
        Color.parseColor("#F43F5E"), // Coral Boss Attack
        "Dopamine spike detected. Consider locking for now."
      )
      scrollCount >= 10 || todayReelsCount >= 15 -> Triple(
        "•",
        Color.parseColor("#F59E0B"), // Amber Alert
        "Approaching your mindful scroll threshold."
      )
      else -> Triple(
        "•",
        Color.parseColor("#00E699"), // Emerald Calm
        "Mind is calm. Stay intentional."
      )
    }

    val finalBorderColor = dareOverrideColor ?: borderColor
    mascotIconRing?.setStroke(dp(1.8f), finalBorderColor)
    pillBackground?.setStroke(dp(1.8f), finalBorderColor)
    cardBackground?.setStroke(dp(1.8f), finalBorderColor)

    if (isExpanded) {
      val sessionUnit = getPlatformUnitLabel(pkg, scrollCount)
      val instaCount = AppBlockerPrefs.getTodayInstagramCount(context)
      val ytCount = AppBlockerPrefs.getTodayYoutubeCount(context)
      if (isDareActive && dareStake > 0) {
        val dareStatusDesc = if (todayReelsCount > dareTarget) "FORFEITED" else "${dareTarget - todayReelsCount} Left"
        cardSubText?.text = "⚡ DARE: ₹$dareStake AT RISK • $dareStatusDesc ($todayReelsCount/$dareTarget)\n📸 IG: $instaCount Reels • ▶️ YT: $ytCount Shorts • 🌐 Total: $todayReelsCount"
      } else {
        cardSubText?.text = "$currentAppName • ${timerStr} • $scrollCount $sessionUnit session\n📸 IG: $instaCount Reels • ▶️ YT: $ytCount Shorts • 🌐 Total: $todayReelsCount"
      }
      cardKageQuote?.text = quote
      cardBrainProgressBar?.progress = brainScore
      cardBrainPercentText?.text = "${brainScore}% Focused"
    }
  }

  private fun getPlatformUnitLabel(packageName: String, count: Int): String {
    return AppBlockerPrefs.getPlatformShortLabel(packageName, count)
  }

  private fun buildLayoutParams(): WindowManager.LayoutParams {
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      @Suppress("DEPRECATION")
      WindowManager.LayoutParams.TYPE_PHONE
    }

    return WindowManager.LayoutParams(
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      type,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
      x = 0
      y = dp(14f) // Dynamic Island top-center position
    }
  }

  private fun buildHudView(): FrameLayout {
    val root = FrameLayout(context)

    // ─────────────────────────────────────────────────────────────
    // 1. Compact Pill Layout (Default)
    // ─────────────────────────────────────────────────────────────
    val pill = LinearLayout(context).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(10f), dp(7f), dp(12f), dp(7f))

      val bg = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(24f).toFloat()
        setColor(Color.parseColor("#E6070A11")) // Glassmorphic 90% dark
        setStroke(dp(1.8f), Color.parseColor("#00E699"))
      }
      pillBackground = bg
      background = bg
      elevation = dp(14f).toFloat()

      // Bundled Dojo emblem (assets/nav/dojo.webp -> ic_hud_dojo.webp) with reactive glowing ring
      val iconWrap = FrameLayout(context).apply {
        val ring = GradientDrawable().apply {
          shape = GradientDrawable.OVAL
          setColor(Color.parseColor("#111827"))
          setStroke(dp(1.8f), Color.parseColor("#00E699"))
        }
        mascotIconRing = ring
        background = ring
        clipToOutline = true
        layoutParams = LinearLayout.LayoutParams(dp(26f), dp(26f)).apply {
          rightMargin = dp(7f)
        }
        val img = ImageView(context).apply {
          setImageResource(R.drawable.ic_hud_dojo)
          scaleType = ImageView.ScaleType.CENTER_CROP
          layoutParams = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
          )
        }
        mascotIconView = img
        addView(img)
      }
      addView(iconWrap)

      // Session Timer (00:00)
      val tView = TextView(context).apply {
        text = "00:00"
        setTextColor(Color.WHITE)
        setTypeface(Typeface.MONOSPACE, Typeface.BOLD)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.WRAP_CONTENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          rightMargin = dp(7f)
        }
      }
      timerText = tView
      addView(tView)

      // Divider dot
      val div1 = createDotDivider()
      scrollDivider = div1
      addView(div1)

      // Reels Counter (🔥 0 Reels)
      val sView = TextView(context).apply {
        text = "🔥 0 Reels"
        setTextColor(Color.parseColor("#F59E0B"))
        setTypeface(Typeface.DEFAULT, Typeface.BOLD)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.WRAP_CONTENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          leftMargin = dp(6f)
          rightMargin = dp(7f)
        }
      }
      scrollsText = sView
      addView(sView)

      // Divider dot
      addView(createDotDivider())

      // Brain State % (🧠 100%)
      val bView = TextView(context).apply {
        text = "🧠 100%"
        setTextColor(Color.parseColor("#38BDF8"))
        setTypeface(Typeface.DEFAULT, Typeface.BOLD)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.WRAP_CONTENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          leftMargin = dp(6f)
          rightMargin = dp(6f)
        }
      }
      brainStateText = bView
      addView(bView)
    }

    // Draggable Touch Listener with Edge-Snapping Physics
    pill.setOnTouchListener { v, event ->
      val params = root.layoutParams as? WindowManager.LayoutParams ?: return@setOnTouchListener false

      when (event.action) {
        MotionEvent.ACTION_DOWN -> {
          initialX = params.x
          initialY = params.y
          initialTouchX = event.rawX
          initialTouchY = event.rawY
          touchStartTime = System.currentTimeMillis()
          true
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = (event.rawX - initialTouchX).toInt()
          val dy = (event.rawY - initialTouchY).toInt()
          params.x = (initialX + dx).coerceAtLeast(0)
          params.y = (initialY + dy).coerceAtLeast(dp(20f))
          windowManager.updateViewLayout(root, params)
          true
        }
        MotionEvent.ACTION_UP -> {
          val totalDist = Math.hypot(
            (event.rawX - initialTouchX).toDouble(),
            (event.rawY - initialTouchY).toDouble()
          )
          val elapsed = System.currentTimeMillis() - touchStartTime

          if (totalDist < 15 && elapsed < 350) {
            // Tap detected: if Accessibility is not active, launch Accessibility settings
            if (!NinjaAccessibilityService.isRunning) {
              try {
                val intent = Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                  flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                context.startActivity(intent)
              } catch (_: Exception) {
                toggleExpanded()
              }
            } else {
              toggleExpanded()
            }
          } else {
            // Dynamic Island Snapping: snap to center if near middle, else edge
            val screenWidth = context.resources.displayMetrics.widthPixels
            val pillWidth = v.width.coerceAtLeast(dp(180f))
            val isNearCenter = Math.abs(event.rawX - screenWidth / 2f) < screenWidth * 0.25f
            val targetX = if (isNearCenter) 0 else if (event.rawX < screenWidth / 2) dp(12f) else screenWidth - pillWidth - dp(12f)

            val anim = ValueAnimator.ofInt(params.x, targetX).apply {
              duration = 220L
              interpolator = DecelerateInterpolator()
              addUpdateListener { a ->
                params.x = a.animatedValue as Int
                try {
                  windowManager.updateViewLayout(root, params)
                } catch (_: Exception) {}
              }
            }
            anim.start()
          }
          true
        }
        else -> false
      }
    }
    pillLayout = pill
    root.addView(pill, FrameLayout.LayoutParams(
      FrameLayout.LayoutParams.WRAP_CONTENT,
      FrameLayout.LayoutParams.WRAP_CONTENT
    ).apply {
      gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
    })

    // ─────────────────────────────────────────────────────────────
    // 2. Expanded Ninja Reality Check Card (Initially GONE)
    // ─────────────────────────────────────────────────────────────
    val card = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(18f), dp(16f), dp(18f), dp(16f))
      visibility = View.GONE

      val cBg = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(20f).toFloat()
        setColor(Color.parseColor("#F2070A11")) // 95% dark
        setStroke(dp(1.8f), Color.parseColor("#00E699"))
      }
      cardBackground = cBg
      background = cBg
      elevation = dp(22f).toFloat()

      // Header row
      addView(LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          bottomMargin = dp(8f)
        }

        addView(TextView(context).apply {
          text = "🥷 REELS & DOOMSCROLL GUARDIAN"
          setTextColor(Color.parseColor("#00E699"))
          setTypeface(Typeface.DEFAULT, Typeface.BOLD)
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
          layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })

        // Minimize X Button
        addView(TextView(context).apply {
          text = "✕"
          setTextColor(Color.parseColor("#94A3B8"))
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
          setPadding(dp(6f), dp(2f), dp(6f), dp(2f))
          setOnClickListener { toggleExpanded() }
        })
      })

      // Subtitle with live app metrics
      val cSub = TextView(context).apply {
        text = "$currentAppName • 00:00 • 0 Reels"
        setTextColor(Color.WHITE)
        setTypeface(Typeface.DEFAULT, Typeface.NORMAL)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          bottomMargin = dp(10f)
        }
      }
      cardSubText = cSub
      addView(cSub)

      // Kage Mascot Warning Quote
      val kQuote = TextView(context).apply {
        text = "Dopamine whispers sweet lies. Stay intentional."
        setTextColor(Color.parseColor("#CBD5E1"))
        setTypeface(Typeface.DEFAULT, Typeface.ITALIC)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          bottomMargin = dp(12f)
        }
      }
      cardKageQuote = kQuote
      addView(kQuote)

      // Brain State Progress Header
      addView(LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          bottomMargin = dp(4f)
        }

        addView(TextView(context).apply {
          text = "Brain State (Dopamine Reserve)"
          setTextColor(Color.parseColor("#94A3B8"))
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
          layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })

        val bPct = TextView(context).apply {
          text = "100% Focused"
          setTextColor(Color.parseColor("#38BDF8"))
          setTypeface(Typeface.DEFAULT, Typeface.BOLD)
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
        }
        cardBrainPercentText = bPct
        addView(bPct)
      })

      // Brain State Progress Bar
      val pBar = ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal).apply {
        max = 100
        progress = 100
        progressDrawable = GradientDrawable().apply {
          shape = GradientDrawable.RECTANGLE
          cornerRadius = dp(6f).toFloat()
          setColor(Color.parseColor("#00E699"))
        }
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          dp(8f)
        ).apply {
          bottomMargin = dp(14f)
        }
      }
      cardBrainProgressBar = pBar
      addView(pBar)

      // Breath status feedback (optional 10s animation text)
      val bStatus = TextView(context).apply {
        text = ""
        setTextColor(Color.parseColor("#38BDF8"))
        setTypeface(Typeface.DEFAULT, Typeface.BOLD)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        visibility = View.GONE
        gravity = Gravity.CENTER
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          bottomMargin = dp(10f)
        }
      }
      breathStatusText = bStatus
      addView(bStatus)

      // Quick Actions Row: [🧘 10s Breath]  [🚪 Leave App Now]
      val actionRow = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          bottomMargin = dp(8f)
        }

        // 10s Breath Button
        addView(createCardButton("🧘 10s Zen Breath", Color.parseColor("#1E293B"), Color.parseColor("#38BDF8")) {
          startBreathExercise()
        }.apply {
          layoutParams = LinearLayout.LayoutParams(0, dp(42f), 1f).apply {
            rightMargin = dp(6f)
          }
        })

        // Leave App Button
        addView(createCardButton("🚪 Leave App Now", Color.parseColor("#EF4444"), Color.WHITE) {
          leaveAppNow()
        }.apply {
          layoutParams = LinearLayout.LayoutParams(0, dp(42f), 1f).apply {
            leftMargin = dp(6f)
          }
        })
      }
      addView(actionRow)

      // Eye Protection & Low-Dopamine Quick Toggles
      val eyeRow = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
          bottomMargin = dp(8f)
        }

        val eBtn = createCardButton("👁️ Eye Shield", Color.parseColor("#1E293B"), Color.parseColor("#F59E0B")) {
          toggleEyeShieldFromHud("EYE_SAFE")
        }.apply {
          layoutParams = LinearLayout.LayoutParams(0, dp(38f), 1f).apply {
            rightMargin = dp(6f)
          }
        }
        eyeShieldBtn = eBtn
        addView(eBtn)

        val dBtn = createCardButton("🖤 Grayscale", Color.parseColor("#1E293B"), Color.parseColor("#CBD5E1")) {
          toggleEyeShieldFromHud("LOW_DOPAMINE")
        }.apply {
          layoutParams = LinearLayout.LayoutParams(0, dp(38f), 1f).apply {
            leftMargin = dp(6f)
          }
        }
        lowDopamineBtn = dBtn
        addView(dBtn)
      }
      addView(eyeRow)

      // Return to Dojo Button
      addView(createCardButton("⚡ Return to NeuroNinja Dojo", Color.parseColor("#0F291E"), Color.parseColor("#00E699")) {
        returnToDojo()
      }.apply {
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          dp(40f)
        )
      })
    }
    cardLayout = card
    root.addView(card, FrameLayout.LayoutParams(
      FrameLayout.LayoutParams.WRAP_CONTENT,
      FrameLayout.LayoutParams.WRAP_CONTENT
    ).apply {
      gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
    })

    return root
  }

  private fun toggleEyeShieldFromHud(targetMode: String) {
    val wasEnabled = AppBlockerPrefs.isEyeShieldEnabled(context)
    val prevMode = AppBlockerPrefs.getEyeShieldMode(context)
    val nextEnabled = !(wasEnabled && prevMode == targetMode)
    AppBlockerPrefs.setEyeShieldEnabled(context, nextEnabled)
    if (nextEnabled) {
      AppBlockerPrefs.setEyeShieldMode(context, targetMode)
    }
    EyeProtectionOverlayManager.syncForForegroundPackage(context, currentPackage)
    refreshEyeShieldButtons()
    vibrateTactile(40)
  }

  private fun refreshEyeShieldButtons() {
    val enabled = AppBlockerPrefs.isEyeShieldEnabled(context)
    val mode = AppBlockerPrefs.getEyeShieldMode(context)
    val eyeActive = enabled && mode == "EYE_SAFE"
    val grayActive = enabled && mode == "LOW_DOPAMINE"

    eyeShieldBtn?.let { btn ->
      btn.text = if (eyeActive) "👁️ Eye Shield ON" else "👁️ Eye Shield"
      btn.background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(10f).toFloat()
        setColor(Color.parseColor(if (eyeActive) "#78350F" else "#1E293B"))
      }
    }
    lowDopamineBtn?.let { btn ->
      btn.text = if (grayActive) "🖤 Grayscale ON" else "🖤 Grayscale"
      btn.background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(10f).toFloat()
        setColor(Color.parseColor(if (grayActive) "#334155" else "#1E293B"))
      }
    }
  }

  private fun toggleExpanded() {
    isExpanded = !isExpanded
    val pill = pillLayout ?: return
    val card = cardLayout ?: return

    if (isExpanded) {
      pill.visibility = View.GONE
      card.visibility = View.VISIBLE
      refreshEyeShieldButtons()
      updateDisplay()
    } else {
      card.visibility = View.GONE
      pill.visibility = View.VISIBLE
    }
  }

  private fun startBreathExercise() {
    if (isBreathing) return
    isBreathing = true
    val status = breathStatusText ?: return
    status.visibility = View.VISIBLE

    var phase = 0
    val phases = listOf("Inhale deeply... (4s)", "Hold breath... (3s)", "Exhale slowly... (3s)", "Mind centered. 🌿")

    val breathRunnable = object : Runnable {
      override fun run() {
        if (phase < phases.size) {
          status.text = phases[phase]
          phase++
          handler.postDelayed(this, if (phase == phases.size) 2000L else 3000L)
        } else {
          status.visibility = View.GONE
          isBreathing = false
        }
      }
    }
    handler.post(breathRunnable)
  }

  private fun leaveAppNow() {
    hide()
    val homeIntent = Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_HOME)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
    }
    try {
      context.startActivity(homeIntent)
    } catch (e: Exception) {
      Log.e(TAG, "Failed to navigate Home", e)
    }
  }

  private fun returnToDojo() {
    hide()
    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
    }
    if (launchIntent != null) {
      context.startActivity(launchIntent)
    } else {
      leaveAppNow()
    }
  }

  private fun createDotDivider(): View = View(context).apply {
    val size = dp(3.5f)
    layoutParams = LinearLayout.LayoutParams(size, size).apply {
      gravity = Gravity.CENTER_VERTICAL
    }
    background = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(Color.parseColor("#475569"))
    }
  }

  private fun createCardButton(
    label: String,
    bgColor: Int,
    textColor: Int,
    onClick: () -> Unit
  ): TextView = TextView(context).apply {
    text = label
    setTextColor(textColor)
    setTypeface(Typeface.DEFAULT, Typeface.BOLD)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
    gravity = Gravity.CENTER
    background = GradientDrawable().apply {
      shape = GradientDrawable.RECTANGLE
      cornerRadius = dp(12f).toFloat()
      setColor(bgColor)
    }
    setOnClickListener { onClick() }
  }

  private fun resolveAppName(packageName: String): String = try {
    val pm = context.packageManager
    val appInfo = pm.getApplicationInfo(packageName, 0)
    pm.getApplicationLabel(appInfo).toString()
  } catch (e: Exception) {
    packageName.substringAfterLast('.')
  }

  private fun dp(value: Float): Int =
    (value * context.resources.displayMetrics.density).toInt()
}
