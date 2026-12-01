# NeuroNinja — Backend APIs, Local Database & Storage Architecture

> **Scope & Verification:** Every file path, SQLite table/column/index, `AsyncStorage` key, Android `SharedPreferences` key, and REST endpoint in this document is verified directly from source files in `src/` and `node_modules/expo-app-blocker/`.

---

## 1. Local-First SQLite Database (`neuroninja_lifeos.db`)

NeuroNinja uses `expo-sqlite` (`~58.0.15`) as its primary local-first persistence layer, initialized as a singleton in [`src/services/database/database.ts`](file:///c:/Users/acer/Desktop/neuro_ninja/src/services/database/database.ts) and migrated via [`src/services/database/migrations.ts`](file:///c:/Users/acer/Desktop/neuro_ninja/src/services/database/migrations.ts).

### 1.1 Initialization & Legacy Migration
- **Database file:** `neuroninja_lifeos.db` (opened with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`).
- **Singleton & Seeding:** `getDatabase()` runs `runMigrations(db)` followed by `seedAndMigrateLegacyData(db)`, which:
  1. Seeds default `task_lists` (`list_inbox`, `list_study`, `list_work`, `list_personal`) and `finance_profile` (`default_profile`).
  2. Performs a one-time migration (guarded by `AsyncStorage` key `@nn_migrated_to_sqlite_v1`) from legacy `AsyncStorage` keys:
     - `@neuroninja_mission_alarms_v1` → `alarms` + `alarm_missions`
     - `@neuroninja_habits_matrix_v1` → `habits_v2` + `habit_checkins`
     - `@neuroninja_smart_reminders_v1` → `tasks`
- **Version Note:** `migrations.ts` exports `CURRENT_DB_VERSION = 10`, while `runMigrations(db)` executes conditional schema blocks sequentially up through **`PRAGMA user_version = 19`**.

### 1.2 Migration Version History (`v1` – `v19`)

| Version | Tables Created / Altered | Seed Data / Key Changes |
|---|---|---|
| **v1** | `task_lists`, `tasks`, `task_tags`, `task_reminders`, `calendar_blocks`, `routines`, `routine_steps`, `routine_runs`, `alarms`, `alarm_missions`, `alarm_occurrences`, `sleep_diary`, `habits_v2`, `habit_checkins`, `lifeos_state` | Core LifeOS schema, WAL mode, foreign keys |
| **v2** | `journal_entries`, `notes`, `finance_transactions`, `finance_salaries`, `finance_emis`, `finance_investments`, `finance_networth`, `finance_profile`, `sync_outbox` | Journal, Notes, Finance v1, and offline-first `sync_outbox` queue |
| **v3** | `verifiers`, `verification_requests`; alters `habits_v2`, `habit_checkins`, `tasks` | Accountability verifiers, proof status, `sync_status` columns |
| **v4** | `goals`, `referrals`, `store_items`, `store_orders` (v4), `wallet_balance`, `wallet_transactions`, `brain_game_scores`, `guardian_links`, `subscriptions` | Seeds initial wallet (`650` coins, `1450` XP), `pro` subscription, 8 `store_items`, 1 starter goal |
| **v5** | `daily_villains`, `weekly_villains`, `villain_combat_logs`, `challenges`, `user_challenges`, `verification_proofs`, `parental_controls`, `app_quotas`, `parental_audit_logs` | Seeds `villain_daily_today`, `villain_weekly_current`, 5 challenges, default `parental_controls` (PIN `0000`), 4 `app_quotas` |
| **v6** | `shopping_lists`, `shopping_items`, `store_orders` (v6 DDL), `body_profiles`, `water_logs`, `fasting_sessions`, `meal_items`, `body_metrics`, `womens_health_profiles`, `womens_health_logs`, `mental_health_logs` | Seeds `list_default` with 7 grocery items and `user_primary` body profile |
| **v7** | `deep_work_sessions`, `upper_circuit_profile` | Pomodoro deep-work tracking; seeds `upper_circuit_profile` (`current`) |
| **v8** | `audio_vault_tracks` | Seeds 16 focus soundscape tracks (3 free, 13 unlockable) |
| **v9** | `finance_categories`, `finance_members`, `finance_transactions_v2`, `finance_salaries_v2`, `finance_emis_v2`, `finance_investments_v2`, `finance_networth_items_v2`, `finance_goals_v2`, `finance_profile_v2` | Web-to-mobile parity Finance v2; seeds 11 categories, 6 family member personas, `current` profile |
| **v10** | `player_rpg_state`, `weapons_catalog`, `player_chests`, `castle_buildings`, `ninja_friends`, `clan_raid_contributions` | Seeds 7 weapons, 5 citadel buildings, `current_player`, 4 starter friends, `chest_starter_01` |
| **v11** | `friend_castle_duels` | Async friend citadel duel replays & rewards |
| **v12** | `finance_ingestion_queue`, `finance_merchant_rules`, `finance_sync_sources`; alters `finance_transactions_v2` (`source`, `merchant_name`, `utr_ref`, `confidence`, `is_verified`) | Multi-channel finance ingestion; seeds 3 sync sources and 24 Indian merchant rules |
| **v13** | `voice_language_packs` | Seeds 6 language packs (`en-IN`, `ta-IN`, `hi-IN`, `te-IN`, `ml-IN`, `kn-IN`) |
| **v14** | `voice_pack_modules` | Modular STT/TTS/VAD packs (14 rows) |
| **v15** | Updates `voice_pack_modules.manifest_json` & `size_bytes` | Populates HuggingFace & GitHub ONNX model manifests |
| **v16** | Inserts 3 rows into `voice_pack_modules` | Adds `kws-en-v1` (Sherpa KWS) & `llm-qwen2.5-0.5b-q4` / `1.5b-q4` (GGUF) |
| **v17** | Inserts `oww-en-v1` into `voice_pack_modules` | Adds openWakeWord v0.5.1 3-stage ONNX pack |
| **v18** | `wellbeing_daily` | Digital Wellbeing daily history & `synced` flag |
| **v19** | `domain_mastery`, `ninja_badges`; alters `player_rpg_state` (`stamina`, `max_stamina`, `custom_name`, `custom_avatar`) | Seeds 4 domains (`finance`, `health`, `mind`, `focus`) |

---

### 1.3 Complete Table & Index Reference

#### Core Tasks, Calendar, Routines, Alarms & Habits (`v1`, `v3`)
- **`task_lists`**: `list_id` (PK), `title`, `color`, `icon`, `sort_order`, `created_at`
- **`tasks`**: `task_id` (PK), `title`, `description`, `status` (`'inbox'`), `priority` (`'normal'`), `list_id`, `parent_task_id`, `due_at_utc`, `due_local`, `timezone_id`, `estimated_minutes`, `completed_at`, `recurrence_json`, `show_countdown`, `source` (`'manual'`), `created_at`, `updated_at`, plus v3 columns: `verifier_type` (`'self'`), `verifier_id`, `verifier_email`, `verification_status` (`'none'`), `verified_at`, `verified_by`, `sync_status` (`'synced'`).
  - Indexes: `idx_tasks_status_due(status, due_at_utc)`, `idx_tasks_parent(parent_task_id)`
- **`task_tags`**: `task_id` (FK → `tasks` CASCADE), `tag_id`, `PRIMARY KEY(task_id, tag_id)`
- **`task_reminders`**: `reminder_id` (PK), `task_id` (FK → `tasks` CASCADE), `trigger_at_utc`, `timezone_id`, `native_notification_id`, `state` (`'scheduled'`)
- **`calendar_blocks`**: `block_id` (PK), `task_id`, `title`, `notes`, `start_at_utc`, `end_at_utc`, `timezone_id`, `color`, `source`, `external_event_ref`, `status`
  - Index: `idx_blocks_range(start_at_utc, end_at_utc)`
- **`routines`**: `routine_id` (PK), `title`, `category` (`'morning'`), `schedule_json`, `enabled`, `created_at`, `updated_at`
- **`routine_steps`**: `step_id` (PK), `routine_id` (FK → `routines` CASCADE), `position`, `title`, `duration_seconds`, `linked_action_json`, `UNIQUE(routine_id, position)`
- **`routine_runs`**: `run_id` (PK), `routine_id` (FK → `routines` CASCADE), `started_at`, `ended_at`, `current_step_id`, `status`, `progress_json`
- **`alarms`**: `alarm_id` (PK), `label`, `hour`, `minute`, `days_json`, `enabled`, `sound_id`, `vibrate`, `snooze_limit`, `snooze_interval_minutes`, `wake_check_enabled`, `wake_check_delay_minutes`, `linked_routine_id`, `linked_habit_id`, `created_at`, `updated_at`
- **`alarm_missions`**: `mission_id` (PK), `alarm_id` (FK → `alarms` CASCADE), `mission_type`, `config_json`, `fallback_type`, `enabled`
- **`alarm_occurrences`**: `occurrence_id` (PK), `alarm_id` (FK → `alarms` CASCADE), `scheduled_at`, `rang_at`, `dismissed_at`, `mission_status`, `fallback_used`, `delivery_status`
- **`sleep_diary`**: `entry_id` (PK), `sleep_start`, `wake_time`, `timezone_id`, `subjective_quality`, `notes`, `source`, `created_at`
- **`habits_v2`**: `habit_id` (PK), `title`, `frequency`, `schedule_json`, `category`, `icon`, `color`, `rest_days_json`, `recovery_window_days`, `challenge_target_days`, `reward_points`, `linked_alarm_id`, `linked_focus_minutes`, `created_at`, plus v3 columns: `description`, `longest_streak`, `verifier_type`, `verifier_id`, `verifier_email`, `coin_reward`, `xp_reward`, `sync_status`
- **`habit_checkins`**: `checkin_id` (PK), `habit_id` (FK → `habits_v2` CASCADE), `date`, `status`, `notes`, `created_at`, `UNIQUE(habit_id, date)`, plus v3 columns: `verified_at`, `verified_by`, `sync_status`
- **`lifeos_state`**: `key` (PK), `value_json`, `updated_at` — general key-value JSON store used by `getLifeOSState` / `setLifeOSState` and services (e.g. `finance_gmail_oauth_token`, `voice_pack_cdn_base`, `voice_nnapi_enabled`, `parental_biometrics_enabled`, `parental_security_q`, `parental_security_a`, `guardian_pairing_key`, `task_shared_lists_v1`, `task_assignments_v1`, `external_calendar_connection`, `sleep_schedule_config`, `sleep_sound_research_optin`).

#### Journal, Notes & Sync Outbox (`v2`)
- **`journal_entries`**: `id` (PK), `type` (`'morning'`), `date`, `title`, `content`, `mood_rating`, `energy_rating`, `tags_json`, `morning_data_json`, `evening_data_json`, `rant_data_json`, `is_burned`, `created_at`, `updated_at`, `sync_status`
  - Indexes: `idx_journal_date(date)`, `idx_journal_type(type)`
- **`notes`**: `id` (PK), `title`, `content`, `tags_json`, `category`, `is_pinned`, `is_archived`, `created_at`, `updated_at`, `sync_status`
  - Indexes: `idx_notes_pinned(is_pinned, updated_at)`, `idx_notes_category(category)`
- **`sync_outbox`**: `outbox_id` (PK), `entity_type`, `entity_id`, `action`, `payload_json`, `created_at`, `attempts`, `last_error`, `status` (`'pending'`)
  - Index: `idx_sync_outbox_status(status, created_at)`

#### Finance v1 (`v2`) & Finance v2 + Ingestion (`v9`, `v12`)
- **v1 Tables:** `finance_transactions` (indexes `idx_finance_date`, `idx_finance_type`), `finance_salaries`, `finance_emis`, `finance_investments`, `finance_networth`, `finance_profile`
- **v2 Tables:**
  - `finance_categories`: `id` (PK), `name`, `icon_type`, `icon_value`, `group_name`, `color`, `budget_limit`, `is_system`, `created_at`
  - `finance_members`: `id` (PK), `name`, `relationship`, `avatar_emoji`, `avatar_type`, `avatar_url`, `icon_name`, `color`, `is_custom`, `is_default`, `created_at`
  - `finance_transactions_v2`: `id` (PK), `amount`, `type`, `category`, `category_group`, `spent_on`, `payment_method`, `date`, `description`, `linked_goal_id`, `tags_json`, `is_recurring`, `receipt_url`, `created_at`, `updated_at`, `sync_status`, plus v12 columns: `source`, `merchant_name`, `utr_ref`, `confidence`, `is_verified`
    - Indexes: `idx_fin_tx2_date(date)`, `idx_fin_tx2_group(category_group)`, `idx_fin_tx2_spent_on(spent_on)`, `idx_fin_tx2_type(type)`
  - `finance_salaries_v2`, `finance_emis_v2`, `finance_investments_v2`, `finance_networth_items_v2`, `finance_goals_v2`, `finance_profile_v2`
- **v12 Ingestion Tables:**
  - `finance_ingestion_queue`: `id` (PK), `source`, `raw_hash` (UNIQUE), `utr_ref`, `amount`, `type`, `merchant_raw`, `merchant_normalized`, `suggested_category`, `suggested_group`, `suggested_member`, `payment_method`, `account_last4`, `confidence`, `status` (`'pending_review'`), `linked_tx_id`, `receipt_image_uri`, `raw_snippet`, `detected_at`, `created_at`
  - `finance_merchant_rules`: `id` (PK), `pattern` (UNIQUE), `normalized_name`, `category_id`, `category_group`, `spent_on`, `payment_method`, `hit_count`, `updated_at`
  - `finance_sync_sources`: `source_id` (PK), `is_enabled`, `last_sync_at`, `account_label`, `metadata_json`, `updated_at`

#### Accountability, Goals, Store, Wallet, Guardian & Parental Controls (`v3` – `v5`)
- **`verifiers`**: `id` (PK), `user_id`, `verifier_email`, `verifier_name`, `relationship`, `status`, `created_at`, `sync_status`
- **`verification_requests`**: `id` (PK), `task_id`, `habit_id`, `date`, `user_id`, `verifier_id`, `verifier_email`, `type`, `status`, `notes`, `proof_url`, `verifier_notes`, `created_at`, `responded_at`, `sync_status`
  - Indexes: `idx_verif_req_status(status, created_at)`, `idx_verif_req_habit(habit_id, date)`, `idx_verif_req_task(task_id)`
- **`verification_proofs`**: `id` (PK), `request_id`, `entity_type`, `entity_id`, `verifier_id`, `photo_uri`, `notes`, `status`, `rejection_reason`, `submitted_at`, `reviewed_at`, `coins_awarded`
- **`goals`**: `goal_id` (PK), `title`, `description`, `type`, `category`, `priority`, `status`, `target_date`, `progress`, `coin_reward`, `xp_reward`, `linked_tasks_json`, `linked_habits_json`, `created_at`, `completed_at`, `sync_status`
  - Indexes: `idx_goals_status(status)`, `idx_goals_category(category)`
- **`referrals`**: `referral_id` (PK), `referee_name`, `referee_email`, `referrer_code`, `status`, `coins_awarded`, `xp_awarded`, `invited_at`, `qualified_at`, `sync_status`
- **`store_items`**: `item_id` (PK), `title`, `subtitle`, `description`, `category`, `sub_category`, `coins_price`, `xp_required`, `image_url`, `badge_text`, `stock_quantity`, `is_purchased`, `impact_unit`, `impact_delivered`
- **`store_orders`**: `order_id` (PK), `item_id`, `item_title`, `coins_spent`, `status`, `shipping_address_json` (v4) / shipping & tracking columns (v6), `ordered_at`, `sync_status`
- **`wallet_balance`**: `id` (PK, `CHECK (id = 1)`), `coins`, `karma_xp`, `escrow_coins`, `streak_shields`, `ninja_rank`, `updated_at`
- **`wallet_transactions`**: `tx_id` (PK), `type`, `amount`, `balance_after`, `category`, `description`, `reference_id`, `created_at`, `sync_status`
  - Index: `idx_wallet_tx_created(created_at DESC)`
- **`brain_game_scores`**: `score_id` (PK), `game_slug`, `score`, `stars`, `difficulty`, `duration_seconds`, `coins_earned`, `xp_earned`, `played_at`, `sync_status`
  - Index: `idx_game_scores_slug(game_slug, score DESC)`
- **`guardian_links`**: `link_id` (PK), `guardian_name`, `guardian_email`, `role`, `status`, `remote_lock_enabled`, `daily_allowance_minutes`, `screen_time_used_minutes`, `created_at`, `sync_status`
- **`subscriptions`**: `id` (PK, `CHECK (id = 1)`), `tier`, `status`, `expires_at`, `auto_renew`, `billing_cycle`, `amount_inr`, `updated_at`
- **`parental_controls`**: `id` (PK, `CHECK (id = 1)`), `pin_hash`, `curfew_enabled`, `curfew_start_time`, `curfew_end_time`, `daily_total_quota_minutes`, `strict_curfew_active`, `emergency_contacts_json`, `updated_at`
- **`app_quotas`**: `package_name` (PK), `app_name`, `daily_limit_minutes`, `is_curfew_blocked`
- **`parental_audit_logs`**: `id` (PK), `event_type`, `package_name`, `details`, `created_at`

#### Gamification, RPG, Body, Focus, Voice & Wellbeing (`v5` – `v19`)
- **Villains & Challenges (`v5`):** `daily_villains`, `weekly_villains`, `villain_combat_logs`, `challenges`, `user_challenges`
- **Shopping & Body (`v6`):** `shopping_lists`, `shopping_items` (`idx_shopping_items_list`), `body_profiles`, `water_logs`, `fasting_sessions`, `meal_items` (`idx_meal_items_date`), `body_metrics`, `womens_health_profiles`, `womens_health_logs`, `mental_health_logs`
- **Deep Work & Audio (`v7`–`v8`):** `deep_work_sessions`, `upper_circuit_profile`, `audio_vault_tracks`
- **RPG & Citadel (`v10`–`v11`, `v19`):** `player_rpg_state`, `weapons_catalog`, `player_chests`, `castle_buildings`, `ninja_friends`, `clan_raid_contributions`, `friend_castle_duels`, `domain_mastery`, `ninja_badges`
- **Offline Voice/LLM (`v13`–`v17`):** `voice_language_packs`, `voice_pack_modules`
- **Digital Wellbeing (`v18`):** `wellbeing_daily` (`date_key` PK, `total_minutes`, `unlocks_count`, `total_opens`, `notifications_count`, `apps_json`, `updated_at`, `synced`) — managed by [`src/services/database/wellbeing-store.ts`](file:///c:/Users/acer/Desktop/neuro_ninja/src/services/database/wellbeing-store.ts).

---

## 2. `AsyncStorage` & `SecureStore` Key Inventory

> **Security Note:** `expo-secure-store` is **not installed** in [`package.json`](file:///c:/Users/acer/Desktop/neuro_ninja/package.json) and is **not imported anywhere** in `src/`. Cloud JWT tokens (`@nn_cloud_jwt_token`) are stored in `AsyncStorage`, while the Gmail OAuth access token (`finance_gmail_oauth_token`) and parental PIN hash (`parental_controls.pin_hash`) are stored in SQLite.

| Storage Key | Source File | Purpose |
|---|---|---|
| `@nn_cloud_api_url` | `src/services/sync/sync-engine.ts` | Custom backend base URL override (defaults to `https://neuroninja.vercel.app`) |
| `@nn_cloud_jwt_token` | `src/services/sync/sync-engine.ts` | Cloud session Bearer JWT / cookie token |
| `@nn_cloud_user_profile` | `src/services/sync/sync-engine.ts` | Cached `CloudUserProfile` JSON (`id`, `email`, `name`, `level`, `xp`, `coins`, `currentStreak`) |
| `@nn_last_synced_at` | `src/services/sync/sync-engine.ts` | ISO timestamp of last successful bidirectional sync |
| `@nn_migrated_to_sqlite_v1` | `src/services/database/database.ts` | Flag (`'true'`) indicating legacy AsyncStorage data was migrated to SQLite |
| `@nn_family_remote_state_v1` | `src/services/guardian/family-remote-service.ts` | `FamilyLinkState` JSON (`role`, `roomId`, `pairCode`, `secretToken`, `policy`, `childTelemetry`) |
| `@nn_arena_active_room_v1` | `src/services/games/arena-multiplayer-service.ts` | Active multiplayer `ArenaRoomState` JSON |
| `@neuroninja_active_real_dare_v1` | `src/services/wallet/dare-service.ts` | Active `RealMoneyDare` stake object |
| `@neuroninja_dare_history_v1` | `src/services/wallet/dare-service.ts` | Recent 20 settled `RealMoneyDare` records |
| `@neuroninja_task_stakes_v1_<taskId>` | `src/services/wallet/dare-service.ts` | Per-task real-money escrow stake (`EntityStakeInfo`) |
| `@neuroninja_habit_stakes_v1_<habitId>` | `src/services/wallet/dare-service.ts` | Per-habit real-money escrow stake (`EntityStakeInfo`) |
| `@neuroninja_dare_auto_renew_v1` | `src/services/wallet/dare-service.ts` | Boolean flag (`'true'` / `'false'`) for daily dare auto-renewal |
| `@neuro_ninja_settings_v1` | `src/services/storage.ts` | Core `NinjaAppSettings` (shield state, PIN/pattern, blocked packages, daily stats, quotas, coins) |
| `@neuro_ninja_batched_notifs_v1` | `src/services/storage.ts` | Up to 100 batched `BatchedNotificationItem` entries |
| `@neuro_ninja_doomscroll_v1` | `src/services/doomscroll/doomscroll-engine.ts` | Doomscroll analysis reports |
| `@neuro_ninja_recent_exits_v1` | `src/services/doomscroll/doomscroll-engine.ts` | Recent mindful exit records |
| `@neuro_ninja:dojo_stats_v1` | `src/services/dojo/dojo-stats.ts` | Dojo cognitive drill statistics |
| `@neuroninja_battle_arenas_v2` | `src/services/challenges/battle-arena-service.ts` | Battle arena challenge state |
| `@neuroninja_smart_reminders_v1` | `src/services/reminders/reminder-service.ts` | Legacy/fallback smart reminders list |
| `@neuroninja_reminder_notification_ids_v1` | `src/services/reminders/smart-reminder-engine.ts` | Map of scheduled local notification IDs |
| `@neuroninja_water_log_today_v1` | `src/services/reminders/smart-reminder-engine.ts` | Daily water reminder log |
| `@nn_focus_stem_mix_v1` | `src/services/audio/audio-vault-engine.ts` | Ambient audio stem mixer levels |
| `@nn_focus_active_track_v1` | `src/services/audio/audio-vault-engine.ts` | Currently selected audio vault track ID |
| `@nn_active_alarm_mission_state_v1` | `src/services/alarms/alarm-engine.ts` | Active alarm dismissal mission state |
| `@neuroninja_intruder_logs_v1` | `src/services/intruder-audit.ts` | Failed unlock / intruder attempt logs |
| `@neuro_ninja_vault_config_v1` | `src/services/vault/vault-service.ts` | Privacy vault configuration |
| `@neuroninja_privacy_vault_v1` | `src/components/privacy-vault.tsx` | Privacy vault UI items |
| `@neuro_ninja_focus_grove_v1` | `src/components/focus-grove.tsx` | Focus Grove planted trees state |
| `@study_rooms_custom_v1` | `src/app/focus/study-rooms.tsx` | User-created custom study rooms |
| `@ghost_launcher_cached_apps_v3` | `src/app/focus/ghost-launcher.tsx` | Cached installed app list for Ghost Launcher |
| `@ghost_launcher_user_prefs_v2` | `src/app/focus/ghost-launcher.tsx` | Ghost Launcher user preferences |
| `neuroninja_bg_wake_word_enabled` | `src/services/voice/assistant-controller.ts` | Background wake-word toggle (`'1'` / `'0'`) |
| `neuroninja_wake_threshold` | `src/services/voice/assistant-controller.ts` | Wake-word detection sensitivity threshold |
| `neuroninja_wake_mode` | `src/services/voice/assistant-controller.ts` | Wake-word engine mode |
| `neuroninja_ignore_device_media` | `src/services/voice/assistant-controller.ts` | Ignore media playback during wake-word listening (`'1'` / `'0'`) |

---

## 3. Native Android `SharedPreferences` Synced from JS

JS services (`blocker-engine.ts`, `parental-control-service.ts`, `family-remote-service.ts`, `dare-service.ts`) push runtime policy and UI configuration to Android `SharedPreferences` via the `expo-app-blocker` native module (`node_modules/expo-app-blocker/android/src/main/java/expo/modules/appblocker/`).

### 3.1 `expo_app_blocker_prefs` (`AppBlockerPrefs.kt`)
- **App Blocking & Unlocks:** `blocked_packages` (StringSet), `pending_intercepts`, `last_intercept_ts`, `transition_grace_until_ms`, `pkg_unlock_expires_<pkg>`, `pkg_budget_remaining_ms_<pkg>`.
- **Overlay & Foreground Notification UI (set via `configureAndroid`):** `overlay_title`, `overlay_text`, `overlay_bg_color`, `overlay_title_color`, `overlay_text_color`, `overlay_title_font_size`, `overlay_text_font_size`, `overlay_title_bold`, `overlay_padding`, `overlay_icon_size`, `overlay_icon_gap`, `overlay_title_gap`, `overlay_show_spinner`, `overlay_spinner_size`, `overlay_spinner_gap`, `overlay_spinner_color`, `notification_title`, `notification_text`.
- **Floating Doomscroll HUD & Notification Firewall:** `floating_hud_enabled`, `monitored_hud_packages`, `doomscroll_alert_minutes`, `doomscroll_alert_scrolls`, `today_doomscroll_sessions`, `vip_packages`, `notification_filter_enabled`, `suppress_all_non_vip`.
- **Curfew & Parental PIN:** `curfew_enabled`, `curfew_start_minutes`, `curfew_end_minutes`, `curfew_strict`, `parental_pin_hash`.
- **Surgical Reels & Short-Video Budget:** `surgical_reels_block`, `reel_daily_budget`, `today_reels_count`, `last_reel_date`, `reel_history_json`, `today_instagram_count`, `today_youtube_count`, `today_other_count`.
- **Active Real-Money Dare HUD:** `active_dare_id`, `active_dare_stake`, `active_dare_target`, `active_dare_status`, `active_dare_title`.

### 3.2 Auxiliary Native Preference Stores
- **`guardian_domain_prefs`** (`GuardianDomainStore.kt`): `custom_blocklist`, `custom_allowlist`, `block_adult`, `block_malware`, `block_ads`, `block_violence`, `stat_threats_blocked`, `stat_ads_blocked`, `stat_total_queries`, `upstream_primary_dns`, `upstream_secondary_dns`, `upstream_dns_label`.
- **`neuroninja_suppressed_notifications`** (`SuppressedNotificationStore.kt`): `stored_suppressed_items`.
- **`guardian_notif_stats`** (`AppBlockerPrefs.kt`): Notification suppression statistics.

---

## 4. Remote Backend REST APIs & External Integrations

- **Default Base URL:** `https://neuroninja.vercel.app` (`DEFAULT_PRODUCTION_API_URL` in `sync-engine.ts`).
- **Transport:** All backend communication uses HTTPS `fetch()` REST endpoints and `expo-web-browser` OAuth/Checkout redirects. **No WebSockets (`ws://` / `wss://`) are used** in `src/services/`.
- **Authentication Headers:** Authenticated calls send `Authorization: Bearer <token>` (and `sync-engine.ts` also sends `Cookie: auth-token=<token>`).

### 4.1 Auth & Account (`/api/auth/*`, `/api/account/*`)
| Endpoint | Method | Purpose & Payload / Response | Source |
|---|---|---|---|
| `/api/auth/login` | `POST` | `{ email, password }` → `{ success, token, user }` | `sync-engine.ts` |
| `/api/auth/register` | `POST` | `{ email, password, name }` → `{ success }` (auto-triggers login) | `sync-engine.ts` |
| `/api/auth/oauth-handler` | `POST` | `{ user: { uid, email, displayName, photoURL }, provider, isNewUser }` → `{ success, token, user }` | `sync-engine.ts` |
| `/auth/mobile-connect` | Browser | `?returnUrl=neuroninja://auth-callback` → redirects back with `?token=...&user=...` | `SyncAuthModal.tsx` |
| `/api/auth/me` | `GET` | Refreshes `CloudUserProfile` (`plan`, `level`, `xp`, `coins`, `currentStreak`, `longestStreak`) | `sync-engine.ts` |
| `/api/account/delete` | `DELETE` | Deletes remote account & clears local auth keys | `sync-engine.ts` |

### 4.2 Bidirectional LifeOS Sync (`sync-engine.ts`)
1. **Outbox Push (`drainOutbox`, up to 100 `pending` rows per cycle):**
   - `habit_completion` → `POST /api/habits/${habitId}/update-completion` (`{ date, state, confirmForfeit: true }`)
   - `habit` → `POST|DELETE /api/habits`
   - `task` → `POST|DELETE /api/tasks`
   - `journal` → `POST|DELETE /api/journal`
   - `note` → `POST|DELETE /api/notes`
   - `finance_transaction` → `POST|DELETE /api/expenses`
   - `finance_salary` → `POST|DELETE /api/finance/salary`
   - `finance_emi` → `POST|DELETE /api/finance/emi`
   - `finance_investment` → `POST|DELETE /api/finance/investments`
   - `finance_networth` → `POST|DELETE /api/finance/net-worth-items`
   - `body_water` → `POST|DELETE /api/body/water`
   - `body_fasting` → `POST|DELETE /api/body/fasting`
   - `body_meals` → `POST|DELETE /api/body/meals`
   - `body_mental` → `POST|DELETE /api/body/mental-health`
   - `body_metrics` → `POST|DELETE /api/body/metrics`
   - `store_orders` → `POST|DELETE /api/store/order`
   - `shopping_lists` → `POST|DELETE /api/shopping/sync`
   - `user_stats` → `POST|DELETE /api/user/sync-stats`
2. **Delta Pull (`pullRemoteDeltas`, Last-Write-Wins via `updated_at`):**
   - `GET /api/habits` + `GET /api/habits/${hId}/completions?limit=100`
   - `GET /api/tasks`
   - `GET /api/expenses`
   - `GET /api/journal?limit=100`
   - `GET /api/notes`
3. **Digital Wellbeing Sync (`syncWellbeingData`):**
   - `POST /api/wellbeing/sync` (`{ days: unsynced, appTimers? }`) → marks `wellbeing_daily.synced = 1`
   - `GET /api/wellbeing/sync` → `upsertWellbeingDays(json.data.days)`

### 4.3 Wallet, Escrow & Razorpay (`dare-service.ts`, `razorpay-checkout.ts`)
- **Razorpay Deposit:** Launches `WebBrowser.openAuthSessionAsync` to `${baseUrl}/checkout?amount=${amountRupees}&redirect=${redirectUri}&token=${token}`. Returns to `neuroninja://wallet/callback` with `status` (`success` | `cancelled`), `paymentId`, `orderId`, or `error`.
- **Dares & Stakes:**
  - `GET /api/wallet/dare/active` → `{ hasActiveDare, activeDare, wallet }`
  - `POST /api/wallet/dare/create` → `{ dareType, stakeAmount (paise), targetLimit, title }` (handles `402 INSUFFICIENT_BALANCE`)
  - `POST /api/wallet/dare/settle` → `{ dareId, action: 'BREACH' | 'COMPLETE', currentCount, reason }`
  - `POST /api/wallet/stake` → `{ referenceType: 'task' | 'habit', referenceId, amount (paise), deadline }`

### 4.4 Family Remote Policy & Telemetry (`family-remote-service.ts`)
- `POST /api/family/pair/create`: `{ roomId, pairCode, secretToken, policy }`
- `POST /api/family/pair/join`: `{ roomId, pairCode, secretToken, deviceName, platform }`
- `POST /api/family/policy`: `{ roomId, pairCode, policy }` (`RemoteFamilyPolicy`: `eyeShield`, `studyLock`, `bedtimeCurfew`, `safeContentSearch`, `appLimits`, `extensions`)
- `GET /api/family/policy?roomId=...`: Child polls remote policy and applies it locally to `blockerEngine` & `expo-app-blocker`
- `GET /api/family/state?roomId=...`: Parent polls `{ pairedDeviceName, telemetry, policy }`
- `POST /api/family/telemetry`: Child pushes `{ roomId, telemetry: ChildTelemetrySnapshot }`

### 4.5 Online RPG Arena, Clans & Brain Games (`online-arena-service.ts`, `arena-multiplayer-service.ts`)
- `POST /api/rpg/sync`: Syncs `playerLevel`, `ninjaBelt`, `equippedWeapon`, `dailyBossesSlain`, `weeklyBossesSlain`, `domains`, `badges`, `citadel`
- `GET /api/rpg/leaderboard?scope=global|clan|friends&clanId=...`: Returns ranked `OnlineLeaderboardEntry[]`
- `GET /api/rpg/profile/${userId}`: Returns `OnlinePlayerProfile`
- `POST /api/rpg/raid` / `GET /api/rpg/raid`: Executes base raid (`{ defenderId }`) or fetches `OnlineBattleLog[]`
- `GET /api/rpg/clans` / `POST /api/rpg/clans`: Lists clans or `{ action: 'create' | 'join', ... }`
- `POST /api/friends`: `{ email?, friendCode? }`
- `POST /api/brain-games/rooms`: `{ gameSlug, mode: 'duel' }`
- **Multiplayer Room Relay (`arena-multiplayer-service.ts`):** `POST /api/arena/room/create`, `GET /api/arena/room?roomId=...&code=...`, `POST /api/arena/room/join`, `POST /api/arena/room/score`

### 4.6 External APIs & On-Device Ingestion
- **Gmail OAuth & Receipt Sync (`gmail-sync-service.ts`):**
  - OAuth: `https://accounts.google.com/o/oauth2/v2/auth` (scope `gmail.readonly email`, redirect `neuroninja://auth/gmail`)
  - Profile: `GET https://www.googleapis.com/gmail/v1/users/me/profile`
  - Messages: `GET https://www.googleapis.com/gmail/v1/users/me/messages?q=...&maxResults=25` + `GET .../messages/${id}?format=metadata`
- **Native Finance Bridges (`native-finance-bridge.ts`):** `NinjaFinanceCaptureModule` (notification listener & `READ_SMS`), `NinjaVoiceModule`, `NinjaReceiptOcrModule` → fed into `financeIngestionEngine.ingestCandidate()` with `raw_hash` and `utr_ref` / `(amount, type, date)` deduplication.
- **Voice & Local LLM Model Downloads (`migrations.ts`, `voice-pack-manager.ts`):** Direct HTTPS downloads from HuggingFace (`huggingface.co/NiranjanYadavIN/indicconformer-sherpa-onnx`, `csukuangfj/sherpa-onnx-whisper-tiny`, `csukuangfj/vits-vctk`, `mobilebytesensei/sherpa-onnx-kws-zipformer-gigaspeech-3.3M`, `Qwen/Qwen2.5-0.5B-Instruct-GGUF`, `Qwen/Qwen2.5-1.5B-Instruct-GGUF`) and GitHub (`k2-fsa/sherpa-onnx`, `dscripka/openWakeWord`).

---

## 5. Data-Flow & Sync Diagrams

### 5.1 Local-First SQLite & Bidirectional Cloud Sync

```mermaid
sequenceDiagram
    autonumber
    participant UI as App / Service
    participant DB as SQLite (neuroninja_lifeos.db)
    participant Outbox as sync_outbox
    participant Sync as SyncEngine
    participant API as neuroninja.vercel.app

    UI->>DB: Write entity (status/sync_status='pending')
    UI->>Outbox: enqueueSyncItem(entityType, entityId, action, payload)

    Note over Sync,API: Triggered on login, manual sync, or foreground
    Sync->>Outbox: SELECT * WHERE status='pending' LIMIT 100
    loop Each pending mutation
        Sync->>API: POST/DELETE /api/<entity> (Bearer + Cookie)
        alt 2xx OK or 404
            API-->>Sync: Success
            Sync->>Outbox: DELETE row
        else Error / Offline
            Sync->>Outbox: Increment attempts, store last_error
        end
    end

    Sync->>API: GET /api/habits, /tasks, /expenses, /journal, /notes
    API-->>Sync: Remote records
    Sync->>DB: UPSERT (Last-Write-Wins on updated_at)
    Sync->>API: POST & GET /api/wellbeing/sync
    Sync->>API: GET /api/auth/me
```

### 5.2 Family Remote Policy & Native Blocker Sync

```mermaid
flowchart LR
    P[Parent Device] -->|POST /api/family/policy| Relay[(neuroninja.vercel.app)]
    Relay -->|GET /api/family/policy| C[Child: FamilyRemoteService]
    C -->|applyPolicyToLocalDevice| BE[BlockerEngine & expo-app-blocker]
    BE -->|Write Prefs| SP[(SharedPreferences: expo_app_blocker_prefs)]
    SP -->|Read Policy| NS[Native Accessibility / VPN / HUD Services]
    NS -->|UsageStats & Reels Count| C
    C -->|POST /api/family/telemetry| Relay
    Relay -->|GET /api/family/state| P
```

### 5.3 Multi-Channel Finance Ingestion & Deduplication

```mermaid
flowchart TD
    SMS[Bank/UPI SMS] --> Bridge[NativeFinanceCaptureModule]
    Notif[App Notifications] --> Bridge
    Gmail[Gmail API Receipts] --> GmailParser[parseGmailReceipt]
    OCR[Camera Receipt OCR] --> OcrBridge[NinjaReceiptOcrModule]

    Bridge --> SmsParser[parseSmsOrNotification]
    SmsParser --> Engine[FinanceIngestionEngine]
    GmailParser --> Engine
    OcrBridge --> Engine

    Engine -->|Apply| Rules[(finance_merchant_rules)]
    Rules -->|Check raw_hash| HashDedup{Duplicate?}
    HashDedup -->|Yes| Drop[Ignore]
    HashDedup -->|No| UtrMatch{Match utr_ref or<br/>amount+type+date?}
    UtrMatch -->|Yes| Merge[Enrich finance_transactions_v2<br/>Log 'merged' in queue]
    UtrMatch -->|No| PostOrQueue[Auto-post to finance_transactions_v2<br/>or hold in finance_ingestion_queue]
```
