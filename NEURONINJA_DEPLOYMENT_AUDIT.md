# NeuroNinja — Native Android & EAS Deployment Audit

**Date:** 2026-12-04  
**App Name:** NeuroNinja  
**Package / Application ID:** `com.neuroninja.app`  
**Current Version:** `1.0.2` (`versionCode: 3` in `android/app/build.gradle`)  
**Target:** Google Play Internal Testing -> Closed Testing -> Production

---

## 1. Existing Project Architecture

- **Framework:** Expo SDK `~58.0.23` + React Native `0.88.1` + React `19.3.0` (`newArchEnabled=true`, `hermesEnabled=true`, `reactCompiler: true`, `typedRoutes: true`).
- **Routing:** `expo-router` (`~58.0.30`) under `src/app/`.
- **Local AI & Media:** `llama.rn` (`^0.13.0-rc.12`), `expo-sqlite`, `@shopify/react-native-skia`, `expo-camera`, `expo-audio`, `expo-sensors`, `expo-notifications`, `expo-app-blocker` (`^0.1.77`, locally patched via `scripts/apply-patches.js`).
- **Telemetry & Backend:** `@react-native-firebase/app`, `analytics`, `crashlytics`, `perf`, `messaging`, `remote-config` (`^27.2.0`), `@sentry/react-native` (`~8.28.1`), `posthog-react-native` (`^5.0.1`).

---

## 2. Native Android Customization Inventory

### A. Custom Kotlin Files (`android/app/src/main/java/com/neuroninja/app/`)
17 custom Kotlin modules/services/receivers + customized `MainActivity.kt` and `MainApplication.kt`:
- **Alarm & Audio:** `NinjaAlarmAudioService.kt`, `NinjaAlarmBootReceiver.kt`, `NinjaAlarmModule.kt`, `NinjaAlarmPackage.kt`, `NinjaAlarmReceiver.kt`
- **Finance Auto-Capture & OCR:** `NinjaFinanceCaptureModule.kt`, `NinjaFinanceNotificationListener.kt`, `NinjaFinancePackage.kt`, `NinjaReceiptOcrModule.kt`
- **Ghost Launcher:** `NinjaLauncherModule.kt`, `NinjaLauncherPackage.kt`
- **Offline Speech & Wake Word:** `NinjaOfflineSpeechModule.kt`, `NinjaOfflineSpeechPackage.kt`, `NinjaVoiceModule.kt`, `NinjaWakeWordService.kt`, `OpenWakeWordEngine.kt`, `VoiceTextNormalizer.kt`
- **`MainApplication.kt`:** Registers `NinjaAlarmPackage()`, `NinjaFinancePackage()`, `NinjaLauncherPackage()`, `NinjaOfflineSpeechPackage()`.
- **`MainActivity.kt`:** Handles `ROLE_HOME` launcher deep-link (`neuroninja://focus/ghost-launcher`), lock-screen flags (`setShowWhenLocked`, `setTurnScreenOn` for `alarms`), foreground blocker sync (`AppForegroundTracker`, `FloatingHudManager`, `OverlayManager`, `PaymentAppSecurityController`), and `ROLE_HOME` back-press handling.

### B. Patched Third-Party Modules (`scripts/apply-patches.js` via `postinstall`)
- `patches/expo-app-blocker/*`: Syncs custom Kotlin blocker/VPN/accessibility/notification-listener classes, `accessibility_service_config.xml`, `AndroidManifest.xml`, and `index.ts.patchfile` into `node_modules/expo-app-blocker`.
- `llama.rn`: Enables `buildFeatures { buildConfig true }` for AGP 9+.

### C. Gradle, ProGuard & Manifest Customizations
- `android/app/build.gradle`:
  - `implementation("com.google.mlkit:text-recognition:16.0.1")`
  - `packagingOptions.jniLibs.pickFirsts += ['**/libonnxruntime.so']`
  - Windows `cmake.buildStagingDirectory file("C:/nn_cxx")` to avoid 260-char MAX_PATH errors
  - `keystore.properties` conditional release signing (falls back to `debug.keystore` locally if absent; EAS manages release keystore in cloud builds)
- `android/app/proguard-rules.pro`: Keep rules for `com.neuroninja.app.**`, `com.k2fsa.sherpa.onnx.**`, `ai.onnxruntime.**`, `com.rnllama.**`, `com.google.mlkit.**`.
- `android/app/src/main/AndroidManifest.xml`:
  - Permissions: `QUERY_ALL_PACKAGES`, `PACKAGE_USAGE_STATS`, `SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `USE_FULL_SCREEN_INTENT`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, `CAMERA`, `ACTIVITY_RECOGNITION`, `READ_CALENDAR`, `WRITE_CALENDAR`, `READ_CONTACTS`, `RECORD_AUDIO`.
  - Services & Receivers: `NinjaWakeWordService` (`microphone`), `AppBlockerService` (`specialUse` + `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`), `NinjaNotificationListener` & `NinjaFinanceNotificationListener` (`BIND_NOTIFICATION_LISTENER_SERVICE`), `BootReceiver`, `NinjaAlarmReceiver`, `NinjaAlarmBootReceiver`.
  - Launcher `<intent-filter>` (`CATEGORY_HOME`, `CATEGORY_DEFAULT`) and `neuroninja://` `<intent-filter>`.
- **Config Plugins:** `./plugins/withNotificationIcons.js` (notification small/large icons & accent color).

---

## 3. Prebuild Safety & Build Blockers Identified

1. **BLOCKER — `/android` is gitignored without a full native config plugin:**
   - `.gitignore` excludes `/android`. Because `app.json` only registers `./plugins/withNotificationIcons`, running `eas build` (which runs `expo prebuild --clean` when `/android` is absent) would lose all 17 Kotlin files, `MainActivity.kt`, `MainApplication.kt` packages, ML Kit dependency, `libonnxruntime.so` pickFirst, ProGuard rules, and custom Manifest services/receivers.
   - **Resolution:** Add `./plugins/withNeuroNinjaNative.js` + tracked `native-android/` sources so `expo prebuild --clean` reproduces the native Android project deterministically.
2. **Missing `expo-updates` & OTA Configuration:**
   - `expo-updates` is not installed in `package.json`, `runtimeVersion` is unset in `app.json`, and `eas.json` profiles lack `channel` fields.
3. **Incomplete `eas.json` / `app.json` EAS Metadata:**
   - `app.json` lacks `extra.eas.projectId` and `android.versionCode`.
   - `eas.json` has `appVersionSource: "local"` and empty `submit.production: {}` (should specify `android.track: "internal"`).
4. **Cloud Environment Variables:**
   - `.env.local` is gitignored; `EXPO_PUBLIC_SENTRY_DSN` and `EXPO_PUBLIC_POSTHOG_API_KEY` must be configured in EAS Environment Variables for `preview` and `production` builds.

---

## 4. Build Readiness & Release Safety

- **Gradle / SDK:** Gradle `9.4.1`, `android.enableMinifyInReleaseBuilds=true` (R8 enabled), `android.enablePngCrunchInReleaseBuilds=true`.
- **Secrets Check:** `.env*`, `*.keystore`, `*.jks`, and `keystore.properties` are gitignored. Never commit Google Play Service Account JSON or Firebase Admin private keys.
- **Play Policy Implications:** Sensitive permissions (`AccessibilityService`, `VpnService`, `QUERY_ALL_PACKAGES`, `PACKAGE_USAGE_STATS`, `BIND_NOTIFICATION_LISTENER_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `USE_FULL_SCREEN_INTENT`, `SCHEDULE_EXACT_ALARM`) have Prominent Disclosures in-app and declaration guidance in `docs/PLAY_STORE_DECLARATIONS.md`. Note that `VpnService` requires an Organization Play Console account (D-U-N-S verified).

---

## 5. Recommended EAS & Play Deployment Commands

```powershell
# 1. Link project & configure updates (once)
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest update:configure

# 2. Configure Google Service Account & Android Keystore
npx eas-cli@latest credentials --platform android

# 3. Build signed AAB & submit to Play Internal Testing
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest submit --platform android --profile production --latest

# 4. Push JS/asset-only OTA updates to Internal/Production channel
npx eas-cli@latest update --channel production --message "NeuroNinja internal test fixes"
```
