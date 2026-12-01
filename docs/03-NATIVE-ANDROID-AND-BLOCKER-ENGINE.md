# 03 — Native Android & Blocker Engine Architecture

This document covers the native Android subsystem, the `expo-app-blocker` Expo Module bridge, the TypeScript `BlockerEngine` wrapper, the Accessibility & Reels/Shorts detection pipeline, overlay/eye-protection systems, Guardian VPN, notification suppression, payment app security, alarms, wake-word/voice services, and native `SharedPreferences` & `AndroidManifest.xml` configuration.

---

## 1. JS ↔ Kotlin Expo Module Bridge (`ExpoAppBlockerModule`)

The JS/TS layer communicates with the native Android blocker via [`node_modules/expo-app-blocker/src/index.ts`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/src/index.ts) (types in [`ExpoAppBlocker.types.ts`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/src/ExpoAppBlocker.types.ts)), which calls `requireNativeModule("ExpoAppBlocker")` backed by [`ExpoAppBlockerModule.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/ExpoAppBlockerModule.kt).

On the application side, [`src/services/blocker/blocker-engine.ts`](file:///c:/Users/acer/Desktop/neuro_ninja/src/services/blocker/blocker-engine.ts) exposes a singleton `blockerEngine` (`BlockerEngine`) that wraps `expo-app-blocker`, caches app icons in memory (`iconCache`), persists user selections via `loadNinjaSettings` / `saveNinjaSettings`, and syncs native intercepts (`recordIntercept`, `recordEarnedUnlock`).

### Lifecycle & Activity Hooks
- `OnCreate`: Automatically calls `AppBlockerService.start(context)`.
- `OnActivityResult`: Listens for `requestCode == 9901` and `resultCode == Activity.RESULT_OK` to auto-start `GuardianVpnService.start(context)` after VPN authorization.

### Permissions & Settings Methods
| JS Wrapper (`index.ts`) | Native Method (`ExpoAppBlockerModule`) | Type | Behavior |
|---|---|---|---|
| `getPermissionStatus()` | `checkOverlayPermission`, `checkUsageStatsPermission`, `checkNotificationPermission`, `checkAccessibilityPermission`, `isNotificationListenerGranted`, `checkBatteryOptimizationPermission` | `AsyncFunction` | Checks `Settings.canDrawOverlays`, `AppOpsManager.OPSTR_GET_USAGE_STATS`, `NotificationManagerCompat.areNotificationsEnabled()`, `NinjaAccessibilityService.isRunning` / `ENABLED_ACCESSIBILITY_SERVICES`, `NotificationManagerCompat.getEnabledListenerPackages`, and `PowerManager.isIgnoringBatteryOptimizations`. |
| `openOverlaySettings()` | `openOverlaySettings` | `Function` | Opens `Settings.ACTION_MANAGE_OVERLAY_PERMISSION` for the app package. |
| `openUsageStatsSettings()` | `openUsageStatsSettings` | `Function` | Opens `Settings.ACTION_USAGE_ACCESS_SETTINGS`. |
| `openAccessibilitySettings()` | `openAccessibilitySettings` | `Function` | Opens `Settings.ACTION_ACCESSIBILITY_SETTINGS`. |
| `isAccessibilityServiceRunning()` | `isAccessibilityServiceRunning` | `Function` | Returns `NinjaAccessibilityService.isRunning`. |
| `requestIgnoreBatteryOptimization()` | `requestIgnoreBatteryOptimization` | `Function` | Launches `Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (fallback: `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`). |
| `getDeviceManufacturer()` | `getDeviceManufacturer` | `Function` | Returns `Build.MANUFACTURER.lowercase()`. |
| `openAutostartSettings()` | `openAutostartSettings` | `Function` | Opens OEM autostart/battery UI for Xiaomi/Redmi/Poco, Oppo/Realme, Vivo/iQOO, OnePlus, Samsung, or falls back to `ACTION_APPLICATION_DETAILS_SETTINGS`. |
| `isNotificationListenerGranted()` | `isNotificationListenerGranted` | `AsyncFunction` | Checks if `context.packageName` is in `NotificationManagerCompat.getEnabledListenerPackages(context)`. |
| `openNotificationListenerSettings()` | `openNotificationListenerSettings` | `Function` | Opens `android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS`. |

### App Blocking, Usage Stats & Recovery Methods
| JS Wrapper (`index.ts`) | Native Method (`ExpoAppBlockerModule`) | Type | Behavior |
|---|---|---|---|
| `getInstalledApps(includeIcons)` | `getInstalledApps` | `AsyncFunction` | Queries `ACTION_MAIN` + `CATEGORY_LAUNCHER` activities (excluding self), optionally encoding 96×96 PNG icons to Base64. |
| `getAppIcon(packageName)` | `getAppIcon` | `AsyncFunction` | Returns Base64 PNG icon for a single package. |
| `setBlockedApps(packageNames)` | `setBlockedApps` | `Function` | Persists blocked package set to `AppBlockerPrefs`. |
| `getBlockedApps()` | `getBlockedApps` | `Function` | Returns persisted blocked package list. |
| `configureAndroid(config)` | `setAndroidConfig` | `Function` | Stores overlay & notification styling (`AndroidConfig`) in `AppBlockerPrefs`. |
| `startMonitoring()` / `stopMonitoring()` | `startMonitoring` / `stopMonitoring` | `Function` | Starts or stops `AppBlockerService`. |
| `temporaryUnlock(minutes, pkg)` | `temporaryUnlockAndroid` | `Function` | Grants global `TemporaryUnlockController` budget, per-package unlock (`AppBlockerPrefs.grantPackageUnlock`), and notifies `AppBlockerService.temporaryUnlock`. |
| `relockApps()` | `relockAndroid` | `Function` | Calls `AppBlockerService.relock(context)` to drop earned time and re-arm blocking. |
| `getRemainingUnlockTime()` | `getRemainingUnlockTimeAndroid` | `Function` | Returns `TemporaryUnlockController.remainingSeconds(context)`. |
| `drainPendingIntercepts()` | `drainPendingIntercepts` | `Function` | Reads and clears `pending_intercepts` JSON array from `AppBlockerPrefs`. |
| `isPackageBlocked(pkg)` | `isPackageBlocked` | `Function` | Checks `blocked_packages` and `isPackageTemporarilyAllowed`. |
| `restartAppForRecovery(deepLink)` | `restartApp` | `Function` | Queues launch/deep-link intent (`FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_CLEAR_TASK`) and calls `Process.killProcess(Process.myPid())`. |
| `getRealUsageStats()` | `getRealUsageStats` | `AsyncFunction` | Queries `UsageStatsManager.queryEvents` for today (midnight to now) + short-form counts. |
| `getWeeklyUsageStats()` | `getWeeklyUsageStats` | `AsyncFunction` | Queries 7-day daily usage, opens, unlocks, and `AppBlockerPrefs` notification counts. |
| `getAppDetailedStats(pkg)` | `getAppDetailedStats` | `AsyncFunction` | Queries 7-day daily + 24-hour today breakdown for a single package. |
| `openAppNotificationSettings(pkg)` | `openAppNotificationSettings` | `Function` | Opens `Settings.ACTION_APP_NOTIFICATION_SETTINGS` for `pkg`. |

### Launcher, HUD, Eye Shield, Reels, Dare, Curfew, VPN & Payment Methods
- **Home Launcher**: `isDefaultLauncher` (`RoleManager.ROLE_HOME` / `CATEGORY_HOME` resolution), `requestDefaultLauncher` (`createRequestRoleIntent(RoleManager.ROLE_HOME)` with `requestCode = 9901`), `openHomeSettings`, `launchApp` (sets 15s transition grace).
- **Floating HUD**: `setFloatingHudEnabled`, `hideFloatingHud`, `isFloatingHudEnabled`, `setMonitoredHudPackages`, `getMonitoredHudPackages`, `setDoomscrollAlertThresholds`.
- **Eye Shield & Study Lock**: `setEyeShieldConfig`, `getEyeShieldConfig`, `openSystemGrayscaleSettings`, `setStudyLockConfig`, `getStudyLockConfig`.
- **Reels & Dare**: `isSurgicalReelsBlockEnabled`, `setSurgicalReelsBlockEnabled`, `getReelDailyBudget`, `setReelDailyBudget`, `getTodayReelsCount`, `getTodayInstagramCount`, `getTodayYoutubeCount`, `getShortFormBreakdown`, `getReelHistory`, `resetTodayReelsCount`, `getBrainStateScore`, `setActiveDare`, `clearActiveDare`, `getActiveDare`.
- **Curfew & Parental PIN**: `setCurfewConfig`, `isCurfewActive`, `setParentalPinHash`, `getParentalPinHash`.
- **Notification Vault**: `getSuppressedNotifications`, `clearSuppressedNotification`, `clearAllSuppressedNotifications`, `setNotificationFilterEnabled`, `isNotificationFilterEnabled`, `getVipPackages`, `setVipPackages`, `isSuppressAllNonVip`, `setSuppressAllNonVip`.
- **Guardian VPN**: `prepareGuardianVpn`, `startGuardianVpn`, `stopGuardianVpn`, `isGuardianVpnActive`, `getGuardianStats`, `setGuardianCategoryConfigs`, `setGuardianCustomLists`, `resetGuardianStats`, `setGuardianDnsServer`, `getGuardianDnsServer`, `getPrivateDnsStatus`, `openPrivateDnsSettings`, `verifyDnsBlocking`.
- **Payment App Security**: `hasWriteSecureSettings`, `isPaymentAppProtectionActive`, `setAccessibilityServiceEnabled`, `isAccessibilityServiceEnabled`.

> **Note on Events**: `addPendingUnlockListener` in `index.ts` is iOS-only (`onPendingUnlockRequest`). On Android, `ExpoAppBlockerModule` uses polling/draining (`drainPendingIntercepts`), while `NinjaLauncherModule` (`NinjaPackageChanged`) and `NinjaVoiceModule` (`NinjaVoiceReady`, `NinjaVoiceEnd`, `NinjaVoiceError`, `NinjaVoiceResult`, `NinjaVoicePartial`) emit `RCTDeviceEventEmitter` events.

---

## 2. Accessibility & Reel/Shorts Detection Pipeline

### `NinjaAccessibilityService` & Config
Configured in [`accessibility_service_config.xml`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/res/xml/accessibility_service_config.xml) and [`NinjaAccessibilityService.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/NinjaAccessibilityService.kt):
- **Event Types**: `TYPE_VIEW_SCROLLED`, `TYPE_WINDOW_STATE_CHANGED`, `TYPE_VIEW_SELECTED`, `TYPE_WINDOW_CONTENT_CHANGED`.
- **Flags**: `FLAG_REPORT_VIEW_IDS`, `canRetrieveWindowContent="true"`, `notificationTimeout="100"`.
- **Monitored Packages**: Union of `DEFAULT_MONITORED_PACKAGES`, `AppBlockerPrefs.getMonitoredHudPackages()`, `AppBlockerPrefs.getBlockedPackages()`, and `packageName`, explicitly excluding `PaymentAppSecurityController.isBankingApp(it)`.

**Event Routing (`onAccessibilityEvent`)**:
1. **Self-app (`com.neuroninja.app`)**: On `TYPE_WINDOW_STATE_CHANGED` for `MainActivity` (or `AppForegroundTracker.isMainActivityResumed`), hides `FloatingHudManager` and `OverlayManager`, syncs `EyeProtectionOverlayManager`, resets `reelTrackerEngine` & `reelDetectionWorker`, and notifies `AppBlockerService.notifyWindowStateChanged`.
2. **Banking/Payment apps**: Immediately hides overlays, resets reel tracking, and invokes `PaymentAppSecurityController.onBankingAppForeground(this, pkg)`.
3. **Transient OS UI**: Ignores `android`, `systemui`, `inputmethod`, `autofill`.
4. **Non-candidate apps**: On `TYPE_WINDOW_STATE_CHANGED`, syncs `EyeProtectionOverlayManager`, resets HUD/reel sessions, and notifies `AppBlockerService`.
5. **Surgical Reels Block**: If `AppBlockerPrefs.isSurgicalReelsBlockEnabled(this)` is `true`, delegates to `SurgicalReelsBlocker.interceptShortVideo(pkg)` and returns early.
6. **Short-Video Event Dispatch**:
   - `TYPE_VIEW_SCROLLED`: Calls `ShortVideoDetector.isValidShortVideoScroll(...)`. If valid, starts watcher, calls `reelTrackerEngine.onPhysicalScroll(pkg)`, and schedules `reelDetectionWorker.scheduleInspect(pkg)`. Otherwise checks `ShortVideoDetector.isFastModalActive(...)` to pause tracking.
   - `TYPE_VIEW_SELECTED`: Calls `reelDetectionWorker.scheduleInspect(pkg)` without canceling dwell timer.
   - `TYPE_WINDOW_STATE_CHANGED`: Resets recycler indices, notifies `AppBlockerService`, and calls `reelDetectionWorker.inspectNow(pkg)`.
   - `TYPE_WINDOW_CONTENT_CHANGED`: Tracks YouTube `RecyclerView`/`ViewPager` index shifts (`fromIndex`, `toIndex`) when no modal is open to detect Litho-based swipes, and calls `reelDetectionWorker.scheduleContentChangedInspect(pkg)` (throttled at 350ms).

### `ShortVideoDetector`
[`ShortVideoDetector.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/ShortVideoDetector.kt) performs view-ID, text/contentDescription, and geometric bounds checks:
- **Platforms**:
  - **Instagram**: Matches `clips_viewer_pager`, `clips_video_container`, `reel_viewer_root`, etc.; rejects `INSTAGRAM_SAFE_INDICATORS` (`direct_thread_layout`, `direct_inbox_header`, `stories_tray`, etc.).
  - **YouTube Shorts**: Requires `hasActiveShortsViewport` (`reel_watch_fragment_root`, `reel_recycler`, etc. with height ≥ 50% of screen and `bottom > screenHeight / 3`); rejects `YOUTUBE_SAFE_INDICATORS` (`results_recycler`, `search_edit_text`, etc.).
  - **TikTok / Musically**: `com.zhiliaoapp.musically`, `tiktok` treated as short-video surfaces.
  - **Snapchat**: `isSnapchatSpotlightActive` checks for `spotlight` signals while excluding `SNAPCHAT_SAFE_INDICATORS` (`chat_input_text_field`, `friends_feed_recycler_view`, etc.).
  - **Facebook**: `isFacebookReelsActive` checks for visible `reels`/`fb_shorts` nodes with height ≥ 65% of screen.
- **Modal / Sheet Suppression (`isFastModalActive`, `isModalOrDrawerOpen`)**: Suppresses reel counting when comment sheets, share sheets, or bottom sheets are open (requiring ≥ 20–28% screen height bounds or ≥ 2 modal cues).
- **Signature Extraction (`extractReelSignature`)**: Builds a `ReelSignature(author, captionPrefix, audioOrDesc, containerKey)` using center-viewport node selection, SeekBar duration regex (`SEEKBAR_DURATION_REGEX`) for YouTube Litho Shorts, and bounded `deepScan` (max depth 25) filtering `CHROME_STOPWORDS`.

### `ReelDetectionWorker`
[`ReelDetectionWorker.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/ReelDetectionWorker.kt) runs on a dedicated `HandlerThread("ReelDetectionWorker", THREAD_PRIORITY_BACKGROUND)`:
- Debounces scroll settle (`SCROLL_SETTLE_DEBOUNCE_MS = 220L`) and content-changed events (350ms throttle).
- Runs an active watcher heartbeat (`WATCHER_HEARTBEAT_MS = 600L`) while in short-video apps.
- On each inspection, checks `isModalOrDrawerOpen` (emitting `onModalStateChanged`), then `isShortVideoSurface` + `extractReelSignature` (emitting `onReelCandidateDetected`), or counts consecutive safe-surface checks (3 explicit safe or 5 general) before stopping the watcher and calling `onSafeSurfaceDetected`.

### `ReelTrackerEngine` (and Legacy `SwipeFilterEngine`)
[`ReelTrackerEngine.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/ReelTrackerEngine.kt) manages dwell-time validation and deduplication on the main thread:
- **Dwell & Debounce**: `MIN_DWELL_MS = 1000L`, `REEL_COMMIT_DEBOUNCE_MS = 800L`, `SCROLL_DEBOUNCE_MS = 500L`, `MODAL_RESUME_COOLDOWN_MS = 900L`, and a 700ms initial surface entrance ignore window.
- **Deduplication**: Maintains `currentSignature` and `recentSignatures` (`ArrayDeque` with `LRU_CACHE_SIZE = 12`). Uses `swipeCounter` (`_#N` suffix) when a physical swipe occurs on blank-metadata Shorts.
- **Commit**: Increments `AppBlockerPrefs.incrementTodayReelsCount(context, pkg)` and invokes `onReelCommitted` → `FloatingHudManager.recordReelWatched`.
- *(Legacy)* [`SwipeFilterEngine.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/SwipeFilterEngine.kt) provides an older `FLING_DEBOUNCE_MS = 700L` / `MIN_DWELL_THRESHOLD_MS = 1500L` counter.

### `SurgicalReelsBlocker`
[`SurgicalReelsBlocker.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/SurgicalReelsBlocker.kt):
- When surgical blocking is enabled, `interceptShortVideo(packageName)` debounces at `BACK_DEBOUNCE_MS = 1800L`, executes `service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)`, and shows a `Toast` informing the user that Reels/Shorts are blocked while regular app features remain accessible.

### `FloatingHudManager`
[`FloatingHudManager.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/FloatingHudManager.kt):
- Renders a draggable Dynamic-Island-style `TYPE_APPLICATION_OVERLAY` pill at top-center (snaps to center or screen edges on release).
- **Compact Pill**: Shows reactive mascot (`🥋` → `⚠️` → `⚔️` → `💀`), session/pass countdown timer, today's platform short-form count (or "Are You Dare" stake status `₹... AT RISK`), and Brain State % (`getBrainStateScore`).
- **Expanded Reality Check Card**: Shows IG/YT/Total breakdown, Kage quote, Brain State `ProgressBar`, `10s Zen Breath` guided exercise, `Leave App Now` (`CATEGORY_HOME`), `Eye Shield` (`EYE_SAFE`) / `Grayscale` (`LOW_DOPAMINE`) quick toggles, and `Return to NeuroNinja Dojo`.
- **Auto-Triggers**: `checkAutoEyeShield` activates `EyeProtectionOverlayManager.setAutoDoomscrollActive` when `auto_shield_on_scroll_limit` is enabled and session/daily count reaches `auto_shield_scroll_limit`. `checkAlertNudge` triggers a 160ms vibration every `doomscroll_alert_scrolls`.

---

## 3. Core Enforcement, Shielding & Background Services

### App Blocking & Mindful Gates (`AppBlockerService`, `OverlayManager`, `TemporaryUnlockController`)
- [`AppBlockerService.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/AppBlockerService.kt) is a `specialUse` foreground service (notification ID `9001`, channel `expo_app_blocker_channel`) running a 200ms `Handler` poll loop (`POLL_INTERVAL_MS = 200L`) alongside 0ms push callbacks from `NinjaAccessibilityService` (`handleWindowStateChanged`).
- **Foreground Detection**: `getCurrentForegroundPackage()` checks `UsageStatsManager.queryUsageStats(INTERVAL_BEST, ...)` within 3.5s, falling back to `UsageEvents` (`ACTIVITY_RESUMED`, `MOVE_TO_FOREGROUND`, `USER_INTERACTION`) over a 4s lookback.
- **Earned-Time Consumption**: While inside a blocked app with an active pass (`isPackageTemporarilyAllowed`), `AppBlockerService` deducts elapsed ms via `AppBlockerPrefs.consumeInAppMs` and `TemporaryUnlockController.consume`. Leaving the app freezes the budget; exhausting it triggers `enforceBlock(foreground, BlockReason.EXPIRED)`.
- **Block Enforcement (`enforceBlock`)**:
  1. [`OverlayManager.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/OverlayManager.kt) displays a full-screen `TYPE_APPLICATION_OVERLAY` shield (configured via `AndroidConfig`, with optional spinner and an `Exit to Home` button; auto-dismisses after 3.5s safety timeout) and deep-links to `${scheme}://blocked?app=...&package=...&reason=...` (`BlockReason`: `opened`, `expired`, `curfew`, `quota`).
  2. Posts a high-priority notification (`BLOCKED_NOTIFICATION_ID = 9002`, channel `expo_app_blocker_blocked`, 4s timeout).
  3. Calls `AppBlockerPrefs.appendIntercept` (debounced at 2s, max 200 items) for JS to drain via `drainPendingIntercepts()`.

### Eye Protection & Grayscale (`EyeProtectionOverlayManager`)
[`EyeProtectionOverlayManager.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/EyeProtectionOverlayManager.kt):
- Draws a full-screen non-touchable (`FLAG_NOT_TOUCHABLE | FLAG_NOT_FOCUSABLE`) veil using `TYPE_APPLICATION_OVERLAY` (or `TYPE_ACCESSIBILITY_OVERLAY` fallback).
- **Modes**: `EYE_SAFE` (warm amber blue-light filter `argb(alpha, 218, 124, 34)`) and `LOW_DOPAMINE` (matte charcoal-amber `argb(alpha, 38, 34, 28)`).
- **Hardware Grayscale**: If `WRITE_SECURE_SETTINGS` is granted, `LOW_DOPAMINE` toggles `accessibility_display_daltonizer_enabled = 1` and `accessibility_display_daltonizer = 0` (Monochromacy).
- **Safety**: Automatically hides whenever a banking/UPI package is in the foreground.

### Guardian VPN (`GuardianVpnService`, `GuardianDomainStore`, `DnsPacket`)
- [`GuardianVpnService.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/GuardianVpnService.kt) establishes a local TUN interface (`10.0.0.2/32`, DNS `10.0.0.2`, MTU `1500`, optional `fd00::2/128`) as a foreground service (`NOTIFICATION_ID = 9901`, channel `guardian_vpn_channel`).
- **DNS Loop (`runDnsLoop`)**: Reads raw IPv4 UDP packets on port 53, parses DNS queries with [`DnsPacket.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/DnsPacket.kt), and evaluates domains via [`GuardianDomainStore.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/GuardianDomainStore.kt):
  1. Custom allowlist (highest priority).
  2. Custom parental blocklist.
  3. Pre-compiled threat sets: `MALWARE_PHISHING_DOMAINS`, `ADULT_DOMAINS`, `GRAPHIC_VIOLENCE_DOMAINS`, `ADS_TRACKER_DOMAINS` (with subdomain suffix matching).
- **Response Handling**: Blocked domains receive a synthetic RFC 1035 DNS response (`0.0.0.0` for `TYPE_A`, `::` for `TYPE_AAAA`, TTL 300s). Allowed domains are forwarded asynchronously on a 4-thread pool (`forwardExecutor`) via a `protect()`-ed `DatagramSocket` to the configured upstream DNS (default: AdGuard DNS Family `94.140.14.15` / `94.140.15.16`).

### Notification Listener & Vault (`NinjaNotificationListener`, `SuppressedNotificationStore`)
- [`NinjaNotificationListener.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/NinjaNotificationListener.kt) extends `NotificationListenerService`.
- Skips self, ongoing notifications, VIP packages (`DEFAULT_VIP_PACKAGES` + user VIPs), and crucial system packages (`telecom`, `dialer`, `incallui`, `emergency`, `alarm`, `deskclock`).
- Records per-app/hourly notification counts via `AppBlockerPrefs.recordNotificationPosted`.
- When filtering is enabled and (`suppressAllNonVip` or `pkg in blockedPackages`), cancels and snoozes (24h) the notification, stores it in [`SuppressedNotificationStore.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/SuppressedNotificationStore.kt) (max 300 deduplicated items), and updates either `AppBlockerService`'s foreground notification or its own digest (`SUMMARY_NOTIFICATION_ID = 8801`, deep-linking to `neuroninja://notifications`).

### Payment App Security (`PaymentAppSecurityController`)
- [`PaymentAppSecurityController.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/PaymentAppSecurityController.kt) detects banking/UPI/fintech apps (`AppBlockerPrefs.BANKING_PACKAGES` + keyword matching for `paisa.user`, `phonepe`, `paytm`, `upi`, `bhim`, `cred.app`, `groww`, `zerodha`, `irctc`, etc.).
- On foreground: hides `FloatingHudManager` and `OverlayManager`. If `WRITE_SECURE_SETTINGS` is granted, removes `NinjaAccessibilityService` from `ENABLED_ACCESSIBILITY_SERVICES` and restores it on exit; otherwise posts a persistent "Secure Payment Mode Active" notification (`NOTIFICATION_ID = 9005`, channel `payment_safety_channel`).
- Note: [`MainActivity.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/MainActivity.kt) also calls `PaymentAppSecurityController.setAccessibilityEnabled(this, false)` in `onResume()`.

### Alarms, Wake Word, Launcher & Finance Native Modules (`com.neuroninja.app`)
- **Alarms**:
  - [`NinjaAlarmModule.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaAlarmModule.kt) (`NinjaAlarmSchedulerHelper`) schedules exact alarms via `AlarmManager.setAlarmClock` (fallback `setAndAllowWhileIdle`).
  - [`NinjaAlarmReceiver.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaAlarmReceiver.kt) acquires a 15s `PARTIAL_WAKE_LOCK`, starts [`NinjaAlarmAudioService.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaAlarmAudioService.kt) (`USAGE_ALARM`, looping `zen_bell`/`digital_pulse`/`gentle_rise`/`sensei_call`), posts a `CATEGORY_ALARM` full-screen intent notification (`neuroninja://alarms/ring?...`), and launches `MainActivity` (`setShowWhenLocked`/`setTurnScreenOn` when `intent.data?.host == "alarms"`).
  - [`NinjaAlarmBootReceiver.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaAlarmBootReceiver.kt) reschedules persisted alarms on `BOOT_COMPLETED`, `TIME_CHANGED`, `TIMEZONE_CHANGED`, and `ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`.
- **Wake Word & Speech**:
  - [`NinjaWakeWordService.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaWakeWordService.kt) runs a `microphone` foreground service (`NOTIFICATION_ID = 4092`, channel `neuroninja_wakeword`) holding a `PARTIAL_WAKE_LOCK`.
  - [`OpenWakeWordEngine.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/OpenWakeWordEngine.kt) runs a 3-stage ONNX Runtime pipeline (`melspectrogram.onnx` → `embedding_model.onnx` → built-in classifier or `custom_wake_profile.json` cosine similarity with 80 Hz high-pass filter, adaptive noise floor, and 2-frame sustained hit verification).
  - [`NinjaOfflineSpeechModule.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaOfflineSpeechModule.kt) provides Sherpa-ONNX offline TTS, STT, VAD, and KWS; [`NinjaVoiceModule.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaVoiceModule.kt) wraps Android `SpeechRecognizer`.
- **Launcher & Finance**:
  - [`MainActivity.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/MainActivity.kt) handles `CATEGORY_HOME` intents by routing to `neuroninja://focus/ghost-launcher`, and [`NinjaLauncherModule.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaLauncherModule.kt) enumerates launchable apps and emits `NinjaPackageChanged`.
  - [`NinjaFinanceNotificationListener.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaFinanceNotificationListener.kt) & [`NinjaFinanceCaptureModule.kt`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/java/com/neuroninja/app/NinjaFinanceCaptureModule.kt) queue non-OTP financial notifications (`FINANCE_HINTS`) and query `content://sms/inbox`.

---

## 4. Native `SharedPreferences` State & `AndroidManifest.xml`

### `SharedPreferences` Stores & Keys
| File (`PREFS_NAME`) | Managed By | Key / Prefix | Purpose |
|---|---|---|---|
| `expo_app_blocker_prefs` | `AppBlockerPrefs`, `TemporaryUnlockController` | `blocked_packages`, `transition_grace_until_ms`, `pkg_unlock_expires_<pkg>`, `pkg_budget_remaining_ms_<pkg>`, `temporary_unlock_remaining_ms` | App blocklist, 15s transition grace, per-package and global earned-time budgets. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `pending_intercepts`, `last_intercept_ts` | Debounced (2s) queue of up to 200 OS-level block events drained by JS. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `overlay_*`, `notification_title`, `notification_text` | Native overlay and notification styling from `AndroidConfig`. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `floating_hud_enabled`, `monitored_hud_packages`, `doomscroll_alert_minutes`, `doomscroll_alert_scrolls` | Floating HUD state, monitored packages, and nudge thresholds. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `surgical_reels_block`, `reel_daily_budget`, `today_reels_count`, `today_instagram_count`, `today_youtube_count`, `today_other_count`, `last_reel_date`, `reel_history_json` | Surgical Reels block toggle, daily budget, platform counts, and 30-day JSON history. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `active_dare_id`, `active_dare_stake`, `active_dare_target`, `active_dare_status`, `active_dare_title` | "Are You Dare" real-money commitment state. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `eye_shield_enabled`, `eye_shield_mode`, `eye_shield_intensity`, `all_app_child_shield`, `auto_shield_on_scroll_limit`, `auto_shield_scroll_limit`, `auto_shield_limit_scope` | Eye Shield & Low-Dopamine configuration and auto-trigger thresholds. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `study_lock_enabled`, `study_lock_allowed_pkgs`, `study_lock_expires_ms` | Study Lock mode allowlist and expiry. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `curfew_enabled`, `curfew_start_minutes`, `curfew_end_minutes`, `curfew_strict`, `parental_pin_hash` | Bedtime curfew window and parental PIN hash. |
| `expo_app_blocker_prefs` | `AppBlockerPrefs` | `vip_packages`, `notification_filter_enabled`, `suppress_all_non_vip` | Notification suppression rules and VIP bypass list. |
| `guardian_notif_stats` | `AppBlockerPrefs` | `seen_<date>`, `total_<date>`, `app_<date>_<pkg>`, `hr_<date>_<pkg>_<hr>` | Deduplicated daily and hourly notification telemetry. |
| `guardian_domain_prefs` | `GuardianDomainStore` | `custom_blocklist`, `custom_allowlist`, `block_adult`, `block_malware`, `block_ads`, `block_violence`, `stat_*`, `upstream_*` | Guardian VPN domain rules, counters, and upstream DNS config. |
| `neuroninja_suppressed_notifications` | `SuppressedNotificationStore` | `stored_suppressed_items` | JSON array of up to 300 deduplicated suppressed notifications. |
| `neuroninja_native_alarms` | `NinjaAlarmSchedulerHelper` | `<alarmId>` | JSON records of scheduled alarms for boot/time-change rescheduling. |
| `ninja_finance_capture` | `NinjaFinanceNotificationListener` | `pending_notifications_json` | Queue of up to 100 captured financial notifications. |

### `AndroidManifest.xml` Declarations
From [`android/app/src/main/AndroidManifest.xml`](file:///c:/Users/acer/Desktop/neuro_ninja/android/app/src/main/AndroidManifest.xml) and [`node_modules/expo-app-blocker/android/src/main/AndroidManifest.xml`](file:///c:/Users/acer/Desktop/neuro_ninja/node_modules/expo-app-blocker/android/src/main/AndroidManifest.xml):
- **Key Permissions**: `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `PACKAGE_USAGE_STATS`, `SYSTEM_ALERT_WINDOW`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, `SCHEDULE_EXACT_ALARM`, `USE_FULL_SCREEN_INTENT`, `WAKE_LOCK`, `RECORD_AUDIO`, `QUERY_ALL_PACKAGES`.
- **Services**:
  - `expo.modules.appblocker.AppBlockerService` (`foregroundServiceType="specialUse"`)
  - `expo.modules.appblocker.NinjaAccessibilityService` (`BIND_ACCESSIBILITY_SERVICE`)
  - `expo.modules.appblocker.GuardianVpnService` (`BIND_VPN_SERVICE`)
  - `expo.modules.appblocker.NinjaNotificationListener` (`BIND_NOTIFICATION_LISTENER_SERVICE`)
  - `.NinjaFinanceNotificationListener` (`BIND_NOTIFICATION_LISTENER_SERVICE`)
  - `.NinjaWakeWordService` (`foregroundServiceType="microphone"`)
- **Receivers**:
  - `expo.modules.appblocker.BootReceiver` (`BOOT_COMPLETED` → starts `AppBlockerService` & re-cycles `NinjaNotificationListener`)
  - `.NinjaAlarmReceiver` (alarm trigger)
  - `.NinjaAlarmBootReceiver` (`BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED`, `ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`)

---

## 5. Architecture & Event-Flow Diagrams

### Native Subsystem Architecture

```mermaid
flowchart TB
  subgraph JS["JS / TypeScript Layer"]
    BE["BlockerEngine (blocker-engine.ts)"]
    Bridge["expo-app-blocker (index.ts)"]
    BE --> Bridge
  end

  subgraph ExpoMod["ExpoAppBlockerModule (Kotlin)"]
    Mod["ExpoAppBlockerModule.kt"]
    Prefs["AppBlockerPrefs / SharedPreferences"]
    Bridge --> Mod
    Mod <--> Prefs
  end

  subgraph Services["Background & System Services"]
    ABS["AppBlockerService (200ms poll + FGS 9001)"]
    NAS["NinjaAccessibilityService (0ms push + A11y)"]
    NNL["NinjaNotificationListener"]
    GVS["GuardianVpnService (TUN DNS 10.0.0.2)"]
    NWS["NinjaWakeWordService + OpenWakeWordEngine"]
    NAR["NinjaAlarmReceiver + NinjaAlarmAudioService"]
  end

  subgraph Managers["Overlays & Controllers"]
    OM["OverlayManager (Block Shield)"]
    FHM["FloatingHudManager (Dynamic Island Pill)"]
    EPM["EyeProtectionOverlayManager (Veil + Daltonizer)"]
    PAS["PaymentAppSecurityController"]
  end

  Mod --> ABS
  Mod --> GVS
  NAS --> ABS
  ABS --> OM
  ABS --> FHM
  ABS --> EPM
  ABS --> PAS
  NAS --> PAS
  NAS --> EPM
  NNL --> Prefs
  GVS --> Prefs
```

### Accessibility & Reel Detection Pipeline

```mermaid
sequenceDiagram
  participant OS as Android Accessibility
  participant NAS as NinjaAccessibilityService
  participant SVD as ShortVideoDetector
  participant SRB as SurgicalReelsBlocker
  participant RDW as ReelDetectionWorker (Bg Thread)
  participant RTE as ReelTrackerEngine (Main Thread)
  participant HUD as FloatingHudManager

  OS->>NAS: onAccessibilityEvent(event)
  alt Banking / Payment App
    NAS->>HUD: hide()
    NAS->>OS: PaymentAppSecurityController.onBankingAppForeground()
  else Surgical Reels Block Enabled
    NAS->>SRB: interceptShortVideo(pkg)
    SRB->>OS: performGlobalAction(GLOBAL_ACTION_BACK)
  else TYPE_VIEW_SCROLLED (Short-Video App)
    NAS->>SVD: isValidShortVideoScroll(pkg, source, class, root)
    SVD-->>NAS: true
    NAS->>RTE: onPhysicalScroll(pkg)
    NAS->>RDW: scheduleInspect(pkg) (220ms debounce)
    RDW->>SVD: isModalOrDrawerOpen(pkg, root)
    alt Modal Open
      RDW->>RTE: onModalOpened(pkg) (PAUSED_MODAL)
    else Short-Video Surface
      RDW->>SVD: extractReelSignature(pkg, root)
      RDW->>RTE: onReelCandidate(pkg, signature)
      Note over RTE: Wait MIN_DWELL_MS (1000ms) & deduplicate LRU(12)
      RTE->>HUD: recordReelWatched(pkg, totalToday, sessionCount)
    end
  end
```
