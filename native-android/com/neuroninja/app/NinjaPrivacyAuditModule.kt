package com.neuroninja.app

import android.Manifest
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class NinjaPrivacyAuditModule(
  private val reactCtx: ReactApplicationContext
) : ReactContextBaseJavaModule(reactCtx) {

  override fun getName(): String = "NinjaPrivacyAuditModule"

  private fun isTrustedStore(installer: String?): Boolean {
    if (installer.isNullOrBlank()) return false
    val low = installer.lowercase()
    return low == "com.android.vending" ||
      low.contains("sec.android.app.samsungapps") ||
      low.contains("amazon.venezia") ||
      low.contains("heytap.market") ||
      low.contains("xiaomi.market") ||
      low.contains("vivo.appstore") ||
      low.contains("huawei.appmarket")
  }

  private fun getInstaller(pm: PackageManager, pkg: String): String? {
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        pm.getInstallSourceInfo(pkg).installingPackageName
      } else {
        @Suppress("DEPRECATION")
        pm.getInstallerPackageName(pkg)
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun getGrantedSet(info: PackageInfo): Set<String> {
    val req = info.requestedPermissions ?: return emptySet()
    val flags = info.requestedPermissionsFlags ?: return emptySet()
    val granted = mutableSetOf<String>()
    for (i in req.indices) {
      if (i < flags.size && (flags[i] and PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0) {
        granted.add(req[i])
      }
    }
    return granted
  }

  @ReactMethod
  fun auditInstalledApps(promise: Promise) {
    Thread {
      try {
        val pm = reactCtx.packageManager
        val flags = PackageManager.GET_PERMISSIONS
        val packages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          pm.getInstalledPackages(PackageManager.PackageInfoFlags.of(flags.toLong()))
        } else {
          @Suppress("DEPRECATION")
          pm.getInstalledPackages(flags)
        }

        val recentMap = mutableMapOf<String, Long>()
        try {
          val usm = reactCtx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
          val now = System.currentTimeMillis()
          val stats = usm?.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, now - 3600_000L * 2, now)
          stats?.forEach { st ->
            if (st.lastTimeUsed > now - 3600_000L) {
              val prev = recentMap[st.packageName] ?: 0L
              if (st.lastTimeUsed > prev) recentMap[st.packageName] = st.lastTimeUsed
            }
          }
        } catch (_: Exception) {
          // Usage stats permission optional
        }

        val outArray = Arguments.createArray()
        for (pi in packages) {
          val appInfo = pi.applicationInfo ?: continue
          if ((appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0) continue
          if (pi.packageName == reactCtx.packageName) continue

          val granted = getGrantedSet(pi)
          val hasCamera = granted.contains(Manifest.permission.CAMERA)
          val hasMic = granted.contains(Manifest.permission.RECORD_AUDIO)
          val hasLocation =
            granted.contains(Manifest.permission.ACCESS_FINE_LOCATION) ||
              granted.contains(Manifest.permission.ACCESS_COARSE_LOCATION) ||
              (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                granted.contains(Manifest.permission.ACCESS_BACKGROUND_LOCATION))
          val hasContacts = granted.contains(Manifest.permission.READ_CONTACTS)
          val hasSms =
            granted.contains(Manifest.permission.READ_SMS) ||
              granted.contains(Manifest.permission.RECEIVE_SMS)
          val hasOverlay = granted.contains(Manifest.permission.SYSTEM_ALERT_WINDOW)

          val installer = getInstaller(pm, pi.packageName)
          val isUnknownSource = !isTrustedStore(installer)
          val lastUsedMs = recentMap[pi.packageName] ?: 0L
          val label = try {
            pm.getApplicationLabel(appInfo).toString()
          } catch (_: Exception) {
            pi.packageName
          }

          val map = Arguments.createMap().apply {
            putString("packageName", pi.packageName)
            putString("appName", label)
            putBoolean("hasCamera", hasCamera)
            putBoolean("hasMic", hasMic)
            putBoolean("hasLocation", hasLocation)
            putBoolean("hasContacts", hasContacts)
            putBoolean("hasSms", hasSms)
            putBoolean("hasOverlay", hasOverlay)
            putBoolean("isUnknownSource", isUnknownSource)
            putDouble("lastUsedMs", lastUsedMs.toDouble())
          }
          outArray.pushMap(map)
        }

        promise.resolve(outArray)
      } catch (e: Exception) {
        promise.reject("AUDIT_FAILED", e.message, e)
      }
    }.start()
  }

  @ReactMethod
  fun openAppSettings(packageName: String, promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.parse("package:$packageName")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun promptUninstall(packageName: String, promise: Promise) {
    try {
      val intent = Intent(Intent.ACTION_DELETE).apply {
        data = Uri.parse("package:$packageName")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openPrivacyDashboard(promise: Promise) {
    try {
      val action = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        "android.intent.action.REVIEW_PERMISSION_USAGE"
      } else {
        Settings.ACTION_PRIVACY_SETTINGS
      }
      val intent = Intent(action).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
      if (intent.resolveActivity(reactCtx.packageManager) != null) {
        reactCtx.startActivity(intent)
        promise.resolve(true)
      } else {
        val fallback = Intent(Settings.ACTION_PRIVACY_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactCtx.startActivity(fallback)
        promise.resolve(true)
      }
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openPrivacySettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_PRIVACY_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }
}
