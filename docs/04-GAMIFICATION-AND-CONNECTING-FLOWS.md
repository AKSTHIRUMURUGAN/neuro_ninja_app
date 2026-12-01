# 04 — Gamification & Connecting Flows

This document maps how every productivity, wellness, and self-control action in NeuroNinja connects to the unified RPG gamification loop: **XP, Dojo/Focus Coins, Castle Stone, Soul Shards, Stamina, Domain Mastery, Streaks, Real-Money Dares, Daily & Weekly Bosses/Villains, Mystery Chests, Friend Duels, Online Arena, Dojo Forge, and Ninja Castle**.

---

## 1. High-Level Connecting Architecture

```mermaid
flowchart LR
  subgraph Actions["User & System Actions"]
    H["Habits (habit-service.ts)"]
    T["Tasks (task-engine.ts)"]
    F["Deep Work / Pomodoro (deep-work-engine.ts)"]
    A["Mission Alarms (alarm-engine.ts + ring.tsx)"]
    G["Brain Games (arena-engine.ts)"]
    V["Vitality & Body (neurobody-engine.ts / neurohealth-engine.ts / womens-health-engine.ts)"]
    FIN["Finance Tracking (finance-ingestion-engine.ts / finance-service.ts)"]
    M["Mindful Gate / App Breach (blocked.tsx)"]
  end

  subgraph Core["Central RPG & Economy Engines"]
    VE["villainEngine\n(villain-engine.ts)"]
    UGE["unifiedGamificationEngine\n(unified-gamification-engine.ts)"]
    WS["walletService\n(wallet-service.ts)"]
    DS["dareService\n(dare-service.ts)"]
  end

  subgraph Progression["Progression, Loot & Social"]
    BOSS["Daily Boss & Weekly Titan\n(daily_villains / weekly_villains)"]
    CHEST["Mystery Chests\n(bamboo / jade / shadow / mythic)"]
    FORGE["Dojo Forge\n(weapons_catalog)"]
    CASTLE["Ninja Castle\n(castle_buildings)"]
    DUEL["Friend Castle Duels & Online Arena\n(friend-duel-engine.ts / online-arena-service.ts)"]
    CHAL["Challenges & Battle Arenas\n(challenge-engine.ts / battle-arena-service.ts)"]
  end

  H --> VE
  T --> VE
  F --> VE
  F --> WS
  A -->|linkedHabitId| H
  G --> WS
  G --> VE
  V --> WS
  V --> VE
  FIN --> UGE
  M -->|Breach| VE

  VE -->|dealDamage -> dealActionDamage| UGE
  VE -->|takeCounterDamage -> applyDistractionBreach| UGE

  UGE --> BOSS
  UGE --> WS
  UGE --> CHEST
  UGE -->|unlockWeapon / equipWeapon| FORGE
  UGE -->|upgradeCastleBuilding / restoreHealth| CASTLE
  DUEL --> WS
  CHAL --> WS
  M -.->|getTodayReelsCount| DS
```

---

## 2. Central Combat & Progression Loop (`UnifiedGamificationEngine` & `VillainEngine`)

### 2.1 Action-to-Damage Pipeline (`dealActionDamage`)
Defined in `src/services/gamification/unified-gamification-engine.ts` (`UnifiedGamificationEngine.dealActionDamage`) and delegated from `src/services/villains/villain-engine.ts` (`VillainEngine.dealDamage`):

1. **Inputs**: `source: ActionSource` (`'habit' | 'task' | 'pomodoro' | 'brain_game' | 'breach_penalty' | 'mindful_gate' | 'vitality_log'`), `baseAmount: number`, `actionName: string`.
2. **Weapon & Elemental Multipliers**:
   - Starts with `player.equippedWeapon.multiplier` (from `weapons_catalog`, default `wpn_shinai` = `1.2x`).
   - If `equippedWeapon.passiveEffectType === 'discipline_crit'` and `daily.element === 'discipline'`, adds `+0.2` to `weaponMultiplier`.
   - **Elemental Weakness (1.5x Crit)**:
     - `pomodoro` / `mindful_gate` → `'focus'`
     - `habit` / `vitality_log` → `'vitality'`
     - `task` → `'discipline'`
     - `brain_game` / others → `'mind'`
     - If `actionElement` matches active `daily.element` or `weekly.element`, `weaponMultiplier *= 1.5`.
   - **Citadel Buff**: Multiplies by `1 + citadelBuffs.critBonusPct / 100` (from `forge`/`training` buildings: `+5%` per level above 1).
   - `finalDamage = Math.round(baseAmount * weaponMultiplier)`.
3. **Currency & Resource Calculation**:
   - `coinsEarned = Math.round(baseAmount * 0.35 * (1 + citadelBuffs.coinBonusPct / 100))` (plus `+5%` if `passiveEffectType === 'coin_boost'`).
   - `xpEarned = Math.round(baseAmount * 0.85)`.
   - `castleStoneEarned = Math.max(5, Math.round(baseAmount * 0.25))`.
4. **Domain Mastery & Stamina Recharge**:
   - Maps `source` to `DomainKey`: `vitality_log` / `habit` → `'health'`, `brain_game` → `'mind'`, others → `'focus'`.
   - Calls `awardDomainMastery(domain, Math.max(10, Math.round(baseAmount * 0.4)), staminaReward)` where `staminaReward` is `0` for manual `'Strike'` actions and `15` for real productivity/wellness actions.
   - Domain mastery levels up every `level * 200` domain XP, advancing `rankTitle` across `DOMAIN_RANKS` (`finance`, `health`, `mind`, `focus`).
5. **Daily Boss Damage (`daily_villains`)**:
   - Subtracts `finalDamage` from `daily.currentHp`.
   - On defeat (`nextHp === 0`): adds `daily.coinsBounty`, `daily.xpBounty`, `+80` Castle Stone; triggers `restoreHealth(25, 'Muramasa Life Steal')` if `passiveEffectType === 'life_steal'`; awards a **`jade`** Mystery Chest via `awardChest('jade', ...)`.
   - Note: `VillainEngine.getActiveDailyVillain()` rotates a boss from `DAILY_BOSS_ROSTER` (6 bosses, 450–600 HP) per `day_date`. After **20:00 (8 PM)** local time, active daily bosses become **Enraged** (`attackPower * 2`, `coinsBounty * 2`, `xpBounty * 2`, `#EF4444` theme).
6. **Weekly Clan Titan Damage (`weekly_villains`)**:
   - Computes phase via `getWeeklyTitanPhase(currentHp, maxHp)` in `src/services/villains/villain-engine.ts`:
     - **Phase 1** (`> 66%` HP): `Obsidian Armor` — `habit` & `task` deal `1.5x` DMG.
     - **Phase 2** (`33%–66%` HP): `Void Storm` — `pomodoro` deals `2.0x` DMG.
     - **Phase 3** (`≤ 33%` HP): `Enraged Colossus` — all attacks deal `2.5x` DMG.
   - `titanDamage = Math.round(finalDamage * phaseMod.multiplier)`.
   - Inserts a row into `clan_raid_contributions` for `current_player`.
   - On defeat: adds `weekly.coinsBounty` (default `1000`), `weekly.xpBounty` (default `2500`), `+250` Castle Stone, and awards a **`mythic`** Mystery Chest.
7. **Wallet Credit, RPG Level-Up & Combat Log**:
   - Calls `walletService.creditCoins(coinsEarned, xpEarned, 'goal', ...)`.
   - Updates `player_rpg_state` (`current_xp`, `player_level`, `ninja_belt`, `castle_stone`). Level-up threshold is `newLevel * 500` XP.
   - On level-up (if no boss chest was already awarded), awards a milestone chest: `bamboo` (Lv 2), `jade` (Lv 3–4), `shadow` (Lv 5–9), or `mythic` (Lv 10+).
   - Inserts a combat log entry into `villain_combat_logs`.

### 2.2 Distraction Breach & Counter-Damage (`applyDistractionBreach`)
Triggered from `src/app/blocked.tsx` (`handleEnterApp` → `villainEngine.takeCounterDamage(30, appName)`):
1. `rawCounter` is `45` if `violationReason` contains `'doomscroll'` or `'quota'`, else `30`.
2. Reduced by `citadelBuffs.defenseReductionPct` (from `watchtower`/`gate` buildings, `+8%` per level above 1, capped at `45%`), minimum `12` damage (`baseCounter`).
3. **Sentry Gate Absorption**: `gateAbsorb = Math.min(player.sentryGateDurability, Math.round(baseCounter * 0.5))`. Remaining damage hits `player.currentHp`.
4. **Boss Healing**: Active daily villain heals `+30 HP` (`MIN(max_hp, current_hp + 30)`).
5. Updates `player_rpg_state`, `lifeos_state` (`player_shield_hp`), logs to `villain_combat_logs`, and plays `gameAudio.playGateImpact()` / `playGateCrumble()`.

---

## 3. Feature-by-Feature Code Traces

| Feature / Domain | Entry File & Function | Gamification Hooks |
|---|---|---|
| **Habits & Streaks** | `src/services/habits/habit-service.ts` (`cycleHabitStatus`, `completeHabitWithCount`) | Calls `addFocusCoins(habit.coin_reward ?? 5)` (`storage.ts`) and `villainEngine.dealDamage('habit', 50, habit.title)`. Streaks computed in `src/services/habits/streak-calculator.ts` (`computeHabitStreaksAndStats`) honoring rest days. |
| **Tasks** | `src/services/tasks/task-engine.ts` (`toggleTaskComplete`) | On completion, calls `villainEngine.dealDamage('task', 40, existing.title)`. Also supports real-money stakes via `dareService.stakeTask` in `src/app/lifeos/tasks/detail.tsx`. |
| **Deep Work / Pomodoro** | `src/services/focus/deep-work-engine.ts` (`completeDeepWorkSession`) | Optionally stakes coins on start (`walletService.spendCoins`). On completion: returns `staked * 2` coins + `staked * 3` XP, plus base `Math.max(10, Math.round(minutes * 0.4))` coins & `Math.max(50, minutes * 2)` XP via `walletService.creditCoins`, then calls `villainEngine.dealDamage('pomodoro', Math.max(80, Math.round((minutes / 25) * 80)), intent)` and plants a tree in Focus Grove. |
| **Mission Alarms** | `src/app/alarms/ring.tsx` (`handleDismissSuccess`) | Records occurrence via `recordAlarmOccurrence` (`alarm-engine.ts`). If `alarm.linkedHabitId` is set, auto-completes that habit via `toggleHabitToday(target.id)`. If `alarm.linkedRoutineId` is set, prompts to launch `/lifeos/routines/player`. |
| **Brain Games** | `src/services/games/arena-engine.ts` (`ArenaEngine.recordScore`) | Scales rewards by difficulty (`easy: 1.0`, `medium: 1.5`, `hard: 2.0`) and `stars`: `coins = stars * 10 * diffMultiplier`, `xp = stars * 25 * diffMultiplier` via `walletService.creditCoins`. If `stars > 0`, calls `villainEngine.dealDamage('brain_game', 60, gameName)`. |
| **Vitality / Body / Mental Health** | `src/services/body/neurobody-engine.ts`, `src/services/body/womens-health-engine.ts`, `src/services/health/neurohealth-engine.ts` | Hydration 100%: `dealDamage('habit', 50)` + `creditCoins(35, 70)`. Fasting protocol complete: `dealDamage('habit', 70)` + `creditCoins(50, 100)`. Protein goal: `dealDamage('habit', 50)` + `creditCoins(40, 80)`. Body vitals: `creditCoins(25, 50)`. Women's health check-in: `creditCoins(30, 60)` + `dealDamage('habit', 40)`. Mindful check-in: `creditCoins(25, 50)` + `dealDamage('habit', 35)`. Breathwork: `dealDamage('habit', 60)` + `creditCoins(50, 100)`. |
| **Finance Tracking** | `src/services/finance/finance-ingestion-engine.ts`, `src/services/finance/finance-service.ts` | Ingestion calls `unifiedGamificationEngine.dealActionDamage('task', 25, ...)`. Finance service calls `unifiedGamificationEngine.awardDomainMastery('finance', 20|30, 15|20, badgeHint)`. |
| **App Blocker Breach** | `src/app/blocked.tsx` (`handleEnterApp`) | Calls `villainEngine.takeCounterDamage(30, appName)` → `applyDistractionBreach`. Also updates native reel counts checked by `dareService`. |
| **Social Verification** | `src/services/verification/verification-engine.ts`, `verification-service.ts` | Approved proof awards coins via `walletService.creditCoins` and calls `villainEngine.dealDamage('habit', 75, ...)`. |

---

## 4. Wallet, Escrow, Soul Shards & Real-Money Dares

### 4.1 Virtual Wallet (`src/services/wallet/wallet-service.ts`)
- **State**: `wallet_balance` (`coins`, `karma_xp`, `escrow_coins`, `streak_shields`, `ninja_rank`) and `wallet_transactions` (each change enqueued to `sync_outbox` via `enqueueSyncItem`).
- **Ranks (`calculateRank`)**: `<500` White Belt, `<1000` Yellow Belt, `<2000` Green Belt, `<4000` Blue Belt, `<7500` Red Belt, `<12000` Black Belt, `>=12000` Shadow Master 🥷.
- **Daily Login Bonus (`getDailyBonusStatus` / `claimDailyBonus`)**: 7-day escalating streak (`25 * day` coins, `50 * day` XP; Day 7 grants `+1 streak_shields`).
- **Escrow**: `pledgeEscrow` moves coins from `coins` to `escrow_coins`; `releaseEscrow` returns `escrowAmount + bonusCoins`.

### 4.2 Soul Shards & Shield Repair
- Stored in `lifeos_state` under key `'player_soul_shards'` and read by both `UnifiedGamificationEngine.getPlayerRpgState()` and `VillainEngine.getPlayerRpgProfile()`.
- Earned from opening **Jade** (`+1`), **Shadow** (`+3`), and **Mythic** (`+10`) chests (`openChest` in `unified-gamification-engine.ts`).
- Spent in `VillainEngine.repairShieldWithShards(shardCost = 2, restoreAmount = 50)` to restore Player Shield HP.

### 4.3 Real-Money Dares (`src/services/wallet/dare-service.ts` & `src/components/RealMoneyDareSection.tsx`)
- **Storage**: `AsyncStorage` keys `@neuroninja_active_real_dare_v1`, `@neuroninja_dare_history_v1`, `@neuroninja_task_stakes_v1`, `@neuroninja_habit_stakes_v1`, `@neuroninja_dare_auto_renew_v1`.
- **Native Sync**: Calls `expo-app-blocker` (`setActiveDare`, `clearActiveDare`, `getActiveDare`, `getTodayReelsCount`) so the native HUD tracks reel limits in real time.
- **Cloud Escrow**: Syncs with `/api/wallet/dare/active` and `/api/wallet/dare/create` (stakes in paise, minimum `₹1`), with `razorpay-checkout.ts` for deposits.
- **Notifications**: Schedules/cancels expiry warnings via `scheduleDareExpiryWarning` / `cancelDareExpiryWarning` (`src/services/notifications/dare-notifications.ts`).

---

## 5. Mystery Chests, Dojo Forge & Ninja Castle

### 5.1 Mystery Chests (`ChestOpeningModal.tsx` & `unified-gamification-engine.ts`)
- Stored in `player_chests` (`chest_id`, `tier`, `status`: `'unopened' | 'opened'`, `source_action`, `loot_summary_json`).
- **Tiers & Loot (`openChest`)**:
  - `bamboo`: 20–44 Coins, 50–99 XP, 15–34 Castle Stone, 0 Soul Shards.
  - `jade`: 80–149 Coins, 200–349 XP, 80–139 Castle Stone, 1 Soul Shard, `+50 HP` (`restoreHealth`).
  - `shadow`: 300–499 Coins, 600–999 XP, 250–399 Castle Stone, 3 Soul Shards.
  - `mythic`: 1200–1999 Coins, 2500–3999 XP, 800–1299 Castle Stone, 10 Soul Shards.
- UI rendered by `src/components/gamification/ChestOpeningModal.tsx` (Reanimated shake/burst + `gameAudio.playChestUnlock()`).

### 5.2 Dojo Forge (`src/app/lifeos/forge/index.tsx` & `weapons_catalog`)
Seeded in `src/services/database/migrations.ts`:
| Weapon ID | Name | Tier | Multiplier | Passive | Cost (Coins / Stone) | Min Lv |
|---|---|---|---|---|---|---|
| `wpn_hands` | Bare Fists | 0 | `1.0x` | `none` | 0 / 0 | 1 |
| `wpn_shinai` | Bamboo Shinai | 1 | `1.2x` | `coin_boost` (+5% coins) | 0 / 0 | 1 |
| `wpn_kunai` | Steel Kunai | 2 | `1.4x` | `discipline_crit` (+0.2x vs Discipline) | 350 / 100 | 2 |
| `wpn_kusarigama` | Shadow Kusarigama | 3 | `1.7x` | `morning_crit` | 600 / 250 | 4 |
| `wpn_flowblade` | Titanium Flowblade | 4 | `2.1x` | `pomodoro_barrage` | 1000 / 500 | 6 |
| `wpn_muramasa` | Muramasa of Pure Focus | 5 | `2.6x` | `life_steal` (+25 HP on boss slay) | 1600 / 800 | 8 |
| `wpn_kusanagi` | Divine Kusanagi | 6 | `3.5x` | `clan_raid_double` | 3000 / 1500 | 10 |

### 5.3 Ninja Castle (`src/app/lifeos/castle/index.tsx` & `castle_buildings`)
5 upgradeable buildings (max Lv 10; upgrade costs scale `×1.4` per level):
- `tenshu` (**Tenshu Grand Keep**): Tracks `tenshu_level` in `player_rpg_state`.
- `forge` (**Dojo Forge**): Grants `+5%` crit bonus per level above 1 (`citadelBuffs.critBonusPct`).
- `springs` (**Zen Hot Springs**): Restores `+20 HP` via `restoreHealth(20, 'Zen Hot Springs Meditation')`.
- `gates` (**Sentry Watchtower Gates**): Grants `+8%` breach defense reduction per level above 1 (max `45%`) and restores `sentry_gate_durability` on upgrade.
- `vault` (**Treasure Pavilion**): Houses unopened Mystery Chests.

---

## 6. Challenges, Battle Arenas, Friend Duels & Online Arena

- **Challenges (`src/services/challenges/challenge-engine.ts`)**: Evaluates `user_challenges` against SQLite (`habit_checkins`, `brain_game_scores`, or elapsed days) for `habits_completed`, `arena_wins`, `pomodoro_mins`, and detox metrics, then credits `coin_reward` + `xp_reward` via `walletService.creditCoins`.
- **Battle Arenas (`src/services/challenges/battle-arena-service.ts`, `src/components/challenges/BattleArenaSection.tsx`)**: Social accountability competitions stored in `AsyncStorage` (`@neuroninja_battle_arenas_v2`) with tasks, habits, stakes, and participant leaderboards.
- **Friend Castle Duels (`src/services/gamification/friend-duel-engine.ts`, `src/components/gamification/FriendCastleDuelModal.tsx`)**: Asynchronous, non-punitive 5-turn simulated sieges against `ninja_friends` (`gates` → `tenshu`), generating `BattleReplayEvent[]`, awarding 0–3 stars, `20 + stars * 15` coins, and `15 + stars * 15` XP, persisted in `friend_castle_duels`.
- **Online Arena (`src/services/gamification/online-arena-service.ts`)**: Syncs RPG profile to `POST /api/rpg/sync`, fetches global/clan/friends leaderboards (`GET /api/rpg/leaderboard`), profiles (`GET /api/rpg/profile/:id`), clans (`GET/POST /api/rpg/clans`), online base raids (`POST /api/rpg/raid`, costs 20 Stamina), friend requests (`POST /api/friends`), and brain-game duel rooms (`POST /api/brain-games/rooms`), with local SQLite fallbacks when offline.
