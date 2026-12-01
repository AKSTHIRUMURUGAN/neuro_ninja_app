# 06 — Features & Services Catalog

This catalog documents all **38 service domains** and **2 root service modules** under `src/services/` in the NeuroNinja repository, verified directly from source files. For each domain: folder path, key files, exported services/functions, storage & dependencies, and UI / gamification connections.

---

## 1. AI & Offline LLM (`src/services/ai/`)
- **Key Files**: `local-llm-service.ts`, `indic-translator.ts`
- **Exports**:
  - `localLlmService` (`local-llm-service.ts`)
  - `transliterateIndicToLatin`, `normalizeForIntent`, `hasIndicScript` (`indic-translator.ts`)
- **Storage & Dependencies**: `llama.rn` (on-device GGUF inference), local model files.
- **UI & Gamification Connections**: Powers offline AI assistant intent parsing and multilingual/Indic transliteration without cloud round-trips.

## 2. Alarms & Wake-Up Missions (`src/services/alarms/`)
- **Key Files**: `alarm-engine.ts`
- **Exports**: `ALARM_SOUNDS`, `hashMissionCode`, `computeNextAlarmDate`, `getAlarms`, `getAlarmById`, `getNextEnabledAlarm`, `canScheduleExactAlarms`, `openExactAlarmSettings`, `scheduleAlarmNative`, `cancelAlarmNative`, `addOrUpdateAlarm`, `addAlarm`, `toggleAlarm`, `deleteAlarm`, `snoozeAlarm`, `recordAlarmOccurrence`, `scheduleWakeUpCheckNotification`, `startRingingAlarmAudio`, `stopRingingAlarmAudio`, `previewSound`, `stopPreviewSound`, `saveActiveMissionProgress`, `loadActiveMissionProgress`, `clearActiveMissionProgress`
- **Storage & Dependencies**: `getDatabase` (SQLite), `AsyncStorage`, `expo-notifications`, `expo-audio`.
- **UI & Gamification Connections**: Used by `src/app/alarms/index.tsx`, `create.tsx`, `ring.tsx`, and mission components (`math-mission.tsx`, `memory-mission.tsx`, `qr-mission.tsx`). On dismiss in `ring.tsx`, auto-completes `alarm.linkedHabitId` via `toggleHabitToday` (triggering habit coins + villain damage) or launches `alarm.linkedRoutineId`.

## 3. Audio & Soundscapes (`src/services/audio/`)
- **Key Files**: `audio-vault-engine.ts`, `game-audio-engine.ts`
- **Exports**: `AudioVaultEngine`, `audioVaultEngine` (`audio-vault-engine.ts`); `gameAudio` (`game-audio-engine.ts`)
- **Storage & Dependencies**: `getDatabase`, `AsyncStorage`, `expo-audio`.
- **UI & Gamification Connections**: `audioVaultEngine` manages unlockable soundscapes (calls `walletService.spendCoins` to unlock premium audio); `gameAudio` plays RPG SFX (`playChestUnlock`, `playBossDeath`, `playFanfare`, `playGateImpact`, `playGateCrumble`) in `ChestOpeningModal.tsx`, `villains/index.tsx`, and `unified-gamification-engine.ts`.

## 4. Authentication (`src/services/auth/`)
- **Key Files**: `auth-service.ts`
- **Exports**: `AuthService`, `authService`
- **Storage & Dependencies**: Cloud OAuth/session handling.
- **UI & Gamification Connections**: Used by `src/app/auth-callback.tsx` and settings/cloud sync to authenticate for Online Arena, Family Remote, and Sync.

## 5. App Blocker & Native Shield (`src/services/blocker/`)
- **Key Files**: `blocker-engine.ts`
- **Exports**: `blockerEngine` (wrapper around `expo-app-blocker` native Android module)
- **Storage & Dependencies**: `expo-app-blocker` (Android Accessibility, UsageStats, Overlay, NotificationListener, Guardian VPN, Reel/Shorts detector).
- **UI & Gamification Connections**: Used across `_layout.tsx`, `onboarding.tsx`, `blocked.tsx`, `focus/ghost-launcher.tsx`, `analytics/activity.tsx`, `analytics/app-detail.tsx`, `notifications/index.tsx`, `family/index.tsx`. Breaches in `blocked.tsx` trigger `villainEngine.takeCounterDamage`.

## 6. Body, Nutrition & Women's Health (`src/services/body/`)
- **Key Files**: `neurobody-engine.ts`, `womens-health-engine.ts`, `body-types.ts`
- **Exports**: `NeuroBodyEngine`, `neuroBodyEngine`; `WomensHealthEngine`, `womensHealthEngine`; `FASTING_BIO_STAGES`, `FASTING_PROTOCOLS`, `FLUID_TYPES`, `MEAL_TYPE_META`, `HEALTH_MODES`, `FLOW_LEVELS`, `CYCLE_PHASE_META`, `CYCLE_SYMPTOMS`, `CYCLE_MOODS`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Hydration 100%, completed fasting protocols, protein goals, body vitals, and cycle check-ins directly call `walletService.creditCoins` and `villainEngine.dealDamage('habit', ...)`.

## 7. Calendar & Day Planning (`src/services/calendar/`)
- **Key Files**: `calendar-engine.ts`
- **Exports**: `getBlocksInRange`, `getBlocksForDay`, `getNextUpcomingBlock`, `detectConflicts`, `createCalendarBlock`, `updateCalendarBlockTime`, `deleteCalendarBlock`, `generatePlanMyDayProposals`, `getExternalCalendarState`, `connectReadOnlyExternalCalendar`, `disconnectExternalCalendar`, `exportBlockToExternalCalendar`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Powers LifeOS calendar scheduling and "Plan My Day" time-blocking.

## 8. Challenges & Battle Arenas (`src/services/challenges/`)
- **Key Files**: `challenge-engine.ts`, `challenge-types.ts`, `battle-arena-service.ts`, `battle-arena-types.ts`
- **Exports**: `challengeEngine` (`getChallenges`, `getUserChallenges`, `joinChallenge`, `evaluateChallengeProgress`, `claimChallengeReward`); `getBattleArenas`, `saveBattleArenas`, `createBattleArena`, `joinArena`
- **Storage & Dependencies**: `getDatabase` (`challenges`, `user_challenges`), `AsyncStorage` (`@neuroninja_battle_arenas_v2`).
- **UI & Gamification Connections**: Powers `(tabs)/challenges.tsx`, `lifeos/challenges/index.tsx`, and `BattleArenaSection.tsx`. Evaluates real SQLite progress (`habit_checkins`, `brain_game_scores`) and credits rewards via `walletService.creditCoins`.

## 9. Chess & Tactical Puzzles (`src/services/chess/`)
- **Key Files**: `chess-service.ts`, `minimax-ai.ts`
- **Exports**: `TACTICAL_PUZZLES`, `ChessService`, `getRandomPuzzle`; `getBestAIMove`
- **Storage & Dependencies**: Pure TypeScript engine.
- **UI & Gamification Connections**: Powers the `chess-tactics` brain game in `src/app/lifeos/arena/[slug].tsx` and `dojo-games/`.

## 10. Database & Migrations (`src/services/database/`)
- **Key Files**: `database.ts`, `migrations.ts`, `wellbeing-store.ts`
- **Exports**: `getLocalTimezoneId`, `generateUuid`, `getDatabase`, `getLifeOSState`, `setLifeOSState`; `CURRENT_DB_VERSION`, `runMigrations`; `upsertWellbeingDays`, `getUnsyncedWellbeingDays`, `markWellbeingDaysSynced`
- **Storage & Dependencies**: `expo-sqlite`, `AsyncStorage`.
- **UI & Gamification Connections**: Foundation for all local-first LifeOS tables, RPG state (`player_rpg_state`, `weapons_catalog`, `castle_buildings`, `player_chests`, `daily_villains`, `weekly_villains`), and wellbeing sync.

## 11. Dojo Math & Stats (`src/services/dojo/`)
- **Key Files**: `dojo-stats.ts`, `matiks-generator.ts`
- **Exports**: `loadDojoStats`, `recordDojoResult`; `generateMatiksProblem`
- **Storage & Dependencies**: `AsyncStorage`.
- **UI & Gamification Connections**: Powers `src/app/dojo-games/index.tsx` for quick math drills and Dojo stats tracking.

## 12. Doomscroll Guard (`src/services/doomscroll/`)
- **Key Files**: `doomscroll-engine.ts`
- **Exports**: `DoomscrollEngine`, `doomscrollEngine`
- **Storage & Dependencies**: `AsyncStorage`.
- **UI & Gamification Connections**: Tracks short-form video/doomscroll thresholds and works alongside `blockerEngine` and `dareService`.

## 13. Auto-Finance (SMS, Gmail, OCR, Voice & Ledger) (`src/services/finance/`)
- **Key Files**: `finance-service.ts`, `finance-ingestion-engine.ts`, `gmail-sync-service.ts`, `native-finance-bridge.ts`, `finance-types.ts`, and `parsers/` (`gmail-receipt-parser.ts`, `receipt-ocr-parser.ts`, `sms-notification-parser.ts`, `voice-expense-parser.ts`, `parser-types.ts`)
- **Exports**: `financeIngestionEngine`, `gmailSyncService`, `isNativeFinanceAvailable`, `isNotificationAccessEnabled`, `openNotificationAccessSettings`, `requestSmsReadPermission`, `requestAudioPermission`, `drainNotificationsToEngine`, `scanRecentSmsToEngine`, `voiceBridge`, `receiptOcrBridge`, parser functions, and full V1/V2 CRUD & analytics (`getTransactionsV2`, `getSalariesV2`, `getEmisV2`, `getInvestmentsV2`, `getNetWorthItemsV2`, `getGoalsV2`, `getRule50_30_20Breakdown`, `getBurnRateSummary`, etc.).
- **Storage & Dependencies**: `getDatabase` (SQLite), `fetch(` (Gmail sync), native Android SMS/Notification/Voice/OCR bridges.
- **UI & Gamification Connections**: Powers `ExpenseLedgerView.tsx`, `ExpenseAnalyticsView.tsx`, `EMIManagerView.tsx`, `InvestmentsView.tsx`, `NetWorthView.tsx`, `VoiceExpenseModal.tsx`, `AutoCaptureInboxModal.tsx`, `AutoCaptureSettingsModal.tsx`. Ingestion calls `unifiedGamificationEngine.dealActionDamage('task', 25, ...)` and `finance-service.ts` calls `unifiedGamificationEngine.awardDomainMastery('finance', ...)`.

## 14. Focus, Deep Work & Study Lounge (`src/services/focus/`)
- **Key Files**: `deep-work-engine.ts`, `deep-work-types.ts`, `study-lounge-service.ts`
- **Exports**: `DEFAULT_ZERO_RESISTANCE`, `DEFAULT_UPPER_CIRCUIT`, `DeepWorkEngine`, `deepWorkEngine`; `getSynchronizedLoungeCycle`, `getInitialLoungeParticipants`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Powers `src/app/focus/pomodoro.tsx` and `src/app/focus/study-chamber.tsx`. `deepWorkEngine` arms/disarms `blockerEngine`, stakes/credits coins via `walletService`, plants trees in Focus Grove, and deals Pomodoro boss damage via `villainEngine.dealDamage('pomodoro', ...)`.

## 15. Brain Games Arena & Multiplayer (`src/services/games/`)
- **Key Files**: `arena-engine.ts`, `arena-multiplayer-service.ts`, `game-types.ts`, `seeded-rng.ts`
- **Exports**: `GAME_REGISTRY` (15 games: Queens, Tango, Sudoku, 1024/2048, Memory Matrix, Codebreaker, 2P Split Math Duel, Mini Sudoku, MindSnap Stroop, Reaction Test, Math Blitz, CrossMath, Pinpoint, Memory Match, Chess Tactics), `ArenaEngine`, `arenaEngine`, `arenaMultiplayerService`, `mulberry32`, `seededInt`, `seededShuffle`, `randomSeed`
- **Storage & Dependencies**: `getDatabase` (`brain_game_scores`), `AsyncStorage`, `fetch(`.
- **UI & Gamification Connections**: Powers `src/app/lifeos/arena/` and `src/components/arena/*`. `recordScore` credits coins/XP via `walletService.creditCoins` and strikes villains via `villainEngine.dealDamage('brain_game', 60, gameName)`.

## 16. Unified Gamification, Friend Duels & Online Arena (`src/services/gamification/`)
- **Key Files**: `unified-gamification-engine.ts`, `friend-duel-engine.ts`, `online-arena-service.ts`, `gamification-types.ts`
- **Exports**: `unifiedGamificationEngine`, `friendDuelEngine`, `onlineArenaService`
- **Storage & Dependencies**: `getDatabase`, `fetch(`.
- **UI & Gamification Connections**: Core RPG engine powering `lifeos/villains/`, `lifeos/forge/`, `lifeos/castle/`, `lifeos/friends/`, `ChestOpeningModal.tsx`, `FriendCastleDuelModal.tsx`, `BattleArenaView.tsx`. (See `docs/04-GAMIFICATION-AND-CONNECTING-FLOWS.md` for full details.)

## 17. Goals (`src/services/goals/`)
- **Key Files**: `goal-service.ts`, `goal-types.ts`
- **Exports**: `GoalService`, `goalService`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Powers `src/app/lifeos/goals/index.tsx` and awards coins/XP via `walletService.creditCoins` on goal milestones.

## 18. Guardian & Parental Controls (`src/services/guardian/`)
- **Key Files**: `guardian-service.ts`, `guardian-types.ts`, `parental-control-service.ts`, `parental-types.ts`, `family-remote-service.ts`
- **Exports**: `GuardianService`, `guardianService`; `parentalControlService`; `DEFAULT_POLICY`, `familyRemoteService`
- **Storage & Dependencies**: `getDatabase`, `AsyncStorage`, `expo-app-blocker`, `fetch(`.
- **UI & Gamification Connections**: Powers `src/app/lifeos/guardian/index.tsx`, `parental-controls.tsx`, and `src/app/family/index.tsx` for remote family policy enforcement, DNS/VPN filtering, and biometric/curfew locks.

## 19. Habits & Streaks (`src/services/habits/`)
- **Key Files**: `habit-service.ts`, `habit-types.ts`, `streak-calculator.ts`
- **Exports**: `getHabits`, `getHabitById`, `cycleHabitStatus`, `getHabitCompletionsMap`, `getAllHabitCompletionsMap`, `incrementHabitProgress`, `getHabitStats`, `createHabit`, `updateHabit`, `deleteHabit`, `toggleHabitToday`, `recoverYesterdayHabit`, `getWeeklyHabitReview`; `DAY_NAMES`, `FULL_DAY_NAMES`, `MONTH_NAMES`, `formatLocalDateString`, `parseLocalDateSafe`, `parseLocalDateString`, `getWeekdayNameForDate`, `isHabitScheduledForDate`, `computeHabitStreaksAndStats`, `calculateHabitComprehensiveStats`, `getHabitMonthlyCompletions`, `getHabitWeeklyCompletions`, `getHabitYearlyCompletions`
- **Storage & Dependencies**: `getDatabase` (`habits_v2`, `habit_checkins`, `verification_requests`, `sync_outbox`).
- **UI & Gamification Connections**: Powers `HabitStreakCard.tsx`, `HabitEditView.tsx`, `alarms/ring.tsx`. Completing a habit awards coins (`addFocusCoins`), strikes villains (`villainEngine.dealDamage('habit', 50, ...)`), and dispatches accountability verification requests.

## 20. Mental Health & Breathwork (`src/services/health/`)
- **Key Files**: `neurohealth-engine.ts`, `health-types.ts`
- **Exports**: `NeuroHealthEngine`, `neuroHealthEngine`; `MOOD_RATING_META`, `QUICK_MOOD_TAGS`, `BREATHING_PATTERNS`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Mindful check-ins and guided breathwork award coins/XP (`walletService.creditCoins`) and deal boss damage (`villainEngine.dealDamage('habit', 35|60, ...)`).

## 21. Journal (`src/services/journal/`)
- **Key Files**: `journal-service.ts`
- **Exports**: `getJournalEntries`, `getJournalEntry`, `saveJournalEntry`, `deleteJournalEntry`, `burnRantEntry`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Powers `src/app/lifeos/journal/index.tsx` (including ephemeral "burn rant" entries).

## 22. Ghost Launcher & Contacts (`src/services/launcher/`)
- **Key Files**: `launcher-service.ts`, `contact-search-service.ts`
- **Exports**: `getRealtimeInstalledLauncherApps`, `subscribeToPackageChanges`, `checkLauncherStatus`, `promptSetDefaultLauncher`, `openNormalLauncherSettings`, `launchApplication`; `normalizePhoneNumber`, `getWhatsAppPhone`, `isContactPermissionGranted`, `requestContactsPermission`, `initContacts`, `searchContacts`, `callContact`, `openWhatsAppChat`, `sendSmsToContact`
- **Storage & Dependencies**: `expo-app-blocker` (installed apps & package events), device Contacts/WhatsApp/SMS intents.
- **UI & Gamification Connections**: Powers `src/app/focus/ghost-launcher.tsx` (minimalist distraction-free Android home launcher) and `src/app/blocked.tsx`.

## 23. Notes (`src/services/notes/`)
- **Key Files**: `notes-service.ts`
- **Exports**: `getNotes`, `getNoteById`, `saveNote`, `deleteNote`, `togglePinNote`, `toggleArchiveNote`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Powers `src/app/lifeos/notes/index.tsx`.

## 24. Notifications & Firewall (`src/services/notifications/`)
- **Key Files**: `dare-notifications.ts`, `notification-firewall.ts`, `notification-grouper.ts`
- **Exports**: `initDareNotificationChannel`, `scheduleDareExpiryWarning`, `cancelDareExpiryWarning`, `scheduleMorningDarePrompt`; `DEFAULT_FIREWALL_CONFIG`, `sanitizeDopamineAlert`, `shouldSuppressNotification`, `buildConsolidatedDigest`; `inferAppNotificationCategory`, `deduplicateNotifications`, `groupNotificationsByApp`, `paginateList`
- **Storage & Dependencies**: `expo-notifications`, `expo-app-blocker`.
- **UI & Gamification Connections**: Powers `src/app/notifications/index.tsx` (notification batching/sanitization) and `dareService` deadline alerts.

## 25. Referrals (`src/services/referral/`)
- **Key Files**: `referral-service.ts`, `referral-types.ts`
- **Exports**: `ReferralService`, `referralService`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Powers `src/app/lifeos/referrals/index.tsx` and credits referral milestone rewards via `walletService.creditCoins`.

## 26. Reminders & Smart Nudges (`src/services/reminders/`)
- **Key Files**: `reminder-service.ts`, `smart-reminder-engine.ts`
- **Exports**: `DEFAULT_REMINDERS`, `getReminders`, `saveReminders`, `toggleReminder`, `syncAllActiveReminders`; `CATEGORY_HYDRATION`, `CATEGORY_SCREEN_BREAK`, `CATEGORY_MOVEMENT`, `CATEGORY_CURFEW`, `ACTION_DRANK_WATER`, `ACTION_SNOOZE_15`, `ACTION_RESTED_EYES`, `ACTION_STRETCH_DONE`, `ACTION_WIND_DOWN`, `WATER_LOG_KEY`, `initSmartReminderChannels`, `scheduleSmartReminderNotification`, `cancelSmartReminderNotification`, `triggerLiveReminderTestAlert`, `handleReminderActionResponse`, `getTodayWaterLog`
- **Storage & Dependencies**: `AsyncStorage`, `expo-notifications`.
- **UI & Gamification Connections**: Powers `src/app/reminders/index.tsx` and notification action handlers in `src/app/_layout.tsx`.

## 27. Routines (`src/services/routines/`)
- **Key Files**: `routine-engine.ts`
- **Exports**: `ROUTINE_TEMPLATES`, `getAllRoutines`, `getRoutineById`, `createRoutine`, `createRoutineFromTemplate`, `deleteRoutine`, `swapRoutineSteps`, `getActiveRoutineRun`, `startRoutineRun`, `advanceRoutineRun`, `togglePauseRoutineRun`, `stopRoutineRun`
- **Storage & Dependencies**: `getDatabase` (SQLite), `expo-notifications`.
- **UI & Gamification Connections**: Powers `src/app/lifeos/routines/` (including `player.tsx` launched from `alarms/ring.tsx`).

## 28. Shopping & Groceries (`src/services/shopping/`)
- **Key Files**: `shopping-service.ts`, `shopping-types.ts`
- **Exports**: `ShoppingService`, `shoppingService`; `GROCERY_CATEGORIES`, `COMMON_STAPLES`, `GROCERY_PRESETS`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Powers LifeOS shopping/grocery checklist management.

## 29. Sleep & Soundscapes (`src/services/sleep/`)
- **Key Files**: `sleep-engine.ts`
- **Exports**: `SLEEP_SOUND_TRACKS`, `getSleepSchedule`, `saveSleepSchedule`, `getSleepSoundResearchState`, `saveSleepSoundResearchState`, `getSleepDiaryEntries`, `logSleepDiaryEntry`, `deleteSleepDiaryEntry`, `deleteAllSleepData`, `startSleepSound`, `stopSleepSound`
- **Storage & Dependencies**: `getDatabase` (SQLite), `expo-notifications`, `expo-audio`.
- **UI & Gamification Connections**: Powers sleep schedule reminders, sleep diary logging, and ambient sleep audio playback.

## 30. Store (`src/services/store/`)
- **Key Files**: `store-service.ts`, `store-types.ts`
- **Exports**: `StoreService`, `storeService`; `INITIAL_STORE_ITEMS`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Spends Focus Coins via `walletService.spendCoins` for Streak Shields, themes, and power-ups.

## 31. Cloud Sync (`src/services/sync/`)
- **Key Files**: `sync-engine.ts`
- **Exports**: `DEFAULT_PRODUCTION_API_URL`, `syncEngine`, `enqueueSyncItem`
- **Storage & Dependencies**: `getDatabase` (`sync_outbox`), `AsyncStorage`, `fetch(`.
- **UI & Gamification Connections**: Powers `src/app/settings/cloud-sync.tsx` and provides `getAuthToken()` / `getApiUrl()` for `onlineArenaService`, `dareService`, `walletService`, and `arenaEngine`.

## 32. Tasks, NLP & Recurrence (`src/services/tasks/`)
- **Key Files**: `task-engine.ts`, `nlp-parser.ts`, `recurrence-engine.ts`
- **Exports**: `getTaskLists`, `createTaskList`, `getAllTasks`, `getTaskById`, `getSubtasks`, `createTask`, `updateTask`, `toggleTaskComplete`, `deleteTask`, `getTaskReminders`, `addTaskReminder`, `deleteTaskReminder`, `getCountdownTasks`, `getTaskStatsSummary`, `getSharedListConfigs`, `setSharedListConfig`, `getTaskAssignments`, `assignTaskToMember`; `parseTaskNaturalLanguage`; `computeNextOccurrence`
- **Storage & Dependencies**: `getDatabase` (`tasks`, `task_lists`, `verification_requests`), `expo-notifications`.
- **UI & Gamification Connections**: Powers `src/app/lifeos/tasks/`. Completing a task in `toggleTaskComplete` deals `40` base damage via `villainEngine.dealDamage('task', 40, existing.title)` and supports real-money stakes via `dareService.stakeTask`.

## 33. Vault & App Disguise (`src/services/vault/`)
- **Key Files**: `vault-service.ts`
- **Exports**: `DEFAULT_VAULT_CONFIG`, `loadVaultConfig`, `saveVaultConfig`, `DISGUISE_PROFILES`
- **Storage & Dependencies**: `AsyncStorage`.
- **UI & Gamification Connections**: Manages disguised app icon/PIN vault configuration.

## 34. Social Verification (`src/services/verification/`)
- **Key Files**: `verification-engine.ts`, `verification-service.ts`, `verification-types.ts`
- **Exports**: `verificationEngine`; `getVerifiers`, `addVerifier`, `deleteVerifier`, `createVerificationRequest`, `getVerificationRequests`, `respondToVerificationRequest`
- **Storage & Dependencies**: `getDatabase` (SQLite).
- **UI & Gamification Connections**: Approving habit/task proof awards coins via `walletService.creditCoins` and strikes villains via `villainEngine.dealDamage('habit', 75, ...)`.

## 35. Villains & Bosses (`src/services/villains/`)
- **Key Files**: `villain-engine.ts`, `villain-types.ts`
- **Exports**: `getWeeklyTitanPhase`, `getPhaseModifier`, `villainEngine`
- **Storage & Dependencies**: `getDatabase` (`daily_villains`, `weekly_villains`, `villain_combat_logs`, `lifeos_state`).
- **UI & Gamification Connections**: Powers `src/app/lifeos/villains/index.tsx` and routes all combat/breach events to `unifiedGamificationEngine`.

## 36. Voice Assistant & Voice Packs (`src/services/voice/`)
- **Key Files**: `assistant-controller.ts`, `voice-pack-manager.ts`, `voice-service.ts`
- **Exports**: `assistantController`, `voicePackManager`, `voiceService`
- **Storage & Dependencies**: `AsyncStorage`, `getDatabase`.
- **UI & Gamification Connections**: Powers voice assistant commands in `src/app/focus/ghost-launcher.tsx` and downloadable offline voice packs.

## 37. Wallet, Razorpay & Dares (`src/services/wallet/`)
- **Key Files**: `wallet-service.ts`, `dare-service.ts`, `razorpay-checkout.ts`, `wallet-types.ts`
- **Exports**: `WalletService`, `walletService`; `dareService`; `openRazorpayDeposit`
- **Storage & Dependencies**: `getDatabase` (`wallet_balance`, `wallet_transactions`), `AsyncStorage`, `expo-app-blocker`, `fetch(`.
- **UI & Gamification Connections**: Central virtual coin/XP ledger and real-money ₹1+ dare escrow (`RealMoneyDareSection.tsx`, `tasks/detail.tsx`, `HabitEditView.tsx`).

## 38. Wellbeing & Quota Analytics (`src/services/wellbeing/`)
- **Key Files**: `quota-service.ts`
- **Exports**: `formatHoursMinutes`, `calculateFocusScore`, `findPeakDistractionHour`, `CATEGORY_COLORS`, `getCategoryBreakdown`, `isCurfewActive`, `isDailyQuotaExceeded`, `KNOWN_PACKAGES_INFO`
- **Storage & Dependencies**: Pure TypeScript analytics utilities.
- **UI & Gamification Connections**: Powers focus score, category breakdown, and quota/curfew checks across analytics and blocker views.

## 39. Root Service Modules (`src/services/*.ts`)
- **`src/services/storage.ts`**:
  - **Exports**: `DEFAULT_QUOTA_POLICIES`, `DEFAULT_SETTINGS`, `loadNinjaSettings`, `saveNinjaSettings`, `getTodayKey`, `recordIntercept`, `recordEarnedUnlock`, `addFocusCoins`, `recordAppUsageTick`, `recordPhoneUnlock`, `recordAppLaunch`, `updateAppQuotaPolicy`, `getBatchedNotifications`, `saveBatchedNotification`, `dismissBatchedNotification`, `clearAllBatchedNotifications`.
  - **Dependencies**: `AsyncStorage`, `expo-app-blocker`.
- **`src/services/intruder-audit.ts`**:
  - **Exports**: `logIntruderAttempt`, `getIntruderLogs`, `clearIntruderLogs`.
  - **Dependencies**: `AsyncStorage`. Used by `src/app/blocked.tsx` on failed PIN/pattern attempts.
