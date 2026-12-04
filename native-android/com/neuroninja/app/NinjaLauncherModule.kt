package com.neuroninja.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.LauncherApps
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.UserHandle
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class NinjaLauncherModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var launcherApps: LauncherApps? = null
  private var launcherCallback: LauncherApps.Callback? = null
  private var packageReceiver: BroadcastReceiver? = null
  private val mainHandler = Handler(Looper.getMainLooper())
  private var listenersRegistered = false

  override fun getName(): String = "NinjaLauncherModule"

  override fun initialize() {
    super.initialize()
    registerPackageWatchers()
  }

  override fun invalidate() {
    unregisterPackageWatchers()
    super.invalidate()
  }

  private fun registerPackageWatchers() {
    if (listenersRegistered) return
    listenersRegistered = true

    mainHandler.post {
      try {
        val la = reactContext.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps
        launcherApps = la
        if (la != null) {
          val cb = object : LauncherApps.Callback() {
            override fun onPackageRemoved(packageName: String?, user: UserHandle?) {
              emitPackageChanged("removed", packageName)
            }

            override fun onPackageAdded(packageName: String?, user: UserHandle?) {
              emitPackageChanged("added", packageName)
            }

            override fun onPackageChanged(packageName: String?, user: UserHandle?) {
              emitPackageChanged("changed", packageName)
            }

            override fun onPackagesAvailable(
              packageNames: Array<out String>?,
              user: UserHandle?,
              replacing: Boolean
            ) {
              emitPackageChanged("available", packageNames?.firstOrNull())
            }

            override fun onPackagesUnavailable(
              packageNames: Array<out String>?,
              user: UserHandle?,
              replacing: Boolean
            ) {
              emitPackageChanged("unavailable", packageNames?.firstOrNull())
            }
          }
          launcherCallback = cb
          la.registerCallback(cb, mainHandler)
        }
      } catch (_: Exception) {
        // Fallback receiver below still covers package broadcasts
      }

      try {
        val filter = IntentFilter().apply {
          addAction(Intent.ACTION_PACKAGE_ADDED)
          addAction(Intent.ACTION_PACKAGE_REMOVED)
          addAction(Intent.ACTION_PACKAGE_CHANGED)
          addAction(Intent.ACTION_PACKAGE_REPLACED)
          addDataScheme("package")
        }
        val receiver = object : BroadcastReceiver() {
          override fun onReceive(context: Context?, intent: Intent?) {
            val pkg = intent?.data?.schemeSpecificPart
            val action = intent?.action ?: "changed"
            emitPackageChanged(action, pkg)
          }
        }
        packageReceiver = receiver
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          reactContext.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
        } else {
          reactContext.registerReceiver(receiver, filter)
        }
      } catch (_: Exception) {
      }
    }
  }

  private fun unregisterPackageWatchers() {
    listenersRegistered = false
    mainHandler.post {
      try {
        launcherCallback?.let { launcherApps?.unregisterCallback(it) }
      } catch (_: Exception) {
      }
      launcherCallback = null

      try {
        packageReceiver?.let { reactContext.unregisterReceiver(it) }
      } catch (_: Exception) {
      }
      packageReceiver = null
    }
  }

  private fun emitPackageChanged(reason: String, packageName: String?) {
    if (!reactContext.hasActiveReactInstance()) return
    val payload = Arguments.createMap().apply {
      putString("reason", reason)
      if (packageName != null) {
        putString("packageName", packageName)
      }
      putDouble("timestamp", System.currentTimeMillis().toDouble())
    }
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("NinjaPackageChanged", payload)
  }

  @ReactMethod
  fun addListener(eventName: String?) {
    // Required for RN NativeEventEmitter
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for RN NativeEventEmitter
  }

  @ReactMethod
  fun getInstalledLauncherApps(promise: Promise) {
    try {
      val seen = HashSet<String>()
      val results = mutableListOf<Map<String, String>>()
      val selfPkg = reactContext.packageName

      val la = reactContext.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps
      if (la != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        for (profile in la.profiles) {
          val activities = la.getActivityList(null, profile)
          for (info in activities) {
            val pkg = info.applicationInfo.packageName
            if (pkg == selfPkg) continue
            if (!seen.add(pkg)) continue
            val label = info.label?.toString()?.trim()
              ?.takeIf { it.isNotEmpty() }
              ?: pkg
            results.add(mapOf("packageName" to pkg, "name" to label))
          }
        }
      }

      // Also query PackageManager with MATCH_ALL to guarantee no launchable app is missed
      val pm = reactContext.packageManager
      val intent = Intent(Intent.ACTION_MAIN).apply {
        addCategory(Intent.CATEGORY_LAUNCHER)
      }
      val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        PackageManager.MATCH_ALL
      } else {
        0
      }
      val resolved = pm.queryIntentActivities(intent, flags)
      for (resolveInfo in resolved) {
        val appInfo = resolveInfo.activityInfo?.applicationInfo ?: continue
        val pkg = appInfo.packageName
        if (pkg == selfPkg) continue
        if (!seen.add(pkg)) continue
        val label = resolveInfo.loadLabel(pm)?.toString()?.trim()
          ?.takeIf { it.isNotEmpty() }
          ?: pm.getApplicationLabel(appInfo)?.toString()
          ?: pkg
        results.add(mapOf("packageName" to pkg, "name" to label))
      }

      results.sortBy { (it["name"] ?: "").lowercase() }

      val arr = Arguments.createArray()
      for (item in results) {
        val map = Arguments.createMap().apply {
          putString("packageName", item["packageName"])
          putString("name", item["name"])
        }
        arr.pushMap(map)
      }
      promise.resolve(arr)
    } catch (e: Exception) {
      promise.reject("E_LAUNCHER_APPS", e.message ?: "Failed to query launcher apps", e)
    }
  }
}
