# 09 — Complete Gamification, Shinobi Realm, Bosses, Chests & Raids Guide

> **Purpose:** One complete, verified map of **every gamification screen, engine, boss, raid, chest, weapon, castle building, clan feature, and reward loop** in `neuro_ninja` — showing exactly how real-life actions connect to local RPG progression and online Shinobi Realm systems.
>
> All names, formulas, tables, routes, and offline/online behaviors below are verified directly from the source code (`src/services/villains/`, `src/services/shinobi-realm/`, `src/services/gamification/`, `src/app/realm/`, `src/app/lifeos/`).

---

## 1. Master Connecting Flow (End-to-End)

```mermaid
flowchart TB
  subgraph Actions["Real-Life Actions (Every Module)"]
    H["Habits & Streaks"]
    T["Tasks & Goals"]
    P["Deep Work / Pomodoro"]
    A["Mission Alarms\n(auto-triggers linked habit)"]
    M["Amaidhi Mind\n(Check-In, Breath, NSDR, CBT)"]
    B["Body, Vitals, Sleep & Cycle"]
    G["Arena Brain Games & Chess"]
    F["Auto-Finance"]
    V["Peer / Guardian Proof\n(verification-engine.ts)"]
  end

  REE["realmEventEngine.emitAction()\nSQLite dedupe_key prevents double rewards"]
  SYNC["realmSyncService.flushPendingActions()\nSyncs realm_action_events when signed in"]
  UGE["unifiedGamificationEngine.dealActionDamage()\nWeapon × Element (1.5×) × Citadel Crit"]

  subgraph Local["Local SQLite RPG Loop (100% Offline)"]
    W["Wallet\nCoins · XP · Rank · Escrow"]
    DM["4-Domain Mastery\nFocus · Health · Mind · Finance"]
    DB["Daily Villain Boss\n(6 rotating · Enrages 8 PM)"]
    WT["Weekly Raid Titan\n(Akuma · 3 HP Phases)"]
    CH["Local Mystery Chests\nBamboo · Jade · Shadow · Mythic"]
    FG["Dojo Forge (7 Weapons)\n& Ninja Castle (5 Buildings)"]
    SH["Shield HP & Soul Shards"]
  end

  subgraph Online["Shinobi Realm Online (Cloud Sync Required)"]
    LAND["Personal Land\n2D Isometric Village"]
    TRAIN["Training Realm\n6 Attributes · 4 Styles · Skills"]
    ARM["Realm Armory\nGear · Server Chests · Crafting"]
    BAT["Tactical Battle\nPvE · Ranked PvP · Friend Duel"]
    RAID["Co-op Shadow Raids\nPersistent World Bosses"]
    CLAN["Clan Capital\nShared Stone & Missions"]
  end

  H & T & P & M & B & G & F & V --> REE
  A --> H
  REE --> UGE
  REE -.-> SYNC
  SYNC -.-> Online

  UGE --> W & DM & DB & WT & CH & FG
  CH -->|Soul Shards| SH
  GATE["App Blocker Breach\n(blocked.tsx)"] -->|applyDistractionBreach| UGE
  UGE -->|HP & Shield damage + Boss heals +30| SH
  UGE -->|Heals active daily boss| DB

  W & FG & SH -.-> LAND
  DM -.-> TRAIN
  CH -.-> ARM
  W & FG -.-> BAT
  WT -.-> RAID
  W -.-> CLAN
```

---

## 2. Complete Gamification Page & Route Map

### A. Shinobi Realm Suite (`src/app/realm/`)
| Route | Screen | What Users Do | Offline / Online |
| :--- | :--- | :--- | :--- |
| `/realm` (`index.tsx`) | **Shinobi Realm Hub** | Shows Level, Belt, Coins, Stone, Shards, Stamina; portals to all 7 Realm areas; flushes pending actions on load. | Hybrid (shows local stats offline; online profile if signed in) |
| `/realm/land` (`land.tsx`) | **Personal Land** | 2D Isometric village builder (`GameCanvas`), place/move/upgrade buildings, collect passive Coins/hr (15m min cooldown), live isometric Battle Mode overlay (`IsometricBattleOverlay`). | Hybrid (local `@neuroninja_realm_land_v1` fallback) |
| `/realm/training` (`training.tsx`) | **Training & Skills** | 6 Attributes, 4 Fighting Styles (`shadow`, `lightning`, `flame`, `wind`), unlock & equip active combat skills. | Hybrid (derives attributes from local `domain_mastery` offline) |
| `/realm/armory` (`armory.tsx`) | **Armory & Chests** | View/equip/salvage gear, open **server chests**, craft items (`Steel Kunai`, `Iron Mengu Mask`, `Shadow Weave Cloak`, `Jade Focus Seal`). | Online (requires Cloud Sync) |
| `/realm/battle` (`battle.tsx`) | **Tactical Battle** | Turn-based combat (`basic_attack`, `skill`, `defend`) for **PvE**, **Normalized Ranked PvP**, and **Friend Duels**, plus match replays. | Online |
| `/realm/raids` (`raids.tsx`) | **Co-op Shadow Raids** | Attack persistent multi-phase world bosses, view live damage leaderboard, claim server bounties. | Online |
| `/realm/clan` (`clan.tsx`) | **Clan Capital** | Contribute **25 Castle Stone** to shared Clan buildings, finalize upgrades, track Clan Missions. | Online |

### B. Core LifeOS Gamification Pages (`src/app/lifeos/` & `src/app/social/`)
| Route | Screen | Purpose |
| :--- | :--- | :--- |
| `/lifeos/villains` | **Boss Arena (Daily & Weekly)** | Active Daily Villain, Weekly Titan (*Akuma*), combat log, bestiary, Shield repair with Soul Shards. |
| `/lifeos/castle` | **Ninja Castle** | Upgrade the 5 local citadel buildings (`tenshu`, `forge`, `springs`, `gates`, `vault`) up to Lv 10. |
| `/lifeos/forge` | **Dojo Forge** | Unlock & equip the 7 local Dojo weapons (`wpn_hands` → `wpn_kusanagi`). |
| `/lifeos/wallet` | **Wallet & Dares** | Coins, Karma XP, Rank, daily 7-day login bonus, escrow, and Real-Money Dares (Razorpay). |
| `/lifeos/store` | **Dojo Store** | Spend Focus Coins on Streak Shields, themes, and power-ups. |
| `/lifeos/challenges` | **Challenges & Battle Arenas** | Join habit/arena/pomodoro challenges + social accountability competitions. |
| `/lifeos/friends` | **Friends & Clans** | Manage buddies, send/accept requests, launch async Friend Castle Duels, join Clans. |
| `/lifeos/verification` | **Verification Proofs** | Submit & approve/reject real photo proofs (`submit-proof.tsx`) with Buddy/Guardian. |
| `/social/*` | **Social Realm** | Habit Wars, Focus Duels, Activity Feed, Leagues, Study/Arena Rooms. |

### C. Key Reusable Gamification Components
- `src/components/gamification/ChestOpeningModal.tsx` — Reanimated shake/burst chest opening + `gameAudio.playChestUnlock()`.
- `src/components/gamification/LevelUpCelebrationModal.tsx` — Level-up & Belt celebration popup.
- `src/components/gamification/FriendCastleDuelModal.tsx` — 5-turn async siege replay vs friends.
- `src/components/gamification/BattleArenaView.tsx` — Shared arena combat UI.
- `src/components/gamification/GlassMedalsShowcase.tsx` & `GlassMedalModal.tsx` — Badge/medal display.
- `src/components/realm/VillageShopModal.tsx` — Isometric building shop catalog.
- `src/components/realm/IsometricVillageCanvas.tsx` & `IsometricBattleOverlay.tsx` — Village rendering & raid battle overlay.

---

## 3. Daily Villain Bosses (`src/services/villains/villain-engine.ts`)

Every day, `getActiveDailyVillain()` checks `daily_villains` for today's date (`YYYY-MM-DD`). If none exists, it randomly spawns one from **`DAILY_BOSS_ROSTER`**:

| Boss Name | Title | Element | Max HP | Coins Bounty | XP Bounty | Theme Color |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- |
| **Chronos the Time-Eater** | Archon of Infinite Reels | `focus` | 500 | 180 | 400 | `#EF4444` |
| **Slothmor the Bed-Lurker** | Spectre of Low Energy | `vitality` | 450 | 150 | 350 | `#8B5CF6` |
| **Vortex the Distraction Hydra** | Multi-Tabbed Chimera | `discipline` | 600 | 200 | 450 | `#EC4899` |
| **Siren of the Algorithmic Feed** | Enchantress of Dopamine Traps | `mind` | 520 | 170 | 380 | `#F59E0B` |
| **Gorgon of Procrastination** | Titan of the Unstarted Task | `discipline` | 580 | 190 | 420 | `#3B82F6` |
| **Shadow Beast of Impulse** | Stalker of Midnight Feeds | `focus` | 540 | 185 | 410 | `#9333EA` |

### The 8:00 PM Enrage Mechanic
If **local time ≥ `20:00` (8 PM)** and the daily boss is still `active`:
- `isEnraged = true`
- Boss theme turns **crimson (`#EF4444`)**
- `attackPower` **doubles (`×2`)**
- `coinsBounty` and `xpBounty` **both double (`×2`)** — high-risk, high-reward evening finish nudge!

### Daily Boss Defeat Reward
- Grants `daily.coinsBounty`, `daily.xpBounty`, and **`+80` Castle Stone**
- Awards a **`jade` Mystery Chest**
- If equipped weapon passive is `life_steal` (**Muramasa**): restores **`+25 HP`**

---

## 4. Weekly Raid Titan & Co-op Shadow Raids

### A. Local Weekly Raid Titan (`weekly_villains`)
- **Boss:** **Akuma the Flow Devourer** (*Colossus of Procrastination*)
- **Element:** `discipline` · **Max HP:** `2,500`
- **Bounties:** `1,000 Coins` · `2,500 XP` · `+250 Castle Stone` · **`mythic` Mystery Chest** · Trophy: *Slayer of Akuma Trophy*
- Every player strike logs a row into `clan_raid_contributions`.

| Phase | HP Remaining | Name | Damage Modifier |
| :--- | :--- | :--- | :--- |
| **Phase 1** | `> 66%` HP | *Obsidian Armor* | `habit` & `task` deal **`1.5×`** DMG |
| **Phase 2** | `33%–66%` HP | *Void Storm* | `pomodoro` deals **`2.0×`** DMG |
| **Phase 3** | `≤ 33%` HP | *Enraged Colossus* | **All attacks deal `2.5×` DMG** |

### B. Online Co-op Shadow Raids (`/realm/raids`)
- Server-backed persistent bosses shared across players (`GET /api/realm/raids`).
- Players spend stamina/strikes to deal damage, view live top-contributor leaderboards, and claim server bounties when defeated.

---

## 5. Damage, Multipliers & Domain Mastery Pipeline

All real-life actions flow through **`realmEventEngine.emitAction()`** → **`unifiedGamificationEngine.dealActionDamage()`**:

```mermaid
flowchart LR
  A["Action (baseAmount)"] --> B["Dedupe Check\n(realm_action_events.dedupe_key)"]
  B -->|"Already exists"| STOP["Skip (0 duplicate rewards)"]
  B -->|"New"| C["Equipped Weapon ×\nElement Crit (1.5×) ×\nCitadel Forge Buff (+5%/lvl)"]
  C --> D["finalDamage"]
  D --> E["Daily Boss HP ↓\nWeekly Titan HP ↓ (× Phase)"]
  C --> F["Coins (×0.35) · XP (×0.85)\nCastle Stone (max 5, ×0.25)\nDomain XP (max 10, ×0.4)\nStamina (+15)"]
```

### Elemental Mapping (`1.5×` Crit When Matching Boss Element)
| Action Source | Element | Domain Mastery |
| :--- | :--- | :--- |
| `pomodoro`, `mindful_gate` | `focus` | `focus` |
| `habit`, `vitality_log` | `vitality` | `health` |
| `task`, `finance` | `discipline` | `focus` / `finance` |
| `brain_game` | `mind` | `mind` |

### Player Level & Belt Thresholds (`unified-gamification-engine.ts`)
- Level-up XP required: **`newLevel × 500 XP`**
- Belts: `White` (Lv 1) → `Yellow` (Lv 2) → `Orange` (Lv 4) → `Green` (Lv 6) → `Blue` (Lv 8) → `Purple` (Lv 10) → `Brown` (Lv 12) → `Black` (Lv 15) → `Shadow Grandmaster` (Lv 20)
- **Domain Mastery** levels up every **`level × 200` XP** (`finance`, `health`, `mind`, `focus`).

---

## 6. Distraction Breach Penalty, Shield HP & Soul Shards

When a user bypasses a blocked app in `src/app/blocked.tsx` (`handleEnterApp()` → `villainEngine.takeCounterDamage()` → `applyDistractionBreach()`):

1. **Raw Counter-Damage:** `45` if `violationReason` mentions `doomscroll` or `quota`, else `30`.
2. **Watchtower Defense Reduction:** Reduced by `citadelBuffs.defenseReductionPct` (`+8%` per `gates` level above 1, capped at `45%`). Minimum hit = `12`.
3. **Sentry Gate Split:** Gate absorbs **`50%`**; remaining damage hits **Player HP**.
4. **Boss Healing:** Active Daily Boss heals **`+30 HP`** (capped at `max_hp`).
5. **Recovery Options:**
   - **Zen Hot Springs** (`springs`): restores `+20 HP`.
   - **Soul Shards:** `repairShieldWithShards(2, 50)` spends **2 Soul Shards → +50 Shield HP**.
   - **Jade Chest:** restores `+50 HP` on open.

---

## 7. Mystery Chests, Crafting & Armory

### A. Local Mystery Chests (`player_chests`)
| Tier | Coins | XP | Castle Stone | Soul Shards | Bonus | How Earned |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| **`bamboo`** | 20–44 | 50–99 | 15–34 | 0 | — | Level 2 milestone |
| **`jade`** | 80–149 | 200–349 | 80–139 | **1** | **+50 HP** | Daily Boss kill, Lv 3–4 |
| **`shadow`** | 300–499 | 600–999 | 250–399 | **3** | — | Lv 5–9 milestone |
| **`mythic`** | 1200–1999 | 2500–3999 | 800–1299 | **10** | — | Weekly Titan kill, Lv 10+ |

### B. Online Armory & Crafting (`/realm/armory`)
- **Materials** earned from server chests and salvaging unused gear.
- **Starter Craftable Items:**
  - `Steel Kunai` — `20 Mat · 100c`
  - `Iron Mengu Mask` — `25 Mat · 140c`
  - `Shadow Weave Cloak` — `35 Mat · 180c`
  - `Jade Focus Seal` — `50 Mat · 300c`

---

## 8. Dojo Forge (7 Weapons) & Ninja Castle (5 Buildings)

### A. Dojo Forge Weapons (`weapons_catalog`)
| Weapon | Tier | DMG Multiplier | Passive | Cost (Coins / Stone) | Min Lv |
| :--- | ---: | ---: | :--- | :--- | ---: |
| **Bare Fists** (`wpn_hands`) | 0 | `1.0×` | `none` | Free | 1 |
| **Bamboo Shinai** (`wpn_shinai`) | 1 | `1.2×` | `coin_boost` (+5% coins) | Free (starter) | 1 |
| **Steel Kunai** (`wpn_kunai`) | 2 | `1.4×` | `discipline_crit` (+0.2× vs Discipline) | 350 / 100 | 2 |
| **Shadow Kusarigama** (`wpn_kusarigama`) | 3 | `1.7×` | `morning_crit` | 600 / 250 | 4 |
| **Titanium Flowblade** (`wpn_flowblade`) | 4 | `2.1×` | `pomodoro_barrage` | 1000 / 500 | 6 |
| **Muramasa of Pure Focus** (`wpn_muramasa`) | 5 | `2.6×` | `life_steal` (+25 HP on boss slay) | 1600 / 800 | 8 |
| **Divine Kusanagi** (`wpn_kusanagi`) | 6 | `3.5×` | `clan_raid_double` | 3000 / 1500 | 10 |

### B. Local Ninja Castle (`castle_buildings`, max Lv 10, cost `×1.4`/lvl)
- `tenshu` (**Tenshu Grand Keep**) — Unlocks higher tiers & tracks `tenshu_level`.
- `forge` (**Dojo Forge**) — **`+5%` Crit Bonus** per level above 1.
- `springs` (**Zen Hot Springs**) — Restores **`+20 HP`**.
- `gates` (**Sentry Watchtower Gates**) — **`+8%` Breach Defense** per level above 1 (max `45%`) & restores gate durability.
- `vault` (**Treasure Pavilion**) — Houses unopened Mystery Chests.

---

## 9. Training Realm — 6 Attributes & 4 Fighting Styles (`/realm/training`)

Level curve: **`attributeXpRequired(level) = round(150 × level^1.35)`**

| Attribute | Real-Life Source |
| :--- | :--- |
| **Focus** | Pomodoro & Mindful Gates |
| **Discipline** | Habits, Tasks & Routines |
| **Vitality** | Hydration, Fasting & Body |
| **Intelligence** | Brain Games & Learning |
| **Wisdom** | Breathwork & Check-Ins |
| **Financial Mastery** | Budget & Savings Discipline |

| Fighting Style | Focus |
| :--- | :--- |
| **Shadow Style** | Evasion, counter & precision |
| **Lightning Style** | Speed, combo & initiative |
| **Flame Style** | Burst damage & boss pressure |
| **Wind Style** | Stamina efficiency & defense |

---

## 10. Personal Land — Isometric Village Catalog (`/realm/land`)

From `src/components/realm/village-catalog.ts` (4 categories: `resources`, `army`, `defense`, `decor`):
- **Resources (passive Coins/hr, collect every 15m+):** `Treasure Pavilion` (`15/hr`), `Zen Hot Springs` (`10/hr`), `Vitality Garden` (`12/hr`), `Spirit Shrine` (`18/hr`).
- **Army & Progression:** `Tenshu Keep` (heart of village, `1200 HP`), `Dojo Forge` (crit bonus), `Ninja Barracks` (squad cap), `Dojo Academy` (skill slots), `Knowledge Library` (intelligence boost).
- **Defense:** `Sentry Gates` and defensive structures rendered in `GameCanvas` + live raid testing via `IsometricBattleOverlay`.

---

## 11. Wallet, Social Duels, Verification & Real-Money Dares

- **Virtual Wallet (`walletService`):** Tracks `coins`, `karma_xp`, `escrow_coins`, `streak_shields`, and 7-day escalating daily login bonus (`25 × day` coins, `50 × day` XP, Day 7 adds `+1 Streak Shield`).
- **Friend Castle Duels (`friend-duel-engine.ts`):** Async, non-punitive 5-turn siege replay vs `ninja_friends` awarding 0–3 stars, `20 + stars × 15` coins, and `15 + stars × 15` XP.
- **Verification Proofs (`verification-engine.ts`):** Buddy/Parent approves photo proof → atomic `WHERE status = 'pending'` update → emits `verification:<proofId>` through `realmEventEngine` (100 Coins / 250 XP class reward, zero duplicates).
- **Real-Money Dares (`dare-service.ts`):** Optional real-money escrow in paise (min ₹1) synced with native `expo-app-blocker` Reels count HUD and expiry notifications.

---

## 12. Quick Reference — Offline vs Online

| Feature | Works Offline (SQLite / Local)? | Needs Cloud Sync Sign-In? |
| :--- | :---: | :---: |
| Daily Bosses & Weekly Titan (*Akuma*) | Yes | No |
| Mystery Chests (local), Forge & Castle | Yes | No |
| Breach Counter-Damage & Soul Shards | Yes | No |
| `realmEventEngine` Deduplication & XP/Coins | Yes | No |
| Personal Land Isometric Village | Yes (local fallback) | For online visits/sync |
| Training 6 Attributes | Yes (derived from local mastery) | For skill unlocks/style sync |
| Armory Crafting & Server Chests | No | Yes |
| Tactical Battle (PvE / Ranked PvP / Friend Duel) | No | Yes (local Friend Castle Duels work offline) |
| Co-op Shadow Raids & Clan Capital | No | Yes |
