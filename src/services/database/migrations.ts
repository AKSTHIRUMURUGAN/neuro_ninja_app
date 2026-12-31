import type * as SQLite from 'expo-sqlite';

export const CURRENT_DB_VERSION = 23;

const SCHEMA_V1 = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS task_lists (
  list_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#10B981',
  icon TEXT NOT NULL DEFAULT 'format-list-bulleted',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  task_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'inbox',
  priority TEXT NOT NULL DEFAULT 'normal',
  list_id TEXT,
  parent_task_id TEXT,
  due_at_utc TEXT,
  due_local TEXT,
  timezone_id TEXT,
  estimated_minutes INTEGER,
  completed_at TEXT,
  recurrence_json TEXT,
  show_countdown INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status_due ON tasks(status, due_at_utc);
CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parent_task_id);

CREATE TABLE IF NOT EXISTS task_tags (
  task_id TEXT NOT NULL REFERENCES tasks(task_id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL,
  PRIMARY KEY(task_id, tag_id)
);

CREATE TABLE IF NOT EXISTS task_reminders (
  reminder_id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(task_id) ON DELETE CASCADE,
  trigger_at_utc TEXT NOT NULL,
  timezone_id TEXT NOT NULL,
  native_notification_id TEXT,
  state TEXT NOT NULL DEFAULT 'scheduled'
);

CREATE TABLE IF NOT EXISTS calendar_blocks (
  block_id TEXT PRIMARY KEY,
  task_id TEXT,
  title TEXT NOT NULL,
  notes TEXT,
  start_at_utc TEXT NOT NULL,
  end_at_utc TEXT NOT NULL,
  timezone_id TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#10B981',
  source TEXT NOT NULL DEFAULT 'manual',
  external_event_ref TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled'
);
CREATE INDEX IF NOT EXISTS idx_blocks_range ON calendar_blocks(start_at_utc, end_at_utc);

CREATE TABLE IF NOT EXISTS routines (
  routine_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'morning',
  schedule_json TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS routine_steps (
  step_id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL REFERENCES routines(routine_id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  duration_seconds INTEGER,
  linked_action_json TEXT,
  UNIQUE(routine_id, position)
);

CREATE TABLE IF NOT EXISTS routine_runs (
  run_id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL REFERENCES routines(routine_id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  current_step_id TEXT,
  status TEXT NOT NULL,
  progress_json TEXT
);

CREATE TABLE IF NOT EXISTS alarms (
  alarm_id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  hour INTEGER NOT NULL,
  minute INTEGER NOT NULL,
  days_json TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  sound_id TEXT NOT NULL DEFAULT 'zen_bell',
  vibrate INTEGER NOT NULL DEFAULT 1,
  snooze_limit INTEGER NOT NULL DEFAULT 3,
  snooze_interval_minutes INTEGER NOT NULL DEFAULT 5,
  wake_check_enabled INTEGER NOT NULL DEFAULT 1,
  wake_check_delay_minutes INTEGER NOT NULL DEFAULT 3,
  linked_routine_id TEXT,
  linked_habit_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alarm_missions (
  mission_id TEXT PRIMARY KEY,
  alarm_id TEXT NOT NULL REFERENCES alarms(alarm_id) ON DELETE CASCADE,
  mission_type TEXT NOT NULL,
  config_json TEXT NOT NULL,
  fallback_type TEXT NOT NULL DEFAULT 'emergency',
  enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS alarm_occurrences (
  occurrence_id TEXT PRIMARY KEY,
  alarm_id TEXT NOT NULL REFERENCES alarms(alarm_id) ON DELETE CASCADE,
  scheduled_at TEXT NOT NULL,
  rang_at TEXT,
  dismissed_at TEXT,
  mission_status TEXT,
  fallback_used INTEGER NOT NULL DEFAULT 0,
  delivery_status TEXT NOT NULL DEFAULT 'scheduled'
);

CREATE TABLE IF NOT EXISTS sleep_diary (
  entry_id TEXT PRIMARY KEY,
  sleep_start TEXT,
  wake_time TEXT,
  timezone_id TEXT NOT NULL,
  subjective_quality INTEGER,
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habits_v2 (
  habit_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'daily',
  schedule_json TEXT,
  category TEXT NOT NULL DEFAULT 'mind',
  icon TEXT NOT NULL DEFAULT 'leaf-outline',
  color TEXT NOT NULL DEFAULT '#10B981',
  rest_days_json TEXT NOT NULL DEFAULT '[]',
  recovery_window_days INTEGER NOT NULL DEFAULT 1,
  challenge_target_days INTEGER NOT NULL DEFAULT 21,
  reward_points INTEGER NOT NULL DEFAULT 10,
  linked_alarm_id TEXT,
  linked_focus_minutes INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habit_checkins (
  checkin_id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits_v2(habit_id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  notes TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(habit_id, date)
);

CREATE TABLE IF NOT EXISTS lifeos_state (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

const SCHEMA_V2 = `
-- Neuro Journal Table
CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'morning',
  date TEXT NOT NULL,
  title TEXT,
  content TEXT NOT NULL DEFAULT '',
  mood_rating INTEGER,
  energy_rating INTEGER,
  tags_json TEXT NOT NULL DEFAULT '[]',
  morning_data_json TEXT,
  evening_data_json TEXT,
  rant_data_json TEXT,
  is_burned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);
CREATE INDEX IF NOT EXISTS idx_journal_date ON journal_entries(date);
CREATE INDEX IF NOT EXISTS idx_journal_type ON journal_entries(type);

-- Neuro Notes Table
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  category TEXT NOT NULL DEFAULT 'General',
  is_pinned INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);
CREATE INDEX IF NOT EXISTS idx_notes_pinned ON notes(is_pinned, updated_at);
CREATE INDEX IF NOT EXISTS idx_notes_category ON notes(category);

-- Neuro Finance Tables
CREATE TABLE IF NOT EXISTS finance_transactions (
  id TEXT PRIMARY KEY,
  amount REAL NOT NULL,
  type TEXT NOT NULL DEFAULT 'expense',
  category TEXT NOT NULL DEFAULT 'General',
  payment_method TEXT NOT NULL DEFAULT 'UPI',
  date TEXT NOT NULL,
  description TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);
CREATE INDEX IF NOT EXISTS idx_finance_date ON finance_transactions(date);
CREATE INDEX IF NOT EXISTS idx_finance_type ON finance_transactions(type);

CREATE TABLE IF NOT EXISTS finance_salaries (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  monthly_amount REAL NOT NULL,
  pay_date INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);

CREATE TABLE IF NOT EXISTS finance_emis (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  monthly_amount REAL NOT NULL,
  total_amount REAL NOT NULL,
  remaining_amount REAL NOT NULL,
  due_day INTEGER NOT NULL DEFAULT 5,
  interest_rate REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);

CREATE TABLE IF NOT EXISTS finance_investments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'stocks',
  invested_amount REAL NOT NULL,
  current_value REAL NOT NULL,
  returns_percent REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);

CREATE TABLE IF NOT EXISTS finance_networth (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'asset',
  value REAL NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);

CREATE TABLE IF NOT EXISTS finance_profile (
  id TEXT PRIMARY KEY,
  currency TEXT NOT NULL DEFAULT '₹',
  monthly_budget REAL NOT NULL DEFAULT 25000,
  savings_goal REAL NOT NULL DEFAULT 100000,
  updated_at TEXT NOT NULL
);

-- Offline-First Outbox Queue (Notion / Linear Parity)
CREATE TABLE IF NOT EXISTS sync_outbox (
  outbox_id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
);
CREATE INDEX IF NOT EXISTS idx_sync_outbox_status ON sync_outbox(status, created_at);
`;

const SCHEMA_V3 = `
-- Verifiers table for Social / Parent / Friend accountability
CREATE TABLE IF NOT EXISTS verifiers (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  verifier_email TEXT NOT NULL,
  verifier_name TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT 'friend',
  status TEXT NOT NULL DEFAULT 'accepted',
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);

-- Verification Requests (habits & tasks accountability inbox)
CREATE TABLE IF NOT EXISTS verification_requests (
  id TEXT PRIMARY KEY,
  task_id TEXT,
  habit_id TEXT,
  date TEXT,
  user_id TEXT,
  verifier_id TEXT,
  verifier_email TEXT,
  type TEXT NOT NULL DEFAULT 'habit',
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT,
  proof_url TEXT,
  verifier_notes TEXT,
  created_at TEXT NOT NULL,
  responded_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);
CREATE INDEX IF NOT EXISTS idx_verif_req_status ON verification_requests(status, created_at);
CREATE INDEX IF NOT EXISTS idx_verif_req_habit ON verification_requests(habit_id, date);
CREATE INDEX IF NOT EXISTS idx_verif_req_task ON verification_requests(task_id);
`;

const SCHEMA_V4 = `
-- 1. Goals Table
CREATE TABLE IF NOT EXISTS goals (
  goal_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  type TEXT NOT NULL DEFAULT 'short-term',
  category TEXT NOT NULL DEFAULT 'personal',
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'in-progress',
  target_date TEXT,
  progress INTEGER NOT NULL DEFAULT 0,
  coin_reward INTEGER NOT NULL DEFAULT 100,
  xp_reward INTEGER NOT NULL DEFAULT 250,
  linked_tasks_json TEXT,
  linked_habits_json TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);
CREATE INDEX IF NOT EXISTS idx_goals_status ON goals(status);
CREATE INDEX IF NOT EXISTS idx_goals_category ON goals(category);

-- 2. Referrals Table
CREATE TABLE IF NOT EXISTS referrals (
  referral_id TEXT PRIMARY KEY,
  referee_name TEXT,
  referee_email TEXT,
  referrer_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  coins_awarded INTEGER NOT NULL DEFAULT 0,
  xp_awarded INTEGER NOT NULL DEFAULT 0,
  invited_at TEXT NOT NULL,
  qualified_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);

-- 3. Store Catalog & Orders
CREATE TABLE IF NOT EXISTS store_items (
  item_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  category TEXT NOT NULL,
  sub_category TEXT NOT NULL,
  coins_price INTEGER NOT NULL,
  xp_required INTEGER NOT NULL DEFAULT 0,
  image_url TEXT,
  badge_text TEXT,
  stock_quantity INTEGER NOT NULL DEFAULT -1,
  is_purchased INTEGER NOT NULL DEFAULT 0,
  impact_unit TEXT,
  impact_delivered INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS store_orders (
  order_id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES store_items(item_id),
  item_title TEXT NOT NULL,
  coins_spent INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  shipping_address_json TEXT,
  ordered_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);

-- 4. Focus Wallet & Transactions
CREATE TABLE IF NOT EXISTS wallet_balance (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  coins INTEGER NOT NULL DEFAULT 500,
  karma_xp INTEGER NOT NULL DEFAULT 1200,
  escrow_coins INTEGER NOT NULL DEFAULT 0,
  streak_shields INTEGER NOT NULL DEFAULT 1,
  ninja_rank TEXT NOT NULL DEFAULT 'Green Belt',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  tx_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  reference_id TEXT,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_created ON wallet_transactions(created_at DESC);

-- 5. Brain Game Scores & Leaderboards
CREATE TABLE IF NOT EXISTS brain_game_scores (
  score_id TEXT PRIMARY KEY,
  game_slug TEXT NOT NULL,
  score INTEGER NOT NULL,
  stars INTEGER NOT NULL DEFAULT 1,
  difficulty TEXT NOT NULL DEFAULT 'medium',
  duration_seconds INTEGER NOT NULL,
  coins_earned INTEGER NOT NULL,
  xp_earned INTEGER NOT NULL,
  played_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);
CREATE INDEX IF NOT EXISTS idx_game_scores_slug ON brain_game_scores(game_slug, score DESC);

-- 6. Guardian Links & Subscriptions
CREATE TABLE IF NOT EXISTS guardian_links (
  link_id TEXT PRIMARY KEY,
  guardian_name TEXT NOT NULL,
  guardian_email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'parent',
  status TEXT NOT NULL DEFAULT 'active',
  remote_lock_enabled INTEGER NOT NULL DEFAULT 1,
  daily_allowance_minutes INTEGER NOT NULL DEFAULT 120,
  screen_time_used_minutes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'synced'
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  tier TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'active',
  expires_at TEXT,
  auto_renew INTEGER NOT NULL DEFAULT 0,
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  amount_inr INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
`;

const SCHEMA_V5 = `
-- 1. Daily Villains Table
CREATE TABLE IF NOT EXISTS daily_villains (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  avatar_symbol TEXT NOT NULL,
  theme_color TEXT NOT NULL,
  element TEXT NOT NULL,
  max_hp INTEGER NOT NULL,
  current_hp INTEGER NOT NULL,
  attack_power INTEGER NOT NULL,
  status TEXT NOT NULL, -- 'active', 'defeated', 'escaped'
  day_date TEXT NOT NULL, -- YYYY-MM-DD
  coins_bounty INTEGER NOT NULL,
  xp_bounty INTEGER NOT NULL,
  loot_item_id TEXT,
  created_at TEXT NOT NULL
);

-- 2. Weekly Raid Boss Table
CREATE TABLE IF NOT EXISTS weekly_villains (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  avatar_symbol TEXT NOT NULL,
  theme_color TEXT NOT NULL,
  element TEXT NOT NULL,
  max_hp INTEGER NOT NULL,
  current_hp INTEGER NOT NULL,
  phase INTEGER NOT NULL DEFAULT 1,
  week_id TEXT NOT NULL, -- e.g. '2026-W47'
  status TEXT NOT NULL, -- 'active', 'defeated', 'escaped'
  coins_bounty INTEGER NOT NULL,
  xp_bounty INTEGER NOT NULL,
  trophy_title TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 3. Combat Logs Table
CREATE TABLE IF NOT EXISTS villain_combat_logs (
  id TEXT PRIMARY KEY,
  villain_id TEXT NOT NULL,
  villain_type TEXT NOT NULL, -- 'daily', 'weekly'
  action_source TEXT NOT NULL, -- 'habit', 'task', 'pomodoro', 'brain_game', 'breach_penalty'
  damage_dealt INTEGER NOT NULL,
  counter_damage INTEGER NOT NULL,
  log_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 4. Challenges Catalog Table
CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  badge_icon TEXT NOT NULL,
  category TEXT NOT NULL, -- 'detox', 'streak', 'focus', 'arena', 'zen'
  duration_days INTEGER NOT NULL,
  target_metric TEXT NOT NULL, -- 'screen_time_max', 'habits_completed', 'pomodoro_mins', 'arena_wins', 'zero_breaches'
  target_value INTEGER NOT NULL,
  coin_reward INTEGER NOT NULL,
  xp_reward INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

-- 5. User Enrolled Challenges Table
CREATE TABLE IF NOT EXISTS user_challenges (
  id TEXT PRIMARY KEY,
  challenge_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT 'local_ninja',
  status TEXT NOT NULL, -- 'in_progress', 'completed', 'failed'
  current_progress INTEGER NOT NULL DEFAULT 0,
  start_date TEXT NOT NULL,
  completed_at TEXT,
  reward_claimed INTEGER NOT NULL DEFAULT 0
);

-- 6. Verification Proofs Table
CREATE TABLE IF NOT EXISTS verification_proofs (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  entity_type TEXT NOT NULL, -- 'habit', 'task'
  entity_id TEXT NOT NULL,
  verifier_id TEXT NOT NULL,
  photo_uri TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL, -- 'pending', 'verified', 'rejected'
  rejection_reason TEXT,
  submitted_at TEXT NOT NULL,
  reviewed_at TEXT,
  coins_awarded INTEGER NOT NULL DEFAULT 0
);

-- 7. Parental Controls Configuration
CREATE TABLE IF NOT EXISTS parental_controls (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  pin_hash TEXT NOT NULL,
  curfew_enabled INTEGER NOT NULL DEFAULT 1,
  curfew_start_time TEXT NOT NULL DEFAULT '21:30',
  curfew_end_time TEXT NOT NULL DEFAULT '06:30',
  daily_total_quota_minutes INTEGER NOT NULL DEFAULT 120,
  strict_curfew_active INTEGER NOT NULL DEFAULT 1,
  emergency_contacts_json TEXT DEFAULT '[]',
  updated_at TEXT NOT NULL
);

-- 8. App Usage Quotas
CREATE TABLE IF NOT EXISTS app_quotas (
  package_name TEXT PRIMARY KEY,
  app_name TEXT NOT NULL,
  daily_limit_minutes INTEGER NOT NULL,
  is_curfew_blocked INTEGER NOT NULL DEFAULT 1
);

-- 9. Parental Audit Logs
CREATE TABLE IF NOT EXISTS parental_audit_logs (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL, -- 'curfew_block', 'quota_exceeded', 'parent_override', 'settings_tamper_attempt'
  package_name TEXT,
  details TEXT,
  created_at TEXT NOT NULL
);
`;

export async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion < 1) {
    await db.execAsync(SCHEMA_V1);
    await db.execAsync('PRAGMA user_version = 1');
  }

  if (currentVersion < 2) {
    await db.execAsync(SCHEMA_V2);
    await db.execAsync('PRAGMA user_version = 2');
  }

  if (currentVersion < 3) {
    await db.execAsync(SCHEMA_V3);

    // Safely add missing columns to habits_v2
    const habitCols = await db.getAllAsync<{ name: string }>("PRAGMA table_info(habits_v2)");
    const habitColNames = new Set(habitCols.map(c => c.name));

    if (!habitColNames.has('description')) {
      await db.execAsync("ALTER TABLE habits_v2 ADD COLUMN description TEXT;");
    }
    if (!habitColNames.has('longest_streak')) {
      await db.execAsync("ALTER TABLE habits_v2 ADD COLUMN longest_streak INTEGER DEFAULT 0;");
    }
    if (!habitColNames.has('verifier_type')) {
      await db.execAsync("ALTER TABLE habits_v2 ADD COLUMN verifier_type TEXT DEFAULT 'self';");
    }
    if (!habitColNames.has('verifier_id')) {
      await db.execAsync("ALTER TABLE habits_v2 ADD COLUMN verifier_id TEXT;");
    }
    if (!habitColNames.has('verifier_email')) {
      await db.execAsync("ALTER TABLE habits_v2 ADD COLUMN verifier_email TEXT;");
    }
    if (!habitColNames.has('coin_reward')) {
      await db.execAsync("ALTER TABLE habits_v2 ADD COLUMN coin_reward INTEGER DEFAULT 5;");
    }
    if (!habitColNames.has('xp_reward')) {
      await db.execAsync("ALTER TABLE habits_v2 ADD COLUMN xp_reward INTEGER DEFAULT 25;");
    }
    if (!habitColNames.has('sync_status')) {
      await db.execAsync("ALTER TABLE habits_v2 ADD COLUMN sync_status TEXT DEFAULT 'synced';");
    }

    // Safely add missing columns to habit_checkins
    const checkinCols = await db.getAllAsync<{ name: string }>("PRAGMA table_info(habit_checkins)");
    const checkinColNames = new Set(checkinCols.map(c => c.name));

    if (!checkinColNames.has('verified_at')) {
      await db.execAsync("ALTER TABLE habit_checkins ADD COLUMN verified_at TEXT;");
    }
    if (!checkinColNames.has('verified_by')) {
      await db.execAsync("ALTER TABLE habit_checkins ADD COLUMN verified_by TEXT;");
    }
    if (!checkinColNames.has('sync_status')) {
      await db.execAsync("ALTER TABLE habit_checkins ADD COLUMN sync_status TEXT DEFAULT 'synced';");
    }

    // Safely add missing columns to tasks
    const taskCols = await db.getAllAsync<{ name: string }>("PRAGMA table_info(tasks)");
    const taskColNames = new Set(taskCols.map(c => c.name));

    if (!taskColNames.has('verifier_type')) {
      await db.execAsync("ALTER TABLE tasks ADD COLUMN verifier_type TEXT DEFAULT 'self';");
    }
    if (!taskColNames.has('verifier_id')) {
      await db.execAsync("ALTER TABLE tasks ADD COLUMN verifier_id TEXT;");
    }
    if (!taskColNames.has('verifier_email')) {
      await db.execAsync("ALTER TABLE tasks ADD COLUMN verifier_email TEXT;");
    }
    if (!taskColNames.has('verification_status')) {
      await db.execAsync("ALTER TABLE tasks ADD COLUMN verification_status TEXT DEFAULT 'none';");
    }
    if (!taskColNames.has('verified_at')) {
      await db.execAsync("ALTER TABLE tasks ADD COLUMN verified_at TEXT;");
    }
    if (!taskColNames.has('verified_by')) {
      await db.execAsync("ALTER TABLE tasks ADD COLUMN verified_by TEXT;");
    }
    if (!taskColNames.has('sync_status')) {
      await db.execAsync("ALTER TABLE tasks ADD COLUMN sync_status TEXT DEFAULT 'synced';");
    }

    await db.execAsync('PRAGMA user_version = 3');
  }

  if (currentVersion < 4) {
    await db.execAsync(SCHEMA_V4);

    // Seed initial wallet balance if row 1 is missing
    await db.execAsync(`
      INSERT OR IGNORE INTO wallet_balance (id, coins, karma_xp, escrow_coins, streak_shields, ninja_rank, updated_at)
      VALUES (1, 650, 1450, 0, 2, 'Shadow Ninja', datetime('now'));
    `);

    // Seed initial free subscription
    await db.execAsync(`
      INSERT OR IGNORE INTO subscriptions (id, tier, status, expires_at, auto_renew, billing_cycle, amount_inr, updated_at)
      VALUES (1, 'pro', 'active', datetime('now', '+30 days'), 1, 'monthly', 499, datetime('now'));
    `);

    // Seed default store catalog items
    await db.execAsync(`
      INSERT OR IGNORE INTO store_items (item_id, title, subtitle, description, category, sub_category, coins_price, xp_required, image_url, badge_text, stock_quantity, is_purchased, impact_unit, impact_delivered)
      VALUES
      ('theme_matrix', 'Neon Matrix Theme', 'Cyberpunk Green HUD', 'Complete visual theme revamp with animated terminal matrix glow', 'digital', 'themes', 250, 500, 'palette', 'POPULAR', -1, 0, NULL, 0),
      ('theme_crimson', 'Obsidian Crimson Theme', 'Deep Stealth Red', 'Sleek dark red high-contrast stealth theme for late-night focus', 'digital', 'themes', 350, 800, 'flame', 'NEW', -1, 0, NULL, 0),
      ('shield_freeze', 'Streak Freeze Shield', 'Protect Your Discipline', 'Preserves your 21-day challenge streak even if you miss a check-in day', 'digital', 'shields', 100, 200, 'shield', 'ESSENTIAL', 5, 0, NULL, 0),
      ('sound_tokyo', 'Tokyo Rain Lo-Fi Soundscape', 'Binaural 432Hz Audio', 'Ultra-high-definition Japanese rain ambience with subtle calming chimes', 'digital', 'soundscapes', 150, 300, 'headphones', 'ZEN', -1, 0, NULL, 0),
      ('impact_tree', 'Plant 1 Real Tree', 'Eden Reforestation Project', 'We fund planting 1 mangrove tree verified with GPS coordinates & certificate', 'impact', 'environment', 200, 400, 'leaf', 'EARTH #1', -1, 0, 'Trees Planted', 1420),
      ('impact_meal', 'Sponsor 1 Child Nutrition Meal', 'Global Hunger Relief', 'Provide a high-protein balanced school meal for an underprivileged child', 'impact', 'relief', 300, 600, 'heart', 'COMMUNITY', -1, 0, 'Meals Funded', 890),
      ('impact_ocean', 'Remove 1kg Ocean Plastic', 'Ocean Cleaners Alliance', 'Extracts and recycles 1 kilogram of plastic waste from river deltas', 'impact', 'environment', 250, 500, 'globe', 'ECO', -1, 0, 'KG Recovered', 610),
      ('merch_hoodie', 'NeuroNinja Oversized Focus Hoodie', '20% Coin Discount Voucher', 'Redeem 500 coins for a 20% discount code on the official heavy-cotton hoodie', 'goodies', 'apparel', 500, 1000, 'tag', 'EXCLUSIVE', 50, 0, NULL, 0);
    `);

    // Seed sample initial goal if none exists
    await db.execAsync(`
      INSERT OR IGNORE INTO goals (goal_id, title, description, type, category, priority, status, target_date, progress, coin_reward, xp_reward, linked_tasks_json, linked_habits_json, created_at, completed_at, sync_status)
      VALUES
      ('goal_master_focus', 'Master Deep Work & Beat Doomscrolling', 'Achieve 30 consecutive days of under 45 minutes social media screen time', 'long-term', 'personal', 'high', 'in-progress', date('now', '+30 days'), 35, 300, 750, '[]', '[]', datetime('now'), NULL, 'synced');
    `);

    await db.execAsync('PRAGMA user_version = 4');
  }

  if (currentVersion < 5) {
    await db.execAsync(SCHEMA_V5);

    // 1. Seed today's active daily villain
    await db.execAsync(`
      INSERT OR IGNORE INTO daily_villains (
        id, name, title, description, avatar_symbol, theme_color, element,
        max_hp, current_hp, attack_power, status, day_date, coins_bounty, xp_bounty, loot_item_id, created_at
      ) VALUES (
        'villain_daily_today',
        'Dopamine Demon',
        'Archon of Endless Feeds',
        'Feeds on fractured focus and infinite mindless scrolling. Weak to high-streak habits and mindful focus blocks.',
        'fire',
        '#EF4444',
        'focus',
        500,
        500,
        35,
        'active',
        date('now'),
        150,
        350,
        'shield_freeze',
        datetime('now')
      );
    `);

    // 2. Seed this week's epic raid titan
    await db.execAsync(`
      INSERT OR IGNORE INTO weekly_villains (
        id, name, title, description, avatar_symbol, theme_color, element,
        max_hp, current_hp, phase, week_id, status, coins_bounty, xp_bounty, trophy_title, created_at
      ) VALUES (
        'villain_weekly_current',
        'Chronos the Time Devourer',
        'Ancient Titan of Procrastination',
        'A towering temporal entity that siphons wasted hours into the abyss. Defeating him requires combined discipline across habits, tasks, and pomodoro focus.',
        'skull',
        '#8B5CF6',
        'discipline',
        5000,
        5000,
        1,
        strftime('%Y-W%W', 'now'),
        'active',
        1000,
        2500,
        'Titan Vanquisher Trophy',
        datetime('now')
      );
    `);

    // 3. Seed initial real challenges
    await db.execAsync(`
      INSERT OR IGNORE INTO challenges (
        id, title, description, badge_icon, category, duration_days, target_metric, target_value, coin_reward, xp_reward, is_active, created_at
      ) VALUES
      ('ch_detox_3d', '3-Day Dopamine Detox', 'Maintain total daily entertainment screen time under 120 minutes each day for 3 days', 'timer-sand', 'detox', 3, 'screen_time_max', 120, 250, 500, 1, datetime('now')),
      ('ch_iron_fortress', 'Iron Fortress 5-Day', 'Zero breaches of sealed apps for 5 consecutive days', 'shield-lock', 'streak', 5, 'zero_breaches', 5, 400, 800, 1, datetime('now')),
      ('ch_habit_streak', 'Habit Grandmaster', 'Complete at least 3 daily habits every single day for 7 days straight', 'fire', 'streak', 7, 'habits_completed', 21, 500, 1000, 1, datetime('now')),
      ('ch_deep_work', 'Deep Work Odyssey', 'Log 150 total minutes of deep Pomodoro focus sessions', 'brain', 'focus', 5, 'pomodoro_mins', 150, 350, 700, 1, datetime('now')),
      ('ch_arena_titan', 'Arena Mind Titan', 'Win 5 cognitive challenge matches in Neuro Arena', 'trophy', 'arena', 3, 'arena_wins', 5, 300, 600, 1, datetime('now'));
    `);

    // 4. Seed default parental controls configuration
    await db.execAsync(`
      INSERT OR IGNORE INTO parental_controls (
        id, pin_hash, curfew_enabled, curfew_start_time, curfew_end_time, daily_total_quota_minutes, strict_curfew_active, emergency_contacts_json, updated_at
      ) VALUES (
        1,
        '0000',
        1,
        '21:30',
        '06:30',
        120,
        1,
        '["100", "112", "Emergency Services"]',
        datetime('now')
      );
    `);

    // 5. Seed default app quotas
    await db.execAsync(`
      INSERT OR IGNORE INTO app_quotas (package_name, app_name, daily_limit_minutes, is_curfew_blocked)
      VALUES
      ('com.google.android.youtube', 'YouTube', 45, 1),
      ('com.instagram.android', 'Instagram', 30, 1),
      ('com.zhiliaoapp.musically', 'TikTok', 20, 1),
      ('com.reddit.frontpage', 'Reddit', 25, 1);
    `);

    await db.execAsync('PRAGMA user_version = 5');
  }

  if (currentVersion < 6) {
    await db.execAsync(`
      -- Shopping & Grocery
      CREATE TABLE IF NOT EXISTS shopping_lists (
        list_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'synced'
      );

      CREATE TABLE IF NOT EXISTS shopping_items (
        item_id TEXT PRIMARY KEY,
        list_id TEXT NOT NULL REFERENCES shopping_lists(list_id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'pantry',
        quantity REAL NOT NULL DEFAULT 1,
        unit TEXT NOT NULL DEFAULT 'pcs',
        is_checked INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_shopping_items_list ON shopping_items(list_id);

      -- NeuroStore Orders
      CREATE TABLE IF NOT EXISTS store_orders (
        order_id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        item_title TEXT NOT NULL,
        item_category TEXT NOT NULL,
        item_sub_category TEXT NOT NULL,
        item_image TEXT,
        quantity INTEGER NOT NULL DEFAULT 1,
        coins_spent INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'processing',
        full_name TEXT,
        phone TEXT,
        address_line1 TEXT,
        address_line2 TEXT,
        city TEXT,
        state TEXT,
        postal_code TEXT,
        country TEXT DEFAULT 'India',
        selected_size TEXT,
        courier_name TEXT,
        tracking_number TEXT,
        certificate_id TEXT,
        ordered_at TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending'
      );

      -- NeuroBody Profiles & Logs
      CREATE TABLE IF NOT EXISTS body_profiles (
        user_id TEXT PRIMARY KEY,
        gender TEXT DEFAULT 'male',
        age INTEGER,
        height_cm REAL,
        target_weight_kg REAL,
        default_water_target_ml INTEGER DEFAULT 3000,
        preferred_fasting_protocol TEXT DEFAULT '16:8',
        calorie_goal INTEGER DEFAULT 2000,
        protein_goal INTEGER DEFAULT 140,
        carbs_goal INTEGER DEFAULT 200,
        fats_goal INTEGER DEFAULT 65,
        activity_level TEXT DEFAULT 'moderately_active',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS water_logs (
        log_id TEXT PRIMARY KEY,
        date TEXT NOT NULL UNIQUE,
        target_ml INTEGER NOT NULL,
        total_ml INTEGER NOT NULL DEFAULT 0,
        logs_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS fasting_sessions (
        session_id TEXT PRIMARY KEY,
        protocol TEXT NOT NULL,
        target_hours REAL NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        mood TEXT,
        notes TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS meal_items (
        meal_id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        meal_type TEXT NOT NULL,
        name TEXT NOT NULL,
        calories INTEGER NOT NULL DEFAULT 0,
        protein REAL NOT NULL DEFAULT 0,
        carbs REAL NOT NULL DEFAULT 0,
        fats REAL NOT NULL DEFAULT 0,
        ingredients_json TEXT DEFAULT '[]',
        notes TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_meal_items_date ON meal_items(date);

      CREATE TABLE IF NOT EXISTS body_metrics (
        metric_id TEXT PRIMARY KEY,
        date TEXT NOT NULL UNIQUE,
        weight_kg REAL NOT NULL,
        height_cm REAL,
        waist_cm REAL,
        chest_cm REAL,
        hips_cm REAL,
        body_fat_percentage REAL,
        notes TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS womens_health_profiles (
        user_id TEXT PRIMARY KEY,
        mode TEXT NOT NULL DEFAULT 'cycle',
        average_cycle_length INTEGER DEFAULT 28,
        average_period_length INTEGER DEFAULT 5,
        last_period_start_date TEXT,
        is_irregular INTEGER DEFAULT 0,
        pregnancy_profile_json TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS womens_health_logs (
        log_id TEXT PRIMARY KEY,
        date TEXT NOT NULL UNIQUE,
        is_period_start INTEGER DEFAULT 0,
        is_period_end INTEGER DEFAULT 0,
        flow_level TEXT,
        symptoms_json TEXT DEFAULT '[]',
        moods_json TEXT DEFAULT '[]',
        bbt_celsius REAL,
        cervical_mucus TEXT,
        notes TEXT,
        created_at TEXT NOT NULL
      );

      -- NeuroHealth Mental Health Logs
      CREATE TABLE IF NOT EXISTS mental_health_logs (
        log_id TEXT PRIMARY KEY,
        date TEXT NOT NULL UNIQUE,
        mood TEXT NOT NULL,
        mood_score INTEGER NOT NULL,
        stress INTEGER NOT NULL DEFAULT 5,
        anxiety INTEGER NOT NULL DEFAULT 5,
        energy INTEGER NOT NULL DEFAULT 5,
        motivation INTEGER NOT NULL DEFAULT 5,
        focus INTEGER NOT NULL DEFAULT 5,
        happiness INTEGER NOT NULL DEFAULT 5,
        tags_json TEXT DEFAULT '[]',
        journal_text TEXT,
        gratitude_json TEXT DEFAULT '[]',
        created_at TEXT NOT NULL
      );
    `);

    // Seed default starter shopping list with staples
    await db.execAsync(`
      INSERT OR IGNORE INTO shopping_lists (list_id, name, created_at, updated_at)
      VALUES ('list_default', 'Weekly Groceries & Nutrition', datetime('now'), datetime('now'));

      INSERT OR IGNORE INTO shopping_items (item_id, list_id, name, category, quantity, unit, is_checked, updated_at)
      VALUES
      ('item_1', 'list_default', 'Greek Yogurt', 'dairy', 2, 'pack', 0, datetime('now')),
      ('item_2', 'list_default', 'Rolled Oats', 'pantry', 1, 'kg', 0, datetime('now')),
      ('item_3', 'list_default', 'Eggs (Free Range)', 'protein', 12, 'pcs', 1, datetime('now')),
      ('item_4', 'list_default', 'Spinach & Greens', 'produce', 1, 'bunch', 0, datetime('now')),
      ('item_5', 'list_default', 'Blueberries', 'produce', 200, 'g', 0, datetime('now')),
      ('item_6', 'list_default', 'Almonds & Walnuts', 'pantry', 500, 'g', 0, datetime('now')),
      ('item_7', 'list_default', 'Electrolyte Hydration Salts', 'beverages', 1, 'pack', 0, datetime('now'));
    `);

    // Seed default body profile
    await db.execAsync(`
      INSERT OR IGNORE INTO body_profiles (
        user_id, gender, age, height_cm, target_weight_kg, default_water_target_ml, preferred_fasting_protocol, calorie_goal, protein_goal, carbs_goal, fats_goal, activity_level, updated_at
      ) VALUES (
        'user_primary', 'male', 26, 175, 70, 3000, '16:8', 2200, 150, 220, 65, 'moderately_active', datetime('now')
      );
    `);

    await db.execAsync('PRAGMA user_version = 6');
  }

  if (currentVersion < 7) {
    // V7: Pomodoro #1 Upgrade - Deep Work Sessions & Upper Circuit Engine
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS deep_work_sessions (
        id TEXT PRIMARY KEY,
        intent TEXT NOT NULL,
        preset_type TEXT NOT NULL,
        planned_seconds INTEGER NOT NULL,
        actual_seconds INTEGER NOT NULL,
        status TEXT NOT NULL,
        focus_depth INTEGER,
        intent_completed INTEGER,
        distractions_count INTEGER DEFAULT 0,
        distractions_json TEXT,
        staked_coins INTEGER DEFAULT 0,
        coins_rewarded INTEGER DEFAULT 0,
        xp_rewarded INTEGER DEFAULT 0,
        tree_species TEXT DEFAULT 'bonsai',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS upper_circuit_profile (
        id TEXT PRIMARY KEY DEFAULT 'current',
        ceiling_minutes INTEGER DEFAULT 50,
        sweet_spot_minutes INTEGER DEFAULT 38,
        weekly_pr_minutes INTEGER DEFAULT 50,
        total_flow_hours REAL DEFAULT 0,
        mindfulness_score REAL DEFAULT 85.0,
        zero_resistance_json TEXT,
        updated_at TEXT NOT NULL
      );
    `);

    // Seed initial upper circuit profile
    await db.execAsync(`
      INSERT OR IGNORE INTO upper_circuit_profile (
        id, ceiling_minutes, sweet_spot_minutes, weekly_pr_minutes, total_flow_hours, mindfulness_score, zero_resistance_json, updated_at
      ) VALUES (
        'current', 50, 38, 50, 4.5, 92.0,
        '{"cleanDesk":true,"phoneDnd":true,"singleVictory":true,"hydrated":true}',
        datetime('now')
      );
    `);

    await db.execAsync('PRAGMA user_version = 7');
  }

  if (currentVersion < 8) {
    // V8: Focus Soundscapes & Gamified Audio Vault
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS audio_vault_tracks (
        track_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        frequency_hz TEXT,
        icon TEXT NOT NULL,
        description TEXT NOT NULL,
        asset_key TEXT NOT NULL,
        price_coins INTEGER NOT NULL DEFAULT 0,
        is_unlocked INTEGER NOT NULL DEFAULT 0,
        unlock_type TEXT NOT NULL DEFAULT 'coins',
        unlock_requirement TEXT,
        unlocked_at TEXT
      );
    `);

    // Seed Audio Vault tracks
    await db.execAsync(`
      INSERT OR IGNORE INTO audio_vault_tracks (
        track_id, title, category, frequency_hz, icon, description, asset_key, price_coins, is_unlocked, unlock_type, unlock_requirement, unlocked_at
      ) VALUES
      ('track_40hz_gamma', '40Hz Gamma Neural Lock', 'neural', '40Hz', 'brain', 'High-frequency synaptic phase lock for deep coding and complex logic', 'ambient_rain.wav', 0, 1, 'free', NULL, datetime('now')),
      ('track_kyoto_rain', 'Kyoto Cedar Bamboo Rain', 'nature', NULL, 'weather-rainy', 'Gentle binaural rainfall falling over temple cedar shingles', 'ambient_rain.wav', 0, 1, 'free', NULL, datetime('now')),
      ('track_adhd_brown', 'ADHD Brownian Deep Noise', 'noise', '100Hz', 'waveform', 'Heavy low-frequency roll-off dampening internal mental chatter', 'ambient_ocean.wav', 0, 1, 'free', NULL, datetime('now')),
      
      ('track_10hz_alpha', '10Hz Alpha Creative Flow', 'neural', '10Hz', 'wave', 'Occipital alpha wave entrainment for writing, design & lateral thinking', 'digital_pulse.wav', 100, 0, 'coins', '100 Focus Coins', NULL),
      ('track_6hz_theta', '6Hz Theta Deep Insight', 'neural', '6Hz', 'head-snowflake-outline', 'Hypnagogic twilight frequency for subconscious problem breakthroughs', 'digital_pulse.wav', 120, 0, 'coins', '120 Focus Coins', NULL),
      ('track_alpine_pine', 'Alpine Pine Forest & Birds', 'nature', NULL, 'pine-tree', 'Crisp mountain breeze rustling through evergreen needles', 'ambient_ocean.wav', 50, 0, 'coins', '50 Focus Coins', NULL),
      ('track_deep_ocean', 'Deep Ocean Abyssal Surf', 'nature', NULL, 'water', 'Rhythmic ocean swells masking open-space office noise', 'ambient_ocean.wav', 50, 0, 'coins', '50 Focus Coins', NULL),
      ('track_highland_thunder', 'Highland Thunder & Deluge', 'nature', NULL, 'weather-lightning', 'Distant rolling thunder and heavy atmospheric storm', 'ambient_rain.wav', 80, 0, 'coins', '80 Focus Coins', NULL),
      ('track_hearthfire', 'Cedar Hearthfire & Crackle', 'nature', NULL, 'fire', 'Warm cozy fireside warmth with soothing embers', 'digital_pulse.wav', 60, 0, 'coins', '60 Focus Coins', NULL),
      ('track_shinjuku_lofi', 'Cyber Shinjuku 3AM Chillhop', 'lofi', '72 BPM', 'headphones', 'Slow vintage vinyl chillhop beat with neo-Tokyo night ambience', 'zen_bell.wav', 75, 0, 'coins', '75 Focus Coins', NULL),
      ('track_neo_akihabara', 'Neo-Akihabara Neon Rain', 'lofi', '80 BPM', 'city-variant-outline', 'Warm analog synth tape loops with late-night drizzle', 'ambient_rain.wav', 100, 0, 'coins', '100 Focus Coins', NULL),
      ('track_calm_pink', 'Balanced 1/f Pink Noise', 'noise', '250Hz', 'radio-tower', 'Balanced spectral density for reading and memory retention', 'ambient_ocean.wav', 40, 0, 'coins', '40 Focus Coins', NULL),
      ('track_cosmic_drone', 'Deep Cosmic Zero-G Drone', 'noise', '40Hz', 'weather-night', 'Sub-bass interstellar hum creating an isolation pod', 'gentle_rise.wav', 60, 0, 'coins', '60 Focus Coins', NULL),
      
      ('track_432hz_sacred', '432Hz Sacred Harmonic Sine', 'neural', '432Hz', 'creation', 'Natural mathematical tuning frequency eliminating somatic stress', 'zen_bell.wav', 0, 0, 'streak', '7-Day Focus Streak', NULL),
      ('track_hyper_gamma', 'Overclocked 40Hz Super-Gamma', 'neural', '40Hz', 'flash', 'Max-intensity neural entrainment for ultra high-pressure sprints', 'digital_pulse.wav', 0, 0, 'rank', 'Blue Belt (4,000 XP)', NULL),
      ('track_boss_anthem', 'Cyberpunk Data Stream', 'lofi', '120 BPM', 'sword-cross', 'Matrix ambient synthesizer drone won by slaying the Villain', 'sensei_call.wav', 0, 0, 'boss', 'Defeat Active Villain', NULL);
    `);

    await db.execAsync('PRAGMA user_version = 8');
  }

  if (currentVersion < 9) {
    // V9: Complete Web-to-Mobile Parity Neuro Finance Engine
    // Custom Categories, Persona Family Members, V2 Transactions, Salaries, EMIs, Investments, Net Worth Items, Goals & Profiles
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS finance_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon_type TEXT NOT NULL DEFAULT 'emoji',
        icon_value TEXT NOT NULL,
        group_name TEXT NOT NULL,
        color TEXT NOT NULL,
        budget_limit REAL,
        is_system INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_members (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        relationship TEXT NOT NULL,
        avatar_emoji TEXT,
        avatar_type TEXT DEFAULT 'emoji',
        avatar_url TEXT,
        icon_name TEXT,
        color TEXT NOT NULL,
        is_custom INTEGER NOT NULL DEFAULT 0,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_transactions_v2 (
        id TEXT PRIMARY KEY,
        amount REAL NOT NULL,
        type TEXT NOT NULL,
        category TEXT NOT NULL,
        category_group TEXT,
        spent_on TEXT NOT NULL DEFAULT 'personal',
        payment_method TEXT NOT NULL DEFAULT 'upi',
        date TEXT NOT NULL,
        description TEXT,
        linked_goal_id TEXT,
        tags_json TEXT,
        is_recurring INTEGER NOT NULL DEFAULT 0,
        receipt_url TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'synced'
      );
      CREATE INDEX IF NOT EXISTS idx_fin_tx2_date ON finance_transactions_v2(date);
      CREATE INDEX IF NOT EXISTS idx_fin_tx2_group ON finance_transactions_v2(category_group);
      CREATE INDEX IF NOT EXISTS idx_fin_tx2_spent_on ON finance_transactions_v2(spent_on);
      CREATE INDEX IF NOT EXISTS idx_fin_tx2_type ON finance_transactions_v2(type);

      CREATE TABLE IF NOT EXISTS finance_salaries_v2 (
        id TEXT PRIMARY KEY,
        person_name TEXT NOT NULL,
        gross_salary REAL NOT NULL,
        basic_pay REAL NOT NULL DEFAULT 0,
        hra REAL NOT NULL DEFAULT 0,
        special_allowance REAL NOT NULL DEFAULT 0,
        deductions_json TEXT NOT NULL,
        net_in_hand REAL NOT NULL,
        pay_day INTEGER NOT NULL DEFAULT 1,
        side_incomes_json TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_emis_v2 (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        obligation_type TEXT NOT NULL,
        loan_type TEXT NOT NULL,
        principal REAL NOT NULL,
        current_balance REAL NOT NULL,
        interest_rate REAL NOT NULL,
        monthly_emi REAL NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        tenure_months INTEGER NOT NULL,
        paid_installments INTEGER NOT NULL DEFAULT 0,
        due_day INTEGER NOT NULL DEFAULT 5,
        lender TEXT NOT NULL,
        borrowed_from TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_investments_v2 (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        invested_amount REAL NOT NULL,
        current_value REAL NOT NULL,
        sip_amount REAL,
        sip_date INTEGER,
        folio_or_account TEXT,
        notes TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_networth_items_v2 (
        id TEXT PRIMARY KEY,
        item_type TEXT NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        notes TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_goals_v2 (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        target_amount REAL NOT NULL,
        current_amount REAL NOT NULL DEFAULT 0,
        target_date TEXT NOT NULL,
        category TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'medium',
        icon TEXT NOT NULL DEFAULT 'flag',
        color TEXT NOT NULL DEFAULT '#00E699',
        is_completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_profile_v2 (
        id TEXT PRIMARY KEY,
        currency_symbol TEXT NOT NULL DEFAULT '₹',
        monthly_budget REAL NOT NULL DEFAULT 25000,
        emergency_fund_target REAL NOT NULL DEFAULT 150000,
        monthly_savings_goal REAL NOT NULL DEFAULT 10000,
        desired_emergency_months INTEGER NOT NULL DEFAULT 6,
        fire_annual_expense REAL NOT NULL DEFAULT 600000,
        fire_swr_percent REAL NOT NULL DEFAULT 4.0,
        updated_at TEXT NOT NULL
      );
    `);

    // Seed default categories
    await db.execAsync(`
      INSERT OR IGNORE INTO finance_categories (id, name, icon_type, icon_value, group_name, color, budget_limit, is_system, created_at) VALUES
      ('Food & Dining', 'Food & Dining', 'emoji', '🍔', 'personal', '#F59E0B', 6000, 1, datetime('now')),
      ('Transportation', 'Transportation', 'emoji', '🚗', 'personal', '#38BDF8', 3000, 1, datetime('now')),
      ('Shopping', 'Shopping', 'emoji', '🛍️', 'personal', '#EC4899', 4000, 1, datetime('now')),
      ('Entertainment', 'Entertainment', 'emoji', '🎮', 'personal', '#A855F7', 2000, 1, datetime('now')),
      ('Bills & Utilities', 'Bills & Utilities', 'emoji', '💡', 'household', '#F43F5E', 4000, 1, datetime('now')),
      ('Healthcare', 'Healthcare', 'emoji', '🏥', 'personal', '#10B981', 3000, 1, datetime('now')),
      ('Education', 'Education', 'emoji', '📚', 'personal', '#06B6D4', 2500, 1, datetime('now')),
      ('House Rent', 'House Rent', 'emoji', '🏠', 'household', '#F59E0B', 15000, 1, datetime('now')),
      ('SIP & Mutual Funds', 'SIP & Mutual Funds', 'emoji', '📊', 'investments', '#10B981', 10000, 1, datetime('now')),
      ('Income', 'Income', 'emoji', '💰', 'other', '#10B981', NULL, 1, datetime('now')),
      ('Other', 'Other', 'emoji', '📌', 'other', '#64748B', 2000, 1, datetime('now'));
    `);

    // Seed default family members / personas
    await db.execAsync(`
      INSERT OR IGNORE INTO finance_members (id, name, relationship, avatar_emoji, avatar_type, color, is_custom, is_default, created_at) VALUES
      ('personal', 'Self', 'self', '👤', 'emoji', '#38BDF8', 0, 1, datetime('now')),
      ('parents', 'Parents / Elders', 'father', '👨‍👩‍👧', 'emoji', '#F43F5E', 0, 1, datetime('now')),
      ('family', 'Family Combined', 'family', '🏠', 'emoji', '#F59E0B', 0, 1, datetime('now')),
      ('child', 'Child / Kids', 'child', '👶', 'emoji', '#10B981', 0, 1, datetime('now')),
      ('spouse', 'Spouse / Partner', 'spouse', '💍', 'emoji', '#A855F7', 0, 1, datetime('now')),
      ('office', 'Office / Business', 'office', '💼', 'emoji', '#6366F1', 0, 1, datetime('now'));
    `);

    // Seed default profile
    await db.execAsync(`
      INSERT OR IGNORE INTO finance_profile_v2 (id, currency_symbol, monthly_budget, emergency_fund_target, monthly_savings_goal, desired_emergency_months, fire_annual_expense, fire_swr_percent, updated_at) VALUES
      ('current', '₹', 25000, 150000, 10000, 6, 600000, 4.0, datetime('now'));
    `);

    await db.execAsync('PRAGMA user_version = 9');
  }

  if (currentVersion < 10) {
    // V10: Unified Gamification Universe (RPG State, Armory Weapons, Mystery Chests, Citadel Castle Buildings, Ninja Friends & Clan Raids)
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS player_rpg_state (
        id TEXT PRIMARY KEY,
        player_level INTEGER NOT NULL DEFAULT 1,
        current_xp INTEGER NOT NULL DEFAULT 0,
        current_hp INTEGER NOT NULL DEFAULT 100,
        max_hp INTEGER NOT NULL DEFAULT 100,
        equipped_weapon_id TEXT NOT NULL DEFAULT 'wpn_shinai',
        equipped_title TEXT NOT NULL DEFAULT 'Dojo Initiate',
        ninja_belt TEXT NOT NULL DEFAULT 'White Belt',
        castle_stone INTEGER NOT NULL DEFAULT 100,
        tenshu_level INTEGER NOT NULL DEFAULT 1,
        sentry_gate_durability INTEGER NOT NULL DEFAULT 100,
        sentry_gate_max INTEGER NOT NULL DEFAULT 100,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS weapons_catalog (
        weapon_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        tier INTEGER NOT NULL,
        multiplier REAL NOT NULL,
        icon TEXT NOT NULL,
        description TEXT NOT NULL,
        passive_effect_type TEXT,
        cost_coins INTEGER NOT NULL DEFAULT 0,
        cost_stone INTEGER NOT NULL DEFAULT 0,
        min_player_level INTEGER NOT NULL DEFAULT 1,
        is_unlocked INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS player_chests (
        chest_id TEXT PRIMARY KEY,
        tier TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'unopened',
        source_action TEXT NOT NULL,
        awarded_at TEXT NOT NULL,
        opened_at TEXT,
        loot_summary_json TEXT
      );

      CREATE TABLE IF NOT EXISTS castle_buildings (
        building_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT NOT NULL,
        level INTEGER NOT NULL DEFAULT 1,
        max_level INTEGER NOT NULL DEFAULT 10,
        current_durability INTEGER NOT NULL DEFAULT 100,
        max_durability INTEGER NOT NULL DEFAULT 100,
        perk_description TEXT NOT NULL,
        upgrade_stone_cost INTEGER NOT NULL DEFAULT 150,
        upgrade_coin_cost INTEGER NOT NULL DEFAULT 200,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ninja_friends (
        friend_id TEXT PRIMARY KEY,
        ninja_tag TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        avatar_url TEXT,
        belt_rank TEXT NOT NULL,
        equipped_weapon_name TEXT NOT NULL,
        streak_days INTEGER NOT NULL DEFAULT 0,
        total_focus_minutes INTEGER NOT NULL DEFAULT 0,
        castle_level INTEGER NOT NULL DEFAULT 1,
        is_clan_member INTEGER NOT NULL DEFAULT 0,
        last_active_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clan_raid_contributions (
        id TEXT PRIMARY KEY,
        week_id TEXT NOT NULL,
        friend_id TEXT NOT NULL,
        damage_dealt INTEGER NOT NULL DEFAULT 0,
        action_summary TEXT,
        contributed_at TEXT NOT NULL
      );
    `);

    // Seed weapons catalog
    await db.execAsync(`
      INSERT OR IGNORE INTO weapons_catalog (weapon_id, name, tier, multiplier, icon, description, passive_effect_type, cost_coins, cost_stone, min_player_level, is_unlocked) VALUES
      ('wpn_hands', 'Bare Fists', 0, 1.0, 'hand-back-fist', 'Basic hand-to-hand discipline strikes.', 'none', 0, 0, 1, 1),
      ('wpn_shinai', 'Bamboo Shinai', 1, 1.2, 'sword', 'Traditional dojo bamboo practice blade. +5% bonus coins on habits.', 'coin_boost', 0, 0, 1, 1),
      ('wpn_kunai', 'Steel Kunai', 2, 1.4, 'knife', 'Precision throwing dagger. Deals +10% damage to Discipline bosses.', 'discipline_crit', 350, 100, 2, 0),
      ('wpn_kusarigama', 'Shadow Kusarigama', 3, 1.7, 'link-variant', 'Weighted chain scythe. First task completed each morning deals 2.0x Critical.', 'morning_crit', 600, 250, 4, 0),
      ('wpn_flowblade', 'Titanium Flowblade', 4, 2.1, 'lightning-bolt', 'Forged in deep focus. Completing 50m Pomodoro triggers a Slash Barrage (300 bonus damage).', 'pomodoro_barrage', 1000, 500, 6, 0),
      ('wpn_muramasa', 'Muramasa of Pure Focus', 5, 2.6, 'sword-cross', 'Cursed obsidian katana. Slaying a villain instantly restores +25 Player Health.', 'life_steal', 1600, 800, 8, 0),
      ('wpn_kusanagi', 'Divine Kusanagi', 6, 3.5, 'star-four-points', 'Mythic blade of the Emperor. Doubles all clan raid damage for 2 hours.', 'clan_raid_double', 3000, 1500, 10, 0);
    `);

    // Seed default Castle Buildings
    await db.execAsync(`
      INSERT OR IGNORE INTO castle_buildings (building_id, name, icon, level, max_level, current_durability, max_durability, perk_description, upgrade_stone_cost, upgrade_coin_cost, updated_at) VALUES
      ('tenshu', 'Tenshu Grand Keep', 'castle', 1, 10, 100, 100, 'The heart of your sanctuary. Generates passive daily Chi Focus Coins based on your streak.', 200, 250, datetime('now')),
      ('forge', 'Dojo Forge', 'anvil', 1, 10, 100, 100, 'Craft, sharpen, and unlock higher tier ninja weapons to multiply your boss combat damage.', 150, 200, datetime('now')),
      ('springs', 'Zen Hot Springs', 'water-well', 1, 10, 100, 100, 'Natural mineral spring that restores Player Health & Shield HP during meditation and sleep.', 150, 200, datetime('now')),
      ('gates', 'Sentry Watchtower Gates', 'shield-home', 1, 10, 100, 100, 'Absorbs distraction breaches and doomscroll damage before it damages your character health.', 180, 220, datetime('now')),
      ('vault', 'Treasure Pavilion', 'treasure-chest', 1, 10, 100, 100, 'Safely stores your unopened Bamboo, Jade, Shadow, and Mythic mystery chests.', 120, 150, datetime('now'));
    `);

    // Seed default Player RPG State
    await db.execAsync(`
      INSERT OR IGNORE INTO player_rpg_state (id, player_level, current_xp, current_hp, max_hp, equipped_weapon_id, equipped_title, ninja_belt, castle_stone, tenshu_level, sentry_gate_durability, sentry_gate_max, updated_at) VALUES
      ('current_player', 1, 0, 100, 100, 'wpn_shinai', 'Dojo Initiate', 'White Belt', 120, 1, 100, 100, datetime('now'));
    `);

    // Starter friends are added via real friend requests / clan joins (no seeded fake friends)

    // Seed initial Bamboo starter chest
    await db.execAsync(`
      INSERT OR IGNORE INTO player_chests (chest_id, tier, status, source_action, awarded_at, opened_at, loot_summary_json) VALUES
      ('chest_starter_01', 'bamboo', 'unopened', 'Dojo Welcome Gift', datetime('now'), NULL, NULL);
    `);

    await db.execAsync('PRAGMA user_version = 10');
  }

  if (currentVersion < 11) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS friend_castle_duels (
        id TEXT PRIMARY KEY,
        attacker_id TEXT NOT NULL,
        defender_id TEXT NOT NULL,
        defender_name TEXT NOT NULL,
        stars_earned INTEGER NOT NULL DEFAULT 0,
        damage_dealt INTEGER NOT NULL DEFAULT 0,
        destruction_percent INTEGER NOT NULL DEFAULT 0,
        replay_events_json TEXT NOT NULL,
        reward_coins INTEGER NOT NULL DEFAULT 0,
        reward_xp INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    `);

    await db.execAsync('PRAGMA user_version = 11');
  }

  if (currentVersion < 12) {
    const alterCols = [
      "ALTER TABLE finance_transactions_v2 ADD COLUMN source TEXT DEFAULT 'manual'",
      'ALTER TABLE finance_transactions_v2 ADD COLUMN merchant_name TEXT',
      'ALTER TABLE finance_transactions_v2 ADD COLUMN utr_ref TEXT',
      'ALTER TABLE finance_transactions_v2 ADD COLUMN confidence REAL DEFAULT 1.0',
      'ALTER TABLE finance_transactions_v2 ADD COLUMN is_verified INTEGER DEFAULT 1',
    ];
    for (const sql of alterCols) {
      try {
        await db.execAsync(sql);
      } catch {
        // Column may already exist in partial migrations
      }
    }

    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS finance_ingestion_queue (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        raw_hash TEXT NOT NULL UNIQUE,
        utr_ref TEXT,
        amount REAL NOT NULL,
        type TEXT NOT NULL,
        merchant_raw TEXT,
        merchant_normalized TEXT,
        suggested_category TEXT NOT NULL,
        suggested_group TEXT NOT NULL,
        suggested_member TEXT NOT NULL DEFAULT 'personal',
        payment_method TEXT NOT NULL DEFAULT 'upi',
        account_last4 TEXT,
        confidence REAL NOT NULL DEFAULT 0.7,
        status TEXT NOT NULL DEFAULT 'pending_review',
        linked_tx_id TEXT,
        receipt_image_uri TEXT,
        raw_snippet TEXT,
        detected_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_merchant_rules (
        id TEXT PRIMARY KEY,
        pattern TEXT NOT NULL UNIQUE,
        normalized_name TEXT NOT NULL,
        category_id TEXT NOT NULL,
        category_group TEXT NOT NULL,
        spent_on TEXT NOT NULL DEFAULT 'personal',
        payment_method TEXT,
        hit_count INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_sync_sources (
        source_id TEXT PRIMARY KEY,
        is_enabled INTEGER NOT NULL DEFAULT 0,
        last_sync_at TEXT,
        account_label TEXT,
        metadata_json TEXT,
        updated_at TEXT NOT NULL
      );

      INSERT OR IGNORE INTO finance_sync_sources (source_id, is_enabled, updated_at) VALUES
      ('notification_listener', 0, datetime('now')),
      ('sms_backfill', 0, datetime('now')),
      ('gmail_oauth', 0, datetime('now'));

      INSERT OR IGNORE INTO finance_merchant_rules (id, pattern, normalized_name, category_id, category_group, spent_on, hit_count, updated_at) VALUES
      ('mr_swiggy', 'swiggy', 'Swiggy', 'Food & Dining', 'personal', 'personal', 10, datetime('now')),
      ('mr_zomato', 'zomato', 'Zomato', 'Food & Dining', 'personal', 'personal', 10, datetime('now')),
      ('mr_starbucks', 'starbucks', 'Starbucks', 'Food & Dining', 'personal', 'personal', 10, datetime('now')),
      ('mr_mcdonalds', 'mcdonald', 'McDonalds', 'Food & Dining', 'personal', 'personal', 10, datetime('now')),
      ('mr_blinkit', 'blinkit', 'Blinkit', 'Kitchen & Provisions', 'household', 'family', 10, datetime('now')),
      ('mr_zepto', 'zepto', 'Zepto', 'Kitchen & Provisions', 'household', 'family', 10, datetime('now')),
      ('mr_bigbasket', 'bigbasket', 'BigBasket', 'Kitchen & Provisions', 'household', 'family', 10, datetime('now')),
      ('mr_dmart', 'dmart', 'DMart', 'Family Groceries', 'parents', 'family', 10, datetime('now')),
      ('mr_uber', 'uber', 'Uber', 'Transportation', 'personal', 'personal', 10, datetime('now')),
      ('mr_ola', 'ola', 'Ola', 'Transportation', 'personal', 'personal', 10, datetime('now')),
      ('mr_rapido', 'rapido', 'Rapido', 'Transportation', 'personal', 'personal', 10, datetime('now')),
      ('mr_irctc', 'irctc', 'IRCTC', 'Vacation & Travel', 'other', 'personal', 10, datetime('now')),
      ('mr_amazon', 'amazon', 'Amazon', 'Shopping', 'personal', 'personal', 10, datetime('now')),
      ('mr_flipkart', 'flipkart', 'Flipkart', 'Shopping', 'personal', 'personal', 10, datetime('now')),
      ('mr_myntra', 'myntra', 'Myntra', 'Shopping', 'personal', 'personal', 10, datetime('now')),
      ('mr_netflix', 'netflix', 'Netflix', 'Digital Subscriptions', 'personal', 'personal', 10, datetime('now')),
      ('mr_spotify', 'spotify', 'Spotify', 'Digital Subscriptions', 'personal', 'personal', 10, datetime('now')),
      ('mr_airtel', 'airtel', 'Airtel', 'WiFi & Mobile Recharges', 'household', 'personal', 10, datetime('now')),
      ('mr_jio', 'jio', 'Jio', 'WiFi & Mobile Recharges', 'household', 'personal', 10, datetime('now')),
      ('mr_bescom', 'bescom', 'BESCOM Electricity', 'Electricity / Water / Gas', 'household', 'family', 10, datetime('now')),
      ('mr_apollo', 'apollo', 'Apollo Pharmacy', 'Healthcare', 'personal', 'personal', 10, datetime('now')),
      ('mr_pharmeasy', 'pharmeasy', 'PharmEasy', 'Family Medical & Medicines', 'parents', 'parents', 10, datetime('now')),
      ('mr_zerodha', 'zerodha', 'Zerodha', 'Stock Market', 'investments', 'personal', 10, datetime('now')),
      ('mr_groww', 'groww', 'Groww', 'SIP & Mutual Funds', 'investments', 'personal', 10, datetime('now'));
    `);

    await db.execAsync('PRAGMA user_version = 12');
  }

  if (currentVersion < 13) {
    console.log('[SQLite] Migrating to v13 (Offline Voice Packs & Licences)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS voice_language_packs (
        id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        native_name TEXT NOT NULL,
        stt_model_name TEXT NOT NULL,
        tts_model_name TEXT NOT NULL,
        licence TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        sha256 TEXT,
        download_url TEXT,
        local_dir TEXT,
        status TEXT NOT NULL DEFAULT 'not_installed',
        is_active INTEGER NOT NULL DEFAULT 0,
        downloaded_at TEXT,
        updated_at TEXT NOT NULL
      );

      INSERT OR IGNORE INTO voice_language_packs
        (id, display_name, native_name, stt_model_name, tts_model_name, licence, size_bytes, status, is_active, updated_at)
      VALUES
        ('en-IN', 'English (India / Global)', 'English', 'sherpa-onnx-zipformer-en (int8)', 'Kokoro-82M / VITS-VCTK', 'Apache 2.0 / MIT', 68000000, 'not_installed', 1, datetime('now')),
        ('ta-IN', 'Tamil', 'தமிழ்', 'AI4Bharat IndicConformer (int8)', 'AI4Bharat Indic-TTS', 'MIT', 74000000, 'not_installed', 0, datetime('now')),
        ('hi-IN', 'Hindi', 'हिन्दी', 'AI4Bharat IndicConformer (int8)', 'AI4Bharat Indic-TTS', 'MIT', 74000000, 'not_installed', 0, datetime('now')),
        ('te-IN', 'Telugu', 'తెలుగు', 'AI4Bharat IndicConformer (int8)', 'AI4Bharat Indic-TTS', 'MIT', 72000000, 'not_installed', 0, datetime('now')),
        ('ml-IN', 'Malayalam', 'മലയാളം', 'AI4Bharat IndicConformer (int8)', 'AI4Bharat Indic-TTS', 'MIT', 72000000, 'not_installed', 0, datetime('now')),
        ('kn-IN', 'Kannada', 'ಕನ್ನಡ', 'AI4Bharat IndicConformer (int8)', 'AI4Bharat Indic-TTS', 'MIT', 72000000, 'not_installed', 0, datetime('now'));
    `);

    await db.execAsync('PRAGMA user_version = 13');
  }

  if (currentVersion < 14) {
    console.log('[SQLite] Migrating to v14 (Modular STT/TTS/VAD Voice Packs)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS voice_pack_modules (
        id TEXT PRIMARY KEY,
        language_id TEXT NOT NULL,
        display_name TEXT NOT NULL,
        native_name TEXT NOT NULL,
        capability TEXT NOT NULL,
        model_name TEXT NOT NULL,
        licence TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        sha256 TEXT,
        manifest_json TEXT,
        download_url TEXT,
        local_dir TEXT,
        status TEXT NOT NULL DEFAULT 'not_installed',
        is_active INTEGER NOT NULL DEFAULT 0,
        downloaded_at TEXT,
        updated_at TEXT NOT NULL
      );

      INSERT OR IGNORE INTO voice_pack_modules
        (id, language_id, display_name, native_name, capability, model_name, licence, size_bytes, status, is_active, updated_at)
      VALUES
        ('vad-silero-v1', 'shared', 'Silero VAD (Shared)', 'Universal Silence Trim', 'vad', 'silero_vad.onnx (int8)', 'MIT', 2200000, 'not_installed', 1, datetime('now')),
        ('stt-base-multilingual', 'base', 'Compact Multilingual Base', 'Tier-2 Fallback STT', 'stt', 'Whisper-tiny / SenseVoice-small (int8)', 'Apache 2.0 / MIT', 40000000, 'not_installed', 1, datetime('now')),
        ('stt-en-in', 'en-IN', 'English STT', 'English', 'stt', 'sherpa-onnx-zipformer-en (int8)', 'Apache 2.0', 34000000, 'not_installed', 1, datetime('now')),
        ('tts-en-in', 'en-IN', 'English TTS', 'English', 'tts', 'Kokoro-82M / VITS-VCTK', 'Apache 2.0 / MIT', 34000000, 'not_installed', 1, datetime('now')),
        ('stt-ta-in', 'ta-IN', 'Tamil STT', 'தமிழ்', 'stt', 'AI4Bharat IndicConformer (int8)', 'MIT', 120000000, 'not_installed', 0, datetime('now')),
        ('tts-ta-in', 'ta-IN', 'Tamil TTS', 'தமிழ்', 'tts', 'AI4Bharat Indic-TTS (VITS)', 'MIT', 32000000, 'not_installed', 0, datetime('now')),
        ('stt-hi-in', 'hi-IN', 'Hindi STT', 'हिन्दी', 'stt', 'AI4Bharat IndicConformer (int8)', 'MIT', 120000000, 'not_installed', 0, datetime('now')),
        ('tts-hi-in', 'hi-IN', 'Hindi TTS', 'हिन्दी', 'tts', 'AI4Bharat Indic-TTS (VITS)', 'MIT', 32000000, 'not_installed', 0, datetime('now')),
        ('stt-te-in', 'te-IN', 'Telugu STT', 'తెలుగు', 'stt', 'AI4Bharat IndicConformer (int8)', 'MIT', 120000000, 'not_installed', 0, datetime('now')),
        ('tts-te-in', 'te-IN', 'Telugu TTS', 'తెలుగు', 'tts', 'AI4Bharat Indic-TTS (VITS)', 'MIT', 32000000, 'not_installed', 0, datetime('now')),
        ('stt-ml-in', 'ml-IN', 'Malayalam STT', 'മലയാളം', 'stt', 'AI4Bharat IndicConformer (int8)', 'MIT', 120000000, 'not_installed', 0, datetime('now')),
        ('tts-ml-in', 'ml-IN', 'Malayalam TTS', 'മലയാളം', 'tts', 'AI4Bharat Indic-TTS (VITS)', 'MIT', 32000000, 'not_installed', 0, datetime('now')),
        ('stt-kn-in', 'kn-IN', 'Kannada STT', 'ಕನ್ನಡ', 'stt', 'AI4Bharat IndicConformer (int8)', 'MIT', 120000000, 'not_installed', 0, datetime('now')),
        ('tts-kn-in', 'kn-IN', 'Kannada TTS', 'ಕನ್ನಡ', 'tts', 'AI4Bharat Indic-TTS (VITS)', 'MIT', 32000000, 'not_installed', 0, datetime('now'));
    `);

    await db.execAsync('PRAGMA user_version = 14');
  }

  if (currentVersion < 15) {
    console.log('[SQLite] Migrating to v15 (Built-in Real Voice Pack Manifests)...');

    const indicBase = 'https://huggingface.co/NiranjanYadavIN/indicconformer-sherpa-onnx/resolve/main';
    const whisperBase = 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-tiny/resolve/main';
    const vitsEnBase = 'https://huggingface.co/csukuangfj/vits-vctk/resolve/main';

    const updates: { id: string; size: number; files: { name: string; url: string; size: number }[] }[] = [
      {
        id: 'vad-silero-v1',
        size: 2313101,
        files: [
          {
            name: 'silero_vad.onnx',
            url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad_v5.onnx',
            size: 2313101,
          },
        ],
      },
      {
        id: 'stt-base-multilingual',
        size: 103609903,
        files: [
          { name: 'tiny-encoder.int8.onnx', url: `${whisperBase}/tiny-encoder.int8.onnx`, size: 12937772 },
          { name: 'tiny-decoder.int8.onnx', url: `${whisperBase}/tiny-decoder.int8.onnx`, size: 89855401 },
          { name: 'tokens.txt', url: `${whisperBase}/tiny-tokens.txt`, size: 816730 },
        ],
      },
      {
        id: 'tts-en-in',
        size: 42949373,
        files: [
          { name: 'vits-vctk.int8.onnx', url: `${vitsEnBase}/vits-vctk.int8.onnx`, size: 39240108 },
          { name: 'tokens.txt', url: `${vitsEnBase}/tokens.txt`, size: 1084 },
          { name: 'lexicon.txt', url: `${vitsEnBase}/lexicon.txt`, size: 3708181 },
        ],
      },
      {
        id: 'stt-en-in',
        size: 174621490,
        files: [
          { name: 'model.int8.onnx', url: `${indicBase}/en/model.int8.onnx`, size: 174610057 },
          { name: 'tokens.txt', url: `${indicBase}/en/tokens.txt`, size: 11433 },
        ],
      },
      {
        id: 'stt-ta-in',
        size: 197610000,
        files: [
          { name: 'model.int8.onnx', url: `${indicBase}/ta/model.int8.onnx`, size: 197595513 },
          { name: 'tokens.txt', url: `${indicBase}/tokens.txt`, size: 14000 },
        ],
      },
      {
        id: 'stt-hi-in',
        size: 197610000,
        files: [
          { name: 'model.int8.onnx', url: `${indicBase}/hi/model.int8.onnx`, size: 197595593 },
          { name: 'tokens.txt', url: `${indicBase}/tokens.txt`, size: 14000 },
        ],
      },
      {
        id: 'stt-te-in',
        size: 197610000,
        files: [
          { name: 'model.int8.onnx', url: `${indicBase}/te/model.int8.onnx`, size: 197595693 },
          { name: 'tokens.txt', url: `${indicBase}/tokens.txt`, size: 14000 },
        ],
      },
      {
        id: 'stt-ml-in',
        size: 197610000,
        files: [
          { name: 'model.int8.onnx', url: `${indicBase}/ml/model.int8.onnx`, size: 197595555 },
          { name: 'tokens.txt', url: `${indicBase}/tokens.txt`, size: 14000 },
        ],
      },
      {
        id: 'stt-kn-in',
        size: 197610000,
        files: [
          { name: 'model.int8.onnx', url: `${indicBase}/kn/model.int8.onnx`, size: 197595728 },
          { name: 'tokens.txt', url: `${indicBase}/tokens.txt`, size: 14000 },
        ],
      },
    ];

    for (const u of updates) {
      await db.runAsync(
        'UPDATE voice_pack_modules SET size_bytes = ?, manifest_json = ?, updated_at = ? WHERE id = ?',
        u.size,
        JSON.stringify(u.files),
        new Date().toISOString(),
        u.id
      );
    }

    await db.execAsync('PRAGMA user_version = 15');
  }

  if (currentVersion < 16) {
    console.log('[SQLite] Migrating to v16 (Wake-Word KWS + Offline Local LLM Modules)...');
    const kwsBase =
      'https://huggingface.co/mobilebytesensei/sherpa-onnx-kws-zipformer-gigaspeech-3.3M/resolve/main';
    const qwen05Url =
      'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf';
    const qwen15Url =
      'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf';

    const kwsFiles = [
      {
        name: 'encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx',
        url: `${kwsBase}/encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx`,
        size: 4807159,
      },
      {
        name: 'decoder-epoch-12-avg-2-chunk-16-left-64.onnx',
        url: `${kwsBase}/decoder-epoch-12-avg-2-chunk-16-left-64.onnx`,
        size: 1063189,
      },
      {
        name: 'joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx',
        url: `${kwsBase}/joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx`,
        size: 163380,
      },
      { name: 'tokens.txt', url: `${kwsBase}/tokens.txt`, size: 5006 },
      { name: 'bpe.model', url: `${kwsBase}/bpe.model`, size: 244837 },
    ];

    const v16Modules = [
      {
        id: 'kws-en-v1',
        languageId: 'shared',
        displayName: 'Wake-Word ("Hi NeuroNinja")',
        nativeName: 'Always-On Trigger (3.3M)',
        capability: 'kws',
        modelName: 'sherpa-onnx-kws-zipformer-gigaspeech-3.3M',
        licence: 'Apache 2.0',
        size: 6283571,
        files: kwsFiles,
      },
      {
        id: 'llm-qwen2.5-0.5b-q4',
        languageId: 'shared',
        displayName: 'Local LLM Ultra-Light (0.5B)',
        nativeName: '3–4 GB RAM · ~25–35 tok/s',
        capability: 'llm',
        modelName: 'Qwen2.5-0.5B-Instruct (Q4_K_M GGUF)',
        licence: 'Apache 2.0',
        size: 491400032,
        files: [{ name: 'qwen2.5-0.5b-instruct-q4_k_m.gguf', url: qwen05Url, size: 491400032 }],
      },
      {
        id: 'llm-qwen2.5-1.5b-q4',
        languageId: 'shared',
        displayName: 'Local LLM Balanced (1.5B)',
        nativeName: '4–6 GB+ RAM · Best Intent & JSON',
        capability: 'llm',
        modelName: 'Qwen2.5-1.5B-Instruct (Q4_K_M GGUF)',
        licence: 'Apache 2.0',
        size: 1117320736,
        files: [{ name: 'qwen2.5-1.5b-instruct-q4_k_m.gguf', url: qwen15Url, size: 1117320736 }],
      },
    ];

    const now = new Date().toISOString();
    for (const m of v16Modules) {
      await db.runAsync(
        `INSERT OR IGNORE INTO voice_pack_modules
          (id, language_id, display_name, native_name, capability, model_name, licence, size_bytes, manifest_json, status, is_active, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_installed', 1, ?)`,
        m.id,
        m.languageId,
        m.displayName,
        m.nativeName,
        m.capability,
        m.modelName,
        m.licence,
        m.size,
        JSON.stringify(m.files),
        now
      );
    }

    await db.execAsync('PRAGMA user_version = 16');
  }

  if (currentVersion < 17) {
    console.log('[SQLite] Migrating to v17 (openWakeWord Ready-to-Use Engine Pack)...');
    const owwBase = 'https://github.com/dscripka/openWakeWord/releases/download/v0.5.1';
    const owwFiles = [
      { name: 'melspectrogram.onnx', url: `${owwBase}/melspectrogram.onnx`, size: 1087958 },
      { name: 'embedding_model.onnx', url: `${owwBase}/embedding_model.onnx`, size: 1326578 },
      { name: 'hey_jarvis_v0.1.onnx', url: `${owwBase}/hey_jarvis_v0.1.onnx`, size: 1271370 },
    ];
    await db.runAsync(
      `INSERT OR IGNORE INTO voice_pack_modules
        (id, language_id, display_name, native_name, capability, model_name, licence, size_bytes, manifest_json, status, is_active, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_installed', 1, ?)`,
      'oww-en-v1',
      'shared',
      'openWakeWord ("Hey Jarvis" / Custom "Hi Ninja")',
      'Dedicated 3-Stage ONNX (<1.5% CPU)',
      'openWakeWord v0.5.1 (Apache 2.0)',
      'Apache 2.0',
      3685906,
      JSON.stringify(owwFiles),
      new Date().toISOString()
    );
    await db.execAsync('PRAGMA user_version = 17');
  }

  if (currentVersion < 18) {
    console.log('[SQLite] Migrating to v18 (Digital Wellbeing Daily History)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS wellbeing_daily (
        date_key TEXT PRIMARY KEY,
        total_minutes INTEGER NOT NULL DEFAULT 0,
        unlocks_count INTEGER NOT NULL DEFAULT 0,
        total_opens INTEGER NOT NULL DEFAULT 0,
        notifications_count INTEGER NOT NULL DEFAULT 0,
        apps_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL,
        synced INTEGER NOT NULL DEFAULT 0
      );
    `);
    await db.execAsync('PRAGMA user_version = 18');
  }

  if (currentVersion < 19) {
    console.log('[SQLite] Migrating to v19 (Unified RPG Stamina, Domain Mastery, Badges & Profile)...');
    const alterCols = [
      'ALTER TABLE player_rpg_state ADD COLUMN stamina INTEGER NOT NULL DEFAULT 50',
      'ALTER TABLE player_rpg_state ADD COLUMN max_stamina INTEGER NOT NULL DEFAULT 100',
      'ALTER TABLE player_rpg_state ADD COLUMN custom_name TEXT',
      'ALTER TABLE player_rpg_state ADD COLUMN custom_avatar TEXT',
    ];
    for (const sql of alterCols) {
      try {
        await db.execAsync(sql);
      } catch {
        // Column may already exist
      }
    }

    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS domain_mastery (
        domain TEXT PRIMARY KEY,
        xp INTEGER NOT NULL DEFAULT 0,
        level INTEGER NOT NULL DEFAULT 1,
        rank_title TEXT NOT NULL DEFAULT 'Newbie',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ninja_badges (
        badge_id TEXT PRIMARY KEY,
        domain TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        icon TEXT NOT NULL,
        unlocked_at TEXT NOT NULL
      );
    `);

    const now = new Date().toISOString();
    const defaultDomains = [
      { domain: 'finance', rank: 'Finance Newbie' },
      { domain: 'health', rank: 'Vitality Initiate' },
      { domain: 'mind', rank: 'Mindful Pupil' },
      { domain: 'focus', rank: 'Gate Watcher' },
    ];
    for (const d of defaultDomains) {
      await db.runAsync(
        'INSERT OR IGNORE INTO domain_mastery (domain, xp, level, rank_title, updated_at) VALUES (?, 0, 1, ?, ?)',
        d.domain,
        d.rank,
        now
      );
    }

    await db.execAsync('PRAGMA user_version = 19');
  }

  if (currentVersion < 20) {
    console.log('[SQLite] Migrating to v20 (Shinobi Realm Cache & Idempotent Action Outbox)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS realm_player_cache (
        user_id TEXT PRIMARY KEY,
        profile_version INTEGER NOT NULL DEFAULT 1,
        fighting_style TEXT NOT NULL DEFAULT 'shadow',
        attributes_json TEXT NOT NULL DEFAULT '{}',
        unlocked_skills_json TEXT NOT NULL DEFAULT '[]',
        equipped_skills_json TEXT NOT NULL DEFAULT '[]',
        feature_flags_json TEXT NOT NULL DEFAULT '{}',
        server_synced_at TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS realm_land_cache (
        land_id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        biome TEXT NOT NULL DEFAULT 'bamboo_valley',
        layout_version INTEGER NOT NULL DEFAULT 1,
        grid_cols INTEGER NOT NULL DEFAULT 12,
        grid_rows INTEGER NOT NULL DEFAULT 12,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS realm_building_cache (
        building_instance_id TEXT PRIMARY KEY,
        land_id TEXT NOT NULL,
        definition_id TEXT NOT NULL,
        level INTEGER NOT NULL DEFAULT 1,
        grid_x INTEGER NOT NULL DEFAULT 0,
        grid_y INTEGER NOT NULL DEFAULT 0,
        rotation INTEGER NOT NULL DEFAULT 0,
        state TEXT NOT NULL DEFAULT 'ready',
        upgrade_completes_at TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_realm_buildings_land ON realm_building_cache(land_id);

      CREATE TABLE IF NOT EXISTS realm_inventory_cache (
        instance_id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        item_type TEXT NOT NULL,
        rarity TEXT NOT NULL DEFAULT 'common',
        level INTEGER NOT NULL DEFAULT 1,
        quantity INTEGER NOT NULL DEFAULT 1,
        is_equipped INTEGER NOT NULL DEFAULT 0,
        locked INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        acquired_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS realm_loadout_cache (
        loadout_id TEXT PRIMARY KEY,
        slots_json TEXT NOT NULL DEFAULT '{}',
        active_skill_ids_json TEXT NOT NULL DEFAULT '[]',
        passive_skill_ids_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS realm_action_events (
        event_id TEXT PRIMARY KEY,
        dedupe_key TEXT,
        source TEXT NOT NULL,
        source_entity_id TEXT,
        action_key TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        domain TEXT,
        base_value REAL,
        verification TEXT NOT NULL DEFAULT 'system',
        payload_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'pending',
        retry_count INTEGER NOT NULL DEFAULT 0,
        server_receipt_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_realm_events_dedupe ON realm_action_events(dedupe_key) WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_realm_events_status ON realm_action_events(status, created_at);

      CREATE TABLE IF NOT EXISTS realm_battle_cache (
        match_id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        status TEXT NOT NULL,
        ruleset_version TEXT NOT NULL DEFAULT 'v1',
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS realm_battle_replay_cache (
        match_id TEXT NOT NULL,
        sequence INTEGER NOT NULL,
        event_json TEXT NOT NULL,
        PRIMARY KEY (match_id, sequence)
      );

      CREATE TABLE IF NOT EXISTS realm_raid_cache (
        raid_id TEXT PRIMARY KEY,
        boss_id TEXT NOT NULL,
        scope TEXT NOT NULL DEFAULT 'global',
        status TEXT NOT NULL,
        hp INTEGER NOT NULL,
        max_hp INTEGER NOT NULL,
        phase INTEGER NOT NULL DEFAULT 1,
        version INTEGER NOT NULL DEFAULT 1,
        payload_json TEXT NOT NULL,
        fetched_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS realm_sync_cursor (
        cursor_key TEXT PRIMARY KEY,
        cursor_value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    await db.execAsync('PRAGMA user_version = 20');
  }

  if (currentVersion < 21) {
    console.log('[SQLite] Migrating to v21 (Social Multiplayer Rooms, Friends & Feed Cache)...');
    try {
      await db.execAsync(
        "ALTER TABLE realm_action_events ADD COLUMN social_sync_status TEXT NOT NULL DEFAULT 'pending'"
      );
    } catch {
      // Column may already exist
    }

    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS realm_room_cache (
        room_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        template TEXT NOT NULL,
        mode TEXT NOT NULL,
        timing TEXT NOT NULL,
        status TEXT NOT NULL,
        current_revision INTEGER NOT NULL DEFAULT 1,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS realm_room_participants_cache (
        room_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        display_name TEXT NOT NULL,
        room_points INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        PRIMARY KEY (room_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS realm_room_event_cache (
        room_id TEXT NOT NULL,
        sequence INTEGER NOT NULL,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (room_id, sequence)
      );

      CREATE TABLE IF NOT EXISTS realm_friend_cache (
        friend_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        ninja_tag TEXT,
        player_level INTEGER NOT NULL DEFAULT 1,
        permissions_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS realm_feed_cache (
        activity_id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    await db.execAsync('PRAGMA user_version = 21');
  }

  if (currentVersion < 22) {
    console.log('[SQLite] Migrating to v22 (Remove legacy seeded mock friends)...');
    await db.runAsync(
      "DELETE FROM ninja_friends WHERE friend_id IN ('friend_ryu', 'friend_kaori', 'friend_kenji', 'friend_hana')"
    );
    await db.execAsync('PRAGMA user_version = 22');
  }

  if (currentVersion < 23) {
    console.log('[SQLite] Migrating to v23 (Remove starter seeded mock friends)...');
    await db.runAsync(
      "DELETE FROM ninja_friends WHERE friend_id IN ('friend_kage', 'friend_arjun', 'friend_sneha', 'friend_vikram')"
    );
    await db.execAsync('PRAGMA user_version = 23');
  }

  if (currentVersion < 24) {
    console.log('[SQLite] Migrating to v24 (Neuro Finance Accounts, Splits, Cycles & Category Seeds)...');
    await db.execAsync(`
      INSERT OR IGNORE INTO finance_categories (id, name, icon_type, icon_value, group_name, color, budget_limit, is_system, created_at) VALUES
      ('Office Commute', 'Office Commute', 'emoji', '🚇', 'office', '#6366F1', 3000, 1, datetime('now')),
      ('Work Tools & SaaS', 'Work Tools & SaaS', 'emoji', '💻', 'office', '#38BDF8', 2500, 1, datetime('now')),
      ('Parents Care', 'Parents Care', 'emoji', '❤️', 'parents', '#F43F5E', 5000, 1, datetime('now')),
      ('Family Groceries', 'Family Groceries', 'emoji', '🛒', 'parents', '#10B981', 6000, 1, datetime('now'));

      CREATE TABLE IF NOT EXISTS finance_accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        institution TEXT,
        last4 TEXT,
        current_balance REAL NOT NULL DEFAULT 0,
        credit_limit REAL,
        billing_day INTEGER,
        due_day INTEGER,
        include_in_networth INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_splits (
        id TEXT PRIMARY KEY,
        transaction_id TEXT NOT NULL,
        member_id TEXT NOT NULL,
        member_name TEXT NOT NULL,
        share_amount REAL NOT NULL,
        is_settled INTEGER NOT NULL DEFAULT 0,
        settled_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_finance_splits_tx ON finance_splits(transaction_id);
      CREATE INDEX IF NOT EXISTS idx_finance_splits_settled ON finance_splits(is_settled);
    `);

    const txCols = [
      'ALTER TABLE finance_transactions_v2 ADD COLUMN account_id TEXT',
      'ALTER TABLE finance_transactions_v2 ADD COLUMN is_self_transfer INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE finance_transactions_v2 ADD COLUMN linked_transaction_id TEXT',
    ];
    for (const stmt of txCols) {
      try {
        await db.execAsync(stmt);
      } catch {
        // Column may already exist
      }
    }

    const profileCols = [
      'ALTER TABLE finance_profile_v2 ADD COLUMN budget_cycle_start_day INTEGER NOT NULL DEFAULT 1',
      'ALTER TABLE finance_profile_v2 ADD COLUMN rollover_enabled INTEGER NOT NULL DEFAULT 0',
    ];
    for (const stmt of profileCols) {
      try {
        await db.execAsync(stmt);
      } catch {
        // Column may already exist
      }
    }

    await db.execAsync('PRAGMA user_version = 24');
  }

  if (currentVersion < 25) {
    console.log('[SQLite] Migrating to v25 (Daily Limit & Bill Reminders)...');
    try {
      await db.execAsync(
        'ALTER TABLE finance_profile_v2 ADD COLUMN daily_limit REAL NOT NULL DEFAULT 330'
      );
    } catch {
      // Column may already exist
    }
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS finance_bill_reminders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL DEFAULT 0,
        due_day INTEGER NOT NULL,
        last_paid_month TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );
    `);
    await db.execAsync('PRAGMA user_version = 25');
  }

  if (currentVersion < 26) {
    console.log('[SQLite] Migrating to v26 (P2P Loans, Vault, Credit Score, Sub Lifecycle)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS finance_loans_p2p (
        id TEXT PRIMARY KEY,
        direction TEXT NOT NULL,
        person_name TEXT NOT NULL,
        amount REAL NOT NULL,
        paid_amount REAL NOT NULL DEFAULT 0,
        due_date TEXT,
        note TEXT,
        is_settled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_vault_items (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        provider_or_section TEXT,
        amount REAL NOT NULL DEFAULT 0,
        renewal_or_date TEXT,
        notes TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_credit_scores (
        id TEXT PRIMARY KEY,
        score INTEGER NOT NULL,
        provider TEXT NOT NULL DEFAULT 'CIBIL',
        recorded_date TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    for (const stmt of [
      "ALTER TABLE finance_bill_reminders ADD COLUMN status TEXT NOT NULL DEFAULT 'active'",
      'ALTER TABLE finance_bill_reminders ADD COLUMN is_trial INTEGER NOT NULL DEFAULT 0',
    ]) {
      try {
        await db.execAsync(stmt);
      } catch {
        // ignore if already exists
      }
    }
    await db.execAsync('PRAGMA user_version = 26');
  }

  if (currentVersion < 27) {
    console.log('[SQLite] Migrating to v27 (Finance Quests, Realm Relics & Villain Breaches)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS finance_quest_claims (
        claim_key TEXT PRIMARY KEY,
        quest_id TEXT NOT NULL,
        period_key TEXT NOT NULL,
        boss_damage INTEGER NOT NULL DEFAULT 0,
        castle_stone INTEGER NOT NULL DEFAULT 0,
        claimed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_realm_assets (
        asset_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT NOT NULL,
        bonus_label TEXT NOT NULL,
        unlocked_by TEXT NOT NULL,
        unlocked_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_breach_log (
        breach_key TEXT PRIMARY KEY,
        reason TEXT NOT NULL,
        hp_boost INTEGER NOT NULL,
        atk_boost INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    await db.execAsync('PRAGMA user_version = 27');
  }

  if (currentVersion < 28) {
    console.log('[SQLite] Migrating to v28 (Freelance, Travel Trips, NetWorth Timeline, Vault Attachments)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS finance_freelance_invoices (
        id TEXT PRIMARY KEY,
        client_name TEXT NOT NULL,
        project_title TEXT NOT NULL,
        amount REAL NOT NULL,
        due_date TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        paid_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_trips (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        destination TEXT,
        start_date TEXT,
        end_date TEXT,
        budget_amount REAL NOT NULL DEFAULT 0,
        spent_amount REAL NOT NULL DEFAULT 0,
        travelers_count INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_networth_snapshots (
        month_key TEXT PRIMARY KEY,
        total_assets REAL NOT NULL DEFAULT 0,
        total_liabilities REAL NOT NULL DEFAULT 0,
        net_worth REAL NOT NULL DEFAULT 0,
        health_score INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    `);

    for (const stmt of [
      "ALTER TABLE finance_transactions_v2 ADD COLUMN workspace TEXT NOT NULL DEFAULT 'personal'",
      'ALTER TABLE finance_transactions_v2 ADD COLUMN trip_id TEXT',
      'ALTER TABLE finance_vault_items ADD COLUMN attachment_uri TEXT',
      'ALTER TABLE finance_vault_items ADD COLUMN coverage_amount REAL',
      'ALTER TABLE finance_vault_items ADD COLUMN policy_number TEXT',
      'ALTER TABLE finance_vault_items ADD COLUMN nominee TEXT',
    ]) {
      try {
        await db.execAsync(stmt);
      } catch {
        // ignore if already exists
      }
    }

    await db.execAsync('PRAGMA user_version = 28');
  }

  if (currentVersion < 29) {
    console.log('[SQLite] Migrating to v29 (Full A-I Parity: Subcategories, Refunds, Zero-Based/Envelope, EMI History, CC APR, Family Roles, Student Allowances)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS finance_member_permissions (
        member_id TEXT PRIMARY KEY,
        role TEXT NOT NULL DEFAULT 'editor',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS finance_student_allowances (
        id TEXT PRIMARY KEY,
        member_id TEXT NOT NULL,
        member_name TEXT NOT NULL,
        monthly_allowance REAL NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
    `);

    for (const stmt of [
      'ALTER TABLE finance_transactions_v2 ADD COLUMN subcategory TEXT',
      'ALTER TABLE finance_transactions_v2 ADD COLUMN is_refund INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE finance_transactions_v2 ADD COLUMN refund_of_id TEXT',
      'ALTER TABLE finance_transactions_v2 ADD COLUMN split_group_id TEXT',
      "ALTER TABLE finance_profile_v2 ADD COLUMN budget_period TEXT NOT NULL DEFAULT 'monthly'",
      "ALTER TABLE finance_profile_v2 ADD COLUMN budget_mode TEXT NOT NULL DEFAULT 'standard'",
      'ALTER TABLE finance_profile_v2 ADD COLUMN household_budget REAL NOT NULL DEFAULT 0',
      'ALTER TABLE finance_profile_v2 ADD COLUMN is_irregular_income INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE finance_goals_v2 ADD COLUMN monthly_allocation REAL NOT NULL DEFAULT 0',
      "ALTER TABLE finance_goals_v2 ADD COLUMN priority TEXT NOT NULL DEFAULT 'high'",
      'ALTER TABLE finance_goals_v2 ADD COLUMN is_shared INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE finance_investments_v2 ADD COLUMN linked_goal_id TEXT',
      'ALTER TABLE finance_investments_v2 ADD COLUMN units REAL',
      'ALTER TABLE finance_investments_v2 ADD COLUMN maturity_date TEXT',
      'ALTER TABLE finance_investments_v2 ADD COLUMN interest_rate REAL',
      'ALTER TABLE finance_investments_v2 ADD COLUMN is_etf INTEGER NOT NULL DEFAULT 0',
      "ALTER TABLE finance_emis_v2 ADD COLUMN repayment_history_json TEXT NOT NULL DEFAULT '[]'",
      'ALTER TABLE finance_accounts ADD COLUMN apr REAL NOT NULL DEFAULT 0',
      'ALTER TABLE finance_accounts ADD COLUMN min_due REAL NOT NULL DEFAULT 0',
      'ALTER TABLE finance_accounts ADD COLUMN late_fee REAL NOT NULL DEFAULT 0',
      'ALTER TABLE finance_accounts ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE finance_accounts ADD COLUMN owner_member_id TEXT',
      'ALTER TABLE finance_bill_reminders ADD COLUMN trial_end_date TEXT',
      "ALTER TABLE finance_bill_reminders ADD COLUMN price_history_json TEXT NOT NULL DEFAULT '[]'",
      'ALTER TABLE finance_bill_reminders ADD COLUMN last_used_date TEXT',
      "ALTER TABLE finance_splits ADD COLUMN paid_by_member_id TEXT NOT NULL DEFAULT 'personal'",
    ]) {
      try {
        await db.execAsync(stmt);
      } catch {
        // ignore if already exists
      }
    }

    await db.execAsync('PRAGMA user_version = 29');
  }

  if (currentVersion < 30) {
    console.log('[SQLite] Migrating to v30 (Ensure accounts, bill_reminders, splits columns exist)...');
    for (const stmt of [
      'ALTER TABLE finance_accounts ADD COLUMN apr REAL NOT NULL DEFAULT 0',
      'ALTER TABLE finance_accounts ADD COLUMN min_due REAL NOT NULL DEFAULT 0',
      'ALTER TABLE finance_accounts ADD COLUMN late_fee REAL NOT NULL DEFAULT 0',
      'ALTER TABLE finance_accounts ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE finance_accounts ADD COLUMN owner_member_id TEXT',
      'ALTER TABLE finance_bill_reminders ADD COLUMN trial_end_date TEXT',
      "ALTER TABLE finance_bill_reminders ADD COLUMN price_history_json TEXT NOT NULL DEFAULT '[]'",
      'ALTER TABLE finance_bill_reminders ADD COLUMN last_used_date TEXT',
      "ALTER TABLE finance_splits ADD COLUMN paid_by_member_id TEXT NOT NULL DEFAULT 'personal'",
    ]) {
      try {
        await db.execAsync(stmt);
      } catch {
        // ignore if already exists
      }
    }
    await db.execAsync('PRAGMA user_version = 30');
  }

  if (currentVersion < 31) {
    console.log('[SQLite] Migrating to v31 (Neuro Health & Vitals: Workouts, Steps, Vitals, Medications, Health Vault, Preventive, Quests)...');
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS health_workouts (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        duration_min INTEGER NOT NULL DEFAULT 30,
        distance_km REAL,
        sets_json TEXT,
        calories_est INTEGER,
        rpe_fatigue INTEGER,
        is_pr INTEGER NOT NULL DEFAULT 0,
        date TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS health_steps_daily (
        date TEXT PRIMARY KEY,
        steps INTEGER NOT NULL DEFAULT 0,
        goal_steps INTEGER NOT NULL DEFAULT 8000,
        active_minutes INTEGER NOT NULL DEFAULT 0,
        distance_km REAL NOT NULL DEFAULT 0,
        source TEXT NOT NULL DEFAULT 'manual',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS health_vitals_readings (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        value_primary REAL NOT NULL,
        value_secondary REAL,
        unit TEXT NOT NULL,
        waist_cm REAL,
        hip_cm REAL,
        body_fat_pct REAL,
        muscle_mass_kg REAL,
        source TEXT NOT NULL DEFAULT 'manual',
        recorded_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS health_medications (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        dosage TEXT NOT NULL,
        schedule_time TEXT NOT NULL DEFAULT '08:00',
        kind TEXT NOT NULL DEFAULT 'medicine',
        refill_date TEXT,
        expiry_date TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        notes TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS health_med_logs (
        id TEXT PRIMARY KEY,
        med_id TEXT NOT NULL,
        date TEXT NOT NULL,
        status TEXT NOT NULL,
        logged_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS health_records_vault (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        subtitle TEXT,
        date TEXT,
        attachment_uri TEXT,
        notes TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS health_preventive_reminders (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        cadence_days INTEGER NOT NULL DEFAULT 180,
        next_due_date TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS health_quest_claims (
        claim_key TEXT PRIMARY KEY,
        quest_id TEXT NOT NULL,
        period_key TEXT NOT NULL,
        xp_awarded INTEGER NOT NULL DEFAULT 0,
        claimed_at TEXT NOT NULL
      );
    `);
    await db.execAsync('PRAGMA user_version = 31');
  }

  if (currentVersion < 32) {
    const goalCols = [
      'ALTER TABLE goals ADD COLUMN why_text TEXT',
      "ALTER TABLE goals ADD COLUMN measure_type TEXT NOT NULL DEFAULT 'milestones'",
      'ALTER TABLE goals ADD COLUMN target_value REAL NOT NULL DEFAULT 100',
      'ALTER TABLE goals ADD COLUMN current_value REAL NOT NULL DEFAULT 0',
      'ALTER TABLE goals ADD COLUMN unit TEXT',
      'ALTER TABLE goals ADD COLUMN milestones_json TEXT',
      'ALTER TABLE goals ADD COLUMN is_active_boss INTEGER NOT NULL DEFAULT 0',
    ];
    for (const stmt of goalCols) {
      try {
        await db.execAsync(stmt);
      } catch {
        // column already exists
      }
    }
    await db.execAsync('PRAGMA user_version = 32');
  }

  if (currentVersion < 33) {
    try {
      await db.execAsync('ALTER TABLE goals ADD COLUMN linked_challenges_json TEXT');
    } catch {
      // column already exists
    }
    await db.execAsync('PRAGMA user_version = 33');
  }

  if (currentVersion < 34) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS mind_checkins (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        quadrant TEXT NOT NULL,
        emotions_json TEXT NOT NULL DEFAULT '[]',
        factors_json TEXT NOT NULL DEFAULT '[]',
        energy INTEGER NOT NULL DEFAULT 5,
        pleasantness INTEGER NOT NULL DEFAULT 5,
        mood_score INTEGER NOT NULL DEFAULT 3,
        note TEXT,
        recommended_tool TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mind_checkins_date ON mind_checkins(date);

      CREATE TABLE IF NOT EXISTS mind_sessions (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        kind TEXT NOT NULL,
        pattern_or_track TEXT NOT NULL,
        duration_sec INTEGER NOT NULL DEFAULT 60,
        cycles INTEGER NOT NULL DEFAULT 0,
        pre_mood TEXT,
        post_feel TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mind_sessions_date ON mind_sessions(date);

      CREATE TABLE IF NOT EXISTS cbt_reflections (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        situation_text TEXT NOT NULL,
        distortions_json TEXT NOT NULL DEFAULT '[]',
        reframe_text TEXT NOT NULL,
        pre_stress INTEGER NOT NULL DEFAULT 5,
        post_stress INTEGER NOT NULL DEFAULT 3,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cbt_reflections_date ON cbt_reflections(date);

      CREATE TABLE IF NOT EXISTS mind_course_progress (
        course_id TEXT NOT NULL,
        day_number INTEGER NOT NULL,
        completed_at TEXT NOT NULL,
        PRIMARY KEY(course_id, day_number)
      );
    `);
    await db.execAsync('PRAGMA user_version = 34');
  }

  if (currentVersion < 35) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS scroll_stats_daily (
        date TEXT PRIMARY KEY,
        ig_reels INTEGER NOT NULL DEFAULT 0,
        yt_shorts INTEGER NOT NULL DEFAULT 0,
        blocked_attempts INTEGER NOT NULL DEFAULT 0,
        budget INTEGER NOT NULL DEFAULT 30,
        brain_score INTEGER NOT NULL DEFAULT 100,
        hourly_json TEXT,
        updated_at TEXT NOT NULL
      );
    `);
    await db.execAsync('PRAGMA user_version = 35');
  }

  if (currentVersion < 36) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS translation_history (
        id TEXT PRIMARY KEY,
        source_lang TEXT NOT NULL,
        target_lang TEXT NOT NULL,
        source_text TEXT NOT NULL,
        translated_text TEXT NOT NULL,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_translation_history_created ON translation_history(created_at DESC);

      CREATE TABLE IF NOT EXISTS translation_prefs (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS translation_models (
        lang_code TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 31457280,
        updated_at INTEGER NOT NULL
      );
    `);
    await db.execAsync('PRAGMA user_version = 36');
  }
}

