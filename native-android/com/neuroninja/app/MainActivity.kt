package com.neuroninja.app
import expo.modules.splashscreen.SplashScreenManager

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  private fun updateLockScreenFlags(intent: android.content.Intent?) {
    val isAlarmRing = intent?.data?.host == "alarms"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(isAlarmRing)
      setTurnScreenOn(isAlarmRing)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    val currentIntent = intent
    if (currentIntent != null && currentIntent.action == android.content.Intent.ACTION_MAIN && currentIntent.hasCategory(android.content.Intent.CATEGORY_HOME)) {
      currentIntent.data = android.net.Uri.parse("neuroninja://focus/ghost-launcher")
    }
    updateLockScreenFlags(currentIntent)
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    // setTheme(R.style.AppTheme);
    // @generated begin expo-splashscreen - expo prebuild (DO NOT MODIFY) sync-f3ff59a738c56c9a6119210cb55f0b613eb8b6af
    SplashScreenManager.registerOnActivity(this)
    // @generated end expo-splashscreen
    super.onCreate(null)
  }

  override fun onResume() {
    super.onResume()
    try {
      expo.modules.appblocker.AppForegroundTracker.isMainActivityResumed = true
      expo.modules.appblocker.FloatingHudManager.instance?.hide()
      expo.modules.appblocker.OverlayManager.instance?.hide()
      expo.modules.appblocker.AppBlockerService.instance?.handleWindowStateChanged(packageName)
      expo.modules.appblocker.PaymentAppSecurityController.setAccessibilityEnabled(this, false)
    } catch (_: Exception) {}
  }

  override fun onPause() {
    super.onPause()
    try {
      expo.modules.appblocker.AppForegroundTracker.isMainActivityResumed = false
    } catch (_: Exception) {}
  }

  override fun onStop() {
    super.onStop()
    try {
      expo.modules.appblocker.AppForegroundTracker.isMainActivityResumed = false
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1 && intent?.data?.host == "alarms") {
        setShowWhenLocked(false)
        setTurnScreenOn(false)
        intent?.data = null
      }
    } catch (_: Exception) {}
  }

  override fun onNewIntent(intent: android.content.Intent?) {
    if (intent != null && intent.action == android.content.Intent.ACTION_MAIN && intent.hasCategory(android.content.Intent.CATEGORY_HOME)) {
      intent.data = android.net.Uri.parse("neuroninja://focus/ghost-launcher")
      setIntent(intent)
    }
    updateLockScreenFlags(intent)
    super.onNewIntent(intent)
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  /**
    * Align the back button behavior with Android S
    * where moving root activities to background instead of finishing activities.
    * @see <a href="https://developer.android.com/reference/android/app/Activity#onBackPressed()">onBackPressed</a>
    */
  override fun invokeDefaultOnBackPressed() {
      val isDefaultLauncher = try {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
              val roleManager = getSystemService(android.content.Context.ROLE_SERVICE) as? android.app.role.RoleManager
              roleManager?.isRoleHeld(android.app.role.RoleManager.ROLE_HOME) == true
          } else {
              false
          }
      } catch (e: Exception) {
          false
      }

      if (isDefaultLauncher) {
          // A home screen launcher is the root desktop and must never exit or minimize on Back press
          return
      }

      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          if (!moveTaskToBack(false)) {
              // For non-root activities, use the default implementation to finish them.
              super.invokeDefaultOnBackPressed()
          }
          return
      }

      // Use the default back button implementation on Android S
      // because it's doing more than [Activity.moveTaskToBack] in fact.
      super.invokeDefaultOnBackPressed()
  }
}
