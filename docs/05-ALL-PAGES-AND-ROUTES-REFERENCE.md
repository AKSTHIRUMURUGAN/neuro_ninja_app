# NeuroNinja — All Pages & Routes Reference

This document enumerates all **59 route files** under `src/app/` (**2 layout files** and **57 screens**) in Expo Router. All file paths, symbols, contexts, services, and navigation targets below are verified directly against source files on disk.

---

## 1. Root Layout & Top-Level Routes (`src/app/`)

| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| *(Root Layout)* | `src/app/_layout.tsx` | Root navigator, providers, notification & iOS unlock listeners | `NinjaProvider`, `NinjaAlertProvider`, `ThemeProvider`, `Stack`, `NinjaAssistantOverlay` | `expo-notifications`, `expo-splash-screen`, `hideFloatingHud` (`expo-app-blocker`), `blockerEngine`, `handleReminderActionResponse`, `syncAllActiveReminders` | `/blocked?reason=opened`, `/alarms/ring`, `/lifeos/tasks/detail`, `/lifeos/routines/player`, `/lifeos/sleep` |
| `/` | `src/app/index.tsx` | Entry router: redirects based on onboarding & launcher state | `ActivityIndicator`, `Redirect` | `useNinja`, `checkLauncherStatus` | `/onboarding`, `/focus/ghost-launcher`, `/(tabs)` |
| `/onboarding` | `src/app/onboarding.tsx` | Permissions & onboarding flow (iOS Screen Time / Android 5 permissions) | `BrandLogo`, `ProminentDisclosureModal` | `useNinja`, `blockerEngine`, `expo-haptics`, `AppState` | `/(tabs)` |
| `/blocked` | `src/app/blocked.tsx` | Intercept/lock screen (`app`, `package`, `reason` params) with pattern, PIN, biometric, or cognitive gate | `AppIcon`, `TypingMission`, `BreathworkGate`, `MathChallenge`, `IntentGate`, `ScramblePin`, `PatternLock`, `CamouflageDecoy`, `SmartReplacement`, `ReelsShortsGuard`, `QRMission`, `ChessTactics`, `MatiksSprint`, `SchulteGrid` | `useNinja`, `blockerEngine`, `villainEngine`, `logIntruderAttempt`, `launchApplication`, `expo-local-authentication`, `expo-haptics`, `BackHandler` | `/focus/ghost-launcher` |
| `/auth-callback` | `src/app/auth-callback.tsx` | Handles external Firebase/OAuth callback (`token`, `user` params) | `ActivityIndicator` | `authService.setExternalSession`, `useNinjaAlert`, `expo-haptics` | `/settings/cloud-sync`, `/(tabs)` |

---

## 2. Main Tab Navigator (`src/app/(tabs)/`)

| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| *(Tab Layout)* | `src/app/(tabs)/_layout.tsx` | Bottom tab navigator (Dojo, Armory, Gates, LifeOS, Analytics, Settings) & Android back interception | `Tabs` | `BackHandler`, `NinjaPalette` | `/focus/ghost-launcher`, `/(tabs)` |
| `/(tabs)` | `src/app/(tabs)/index.tsx` | **Dojo** home dashboard: shield toggle, RPG/wallet HUD, quick actions, LifeOS brief | `BrandLogo`, `NinjaCompanion`, `LifeOSTodayBrief`, `NinjaHudBar`, `NinjaPressable` | `useNinja`, `useNinjaAlert`, `unifiedGamificationEngine`, `walletService` | `/focus/ghost-launcher`, `/(tabs)/stats`, `/(tabs)/blocklist`, `/(tabs)/challenges`, `/blocked?app=Instagram&reason=opened`, `/alarms`, `/focus/pomodoro`, `/habits`, `/dojo-games`, `/reminders`, `/notifications`, `/focus/study-rooms`, `/guardian`, `/family` |
| `/(tabs)/blocklist` | `src/app/(tabs)/blocklist.tsx` | **Armory**: iOS FamilyActivityPicker / Android installed app blocklist, profiles & per-app quota config | `FamilyActivityPickerView`, `BlockedAppsNativeList`, `AppIcon`, `AppConfigModal` | `useNinja`, `blockerEngine` | *(Modal-driven; no outgoing `router.push`)* |
| `/(tabs)/challenges` | `src/app/(tabs)/challenges.tsx` | **Gates**: 3-tab hub for Real-Money Dares, Battle Arenas, and Focus Gates (`tab` param) | `RealMoneyDareSection`, `BattleArenaSection` | `useNinja` | `/blocked?app=Instagram&reason=opened` |
| `/(tabs)/lifeos` | `src/app/(tabs)/lifeos.tsx` | **LifeOS** hub: productivity mode switcher, cloud sync status, live module summaries & navigation grid | `NinjaHudBar`, `SyncAuthModal` | `useNinja`, `useNinjaAlert`, `syncEngine`, `task-engine`, `calendar-engine`, `routine-engine`, `alarm-engine`, `habit-service`, `sleep-engine` | `/lifeos/tasks/detail`, `/lifeos/tasks`, `/lifeos/calendar`, `/lifeos/routines`, `/alarms`, `/lifeos/goals`, `/habits`, `/lifeos/sleep`, `/lifeos/journal`, `/lifeos/notes`, `/lifeos/finance`, `/lifeos/wallet`, `/lifeos/store`, `/lifeos/shopping`, `/lifeos/body`, `/lifeos/health`, `/lifeos/arena`, `/lifeos/referrals`, `/lifeos/villains`, `/lifeos/castle`, `/lifeos/forge`, `/lifeos/friends`, `/lifeos/profile`, `/lifeos/challenges`, `/lifeos/verification`, `/lifeos/guardian/parental-controls`, `/lifeos/guardian`, `/lifeos/billing`, `/settings/cloud-sync` |
| `/(tabs)/stats` | `src/app/(tabs)/stats.tsx` | **Analytics**: Ninja rank, cognitive pillars, 7-day screen time donut/timeline, doomscroll & per-app quotas | `UsageTimeline`, `DoomscrollCard`, `AppQuotaModal`, `WellbeingDonutChart` | `useNinja`, `blockerEngine`, `upsertWellbeingDays`, `syncEngine` | `/analytics/activity`, `/lifeos/sleep`, dynamic `lnk.route` targets |
| `/(tabs)/settings` | `src/app/(tabs)/settings.tsx` | **Settings**: permissions, locker type (PIN/pattern/biometric), decoy/vault, floating HUD, surgical reels & eye shield | `BrandLogo`, `PrivacyVault`, `PatternSetupModal`, `PinSetupModal`, `StealthCalculator`, `ProminentDisclosureModal`, `OemBackgroundGuideModal` | `useNinja`, `useNinjaAlert`, `blockerEngine`, `intruder-audit`, `vault-service` | `/guardian`, `/family`, `/lifeos/settings/voice-packs`, `/settings/cloud-sync`, `/lifeos/billing`, `/onboarding` |

---

## 3. Alarms (`src/app/alarms/`)

| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/alarms` | `src/app/alarms/index.tsx` | List, toggle, delete, and test Mission Alarms; exact-alarm permission check | `ScrollView`, `Switch` | `alarm-engine` (`getAlarms`, `toggleAlarm`, `deleteAlarm`, `canScheduleExactAlarms`, `openExactAlarmSettings`) | `/(tabs)`, `/alarms/create`, `/alarms/ring`, `/lifeos/sleep` |
| `/alarms/create` | `src/app/alarms/create.tsx` | Create or edit a Mission Alarm (`id` param) with sound preview, mission test, and routine/habit link | `MathMission`, `MemoryMission`, `TypingMission`, `ShakeMission`, `MovementMission`, `QRMission`, `PhotoMission` | `useNinja`, `alarm-engine`, `routine-engine`, `habit-service` | Back / `/(tabs)` |
| `/alarms/ring` | `src/app/alarms/ring.tsx` | Active ringing alarm screen (`alarmId`, `mission`, `label`, `soundId` params) requiring mission completion or emergency dismiss | `MathMission`, `MemoryMission`, `TypingMission`, `ShakeMission`, `MovementMission`, `QRMission`, `PhotoMission`, `EmergencyDismiss` | `useNinjaAlert`, `alarm-engine`, `habit-service`, `expo-haptics` | `/(tabs)`, `/lifeos/routines/player` |

---

## 4. Analytics (`src/app/analytics/`)

| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/analytics/activity` | `src/app/analytics/activity.tsx` | 7-day per-app screen time, notifications, and app-opens breakdown | `WellbeingBarChart`, `AppIcon` | `useNinja`, `blockerEngine`, `expo-haptics` | `/(tabs)/stats`, `/analytics/app-detail` |
| `/analytics/app-detail` | `src/app/analytics/app-detail.tsx` | Single-app daily/hourly usage, opens, notifications, and app timer (`pkg`, `name`, `todayMins`, `todayOpens`, `todayNotifs` params) | `WellbeingBarChart`, `AppIcon`, `SetAppTimerModal` | `useNinja`, `useNinjaAlert`, `blockerEngine`, `expo-haptics` | `/analytics/activity` |

---

## 5. Focus, Launcher & Study (`src/app/focus/` & `src/app/dojo-games/`)

| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/focus/ghost-launcher` | `src/app/focus/ghost-launcher.tsx` | Minimalist Android home-screen replacement / Ghost Launcher with app search, favorites, contact quick-actions & voice trigger | `BrandLogo`, `Modal`, `Switch` | `useNinja`, `useNinjaAlert`, `blockerEngine`, `launcher-service`, `contact-search-service`, `assistantController`, `AsyncStorage`, `expo-haptics` | `/(tabs)`, `/focus/pomodoro`, `/dojo-games`, dynamic app/shortcut routes |
| `/focus/pomodoro` | `src/app/focus/pomodoro.tsx` | Deep-work Pomodoro / Upper Circuit timer (`minutes`, `label` params) with focus grove, audio player & YouTube study portal | `FocusGrove`, `FocusAudioPlayer`, `YouTubeStudyPortal`, `FluidRadialTimer`, `IntentLaunchModal`, `ImpulseLoggerModal`, `SessionDebriefModal` | `useNinjaBack`, `useNinjaAlert`, `deepWorkEngine`, `expo-haptics` | Back via `useNinjaBack` |
| `/focus/study-rooms` | `src/app/focus/study-rooms.tsx` | Browse/create multiplayer focus & exam study rooms | `Modal`, `TextInput` | `useNinjaAlert`, `AsyncStorage`, `expo-haptics` | `/focus/study-chamber`, `/focus/pomodoro` |
| `/focus/study-chamber` | `src/app/focus/study-chamber.tsx` | Synchronized live study room (`title`, `hostName` params) with breach detection on backgrounding | `ScrollView`, `Image` | `study-lounge-service`, `useNinjaAlert`, `AppState`, `expo-haptics` | Back |
| `/dojo-games` | `src/app/dojo-games/index.tsx` | Offline cognitive arcade (Matiks Sprint, Cross Math, Chess Tactics, Chess AI, Schulte Grid, Stroop Clash, Pattern Matrix) | `MatiksSprint`, `CrossMath`, `ChessTactics`, `ChessEngineMatch`, `SchulteGrid`, `StroopClash`, `PatternMatrix`, `GameResultsModal` | `useNinjaBack`, `dojo-stats` | Back via `useNinjaBack` |

---

## 6. Habits, Notifications, Reminders, Family, Guardian & Settings

| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/habits` | `src/app/habits/index.tsx` | Habit tracker, calendar matrix, streak recovery, verifier selection & verification inbox | `HabitCycleToggle`, `HabitCalendarMatrix`, `VerificationInboxModal`, `VerifierSelectModal` | `useNinja`, `useNinjaBack`, `habit-service`, `streak-calculator`, `alarm-engine`, `verification-service`, `expo-haptics` | `/(tabs)`, `/habits/[id]`, `/alarms` |
| `/habits/[id]` | `src/app/habits/[id].tsx` | Single habit detail (`id` param) with Calendar, Statistics, and Edit tabs | `HabitCalendarView`, `HabitStatisticsView`, `HabitEditView` | `useNinja`, `useNinjaBack`, `habit-service`, `streak-calculator`, `expo-haptics` | `/habits` |
| `/notifications` | `src/app/notifications/index.tsx` | Notification Intelligence Vault: grouped/stream suppressed alerts, dopamine obfuscation & VIP whitelist | `AppIcon`, `AppNotificationGroupCard`, `Modal` | `useNinjaBack`, `useNinjaAlert`, `blockerEngine`, `launchApplication`, `notification-firewall`, `notification-grouper`, `expo-haptics` | `/focus/ghost-launcher` |
| `/reminders` | `src/app/reminders/index.tsx` | Smart Reminders & daily hydration water log with live test notifications | `ScrollView`, `Switch` | `useNinjaAlert`, `reminder-service`, `smart-reminder-engine`, `AsyncStorage`, `expo-haptics` | Back |
| `/family` | `src/app/family/index.tsx` | Family Safety link (parent/child QR pairing, remote controls & study lock presets) | `QrCodeMatrix`, `QrScannerModal`, `Switch` | `useNinjaBack`, `useNinjaAlert`, `blockerEngine`, `familyRemoteService`, `expo-haptics` | `/(tabs)` |
| `/guardian` | `src/app/guardian/index.tsx` | Safe Internet Guardian: local VPN DNS filtering, category toggles, custom block/allow domains & settings lock | `Switch`, `Modal`, `TextInput` | `useNinja`, `useNinjaAlert`, `blockerEngine`, `TOP_10_DNS_PRESETS`, `expo-clipboard`, `expo-haptics` | Back |
| `/settings/cloud-sync` | `src/app/settings/cloud-sync.tsx` | Cloud Sync configuration, custom API endpoint, Google/Web OAuth & manual sync trigger | `SyncAuthModal`, `TextInput` | `useNinjaAlert`, `useNinjaBack`, `syncEngine`, `expo-web-browser`, `expo-haptics` | `/(tabs)/settings` |

---

## 7. LifeOS Domain Routes (`src/app/lifeos/`)

### Productivity, Tasks, Calendar, Routines, Sleep, Journal, Notes, Goals, Shopping
| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/lifeos/tasks` | `src/app/lifeos/tasks/index.tsx` | Task manager (List, Kanban, Eisenhower Matrix, Stats) with NLP parser & voice input | `Modal`, `TextInput` | `useNinja`, `task-engine`, `nlp-parser`, `voiceService`, `expo-haptics` | `/lifeos/tasks/detail` |
| `/lifeos/tasks/detail` | `src/app/lifeos/tasks/detail.tsx` | Task editor (`id` param): subtasks, reminders, recurrence, calendar block, verifier & real-money stake | `VerifierSelectModal`, `Switch`, `TextInput` | `useNinja`, `task-engine`, `calendar-engine`, `dareService`, `expo-router` | Back / dynamic routes |
| `/lifeos/calendar` | `src/app/lifeos/calendar/index.tsx` | Time-blocking calendar (Day, Week, Month, Agenda), external calendar sync, conflict detection & Plan-My-Day | `Modal`, `TextInput` | `useNinja`, `calendar-engine`, `task-engine`, `database` | Back |
| `/lifeos/routines` | `src/app/lifeos/routines/index.tsx` | Routine builder & templates with step reordering and linked actions | `Modal`, `TextInput` | `useNinja`, `routine-engine` | `/lifeos/routines/player` |
| `/lifeos/routines/player` | `src/app/lifeos/routines/player.tsx` | Guided step-by-step routine timer (`routineId` param) with shield & sound integration | `Switch` | `useNinja`, `routine-engine`, `alarm-engine`, `expo-haptics` | `/lifeos/tasks`, `/(tabs)/blocklist`, dynamic action routes |
| `/lifeos/sleep` | `src/app/lifeos/sleep/index.tsx` | Sleep diary, bedtime wind-down schedule, ambient sleep sounds & timer | `Switch`, `TextInput` | `sleep-engine` | Back |
| `/lifeos/journal` | `src/app/lifeos/journal/index.tsx` | Morning, Evening, Rant-Burn & History journaling | `Modal`, `TextInput` | `useNinjaAlert`, `journal-service`, `expo-haptics` | Back |
| `/lifeos/notes` | `src/app/lifeos/notes/index.tsx` | Categorized, searchable, pinnable notes with modal editor | `Modal`, `KeyboardAvoidingView`, `TextInput` | `useNinjaAlert`, `notes-service`, `expo-haptics` | Back |
| `/lifeos/goals` | `src/app/lifeos/goals/index.tsx` | Short/long-term goal tracker with category filters | `Modal`, `TextInput` | `goalService`, `expo-haptics` | Back |
| `/lifeos/shopping` | `src/app/lifeos/shopping/index.tsx` | Multi-list grocery & staples planner with category filters and presets | `Modal`, `TextInput` | `shoppingService`, `expo-haptics` | Back |

### Finance, Wallet, Store & Billing
| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/lifeos/finance` | `src/app/lifeos/finance/index.tsx` | Personal & family finance suite (Ledger, Analytics, Net Worth, Salaries, EMIs, Investments, Budgets, Auto-capture) | `ExpenseLedgerView`, `ExpenseAnalyticsView`, `NetWorthView`, `SalaryManagerView`, `EMIManagerView`, `InvestmentsView`, `FinancialPlanningView`, `CategoryBudgetsView`, `CategoryManagerModal`, `MemberManagerModal`, `WealthZenShareModal`, `VoiceExpenseModal`, `ReceiptScannerModal`, `AutoCaptureInboxModal`, `AutoCaptureSettingsModal` | `useNinjaBack`, `useNinjaAlert`, `finance-service`, `financeIngestionEngine`, `drainNotificationsToEngine`, `expo-haptics` | Back via `useNinjaBack` |
| `/lifeos/wallet` | `src/app/lifeos/wallet/index.tsx` | Ninja Coins wallet, daily bonus claim & transaction ledger | `ShinobiRealmNav` | `walletService`, `expo-haptics` | `/lifeos/store` |
| `/lifeos/store` | `src/app/lifeos/store/index.tsx` | Redeem coins for Impact Causes, Merch/Gear, and Digital Perks; order history | `Modal`, `TextInput`, `Image` | `storeService`, `walletService`, `expo-haptics` | `/lifeos/wallet` |
| `/lifeos/billing` | `src/app/lifeos/billing/index.tsx` | Subscription tiers (monthly/yearly) & coupon redemption | `TextInput` | `guardianService`, `expo-haptics` | Back |

### Body, Health & Voice AI
| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/lifeos/body` | `src/app/lifeos/body/index.tsx` | NeuroBody: cycle/women's health, fasting protocols, hydration, nutrition, body metrics & mind | `Modal`, `TextInput`, `Animated` | `useNinjaBack`, `neuroBodyEngine`, `womensHealthEngine`, `neuroHealthEngine`, `expo-haptics` | Back via `useNinjaBack` |
| `/lifeos/health` | `src/app/lifeos/health/index.tsx` | NeuroHealth: daily mood/wellness check-in, guided breathwork & meditation timer | `Animated`, `TextInput` | `neuroHealthEngine`, `expo-haptics` | `/lifeos/body` |
| `/lifeos/settings/voice-packs` | `src/app/lifeos/settings/voice-packs.tsx` | Offline Indic/English STT/TTS voice packs (sherpa-onnx, AI4Bharat), playground & local LLM benchmarks | `Modal`, `Switch`, `TextInput` | `useNinjaBack`, `useNinjaAlert`, `voicePackManager`, `voiceService`, `assistantController`, `voiceBridge`, `localLlmService`, `AsyncStorage`, `expo-haptics` | Back via `useNinjaBack` |

### Gamification, Arena, Guardian & Verification
| Route Path | File | Purpose | Key Components | Services / Contexts / APIs | Outgoing Navigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/lifeos/arena` | `src/app/lifeos/arena/index.tsx` | Brain & Logic Arena catalog with solo, 2P local, and QR room multiplayer | `QrCodeMatrix`, `QrScannerModal`, `Modal` | `useNinjaBack`, `arenaEngine`, `arenaMultiplayerService`, `seeded-rng` | `/lifeos/arena/dual-math`, `/lifeos/arena/[slug]` |
| `/lifeos/arena/[slug]` | `src/app/lifeos/arena/[slug].tsx` | Dynamic game player (`slug`, `seed`, `mode`, `roomId`, `roomCode` params) | `QueensGame`, `TangoGame`, `MindSnapGame`, `MathBlitzGame`, `ChessTacticsGame`, `SudokuGame`, `Tile1024Game`, `MemoryMatrixGame`, `CodebreakerGame`, `SplitMathDuelGame` | `useNinjaBack`, `arenaMultiplayerService` | `/lifeos/arena` |
| `/lifeos/castle` | `src/app/lifeos/castle/index.tsx` | Ninja Castle: upgrade buildings & open reward chests | `ChestOpeningModal`, `CitadelDomainCanvas`, `ShinobiRealmNav` | `useNinjaBack`, `useNinjaAlert`, `unifiedGamificationEngine`, `walletService`, `expo-haptics` | `/lifeos/wallet`, `/lifeos/forge` |
| `/lifeos/forge` | `src/app/lifeos/forge/index.tsx` | Dojo Forge: craft, upgrade & equip weapons | `ShinobiRealmNav`, `Image` | `useNinjaBack`, `useNinjaAlert`, `unifiedGamificationEngine`, `walletService`, `expo-haptics` | `/lifeos/wallet` |
| `/lifeos/friends` | `src/app/lifeos/friends/index.tsx` | Friends, Clans, Online Leaderboard, Raid & Castle Duels | `ShinobiRealmNav`, `FriendCastleDuelModal`, `OnlinePlayerModal` | `useNinjaBack`, `useNinjaAlert`, `unifiedGamificationEngine`, `villainEngine`, `onlineArenaService`, `expo-haptics` | `/lifeos/profile` |
| `/lifeos/profile` | `src/app/lifeos/profile/index.tsx` | Shinobi Profile: avatar, RPG level, domain masteries, badges & shareable Ninja Tag | `ShinobiRealmNav`, `Modal`, `Image` | `useNinjaBack`, `useNinjaAlert`, `unifiedGamificationEngine`, `walletService`, `expo-clipboard`, `expo-haptics` | `/lifeos/castle`, `/lifeos/forge`, `/lifeos/friends`, `/lifeos/villains`, `/lifeos/wallet`, `/lifeos/billing` |
| `/lifeos/villains` | `src/app/lifeos/villains/index.tsx` | Daily & Weekly Boss battles, Bestiary & Combat Logs | `BattleArenaView`, `LevelUpCelebrationModal`, `ShinobiRealmNav` | `useNinjaBack`, `useNinjaAlert`, `villainEngine`, `unifiedGamificationEngine`, `gameAudio`, `expo-haptics` | `/lifeos/castle`, `/lifeos/forge`, `/lifeos/friends`, `/lifeos/profile`, `/focus/pomodoro`, `/(tabs)/lifeos`, `/dojo-games` |
| `/lifeos/challenges` | `src/app/lifeos/challenges/index.tsx` | LifeOS habit/focus challenge catalog & active user challenges | `ScrollView`, `RefreshControl` | `useNinjaAlert`, `challengeEngine`, `expo-haptics` | `/lifeos/wallet` |
| `/lifeos/referrals` | `src/app/lifeos/referrals/index.tsx` | Referral code sharing, milestone rewards & accountability buddies | `Modal`, `TextInput` | `useNinjaBack`, `useNinjaAlert`, `referralService`, `expo-clipboard`, `expo-haptics` | `/focus/ghost-launcher` |
| `/lifeos/guardian` | `src/app/lifeos/guardian/index.tsx` | Accountability Guardian links & lock toggles | `Modal`, `Switch`, `TextInput` | `useNinjaBack`, `guardianService`, `expo-haptics` | `/lifeos/billing`, `/lifeos/guardian/parental-controls`, `/guardian` |
| `/lifeos/guardian/parental-controls` | `src/app/lifeos/guardian/parental-controls.tsx` | PIN-gated Parental Controls: app quotas, emergency daily pass & audit logs | `Modal`, `Switch`, `TextInput` | `useNinjaBack`, `useNinjaAlert`, `parentalControlService`, `expo-clipboard`, `expo-haptics` | `/focus/ghost-launcher` |
| `/lifeos/verification` | `src/app/lifeos/verification/index.tsx` | Verification Portal: review, approve, or reject submitted habit/task proofs | `Modal`, `Image`, `TextInput` | `useNinjaAlert`, `verificationEngine`, `expo-haptics` | `/lifeos/verification/submit-proof`, `/lifeos/wallet` |
| `/lifeos/verification/submit-proof` | `src/app/lifeos/verification/submit-proof.tsx` | Camera proof capture & submission for habit/task verification | `CameraView`, `TextInput`, `Image` | `useNinjaAlert`, `verificationEngine`, `expo-camera`, `expo-haptics` | Back |
