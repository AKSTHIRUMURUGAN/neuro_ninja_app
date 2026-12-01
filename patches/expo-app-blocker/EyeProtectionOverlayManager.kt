package expo.modules.appblocker

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.View
import android.view.WindowManager

/**
 * Full-screen, non-touch-blocking Eye Protection & Low-Dopamine Grayscale Veil overlay.
 *
 * Works across all Android apps (zero ADB/root required) using TYPE_ACCESSIBILITY_OVERLAY
 * (or TYPE_APPLICATION_OVERLAY fallback), and automatically pauses on banking/UPI apps.
 * If WRITE_SECURE_SETTINGS is granted, LOW_DOPAMINE also enables pixel-level OS grayscale.
 */
object EyeProtectionOverlayManager {
  private const val TAG = "EyeProtectionOverlay"
  private val handler = Handler(Looper.getMainLooper())

  private var overlayView: View? = null
  private var overlayWindowManager: WindowManager? = null
  private var lastMode: String? = null
  private var lastIntensity: Int = -1
  private var hardwareDaltonizerToggledByUs: Boolean = false
  @Volatile
  private var autoDoomscrollPkg: String? = null

  fun isActive(): Boolean = overlayView != null

  fun setAutoDoomscrollActive(context: Context, packageName: String) {
    autoDoomscrollPkg = packageName
    syncForForegroundPackage(context, packageName)
  }

  fun clearAutoDoomscroll(context: Context) {
    autoDoomscrollPkg = null
    if (!AppBlockerPrefs.isEyeShieldEnabled(context)) {
      hide(context)
    }
  }

  fun syncForForegroundPackage(context: Context, packageName: String?) {
    val pkg = packageName ?: ""
    if (pkg in AppBlockerPrefs.BANKING_PACKAGES || PaymentAppSecurityController.isBankingApp(pkg)) {
      hide(context)
      return
    }

    val globalEnabled = AppBlockerPrefs.isEyeShieldEnabled(context)
    val isScopedDoomscroll = autoDoomscrollPkg != null && pkg == autoDoomscrollPkg

    if (globalEnabled) {
      val mode = AppBlockerPrefs.getEyeShieldMode(context)
      val intensity = AppBlockerPrefs.getEyeShieldIntensity(context).coerceIn(15, 70)
      showOrUpdate(context, mode, intensity)
      return
    }

    if (isScopedDoomscroll) {
      val intensity = AppBlockerPrefs.getEyeShieldIntensity(context).coerceIn(25, 70)
      showOrUpdate(context, "LOW_DOPAMINE", intensity)
      return
    }

    if (autoDoomscrollPkg != null && pkg.isNotBlank() && pkg != autoDoomscrollPkg) {
      autoDoomscrollPkg = null
    }
    hide(context)
  }

  fun showOrUpdate(context: Context, mode: String, intensityPct: Int) {
    handler.post {
      try {
        val clamped = intensityPct.coerceIn(15, 70)
        val color = computeOverlayColor(mode, clamped)

        if (mode == "LOW_DOPAMINE") {
          trySetHardwareGrayscale(context, true)
        } else if (hardwareDaltonizerToggledByUs) {
          trySetHardwareGrayscale(context, false)
        }

        val existing = overlayView
        if (existing != null) {
          if (lastMode != mode || lastIntensity != clamped) {
            existing.setBackgroundColor(color)
            lastMode = mode
            lastIntensity = clamped
          }
          return@post
        }

        val hasAppOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)
        val a11yService = NinjaAccessibilityService.activeInstance
        val useA11yFallback = !hasAppOverlay && a11yService != null
        if (!hasAppOverlay && !useA11yFallback) {
          return@post
        }

        val wm = (if (useA11yFallback) {
          a11yService?.getSystemService(Context.WINDOW_SERVICE)
        } else {
          context.getSystemService(Context.WINDOW_SERVICE)
        }) as WindowManager

        val windowType = when {
          hasAppOverlay && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ->
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
          hasAppOverlay -> @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_SYSTEM_OVERLAY
          else -> WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
        }

        val params = WindowManager.LayoutParams(
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.MATCH_PARENT,
          windowType,
          WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
          PixelFormat.TRANSLUCENT
        )

        val view = View(a11yService ?: context).apply {
          setBackgroundColor(color)
          isClickable = false
          isFocusable = false
        }

        wm.addView(view, params)
        overlayView = view
        overlayWindowManager = wm
        lastMode = mode
        lastIntensity = clamped
        Log.d(TAG, "EyeProtectionOverlay active: mode=$mode intensity=$clamped%")
      } catch (e: Exception) {
        Log.w(TAG, "Failed to show EyeProtectionOverlay: ${e.message}")
      }
    }
  }

  fun hide(context: Context) {
    handler.post {
      if (hardwareDaltonizerToggledByUs) {
        trySetHardwareGrayscale(context, false)
      }
      val view = overlayView ?: return@post
      try {
        overlayWindowManager?.removeView(view)
      } catch (_: Exception) {}
      overlayView = null
      overlayWindowManager = null
      lastMode = null
      lastIntensity = -1
    }
  }

  private fun computeOverlayColor(mode: String, intensityPct: Int): Int {
    val alpha = ((intensityPct / 100f) * 205f).toInt().coerceIn(25, 175)
    return if (mode == "LOW_DOPAMINE") {
      // Matte charcoal-amber veil: strips bright red/blue saturation & lowers contrast
      Color.argb(alpha, 38, 34, 28)
    } else {
      // EYE_SAFE: warm amber blue-light cut for students & children
      Color.argb(alpha, 218, 124, 34)
    }
  }

  private fun trySetHardwareGrayscale(context: Context, enable: Boolean) {
    try {
      if (context.checkCallingOrSelfPermission(Manifest.permission.WRITE_SECURE_SETTINGS) != PackageManager.PERMISSION_GRANTED) {
        return
      }
      if (enable) {
        Settings.Secure.putInt(context.contentResolver, "accessibility_display_daltonizer_enabled", 1)
        Settings.Secure.putInt(context.contentResolver, "accessibility_display_daltonizer", 0) // 0 = Monochromacy
        hardwareDaltonizerToggledByUs = true
      } else if (hardwareDaltonizerToggledByUs) {
        Settings.Secure.putInt(context.contentResolver, "accessibility_display_daltonizer_enabled", 0)
        hardwareDaltonizerToggledByUs = false
      }
    } catch (_: Exception) {}
  }
}
