# 08 — Product Overview, Feature Flows, Gamification & Core Logic Guide

> **Who this guide is for:** New developers joining `neuro_ninja`, product collaborators, and curious power users who want the **complete big picture first** — *what* NeuroNinja solves, *why* it beats single-purpose apps, *how* every feature connects, *how* gamification and verification work, and a **light technical flow** (without drowning in low-level code).
>
> For deep file-by-file schemas and native Kotlin internals, see [01–07 in `docs/`](./README.md).

---

## 1. Snapshot of the Project (Verified from Source)

| Metric | Current Codebase |
| :--- | :--- |
| **App Stack** | Expo SDK `~58.1.5` · React Native `0.88.2` · Expo Router · React 19 + React Compiler |
| **Screens & Routes** | **97** route files under `src/app/` (`44` LifeOS, `10` Social, `8` Realm, `7` Tabs, `6` Focus, `4` Alarms, `4` Settings, `2` Analytics, `2` Habits, plus root flows) |
| **Domain Services** | **50** service modules under `src/services/` |
| **Local Database** | `expo-sqlite` (`neuroninja_lifeos.db`, WAL mode, **`PRAGMA user_version = 34`**) + `AsyncStorage` |
| **Brain Games** | **48** entries in `arena-engine.ts` (32+ playable puzzles, speed, math, memory, spatial & animated Chess) |
| **Mascot System** | **6** clay mascot buddies (`Kage`, `Kani`, `Uyir`, `Amaidhi`, `Padippu`, `Kaval`) with **37** emotion poses |
| **Native Power** | Custom `expo-app-blocker` (Accessibility, Reels/Shorts Guard, UsageStats, VPN/DNS, Floating HUD, Eye-Care Overlay), `llama.rn` on-device AI, BLE Watch + Health Connect |

---

## 2. Core Problem & Pain Points Solved

Most people don't fail from lack of willpower — they fail from **app fragmentation, dopamine traps, and guilt-driven trackers**:

1. **Fragmented Life Tools:** You need one app to block Reels, one for habits, one for mood/breathwork, one for sleep, one for expenses, one for tasks/calendar, and another for brain games. Nothing talks to anything else.
2. **Punitive Productivity Guilt:** Traditional apps show harsh red "broken streak!" warnings after one bad day, triggering abandonment.
3. **Unverified Self-Reporting:** Checking off a habit or task takes zero proof — it's too easy to cheat yourself.
4. **Cloud & Privacy Anxiety:** Journal vents, SMS expense logs, mood check-ins, and health data get uploaded to third-party servers.
5. **High-Friction Input:** Typing expenses, logging moods, or planning a day takes too many taps, so users drop off after a week.

**NeuroNinja's Promise:** One **cozy, offline-first, RPG-powered Life Operating System** that protects your attention *at the OS level*, rewards every healthy real-life action through **one shared game loop**, and turns self-improvement into a warm daily sanctuary instead of a chore.

---

## 3. Competitor Landscape & How NeuroNinja Wins

| Category | Top Competitors | What They Do Well | How NeuroNinja Wins |
| :--- | :--- | :--- | :--- |
| **App Blockers & Focus** | Opal, One Sec, Forest, Freedom | Friction gates, Pomodoro timers, app limits | **OS-level Android blocker + Surgical Reels/Shorts detector + Ghost Launcher** — and bypassing a gate literally **deals counter-damage** to your Dojo Shield & heals your Daily Boss. |
| **Habit & Gamified RPG** | Habitica, Streaks, Productive | XP, avatars, daily streaks | **Real verification + 4-domain mastery + Weapons/Castle/Chests/Clan Titans** synced via one deduplicated event pipeline (`realmEventEngine`). No fake XP inflation. |
| **Mental Wellness & Cozy Care** | Finch, How We Feel, Headspace, Calm, Balance, Wysa, Stoic | Warm mascot care, 2×2 Mood Meter, breathwork, CBT reframing, sleep audio | **Amaidhi Sanctuary** combines *all of them* with your **37-pose clay mascot**, real Health Connect/Sleep context, and **zero guilt** rest-day shields — plus links straight to Brain Games & Dopamine Shield. |
| **Mood & Symptom Tracking** | Daylio, Bearable | Zero-typing check-ins, Year in Pixels, factor correlations | Multi-check-in/day **Mood Meter** + real SQLite **Year in Pixels** + **100% local factor→mood correlations** alongside vitals, medicine, cycle & fasting. |
| **Brain Training** | Lumosity, Elevate, Peak | Daily 3-game workouts across memory/focus/speed | **32+ playable Arena games** (including **Dual N-Back**, **Schulte Grid**, **Sudoku**, **Wordle**, and **animated Chess**) matched to your *current mood/energy*, with **QR/seed & online duels**. |
| **Personal Finance** | Walnut, Axio, YNAB, Money Manager | Expense tracking, budgets | **Auto-capture via SMS, Notifications, Gmail & Voice/OCR** with 50/30/20 analytics — and logging/organizing finances rewards **Finance Domain Mastery**. |
| **Alarm Apps** | Alarmy, Sleep Cycle | Photo/math wake-up missions | **Mission Alarms** automatically trigger your **linked Habit** (earning XP & boss damage) or launch your **Morning Routine Player** on dismiss. |

> **The Unfair Advantage:** Every competitor owns *one* slice of your day. NeuroNinja connects **Attention Protection → Daily Execution → Mind & Body → Brain Fitness → Finance → Social Accountability** into a single feedback loop where every action reinforces every other action.

---

## 4. The 6 Clay Mascot Buddies (Cozy Emotional Identity)

Instead of one cold UI, NeuroNinja gives each life pillar a distinct, expressive clay buddy (`src/constants/mascots.ts`):

| Buddy | Role | Vibe / Roast Mode | Primary Home |
| :--- | :--- | :--- | :--- |
| **Kage** | Leader | `canRoast: true` (playful discipline) | Dojo Home, Focus, Alarms, Bosses |
| **Kani** | Money Buddy | `canRoast: true` (playful spend nudges) | Finance, Wallet, Budget |
| **Uyir** | Health Buddy | Gentle & supportive (`canRoast: false`) | Body, Vitals, Hydration, Fasting, Medicine |
| **Amaidhi** | Calm & Mood | Gentle & supportive (`canRoast: false`) | **Amaidhi Sanctuary**, Mood Meter, Calm Studio, CBT |
| **Padippu** | Study Buddy | Gentle & supportive (`canRoast: false`) | Deep Work, Study Rooms, Tasks, Arena |
| **Kaval** | Safety Buddy | Gentle & supportive (`canRoast: false`) | App Blocker, Guardian, Family Controls |

---

## 5. Complete Feature Map & User Flows

### 5.1 Attention Shield, Ghost Launcher & Alarms
```mermaid
flowchart LR
  Wake["Mission Alarm Rings\n(Math / QR / Shake / Memory)"] --> Dismiss["Dismissed"]
  Dismiss --> Habit["Auto-complete linked Habit\n(+Coins, +Boss DMG)"]
  Dismiss --> Routine["Launch Morning Routine Player"]
  OpenApp["User opens distracting app / Reels"] --> Gate["blocked.tsx Mindful Gate"]
  Gate -->|"Choose Focus"| Back["Return to Dojo / Ghost Launcher\n(Shield intact)"]
  Gate -->|"Force Breach"| Hit["Counter-Damage to Shield & HP\n+ Daily Boss heals +30 HP"]
```
- **Key screens:** `alarms/*`, `focus/ghost-launcher.tsx`, `focus/pomodoro.tsx`, `focus/dopamine-guardian.tsx`, `focus/study-chamber.tsx`, `blocked.tsx`, `safe-blocked.tsx`, `guardian/*`, `family/*`.
- **Pain point solved:** Stops mindless morning scrolling and mid-day Reels loops at the Android OS level.

### 5.2 LifeOS Planning & Personal Growth
- **Modules:** Tasks (`lifeos/tasks/*` with NLP parsing, subtasks, recurrence & countdowns), Calendar (`lifeos/calendar/*` with time-blocking), Routines (`lifeos/routines/*` + live player), Goals (`lifeos/goals/*` with OKRs, milestones, "Why" & active boss link), **Bucket List** (`lifeos/bucket-list/`), **Manifest** (`lifeos/manifest/`), Notes (`lifeos/notes/`), Shopping (`lifeos/shopping/`), Reminders (`reminders/`).
- **Flow:** Plan day → Execute via Pomodoro/Routines → Complete Task/Goal → Automatic RPG reward via `realmEventEngine`.

### 5.3 Amaidhi Sanctuary — NeuroHealth Mind (`lifeos/health/*`)
- **Daily Flow:**
  1. **Sanctuary Home (`health/index.tsx`):** Shifts greeting by time of day (Morning / Midday / Evening), keeps **SOS Calm** 1 tap away, shows gentle daily rhythm strip, live `YearInPixelsCard`, and **Daily 3-Game Brain Workout**.
  2. **Mood Meter (`health/check-in.tsx`):** *How We Feel* 2×2 Energy × Pleasantness quadrant → up to 2 granular emotion words (48 total with definitions) → optional context factor chips & note → empathetic `Amaidhi` receipt with 2 tailored actions.
  3. **Calm Studio (`health/calm.tsx`):** `Physiological Sigh (2+1-6)`, `Box (4-4-4-4)`, `4-7-8`, `HRV (5-5)` with animated orb + haptics, interactive `5-4-3-2-1` grounding, and ambient soundscapes.
  4. **Mind Courses & NSDR (`health/meditate.tsx`):** `1m–15m` quiet timers + structured tracks (*7 Days of Calm*, *Deep Focus Prime*, *NSDR Body Scan*).
  5. **CBT Reframe (`health/reflect.tsx`):** 3-step thought untangler with distortion chips + offline gentle reframe helper + bridge to `lifeos/journal` (Morning / Evening / Burn Vent).
  6. **Mind Insights (`health/insights.tsx`):** Real SQLite `YearInPixelsCard`, quadrant balance bar, local factor→mood correlations, privacy reset.

### 5.4 Body, Vitals, Sleep & Medicine
- **Body (`lifeos/body/`):** Hydration glass physics, intermittent fasting autophagy stages, nutrition/macro logging (with Indian food data), women's cycle & BBT tracking.
- **Vitals (`lifeos/vitals/`):** Readiness score, steps, anthropometric lab, Health Connect & BLE watch sync, care vault.
- **Sleep (`lifeos/sleep/`):** `SleepArcSlider`, bedtime wind-down notifications, sleep sound loops, sleep diary, cross-link to 4-7-8 breathwork.
- **Medicine (`lifeos/medicine.tsx`):** Medication schedules, refill/expiry reminders, dose log cards.

### 5.5 Brain Games Arena & Animated Chess (`lifeos/arena/*`)
- **48 registry entries (32+ playable games)** across Logic, Speed, Math, Memory, Spatial & Chess — with **level picker**, progression tracking, **offline QR/seed duels**, and **online `arena_rooms`**.
- **Animated Chess:** Custom sprite actor state machine (`idle`, `run`, `attack`, `capture`, `defend`, `hurt`, `die`), minimax AI, replay modal, and game history.
- **Cross-link:** Mind Sanctuary adapts its **Daily 3-Game Brain Workout** to your logged mood (*gentle recall* when Charged/Heavy; *working memory & focus speed* when Bright/Serene).

### 5.6 Auto-Finance (`lifeos/finance/*`)
- Captures expenses via **Android SMS/Notifications, Gmail receipts, Receipt OCR, and Voice input**, plus Salaries, EMIs, Investments, Net Worth, and 50/30/20 analytics.
- Every logged/processed transaction feeds **Finance Domain Mastery** inside the shared gamification loop.

### 5.7 Shinobi Realm & Social (`realm/*`, `social/*`)
- **Realm:** Land/Village, Armory, Battle, Clan, Raids, Training.
- **Social:** Friends, Leagues, Activity feed, Study/Arena rooms, Accountability Verifiers, and non-punitive async **Friend Castle Duels**.

### 5.8 On-Device AI & Safety (`lifeos/ai/*`, `guardian/*`)
- Local offline LLM via `llama.rn` with multilingual/Indic transliteration (`indic-translator.ts`) — privacy-first, zero required cloud tokens.
- Eye-Care overlay, Safe Search, Notification Firewall (digests & dopamine alert sanitization), Parental Controls & Family Remote Policy.

---

## 6. The Grand Connection — How Every Feature Feeds Gamification

```mermaid
flowchart TB
  subgraph Life["Real-Life Actions (Zero Duplicate Rewards)"]
    H["Habits & Streaks"]
    T["Tasks & Goals"]
    P["Deep Work / Pomodoro"]
    A["Mission Alarms"]
    M["Amaidhi Mind\n(Check-In, Calm, NSDR, CBT)"]
    B["Body, Vitals & Sleep"]
    G["Brain Games Arena & Chess"]
    F["Auto-Finance"]
    V["Peer / Guardian Verification"]
  end

  REE["realmEventEngine.emitAction()\n(SQLite dedupeKey idempotency)"]
  UGE["unifiedGamificationEngine.dealActionDamage()"]

  subgraph Rewards["Shared Economy & RPG Progression"]
    W["Wallet: Coins, XP, Rank, Escrow"]
    D["4-Domain Mastery\n(Focus, Mind, Health, Finance)"]
    BOSS["Daily Boss (Enrages after 8 PM)\n& Weekly Clan Titan (3 Phases)"]
    CHEST["Mystery Chests\n(Bamboo / Jade / Shadow / Mythic)"]
    CASTLE["Ninja Castle (5 Buildings)\n& Dojo Forge (7 Weapons)"]
  end

  H & T & P & M & B & G & F & V --> REE
  A -->|triggers linked habit| H
  REE --> UGE
  UGE --> W & D & BOSS & CHEST & CASTLE
  GATE["App Blocker Breach\n(blocked.tsx)"] -->|applyDistractionBreach| UGE
  UGE -->|Shield / HP loss & Boss heals| BOSS
```

---

## 7. Gamification Rules & Core Logic Details

### 7.1 Single Canonical Pipeline (Anti-Double-Reward Logic)
- **Rule:** Real-life actions route through **`realmEventEngine.emitAction()`** (`src/services/shinobi-realm/realm-event-engine.ts`).
- **Idempotency:** Each event accepts a stable `dedupeKey` (e.g., `mental_checkin:2026-12-23`, `verification:<proofId>`, `pomodoro:<sessionId>`). If that key already exists in `realm_action_events`, the call returns `{ deduplicated: true, combatResult: null }` — guaranteeing **zero double XP/coins** even on double-taps, retries, or offline sync replays.

### 7.2 Combat & Multiplier Formula (Plain English)
When an action converts into Boss Damage + Rewards:
1. **Weapon Multiplier:** Bare Fists (`1.0×`) up to Divine Kusanagi (`3.5×`).
2. **Elemental Weakness Crit (`1.5×`):**
   - `pomodoro` / `mindful_gate` → **Focus**
   - `habit` / `vitality_log` → **Vitality**
   - `task` → **Discipline**
   - `brain_game` → **Mind**
   - Matching the active Daily Boss or Weekly Titan element triggers a **1.5× critical hit**.
3. **Citadel Buffs:** Upgrading **Dojo Forge** adds `+5%` crit bonus per level above 1. Upgrading **Watchtower Gates** reduces distraction breach damage by `+8%` per level above 1 (capped at `45%`).
4. **Outputs:**
   - **Coins** (`base × 0.35`, boosted by Forge/weapon passive)
   - **XP** (`base × 0.85`; level-up threshold = `newLevel × 500 XP`)
   - **Castle Stone** (`max(5, base × 0.25)`)
   - **Domain Mastery** (`max(10, base × 0.4)` across Finance / Health / Mind / Focus; level-up every `level × 200` domain XP)
   - **Stamina** recharge (`+15` for real actions; `0` for manual taps)

### 7.3 Bosses, Enrage Mechanic & Titan Phases
- **Daily Boss (`daily_villains`):** Rotates daily. **After 20:00 (8 PM) local time**, an undefeated boss becomes **Enraged** (2× attack power, 2× Coin/XP bounty) — creating an evening finish-strong nudge.
- **Weekly Clan Titan (`weekly_villains`):** 3 health phases:
  - **Phase 1 (> 66% HP):** *Obsidian Armor* — Habits & Tasks deal `1.5×`
  - **Phase 2 (33%–66% HP):** *Void Storm* — Pomodoro deals `2.0×`
  - **Phase 3 (≤ 33% HP):** *Enraged Colossus* — All attacks deal `2.5×`

### 7.4 Breach Counter-Damage (Fair Penalty Logic)
When a user forces through a blocked app in `blocked.tsx`:
- Raw hit is `30` (or `45` for doomscroll/quota violations), reduced by Watchtower defense (min `12`).
- **Sentry Gate absorbs 50%** of remaining damage; the rest hits Player HP.
- Active Daily Boss heals **`+30 HP`** (capped at `max_hp`).
- **Soul Shards** (from Jade/Shadow/Mythic chests) can repair Shield HP (`2 Shards → +50 Shield HP`).

### 7.5 Chests, Forge & Castle
- **Mystery Chests:** `bamboo` (small coins/XP/stone), `jade` (+1 Soul Shard, +50 HP), `shadow` (+3 Shards), `mythic` (+10 Shards). Awarded on boss kills and level-ups.
- **Dojo Forge:** 7 progressive weapons (`wpn_hands` → `wpn_kusanagi`) with passives like `coin_boost`, `discipline_crit`, `life_steal`, and `clan_raid_double`.
- **Ninja Castle:** 5 buildings up to Lv 10 (`Tenshu Keep`, `Dojo Forge`, `Zen Hot Springs`, `Sentry Gates`, `Treasure Pavilion`).

---

## 8. Verification, Accountability & Privacy Logic

NeuroNinja separates **self-claim** from **verified** progress:

| Verification Tier | How It Works | Reward / Trust |
| :--- | :--- | :--- |
| **`system`** | Proven directly by the app/OS (timer finished, breathwork cycles completed, alarm dismissed, brain game scored) | Instant canonical reward |
| **`self`** | Quick user check-in (e.g., Mood Meter, CBT reframe, manual log) | Standard gentle reward |
| **`peer` / Guardian Proof** | User submits real **photo proof** (`verification_proofs`) → assigned Buddy/Parent approves or rejects (`verification-engine.ts`) | Only `pending → verified` transitions emit reward (atomic `WHERE status = 'pending'`, deduped by `verification:<proofId>`) |
| **Real-Money Dare (`dareService`)** | Optional stake synced in paise (min ₹1) with cloud escrow & native Reels count HUD | Protects commitments with real-world stakes & expiry warnings |

**Privacy Boundaries:**
- Private text (task titles, journal vents, CBT reflections, health notes, raw SMS text) stays **local in SQLite** and is **never** sent in `realmEventEngine` metadata (only numeric/boolean/enum stats).
- Mind data includes a dedicated **Reset Mind Data** control inside `lifeos/health/insights.tsx`.

---

## 9. Important Subtle Logics New Devs Should Know

1. **Guilt-Free Streaks (`mind-engine.ts` & `habit-service.ts`):**
   - Habits honor configured **rest days**.
   - Mind **Gentle Rhythm** never penalizes *today not logged yet* and grants **1 automatic rest day** so a single tired day never breaks morale.
2. **Offline-First & `sync_outbox`:**
   - Every write lands in local SQLite (`0ms` perceived latency). Cloud-synced mutations enqueue into `sync_outbox` and drain via `syncEngine` when authenticated and online.
3. **Cross-Screen Backward Compatibility:**
   - New multi-check-in Mood Meter writes to `mind_checkins` **and** mirrors today's baseline to legacy `mental_health_logs`, keeping older dashboards/charts intact.
4. **Native Patch Safety:**
   - Any edit inside `node_modules/expo-app-blocker/` **must** be mirrored in `patches/expo-app-blocker/` because `postinstall` runs `scripts/apply-patches.js`.
5. **Android Build Floor:**
   - `android.minSdkVersion=26` is required by `androidx.health.connect:connect-client:1.1.0` (configured in `android/gradle.properties`).

---

## 10. Technical Flow Overview (Light — Day 1 Dev Map)

```mermaid
flowchart LR
  UI["src/app/\n(97 Expo Router screens)"] --> COMP["src/components/\n(CozyGlassKit, Mascots, Widgets)"]
  UI --> CTX["src/context/\n(Theme, Ninja, Alerts)"]
  UI --> SVC["src/services/\n(50 Domain Engines)"]
  SVC --> DB["expo-sqlite (v34)\n+ AsyncStorage"]
  SVC --> NATIVE["expo-app-blocker\nllama.rn · Health Connect · BLE"]
  SVC --> CLOUD["syncEngine & APIs\n(Auth, Online Arena, Family, Razorpay)"]
```

**Where to start on Day 1:**
1. Skim **`src/app/(tabs)/lifeos.tsx`** to see how all LifeOS modules plug together.
2. Read **`src/services/shinobi-realm/realm-event-engine.ts`** to see how to reward any new action safely.
3. Reuse **`src/components/ui/CozyGlassKit.tsx`**, **`CozyScreenBackdrop.tsx`**, and **`src/constants/mascots.ts`** for any new screen so it matches every light/dark/pastel theme automatically.
4. Always run `npx tsc --noEmit` and `npx expo lint` before pushing.
