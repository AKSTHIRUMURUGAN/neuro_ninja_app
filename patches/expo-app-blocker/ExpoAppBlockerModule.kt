package expo.modules.appblocker

import android.app.Activity
import android.app.AppOpsManager
import android.app.role.RoleManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.net.VpnService
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.util.Base64
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.util.Calendar

private const val TAG = "ExpoAppBlocker"

class ExpoAppBlockerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ExpoAppBlocker")

    OnCreate {
      AppBlockerService.start(context)
      Log.d(TAG, "Module OnCreate: started AppBlockerService")
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode == 9901 && payload.resultCode == Activity.RESULT_OK) {
        GuardianVpnService.start(context)
        Log.i(TAG, "VPN authorized via OnActivityResult -> auto-started GuardianVpnService")
      }
    }

    AsyncFunction("checkOverlayPermission") {
      Settings.canDrawOverlays(context)
    }

    AsyncFunction("checkUsageStatsPermission") {
      val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = appOps.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName
      )
      mode == AppOpsManager.MODE_ALLOWED
    }

    AsyncFunction("checkNotificationPermission") {
      NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    AsyncFunction("checkAccessibilityPermission") {
      if (NinjaAccessibilityService.isRunning || NinjaAccessibilityService.activeInstance != null) {
        return@AsyncFunction true
      }
      try {
        val enabled = Settings.Secure.getString(
          context.contentResolver,
          Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: ""
        enabled.contains(context.packageName)
      } catch (_: Exception) {
        false
      }
    }

    AsyncFunction("checkBatteryOptimizationPermission") {
      try {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        pm?.isIgnoringBatteryOptimizations(context.packageName) ?: true
      } catch (_: Exception) {
        true
      }
    }

    Function("requestIgnoreBatteryOptimization") {
      try {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        if (pm != null && !pm.isIgnoringBatteryOptimizations(context.packageName)) {
          val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(intent)
          true
        } else {
          true
        }
      } catch (e: Exception) {
        Log.e(TAG, "Failed to request ignore battery optimizations", e)
        try {
          val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(fallback)
          true
        } catch (_: Exception) {
          false
        }
      }
    }

    Function("getDeviceManufacturer") {
      Build.MANUFACTURER.lowercase()
    }

    Function("openAutostartSettings") {
      val brand = Build.MANUFACTURER.lowercase()
      var success = false
      try {
        when {
          brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco") -> {
            val intent = Intent().apply {
              component = ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            success = true
          }
          brand.contains("oppo") || brand.contains("realme") -> {
            val intent = Intent().apply {
              component = ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            success = true
          }
          brand.contains("vivo") || brand.contains("iqoo") -> {
            val intent = Intent().apply {
              component = ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity")
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            success = true
          }
          brand.contains("oneplus") -> {
            val intent = Intent().apply {
              component = ComponentName("com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity")
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            success = true
          }
          brand.contains("samsung") -> {
            val intent = Intent().apply {
              component = ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity")
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            success = true
          }
        }
      } catch (_: Exception) {}

      if (!success) {
        try {
          val appDetails = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(appDetails)
          success = true
        } catch (_: Exception) {}
      }
      success
    }

    Function("openOverlaySettings") {
      val intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:${context.packageName}")
      ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    Function("openUsageStatsSettings") {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    AsyncFunction("isDefaultLauncher") {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val roleManager = context.getSystemService(Context.ROLE_SERVICE) as? RoleManager
          if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_HOME)) {
            val isHeld = roleManager.isRoleHeld(RoleManager.ROLE_HOME)
            Log.d(TAG, "isDefaultLauncher roleManager.isRoleHeld: $isHeld")
            return@AsyncFunction isHeld
          }
        }
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val resolveInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          context.packageManager.resolveActivity(
            intent,
            PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong())
          )
        } else {
          @Suppress("DEPRECATION")
          context.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
        }
        val defaultPkg = resolveInfo?.activityInfo?.packageName
        Log.d(TAG, "isDefaultLauncher resolved pkg: $defaultPkg (our pkg: ${context.packageName})")
        defaultPkg == context.packageName
      } catch (e: Exception) {
        Log.e(TAG, "Error checking default launcher: ${e.message}")
        false
      }
    }

    Function("requestDefaultLauncher") {
      var triggered = false
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        try {
          val roleManager = context.getSystemService(Context.ROLE_SERVICE) as? RoleManager
          val currentActivity = appContext.currentActivity
          if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_HOME) && currentActivity != null) {
            val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_HOME)
            currentActivity.startActivityForResult(intent, 9901)
            triggered = true
          }
        } catch (e: Exception) {
          Log.w(TAG, "RoleManager role intent failed, falling back to ACTION_HOME_SETTINGS: ${e.message}")
        }
      }
      if (!triggered) {
        try {
          val homeIntent = Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(homeIntent)
          triggered = true
        } catch (e: Exception) {
          try {
            val manageDefaults = Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(manageDefaults)
            triggered = true
          } catch (e2: Exception) {
            Log.e(TAG, "Failed to open home settings: ${e2.message}")
          }
        }
      }
      triggered
    }

    Function("launchApp") { packageName: String ->
      try {
        val pm = context.packageManager
        val launchIntent = pm.getLaunchIntentForPackage(packageName)
        if (launchIntent != null) {
          launchIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or
              Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED or
              Intent.FLAG_ACTIVITY_CLEAR_TOP
          )
          context.startActivity(launchIntent)
          AppBlockerPrefs.setTransitionGrace(context, 15_000L)
          true
        } else {
          Log.w(TAG, "No launch intent found for package: $packageName")
          false
        }
      } catch (e: Exception) {
        Log.e(TAG, "Failed to launch $packageName: ${e.message}")
        false
      }
    }

    Function("openHomeSettings") {
      try {
        val intent = Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
      } catch (e: Exception) {
        Log.e(TAG, "Error opening home settings: ${e.message}")
        try {
          val fallback = Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(fallback)
          true
        } catch (_: Exception) {
          false
        }
      }
    }

    Function("setAndroidConfig") { config: Map<String, Any?> ->
      // JS sends numbers as Double over the bridge — coerce to Float so prefs
      // keep a consistent type. Booleans are forwarded as-is.
      fun numberOrNull(key: String): Float? = (config[key] as? Number)?.toFloat()

      AppBlockerPrefs.setAndroidConfig(
        context,
        overlayTitle = config["overlayTitle"] as? String,
        overlayText = config["overlayText"] as? String,
        overlayBackgroundColor = config["overlayBackgroundColor"] as? String,
        overlayTitleColor = config["overlayTitleColor"] as? String,
        overlayTextColor = config["overlayTextColor"] as? String,
        overlayTitleFontSize = numberOrNull("overlayTitleFontSize"),
        overlayTextFontSize = numberOrNull("overlayTextFontSize"),
        overlayTitleBold = config["overlayTitleBold"] as? Boolean,
        overlayPadding = numberOrNull("overlayPadding"),
        overlayIconSize = numberOrNull("overlayIconSize"),
        overlayIconBottomMargin = numberOrNull("overlayIconBottomMargin"),
        overlayTitleBottomMargin = numberOrNull("overlayTitleBottomMargin"),
        overlayShowSpinner = config["overlayShowSpinner"] as? Boolean,
        overlaySpinnerSize = numberOrNull("overlaySpinnerSize"),
        overlaySpinnerTopMargin = numberOrNull("overlaySpinnerTopMargin"),
        overlaySpinnerColor = config["overlaySpinnerColor"] as? String,
        notificationTitle = config["notificationTitle"] as? String,
        notificationText = config["notificationText"] as? String,
      )
      Log.d(TAG, "setAndroidConfig: $config")
    }

    Function("setBlockedApps") { packageNames: List<String> ->
      AppBlockerPrefs.setBlockedPackages(context, packageNames)
      NinjaAccessibilityService.activeInstance?.refreshServiceScope(context)
      if (!AppBlockerPrefs.shouldRunForegroundService(context)) {
        AppBlockerService.stop(context)
      }
      Log.d(TAG, "setBlockedApps: $packageNames")
    }

    Function("getBlockedApps") {
      AppBlockerPrefs.getBlockedPackages(context).toList()
    }

    Function("drainPendingIntercepts") {
      AppBlockerPrefs.drainIntercepts(context)
    }

    Function("startMonitoring") {
      AppBlockerPrefs.setShieldEnabled(context, true)
      AppBlockerService.start(context)
      NinjaAccessibilityService.activeInstance?.refreshServiceScope(context)
      Log.d(TAG, "startMonitoring called (shieldEnabled=true)")
    }

    Function("stopMonitoring") {
      AppBlockerPrefs.setShieldEnabled(context, false)
      FloatingHudManager.instance?.hide()
      OverlayManager.instance?.hide()
      EyeProtectionOverlayManager.hide(context)
      AppBlockerService.stop(context)
      NinjaAccessibilityService.activeInstance?.refreshServiceScope(context)
      Log.d(TAG, "stopMonitoring called (shieldEnabled=false)")
    }

    Function("temporaryUnlockAndroid") { durationMinutes: Int, packageName: String? ->
      TemporaryUnlockController(context).grant(durationMinutes)
      if (!packageName.isNullOrEmpty() && packageName != "unknown.app") {
        AppBlockerPrefs.grantPackageUnlock(context, packageName, durationMinutes)
      } else {
        AppBlockerPrefs.setTransitionGrace(context, 15_000L)
      }
      AppBlockerService.temporaryUnlock(context, durationMinutes)
      Log.d(TAG, "temporaryUnlockAndroid: $durationMinutes minutes (pkg: $packageName)")
    }

    Function("relockAndroid") {
      AppBlockerService.relock(context)
      Log.d(TAG, "relockAndroid")
    }

    Function("getRemainingUnlockTimeAndroid") {
      TemporaryUnlockController.remainingSeconds(context)
    }

    Function("setCurfewConfig") { enabled: Boolean, startMinutes: Int, endMinutes: Int, strict: Boolean ->
      AppBlockerPrefs.setCurfewConfig(context, enabled, startMinutes, endMinutes, strict)
      Log.d(TAG, "setCurfewConfig: enabled=$enabled, start=$startMinutes, end=$endMinutes, strict=$strict")
    }

    Function("isCurfewActive") {
      AppBlockerPrefs.isCurrentTimeInCurfew(context)
    }

    Function("setParentalPinHash") { hash: String ->
      AppBlockerPrefs.setParentalPinHash(context, hash)
      Log.d(TAG, "setParentalPinHash updated")
    }

    Function("getParentalPinHash") {
      AppBlockerPrefs.getParentalPinHash(context)
    }

    // Last-resort recovery for an unrecoverable native state (observed:
    // expo-sqlite's Android connection degrading after enough reuse in a
    // long-lived process — a fresh `openDatabaseAsync` + first pragma NPEs
    // even after a full DB rebuild). Apps that keep this module's
    // AppBlockerService running as a foreground service can end up with an
    // unusually long-lived process (the OS won't kill it just because the
    // Activity was "closed"), which surfaces exactly this kind of
    // native-module degradation far more than a normal app would. Only a
    // genuine process kill clears it: queue the relaunch intent (optionally
    // straight back into `deepLink`, e.g. the blocker intercept URL the
    // caller was trying to reach) — `startActivity` only needs to queue the
    // intent with ActivityManagerService, which survives our process dying
    // right after — then kill this process outright. No AlarmManager/
    // PendingIntent needed (and SCHEDULE_EXACT_ALARM would require a
    // permission apps otherwise don't need just for this).
    Function("restartApp") { deepLink: String? ->
      val intent = if (!deepLink.isNullOrEmpty()) {
        Intent(Intent.ACTION_VIEW, Uri.parse(deepLink))
      } else {
        context.packageManager.getLaunchIntentForPackage(context.packageName)
      }
      if (intent == null) {
        Log.e(TAG, "restartApp: no launch intent resolvable, cannot self-heal")
        return@Function
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)

      context.startActivity(intent)

      Log.w(
        TAG,
        "restartApp: relaunch queued, killing process ${Process.myPid()} to recover " +
          "from an unrecoverable native state"
      )
      Process.killProcess(Process.myPid())
    }

    AsyncFunction("getInstalledApps") { includeIcons: Boolean? ->
      val withIcons = includeIcons ?: false
      val pm = context.packageManager
      val intent = Intent(Intent.ACTION_MAIN).apply {
        addCategory(Intent.CATEGORY_LAUNCHER)
      }
      val resolved = pm.queryIntentActivities(intent, 0)
      val seen = HashSet<String>()
      resolved.mapNotNull { resolveInfo ->
        val appInfo = resolveInfo.activityInfo.applicationInfo
        if (appInfo.packageName == context.packageName) return@mapNotNull null
        if (!seen.add(appInfo.packageName)) return@mapNotNull null

        val iconBase64 = if (withIcons) {
          try {
            val drawable = pm.getApplicationIcon(appInfo)
            drawableToBase64Png(drawable)
          } catch (e: Exception) {
            Log.w(TAG, "Failed to load icon for ${appInfo.packageName}: ${e.message}")
            null
          }
        } else {
          null
        }

        mapOf(
          "packageName" to appInfo.packageName,
          "name" to (pm.getApplicationLabel(appInfo)?.toString() ?: appInfo.packageName),
          "iconBase64" to iconBase64
        )
      }.sortedBy { it["name"]?.toString()?.lowercase() }
    }

    AsyncFunction("getAppIcon") { packageName: String ->
      try {
        val pm = context.packageManager
        val appInfo = pm.getApplicationInfo(packageName, 0)
        val drawable = pm.getApplicationIcon(appInfo)
        drawableToBase64Png(drawable)
      } catch (e: Exception) {
        null
      }
    }

    AsyncFunction("getRealUsageStats") {
      try {
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
          ?: return@AsyncFunction emptyMap<String, Any>()
        val cal = Calendar.getInstance()
        val endTime = cal.timeInMillis
        cal.set(Calendar.HOUR_OF_DAY, 0)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        val startTime = cal.timeInMillis

        val pm = context.packageManager
        val parsed = parseUsageWindow(usm, pm, startTime, endTime, isToday = true)

        val appMinutesMap = HashMap<String, Int>()
        val appLabelsMap = HashMap<String, String>()
        var totalSot = 0
        for ((pkg, ms) in parsed.appMs) {
          val mins = (ms / 60_000L).toInt()
          if (mins > 0) {
            appMinutesMap[pkg] = mins
            appLabelsMap[pkg] = resolveAppLabel(pm, pkg)
            totalSot += mins
          }
        }
        for (pkg in parsed.appOpens.keys) {
          if (!appLabelsMap.containsKey(pkg)) {
            appLabelsMap[pkg] = resolveAppLabel(pm, pkg)
          }
        }

        val finalHourly = parsed.hourlyMs.map { (it / 60_000L).toInt() }
        val phoneUnlocks = if (parsed.keyguardHiddenCount > 0) {
          parsed.keyguardHiddenCount
        } else if (parsed.screenInteractiveCount > 0) {
          parsed.screenInteractiveCount
        } else {
          0
        }

        val instaReels = AppBlockerPrefs.getTodayInstagramCount(context)
        val ytShorts = AppBlockerPrefs.getTodayYoutubeCount(context)
        val totalShorts = AppBlockerPrefs.getTodayReelsCount(context)

        mapOf(
          "totalScreenTimeMinutes" to totalSot,
          "appUsageMinutes" to appMinutesMap,
          "appLabels" to appLabelsMap,
          "hourlyUsageMinutes" to finalHourly,
          "phoneUnlocksCount" to phoneUnlocks,
          "appLaunchCounts" to parsed.appOpens,
          "shortFormBreakdown" to mapOf(
            "instagramReels" to instaReels,
            "youtubeShorts" to ytShorts,
            "total" to totalShorts
          ),
          "startTimeMs" to startTime,
          "endTimeMs" to endTime
        )
      } catch (e: Exception) {
        Log.e(TAG, "Error querying UsageStats: ${e.message}")
        emptyMap<String, Any>()
      }
    }

    AsyncFunction("getWeeklyUsageStats") {
      try {
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
          ?: return@AsyncFunction emptyList<Map<String, Any>>()
        val pm = context.packageManager
        val dayLabels = arrayOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
        val nowMs = System.currentTimeMillis()
        val results = mutableListOf<Map<String, Any>>()

        for (offset in 6 downTo 0) {
          val calStart = Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, -offset)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
          }
          val dayStart = calStart.timeInMillis
          val dayEnd = if (offset == 0) nowMs else dayStart + 24L * 60L * 60L * 1000L - 1L
          val dateKey = String.format(
            "%04d-%02d-%02d",
            calStart.get(Calendar.YEAR),
            calStart.get(Calendar.MONTH) + 1,
            calStart.get(Calendar.DAY_OF_MONTH)
          )
          val dayLabel = dayLabels[(calStart.get(Calendar.DAY_OF_WEEK) - 1).coerceIn(0, 6)]

          val parsed = parseUsageWindow(usm, pm, dayStart, dayEnd, isToday = (offset == 0))
          val appsList = mutableListOf<Map<String, Any>>()
          var totalMinutes = 0
          var totalOpens = 0
          val allPkgs = (parsed.appMs.keys + parsed.appOpens.keys).toSet()
          for (pkg in allPkgs) {
            val mins = ((parsed.appMs[pkg] ?: 0L) / 60_000L).toInt()
            val opens = parsed.appOpens[pkg] ?: 0
            if (mins <= 0 && opens <= 0) continue
            totalMinutes += mins
            totalOpens += opens
            appsList.add(
              mapOf(
                "packageName" to pkg,
                "name" to resolveAppLabel(pm, pkg),
                "minutes" to mins,
                "opens" to opens,
                "notifications" to AppBlockerPrefs.getAppNotificationsForDay(context, dateKey, pkg)
              )
            )
          }
          appsList.sortByDescending { (it["minutes"] as? Int) ?: 0 }

          val unlocks = if (parsed.keyguardHiddenCount > 0) {
            parsed.keyguardHiddenCount
          } else {
            parsed.screenInteractiveCount
          }
          val dayNotifications = AppBlockerPrefs.getTotalNotificationsForDay(context, dateKey)
          results.add(
            mapOf(
              "dateKey" to dateKey,
              "dayLabel" to dayLabel,
              "totalMinutes" to totalMinutes,
              "unlocksCount" to unlocks,
              "totalOpens" to totalOpens,
              "notificationsCount" to dayNotifications,
              "apps" to appsList.take(30)
            )
          )
        }
        results
      } catch (e: Exception) {
        Log.e(TAG, "Error querying weekly UsageStats: ${e.message}")
        emptyList<Map<String, Any>>()
      }
    }

    AsyncFunction("getAppDetailedStats") { packageName: String ->
      try {
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
          ?: return@AsyncFunction emptyMap<String, Any>()
        val pm = context.packageManager
        val dayLabels = arrayOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
        val nowMs = System.currentTimeMillis()
        val daily = mutableListOf<Map<String, Any>>()
        var hourlyMins = IntArray(24) { 0 }
        var hourlyOpens = IntArray(24) { 0 }
        var todayDateKey = ""

        for (offset in 6 downTo 0) {
          val calStart = Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, -offset)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
          }
          val dayStart = calStart.timeInMillis
          val dayEnd = if (offset == 0) nowMs else dayStart + 24L * 60L * 60L * 1000L - 1L
          val dateKey = String.format(
            "%04d-%02d-%02d",
            calStart.get(Calendar.YEAR),
            calStart.get(Calendar.MONTH) + 1,
            calStart.get(Calendar.DAY_OF_MONTH)
          )
          if (offset == 0) todayDateKey = dateKey
          val dayLabel = dayLabels[(calStart.get(Calendar.DAY_OF_WEEK) - 1).coerceIn(0, 6)]

          val parsed = parseUsageWindow(
            usm = usm,
            pm = pm,
            startMs = dayStart,
            endMs = dayEnd,
            isToday = (offset == 0),
            targetPackage = packageName
          )
          val dayMins = ((parsed.appMs[packageName] ?: 0L) / 60_000L).toInt()
          val dayOpens = parsed.appOpens[packageName] ?: 0
          if (offset == 0) {
            hourlyMins = IntArray(24) { h -> (parsed.targetHourlyMs[h] / 60_000L).toInt() }
            hourlyOpens = parsed.targetHourlyOpens
          }
          daily.add(
            mapOf(
              "dateKey" to dateKey,
              "dayLabel" to dayLabel,
              "minutes" to dayMins,
              "opens" to dayOpens,
              "notifications" to AppBlockerPrefs.getAppNotificationsForDay(context, dateKey, packageName)
            )
          )
        }

        val hourlyNotifs = if (todayDateKey.isNotEmpty()) {
          AppBlockerPrefs.getAppNotificationsHourly(context, todayDateKey, packageName)
        } else {
          List(24) { 0 }
        }
        val hourlyToday = (0..23).map { h ->
          mapOf(
            "hour" to h,
            "minutes" to hourlyMins[h],
            "opens" to hourlyOpens[h],
            "notifications" to hourlyNotifs[h]
          )
        }

        mapOf(
          "packageName" to packageName,
          "daily" to daily,
          "hourlyToday" to hourlyToday
        )
      } catch (e: Exception) {
        Log.e(TAG, "Error querying getAppDetailedStats: ${e.message}")
        emptyMap<String, Any>()
      }
    }

    Function("openAppNotificationSettings") { packageName: String ->
      try {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
          }
        } else {
          Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:$packageName")
          }
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("getShortFormBreakdown") {
      mapOf(
        "instagramReels" to AppBlockerPrefs.getTodayInstagramCount(context),
        "youtubeShorts" to AppBlockerPrefs.getTodayYoutubeCount(context),
        "total" to AppBlockerPrefs.getTodayReelsCount(context)
      )
    }

    Function("getTodayInstagramCount") {
      AppBlockerPrefs.getTodayInstagramCount(context)
    }

    Function("getTodayYoutubeCount") {
      AppBlockerPrefs.getTodayYoutubeCount(context)
    }

    Function("setFloatingHudEnabled") { enabled: Boolean ->
      AppBlockerPrefs.setFloatingHudEnabled(context, enabled)
      NinjaAccessibilityService.activeInstance?.refreshServiceScope(context)
      if (!enabled) {
        android.os.Handler(android.os.Looper.getMainLooper()).post {
          FloatingHudManager.instance?.hide()
        }
      }
    }

    Function("hideFloatingHud") {
      android.os.Handler(android.os.Looper.getMainLooper()).post {
        FloatingHudManager.instance?.hide()
      }
    }

    Function("isFloatingHudEnabled") {
      AppBlockerPrefs.isFloatingHudEnabled(context)
    }

    Function("setHudShowScrollCounter") { enabled: Boolean ->
      AppBlockerPrefs.setHudShowScrollCounter(context, enabled)
      android.os.Handler(android.os.Looper.getMainLooper()).post {
        FloatingHudManager.instance?.refreshFromPrefs()
      }
    }

    Function("isHudShowScrollCounterEnabled") {
      AppBlockerPrefs.isHudShowScrollCounterEnabled(context)
    }

    Function("setMonitoredHudPackages") { packages: List<String> ->
      AppBlockerPrefs.setMonitoredHudPackages(context, packages)
    }

    Function("getMonitoredHudPackages") {
      AppBlockerPrefs.getMonitoredHudPackages(context).toList()
    }

    Function("setDoomscrollAlertThresholds") { minutes: Int, scrolls: Int ->
      AppBlockerPrefs.setDoomscrollAlertMinutes(context, minutes)
      AppBlockerPrefs.setDoomscrollAlertScrolls(context, scrolls)
    }

    Function("openAccessibilitySettings") {
      val intent = Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    Function("setEyeShieldConfig") {
      enabled: Boolean,
      mode: String,
      intensity: Int,
      allAppChildMode: Boolean,
      autoOnScrollLimit: Boolean,
      scrollLimit: Int,
      limitScope: String? ->
      AppBlockerPrefs.setEyeShieldEnabled(context, enabled)
      AppBlockerPrefs.setEyeShieldMode(context, mode)
      AppBlockerPrefs.setEyeShieldIntensity(context, intensity)
      AppBlockerPrefs.setAllAppChildShieldEnabled(context, allAppChildMode)
      AppBlockerPrefs.setAutoShieldOnScrollLimit(context, autoOnScrollLimit)
      AppBlockerPrefs.setAutoShieldScrollLimit(context, scrollLimit)
      if (!limitScope.isNullOrBlank()) {
        AppBlockerPrefs.setAutoShieldLimitScope(context, limitScope)
      }
      if (enabled) {
        EyeProtectionOverlayManager.showOrUpdate(context, mode, intensity)
      } else {
        EyeProtectionOverlayManager.hide(context)
      }
    }

    Function("getEyeShieldConfig") {
      mapOf(
        "enabled" to AppBlockerPrefs.isEyeShieldEnabled(context),
        "mode" to AppBlockerPrefs.getEyeShieldMode(context),
        "intensity" to AppBlockerPrefs.getEyeShieldIntensity(context),
        "allAppChildMode" to AppBlockerPrefs.isAllAppChildShieldEnabled(context),
        "autoOnScrollLimit" to AppBlockerPrefs.isAutoShieldOnScrollLimit(context),
        "scrollLimit" to AppBlockerPrefs.getAutoShieldScrollLimit(context),
        "limitScope" to AppBlockerPrefs.getAutoShieldLimitScope(context)
      )
    }

    Function("openSystemGrayscaleSettings") {
      val intent = Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    Function("setStudyLockConfig") {
      enabled: Boolean,
      allowedPackages: List<String>,
      durationMinutes: Int ->
      AppBlockerPrefs.setStudyLockConfig(context, enabled, allowedPackages, durationMinutes)
    }

    Function("getStudyLockConfig") {
      mapOf(
        "enabled" to AppBlockerPrefs.isStudyLockActive(context),
        "allowedPackages" to AppBlockerPrefs.getStudyLockAllowedPackages(context).toList(),
        "expiresAtMs" to AppBlockerPrefs.getStudyLockExpiresMs(context)
      )
    }

    Function("isAccessibilityServiceRunning") {
      NinjaAccessibilityService.isRunning
    }

    // ─────────────────────────────────────────────────────────────
    // Reels & Short-Video Guardian (Competitor Parity)
    // ─────────────────────────────────────────────────────────────

    Function("isSurgicalReelsBlockEnabled") {
      AppBlockerPrefs.isSurgicalReelsBlockEnabled(context)
    }

    Function("setSurgicalReelsBlockEnabled") { enabled: Boolean ->
      AppBlockerPrefs.setSurgicalReelsBlockEnabled(context, enabled)
      NinjaAccessibilityService.activeInstance?.refreshServiceScope(context)
    }

    Function("getReelDailyBudget") {
      AppBlockerPrefs.getReelDailyBudget(context)
    }

    Function("setReelDailyBudget") { budget: Int ->
      AppBlockerPrefs.setReelDailyBudget(context, budget)
    }

    Function("getTodayReelsCount") {
      AppBlockerPrefs.getTodayReelsCount(context)
    }

    Function("getReelHistory") {
      AppBlockerPrefs.getReelHistory(context)
    }

    Function("resetTodayReelsCount") {
      AppBlockerPrefs.resetTodayReelsCount(context)
    }

    Function("getBrainStateScore") {
      AppBlockerPrefs.getBrainStateScore(context)
    }

    // ─────────────────────────────────────────────────────────────
    // Real-Money "Are You Dare" Commitment System
    // ─────────────────────────────────────────────────────────────

    Function("setActiveDare") { dareId: String, stakeRupees: Int, targetLimit: Int, title: String ->
      AppBlockerPrefs.setActiveDare(context, dareId, stakeRupees, targetLimit, title)
      FloatingHudManager.recordGlobalScroll(context.packageName)
      true
    }

    Function("clearActiveDare") {
      AppBlockerPrefs.clearActiveDare(context)
      FloatingHudManager.recordGlobalScroll(context.packageName)
      true
    }

    Function("getActiveDare") {
      mapOf(
        "status" to AppBlockerPrefs.getActiveDareStatus(context),
        "dareId" to AppBlockerPrefs.getActiveDareId(context),
        "stakeRupees" to AppBlockerPrefs.getActiveDareStake(context),
        "targetLimit" to AppBlockerPrefs.getActiveDareTarget(context),
        "title" to AppBlockerPrefs.getActiveDareTitle(context)
      )
    }

    // ─────────────────────────────────────────────────────────────
    // Notification Suppression & Vault Engine (Regain Parity)
    // ─────────────────────────────────────────────────────────────

    AsyncFunction("isNotificationListenerGranted") {
      if (NinjaNotificationListener.isConnected) return@AsyncFunction true
      val enabledListeners = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: ""
      enabledListeners.contains("NinjaNotificationListener")
    }

    AsyncFunction("getNotificationListenerStatus") {
      val enabledListeners = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: ""
      val granted = NinjaNotificationListener.isConnected || enabledListeners.contains("NinjaNotificationListener")
      mapOf(
        "granted" to granted,
        "connected" to NinjaNotificationListener.isConnected
      )
    }

    Function("rebindNotificationListener") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        try {
          android.service.notification.NotificationListenerService.requestRebind(
            ComponentName(context, NinjaNotificationListener::class.java)
          )
          true
        } catch (_: Exception) {
          false
        }
      } else {
        false
      }
    }

    Function("openNotificationListenerSettings") {
      try {
        val intent = Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS").apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        true
      } catch (e: Exception) {
        Log.e(TAG, "Failed to open notification listener settings: ${e.message}")
        false
      }
    }

    Function("refreshConsolidatedNotification") {
      try {
        val listener = NinjaNotificationListener.instance
        if (listener != null) {
          listener.updateConsolidatedSummaryNotification()
          true
        } else {
          AppBlockerService.instance?.updateForegroundNotification()
          AppBlockerService.instance != null
        }
      } catch (_: Exception) {
        false
      }
    }

    AsyncFunction("getSuppressedNotifications") {
      val items = SuppressedNotificationStore.getNotifications(context)
      items.map { it.toMap() }
    }

    Function("clearSuppressedNotification") { id: String ->
      NinjaNotificationListener.removeHeldNotification(context, id)
      true
    }

    Function("clearAllSuppressedNotifications") {
      NinjaNotificationListener.cancelAllHeldNotifications(context)
      true
    }

    Function("setNotificationFilterEnabled") { enabled: Boolean ->
      AppBlockerPrefs.setNotificationFilterEnabled(context, enabled)
    }

    Function("isNotificationFilterEnabled") {
      AppBlockerPrefs.isNotificationFilterEnabled(context)
    }

    Function("getVipPackages") {
      AppBlockerPrefs.getVipPackages(context).toList()
    }

    Function("setVipPackages") { packages: List<String> ->
      AppBlockerPrefs.setVipPackages(context, packages)
    }

    Function("isSuppressAllNonVip") {
      AppBlockerPrefs.isSuppressAllNonVip(context)
    }

    Function("setSuppressAllNonVip") { enabled: Boolean ->
      AppBlockerPrefs.setSuppressAllNonVip(context, enabled)
    }

    // ─────────────────────────────────────────────────────────────
    // Safe Internet Guardian (Network & DNS Protection Engine)
    // ─────────────────────────────────────────────────────────────

    Function("prepareGuardianVpn") {
      val intent = VpnService.prepare(context)
      if (intent == null) {
        true // Already authorized
      } else {
        val activity = appContext.currentActivity
        if (activity != null) {
          activity.startActivityForResult(intent, 9901)
        } else {
          intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
        }
        false // OS dialog launched; OnActivityResult will auto-start VPN on OK
      }
    }

    Function("startGuardianVpn") {
      GuardianVpnService.start(context)
      true
    }

    Function("stopGuardianVpn") {
      GuardianVpnService.stop(context)
      true
    }

    Function("isGuardianVpnActive") {
      GuardianVpnService.isRunning
    }

    Function("getGuardianStats") {
      mapOf(
        "isActive" to GuardianVpnService.isRunning,
        "threatsBlocked" to GuardianDomainStore.threatsBlocked.get(),
        "adsBlocked" to GuardianDomainStore.adsBlocked.get(),
        "totalQueries" to GuardianDomainStore.totalQueries.get()
      )
    }

    Function("setGuardianCategoryConfigs") { adult: Boolean, malware: Boolean, ads: Boolean, violence: Boolean ->
      GuardianDomainStore.setCategoryConfigs(context, adult, malware, ads, violence)
    }

    Function("setGuardianCustomLists") { allowlist: List<String>, blocklist: List<String> ->
      GuardianDomainStore.updateCustomLists(context, allowlist, blocklist)
    }

    Function("resetGuardianStats") {
      GuardianDomainStore.resetStats(context)
    }

    Function("setGuardianDnsServer") { primaryIp: String, secondaryIp: String, label: String ->
      GuardianDomainStore.setUpstreamDns(context, primaryIp, secondaryIp, label)
      true
    }

    Function("getGuardianDnsServer") {
      val (primary, secondary, label) = GuardianDomainStore.getUpstreamDns(context)
      mapOf(
        "primaryIp" to primary,
        "secondaryIp" to secondary,
        "label" to label
      )
    }

    Function("getPrivateDnsStatus") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        try {
          val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? android.net.ConnectivityManager
          val network = cm?.activeNetwork
          val lp = if (network != null) cm.getLinkProperties(network) else null
          val isActive = lp?.isPrivateDnsActive ?: false
          val serverName = lp?.privateDnsServerName ?: ""
          mapOf(
            "supported" to true,
            "isActive" to isActive,
            "serverName" to serverName
          )
        } catch (e: Exception) {
          mapOf("supported" to true, "isActive" to false, "serverName" to "")
        }
      } else {
        mapOf("supported" to false, "isActive" to false, "serverName" to "")
      }
    }

    Function("openPrivateDnsSettings") {
      try {
        val intent = Intent(android.provider.Settings.ACTION_WIRELESS_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        try {
          val fallback = Intent(android.provider.Settings.ACTION_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(fallback)
          true
        } catch (_: Exception) {
          false
        }
      }
    }

    AsyncFunction("verifyDnsBlocking") { domain: String ->
      try {
        val addr = java.net.InetAddress.getByName(domain)
        val ip = addr.hostAddress ?: ""
        val isBlocked = ip == "0.0.0.0" || ip == "::" || ip == "127.0.0.1"
        mapOf(
          "domain" to domain,
          "resolvedIp" to ip,
          "blocked" to isBlocked,
          "status" to if (isBlocked) "blocked" else "resolved"
        )
      } catch (e: Exception) {
        mapOf(
          "domain" to domain,
          "resolvedIp" to "",
          "blocked" to true,
          "status" to "nxdomain"
        )
      }
    }

    Function("hasWriteSecureSettings") {
      PaymentAppSecurityController.hasWriteSecureSettings(context)
    }

    Function("isPaymentAppProtectionActive") {
      PaymentAppSecurityController.isPaymentAppActive
    }

    Function("setAccessibilityServiceEnabled") { enabled: Boolean ->
      PaymentAppSecurityController.setAccessibilityEnabled(context, enabled)
    }

    Function("setAutoPauseA11yOnPayment") { enabled: Boolean ->
      AppBlockerPrefs.setAutoPauseA11yOnPayment(context, enabled)
    }

    Function("isAutoPauseA11yOnPayment") {
      AppBlockerPrefs.isAutoPauseA11yOnPayment(context)
    }

    Function("pauseAccessibilityForPayment") {
      PaymentAppSecurityController.pauseAccessibilityForPayment(context)
    }

    Function("isAccessibilityServiceEnabled") {
      PaymentAppSecurityController.isAccessibilityEnabled(context)
    }

    Function("isPackageBlocked") { packageName: String ->
      val blocked = AppBlockerPrefs.getBlockedPackages(context)
      if (!blocked.contains(packageName)) {
        // App is NOT sealed / in blocklist -> NEVER BLOCKED!
        false
      } else if (AppBlockerPrefs.isPackageTemporarilyAllowed(context, packageName)) {
        // Sealed app, but user has an active focus pass -> ALLOWED
        false
      } else {
        // Sealed app with no pass -> BLOCKED
        true
      }
    }
  }

  private fun drawableToBase64Png(drawable: Drawable): String {
    val size = 96
    val bitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
      Bitmap.createScaledBitmap(drawable.bitmap, size, size, true)
    } else {
      val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bmp)
      drawable.setBounds(0, 0, canvas.width, canvas.height)
      drawable.draw(canvas)
      bmp
    }
    val stream = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)
    return Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
  }

  private data class ParsedUsageWindow(
    val appMs: Map<String, Long>,
    val appOpens: Map<String, Int>,
    val hourlyMs: LongArray,
    val targetHourlyMs: LongArray,
    val targetHourlyOpens: IntArray,
    val keyguardHiddenCount: Int,
    val screenInteractiveCount: Int
  )

  private fun resolveAppLabel(pm: PackageManager, pkg: String): String {
    return try {
      val ai = pm.getApplicationInfo(pkg, PackageManager.MATCH_ALL)
      pm.getApplicationLabel(ai).toString().ifBlank { pkg.substringAfterLast('.') }
    } catch (_: Exception) {
      pkg.substringAfterLast('.')
    }
  }

  private fun parseUsageWindow(
    usm: UsageStatsManager,
    pm: PackageManager,
    startMs: Long,
    endMs: Long,
    isToday: Boolean,
    targetPackage: String? = null
  ): ParsedUsageWindow {
    val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val launcherApps = pm.queryIntentActivities(launcherIntent, 0).map { it.activityInfo.packageName }.toSet()
    val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val homePackages = pm.queryIntentActivities(homeIntent, 0).map { it.activityInfo.packageName }.toSet()

    val appMs = HashMap<String, Long>()
    val appOpens = HashMap<String, Int>()
    val hourlyMs = LongArray(24) { 0L }
    val targetHourlyMs = LongArray(24) { 0L }
    val targetHourlyOpens = IntArray(24) { 0 }
    var keyguardHiddenCount = 0
    var screenInteractiveCount = 0

    var currentPkg: String? = null
    var currentStartMs = 0L
    val resumedComponents = HashMap<String, HashSet<String>>()
    val calHr = Calendar.getInstance()

    fun addDurationAcrossHours(pkg: String, fromMs: Long, toMs: Long) {
      var cursor = fromMs
      while (cursor < toMs) {
        calHr.timeInMillis = cursor
        val h = calHr.get(Calendar.HOUR_OF_DAY).coerceIn(0, 23)
        calHr.set(Calendar.MINUTE, 59)
        calHr.set(Calendar.SECOND, 59)
        calHr.set(Calendar.MILLISECOND, 999)
        val endOfHour = (calHr.timeInMillis + 1L).coerceAtMost(toMs)
        val chunk = (endOfHour - cursor).coerceAtLeast(0L)
        hourlyMs[h] += chunk
        if (targetPackage != null && pkg == targetPackage) {
          targetHourlyMs[h] += chunk
        }
        cursor = endOfHour
      }
    }

    fun closeSession(closeTs: Long) {
      val pkg = currentPkg ?: return
      val safeClose = closeTs.coerceIn(startMs, endMs)
      if (currentStartMs > 0L && safeClose > currentStartMs) {
        val dur = safeClose - currentStartMs
        appMs[pkg] = (appMs[pkg] ?: 0L) + dur
        addDurationAcrossHours(pkg, currentStartMs, safeClose)
      }
      currentPkg = null
      currentStartMs = 0L
    }

    try {
      // Look back up to 2 hours before startMs so sessions spanning midnight are seeded accurately
      val lookbackStartMs = (startMs - 2L * 60L * 60L * 1000L).coerceAtLeast(0L)
      val events = usm.queryEvents(lookbackStartMs, endMs)
      val ev = UsageEvents.Event()
      while (events.hasNextEvent()) {
        events.getNextEvent(ev)
        val pkg = ev.packageName ?: continue
        val ts = ev.timeStamp
        when (ev.eventType) {
          UsageEvents.Event.KEYGUARD_HIDDEN -> if (ts >= startMs) keyguardHiddenCount++
          UsageEvents.Event.SCREEN_INTERACTIVE -> if (ts >= startMs) screenInteractiveCount++
          UsageEvents.Event.SCREEN_NON_INTERACTIVE,
          17, // KEYGUARD_SHOWN
          UsageEvents.Event.DEVICE_SHUTDOWN -> {
            resumedComponents.clear()
            closeSession(ts)
          }
          UsageEvents.Event.ACTIVITY_RESUMED -> {
            val cls = ev.className ?: ""
            resumedComponents.getOrPut(pkg) { HashSet() }.add(cls)
            if (pkg != currentPkg) {
              closeSession(ts)
              val isTrackedUserApp =
                launcherApps.contains(pkg) &&
                  pkg != context.packageName &&
                  pkg != "com.android.systemui" &&
                  !homePackages.contains(pkg)
              if (isTrackedUserApp) {
                currentPkg = pkg
                currentStartMs = ts.coerceIn(startMs, endMs)
                if (ts >= startMs) {
                  appOpens[pkg] = (appOpens[pkg] ?: 0) + 1
                  if (targetPackage != null && pkg == targetPackage) {
                    calHr.timeInMillis = ts
                    val h = calHr.get(Calendar.HOUR_OF_DAY).coerceIn(0, 23)
                    targetHourlyOpens[h]++
                  }
                }
              }
            }
          }
          UsageEvents.Event.ACTIVITY_PAUSED,
          UsageEvents.Event.ACTIVITY_STOPPED -> {
            val cls = ev.className ?: ""
            val activeSet = resumedComponents[pkg]
            if (activeSet != null) {
              activeSet.remove(cls)
              if (activeSet.isEmpty()) {
                resumedComponents.remove(pkg)
              }
            }
            if (pkg == currentPkg && !resumedComponents.containsKey(pkg)) {
              closeSession(ts)
            }
          }
        }
      }
    } catch (e: Exception) {
      Log.w(TAG, "Error in parseUsageWindow: ${e.message}")
    }

    if (isToday && currentPkg != null) {
      val pmSys = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
      if (pmSys?.isInteractive == true) {
        closeSession(endMs)
      }
    }

    return ParsedUsageWindow(
      appMs = appMs,
      appOpens = appOpens,
      hourlyMs = hourlyMs,
      targetHourlyMs = targetHourlyMs,
      targetHourlyOpens = targetHourlyOpens,
      keyguardHiddenCount = keyguardHiddenCount,
      screenInteractiveCount = screenInteractiveCount
    )
  }
}
