# NeuroNinja — Code Structure & Technology Stack

This document provides a source-verified overview of the NeuroNinja codebase, its Expo / React Native stack, native patches, directory layout, context providers, custom hooks, and build scripts.

---

## 1. Core Stack & Versions

Source: `package.json`, `app.json`, `tsconfig.json`, `eas.json`

| Layer | Package / Tool | Version / Config |
| :--- | :--- | :--- |
| **App Name / Slug** | `neuro_ninja` / `NeuroNinja` | `1.0.2` (`package.json`: `1.0.0`, `app.json`: `1.0.2`), scheme `neuroninja` |
| **Framework** | `expo` | `~58.0.23` |
| **Routing** | `expo-router` | `~58.0.30` (entry: `expo-router/entry` via `index.js`, `typedRoutes: true`) |
| **React / React Native** | `react` / `react-native` | `19.3.0` / `0.88.1` (`reactCompiler: true` in `app.json`) |
| **Web Support** | `react-dom` / `react-native-web` | `19.3.0` / `~0.21.4` (`web.output: "server"`) |
| **Language** | `typescript` | `~6.0.3` (`strict: true`, `@/*` -> `./src/*`, `@/assets/*` -> `./assets/*`) |
| **Linting** | `eslint` / `eslint-config-expo` | `^9.0.0` / `~58.0.4` (`eslint.config.js` flat config) |
| **Animations & Gestures** | `react-native-reanimated`, `react-native-gesture-handler`, `react-native-worklets` | `4.7.1`, `~3.3.0`, `0.13.0` |
| **UI & Icons** | `@expo/ui`, `@expo/vector-icons`, `expo-glass-effect`, `expo-symbols`, `react-native-svg` | `~58.0.27`, `^15.0.2`, `~58.0.5`, `~58.0.4`, `15.16.0` |
| **Storage & DB** | `expo-sqlite`, `@react-native-async-storage/async-storage` | `~58.0.15`, `2.2.0` |
| **App Blocking (Native)** | `expo-app-blocker` | `^0.1.77` (with local native patches in `patches/expo-app-blocker/`) |
| **On-Device AI** | `llama.rn` | `^0.13.0-rc.12` |
| **Device & System APIs** | `expo-notifications` (`~58.1.8`), `expo-local-authentication` (`~58.0.2`), `expo-camera` (`~58.0.14`), `expo-sensors` (`~58.0.4`), `expo-calendar` (`~58.0.6`), `expo-contacts` (`~58.0.11`), `expo-audio` (`~58.0.11`), `expo-speech` (`~58.0.3`), `expo-haptics` (`~58.0.7`), `expo-clipboard` (`~58.0.4`), `expo-web-browser` (`~58.0.7`), `expo-linking` (`~58.0.16`), `expo-device` (`~58.0.5`), `expo-constants` (`~58.0.15`), `expo-image` (`~58.0.18`), `expo-asset` (`~58.0.21`), `expo-splash-screen` (`~58.0.13`), `expo-status-bar` (`~58.0.4`), `expo-system-ui` (`~58.0.7`) | Expo SDK 58 modules |
| **Navigation Primitives** | `react-native-screens`, `react-native-safe-area-context` | `~4.30.1`, `~5.11.1` |
| **Utilities** | `chess.js`, `qrcode`, `@types/qrcode` | `^1.4.0`, `^1.5.4`, `^1.5.6` |

---

## 2. Native Configuration, Permissions & Targets

Source: `app.json`, `eas.json`, `targets/`

- **iOS (`com.neuroninja.app`)**:
  - Entitlements: `com.apple.developer.family-controls` and App Group `group.com.neuroninja.app.blocker`.
  - App Extensions configured under `expo.extra.eas.build.experimental.ios.appExtensions` and `targets/`:
    - `DeviceActivityMonitor` (`com.neuroninja.app.DeviceActivityMonitor`)
    - `ShieldAction` (`com.neuroninja.app.ShieldAction`)
    - `ShieldConfiguration` (`com.neuroninja.app.ShieldConfiguration`)
- **Android (`com.neuroninja.app`)**:
  - Permissions: `QUERY_ALL_PACKAGES`, `PACKAGE_USAGE_STATS`, `SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `USE_FULL_SCREEN_INTENT`, `WAKE_LOCK`, `CAMERA`, `ACTIVITY_RECOGNITION`, `READ_CALENDAR`, `WRITE_CALENDAR`, `READ_CONTACTS`, `RECORD_AUDIO`.
  - `predictiveBackGestureEnabled`: `false` (custom hardware back handling via `useNinjaBack` and `(tabs)/_layout.tsx`).
- **EAS Build Profiles (`eas.json`)**:
  - `development`: `developmentClient: true`, `distribution: "internal"`
  - `preview`: `distribution: "internal"`, Android `apk`
  - `production`: `autoIncrement: true`, Android `app-bundle`

---

## 3. Top-Level Directory Tree

```text
neuro_ninja/
├── android/                  # Generated Android native project
├── assets/                   # App icons, splash, game sprites/audio, fonts
├── docs/                     # Project documentation
├── patches/                  # Native module patches (expo-app-blocker)
├── scripts/                  # Build/postinstall patcher & asset/ML helper scripts
├── src/                      # Application source code
│   ├── app/                  # Expo Router screens & layouts (59 files)
│   ├── assets/               # Game asset registry (src/assets/game-asset-registry.ts)
│   ├── components/           # Reusable UI & feature components
│   ├── constants/            # Theme tokens & DNS presets
│   ├── context/              # React Context providers
│   ├── hooks/                # Custom React hooks
│   ├── services/             # Domain engines, SQLite DB, native bridges, sync
│   └── global.css            # Global CSS (for web)
├── targets/                  # iOS app extension targets (DeviceActivityMonitor, ShieldAction, ShieldConfiguration)
├── app.json                  # Expo configuration & plugins
├── eas.json                  # EAS Build & Submit profiles
├── eslint.config.js          # ESLint 9 flat config
├── index.js                  # Entrypoint importing 'expo-router/entry'
├── package.json              # Dependencies & npm scripts
└── tsconfig.json             # TypeScript strict config & path aliases
```

---

## 4. `src/` Folder Conventions

- **`src/app/`**: File-based Expo Router screens and `_layout.tsx` navigators only. See [05-ALL-PAGES-AND-ROUTES-REFERENCE.md](./05-ALL-PAGES-AND-ROUTES-REFERENCE.md) for all 59 files.
- **`src/context/`**: Global React context providers (`ninja-context.tsx`, `ninja-alert-context.tsx`).
- **`src/hooks/`**: Custom hooks (`use-ninja-back.ts`, `use-theme.ts`, `use-color-scheme.ts`, `use-color-scheme.web.ts`).
- **`src/constants/`**:
  - `theme.ts` (`NinjaPalette`, `Colors`)
  - `dns-presets.ts` (`TOP_10_DNS_PRESETS`, `DnsPreset`)
- **`src/components/`**: Organized by feature domain plus top-level shared components:
  - Feature folders: `alarms/`, `analytics/`, `arena/`, `armory/`, `challenges/`, `dojo/`, `finance/`, `focus/`, `gamification/`, `guardian/`, `habits/`, `lifeos/`, `notifications/`, `sync/`, `ui/`, `vault/`, `verification/`, `voice/`, `wellbeing/`.
  - Key root components: `ProminentDisclosureModal.tsx`, `OemBackgroundGuideModal.tsx`, `RealMoneyDareSection.tsx`, `camouflage-decoy.tsx`, `doomscroll-card.tsx`, `focus-audio-player.tsx`, `focus-grove.tsx`, `ninja-companion.tsx`, `pattern-lock.tsx`, `pattern-setup-modal.tsx`, `pin-setup-modal.tsx`, `privacy-vault.tsx`, `reels-shorts-guard.tsx`, `scramble-pin.tsx`, `smart-replacement.tsx`, `usage-timeline.tsx`, `youtube-study-portal.tsx`.
- **`src/services/`**: Business logic, SQLite persistence (`database/database.ts`, `database/migrations.ts`, `database/wellbeing-store.ts`), AsyncStorage settings (`storage.ts`), intruder audit (`intruder-audit.ts`), and 36 domain service subfolders (`ai/`, `alarms/`, `audio/`, `auth/`, `blocker/`, `body/`, `calendar/`, `challenges/`, `chess/`, `database/`, `dojo/`, `doomscroll/`, `finance/`, `focus/`, `games/`, `gamification/`, `goals/`, `guardian/`, `habits/`, `health/`, `journal/`, `launcher/`, `notes/`, `notifications/`, `referral/`, `reminders/`, `routines/`, `shopping/`, `sleep/`, `store/`, `sync/`, `tasks/`, `vault/`, `verification/`, `villains/`, `voice/`, `wallet/`, `wellbeing/`).

---

## 5. Root Layout & Providers

### `src/app/_layout.tsx`
- Wraps the app in `<NinjaProvider>` -> `<NinjaAlertProvider>` -> `<RootNavigator />`.
- Configures `Notifications.setNotificationHandler` and calls `SplashScreen.preventAutoHideAsync()`.
- On mount in `RootNavigator`:
  - Hides the native floating HUD (`hideFloatingHud()` from `expo-app-blocker`) and re-hides it whenever `AppState` transitions to `'active'`.
  - Syncs active reminders (`syncAllActiveReminders()`).
  - On iOS, checks `blockerEngine.checkAndClearPendingUnlock()` and subscribes to `blockerEngine.addPendingUnlockListener` to push `/blocked?reason=opened`.
  - Listens to `Notifications.addNotificationResponseReceivedListener` to handle reminder actions (`handleReminderActionResponse`) and deep-link to `/alarms/ring`, `/lifeos/tasks/detail`, `/lifeos/routines/player`, or `/lifeos/sleep`.
- Renders `<ThemeProvider value={DarkTheme}>`, `<StatusBar style="light" />`, `<Stack>` (with `index`, `(tabs)`, `blocked` modal, `onboarding` card), and the global `<NinjaAssistantOverlay />`.

### Context Providers (`src/context/`)
1. **`ninja-context.tsx` (`NinjaProvider`, `useNinja`)**:
   - Central app state for shield status (`isArmed`, `isUnlocked`, `unlockRemainingSeconds`), `settings` (`NinjaAppSettings`), `permissions` (`PermissionStatus`), `productivityMode` (`'study' | 'work' | 'personal' | 'recovery'`, defined in `PRODUCTIVITY_MODES`), and `lifeOSRevision` counter.
   - Initializes `blockerEngine`, loads `NinjaAppSettings` and `productivity_mode` from SQLite LifeOS state, and exposes mutators: `toggleShield`, `refreshPermissions`, `setIOSSelection`, `setAndroidSelection`, `grantUnlock`, `relockNow`, `setChallengeType`, `setLockType`, `setMasterPin`, `setMasterPattern`, `setPatternVisible`, `setPatternHaptics`, `setScramblePinKeypad`, `setBiometricsEnabled`, `setDecoyEnabled`, `setUnlockDuration`, `setAutoLockDelay`, `setStrictMode`, `completeOnboarding`, `syncIntercepts`, `setGhostLauncherAsHome`, `updateQuotaPolicy`, `setProductivityMode`, `notifyLifeOSChanged`.
2. **`ninja-alert-context.tsx` (`NinjaAlertProvider`, `useNinjaAlert`)**:
   - Provides imperative `showAlert`, `hideAlert`, `showToast`, and `hideToast` backed by `<NinjaAlertModal>` and `<NinjaToast>`.

---

## 6. Custom Hooks (`src/hooks/`)

- **`use-ninja-back.ts` (`useNinjaBack`)**:
  - Smart back-navigation hook tailored for Android's Ghost Launcher home-screen mode (`checkLauncherStatus()` + `settings.ghostLauncherAsHome`).
  - Accepts `{ onBackOverride, fallbackRoute, enableHardwareBack }`.
  - Intercepts Android `BackHandler` hardware back presses and exposes `handleSmartBack` and `isLauncherActive`: runs `onBackOverride` first, then `router.back()` if possible, then `fallbackRoute`, and otherwise `router.replace('/focus/ghost-launcher')`.
- **`use-theme.ts` (`useTheme`)**: Returns `Colors[theme]` from `@/constants/theme` based on `useColorScheme()`.
- **`use-color-scheme.ts` / `use-color-scheme.web.ts`**: Re-exports React Native's `useColorScheme` (with hydration-safe `'light'` fallback before client mount on web).

---

## 7. Build Scripts & Native Patches

### `package.json` Scripts
- `start`: `expo start`
- `android`: `expo run:android`
- `ios`: `expo run:ios`
- `web`: `expo start --web`
- `lint`: `expo lint`
- `reset-project`: `node ./scripts/reset-project.js`
- `postinstall`: `node scripts/apply-patches.js`

### `scripts/`
- **`scripts/apply-patches.js`**: Runs automatically on `postinstall`. Copies all patched files from `patches/expo-app-blocker/` into `node_modules/expo-app-blocker/` (`.kt` files to `android/src/main/java/expo/modules/appblocker/`, `accessibility_service_config.xml` to `res/xml/`, `AndroidManifest.xml` to `android/src/main/`, and `index.ts.patchfile` to `src/index.ts`). Also patches `node_modules/llama.rn/android/build.gradle` to enable `buildFeatures { buildConfig true }` for AGP 9+.
- **`scripts/reset-project.js`**: Standard Expo project reset helper.
- **Asset & ML helper scripts**: `generate-branding.ps1`, `export-indic-tts-onnx.py`, `train-hi-ninja-openwakeword.py`, `generate_game_audio.py`, `generate_game_sprites.py`, `slice_game_assets.py`, `slice_new_01_assets.py`, `slice_new_28_assets.py`.

### `patches/expo-app-blocker/`
Extends `expo-app-blocker` with NeuroNinja's Android native services and TypeScript bridge (`index.ts.patchfile`):
- `AndroidManifest.xml` & `accessibility_service_config.xml`
- `AppBlockerPrefs.kt`, `AppBlockerService.kt`, `ExpoAppBlockerModule.kt`
- `NinjaAccessibilityService.kt`, `NinjaNotificationListener.kt`, `NotificationBrandHelper.kt`
- `FloatingHudManager.kt`, `EyeProtectionOverlayManager.kt`
- `GuardianVpnService.kt`, `GuardianDomainStore.kt`
- `PaymentAppSecurityController.kt`
- `ReelDetectionWorker.kt`, `ReelTrackerEngine.kt`, `ShortVideoDetector.kt`
