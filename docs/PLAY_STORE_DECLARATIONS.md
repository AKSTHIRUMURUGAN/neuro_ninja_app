# NeuroNinja — Google Play Console Declarations & Release Checklist

## 1. Sensitive Permissions & Console Declaration Answers

### A. AccessibilityService API (`NinjaAccessibilityService`)
- **Core Purpose:** Digital Wellbeing — Reels Guardian & Short-Video Doomscroll Counter.
- **Scoped Packages (`accessibility_service_config.xml`):** Strictly limited to 9 short-video/social packages (`youtube`, `instagram`, `tiktok`, `snapchat`, `facebook`, `reddit`, `twitter/x`, `neuroninja`).
- **`isAccessibilityTool`:** `false` (not set).
- **In-App Prominent Disclosure:** `ProminentDisclosureModal` shown prior to opening Android Accessibility Settings from Onboarding and Settings.
- **Demo Video Checklist (Unlisted YouTube):**
  1. Launch NeuroNinja → navigate to Settings / Onboarding.
  2. Show the **Prominent Disclosure** dialog explaining exact data accessed (`flagReportViewIds` on short-video players) and local-only processing.
  3. Tap **Agree & Enable** → toggle **NeuroNinja Reels Guardian** ON in Android Accessibility Settings.
  4. Open YouTube Shorts / Instagram Reels → show scroll counter incrementing & Grayscale/Pause intervention.

### B. `VpnService` (`GuardianVpnService`)
- **Eligible Category:** Parental Controls / Device Security / Safe Internet DNS Filter.
- **Technical Architecture:** Local loopback DNS-only tunnel (`1.1.1.3` / `94.140.14.15` / custom blocklists). Zero remote VPN proxy, zero browsing log upload, zero ad injection.
- **In-App Prominent Disclosure:** Shown in `src/app/guardian/index.tsx` before `prepareGuardianVpn()` and `startGuardianVpn()`.
- **Important Account Note:** Google Play frequently requires an **Organization** Play Console account (D-U-N-S verified) for `VpnService`. Verify in Play Console App Content before Production submission.

### C. `QUERY_ALL_PACKAGES` & `PACKAGE_USAGE_STATS`
- **Justification:** Core features (**App Blocker**, **App Quotas**, **Minimalist Ghost Launcher**) require listing all user-installed launcher apps and reading foreground usage time locally. `<queries>` alone cannot enumerate arbitrary user-installed distraction apps.
- **In-App Disclosure:** Shown before `openUsageStatsSettings()` in Onboarding and Settings.

### D. Foreground Services (`targetSdk 36`)
- **`specialUse` (`AppBlockerService`):** Continuous digital wellbeing focus shield & app limit enforcement (`PROPERTY_SPECIAL_USE_FGS_SUBTYPE` declared in `AndroidManifest.xml`), user-initiated with persistent notification & Stop control.
- **`microphone` (`NinjaWakeWordService`):** User-initiated offline voice assistant wake-word listener (`RECORD_AUDIO`), stoppable via overlay/settings.

### E. `USE_FULL_SCREEN_INTENT` & `SCHEDULE_EXACT_ALARM`
- **Justification:** Core **Mission Alarms** feature (`src/app/alarms/ring.tsx`) triggers exact-time wake-up missions.

### F. `BIND_NOTIFICATION_LISTENER_SERVICE`
- **Services:** `NinjaNotificationListener` (**NeuroNinja Notif Filter**) and `NinjaFinanceNotificationListener` (**NeuroNinja Finance Auto-Capture**).
- **Disclosure:** Explicit pre-permission modal in `src/app/notifications/index.tsx` and Settings; all notification text is parsed locally on-device.

---

## 2. Data Safety Form Mapping
- **Collected & Encrypted in Transit (Not Sold):**
  - App interactions, crash logs, diagnostics, device/app instance IDs (via **Firebase Analytics, Crashlytics, Performance, FCM, PostHog, Sentry**).
  - Account email/user ID (only if user signs into Cloud Sync).
- **Processed Locally On-Device Only (Not Collected / Not Shared):**
  - Installed app list, Accessibility events, Notification text, DNS queries, Voice audio/transcripts, Finance/Habit/Task entries (unless user explicitly opts into Cloud Sync).
- **Account Deletion:** In-app (`Settings → Cloud Sync → Delete Account`) + public web URL (`https://neuroninja.vercel.app/delete-account` linked alongside `https://neuroninja.vercel.app/privacy`).

---

## 3. Native Build Reproducibility Note
- `/android` is currently gitignored in `.gitignore`, while custom Kotlin modules live in `android/app/src/main/java/com/neuroninja/app/`.
- **Before running cloud `eas build --profile production`**, either commit `android/` (keeping `build/`, `.cxx/`, `keystore.properties`, and `google-services.json` ignored) or migrate custom Kotlin/Manifest/Gradle changes into a local Expo config plugin.
- **Before Play Store upload:** Ensure `release` signing uses your upload keystore (never `debug.keystore`), bump `versionCode`, and complete the **12-tester / 14-day Closed Test** if on a personal account created after Nov 13, 2023.
