# NeuroNinja --- Gamification Evolution Master Plan

**File:** `GAMIFICATION_UPDATE.md`\
**Client:** Expo SDK \~58.0.23, React Native 0.88.1, TypeScript, Expo
Router\
**Mobile data:** `expo-sqlite`, `neuroninja_lifeos.db`, `sync_outbox`,
AsyncStorage where appropriate\
**Backend:** Existing Vercel HTTPS REST API with MongoDB as the remote
persistence layer\
**Status:** Proposed implementation plan. Proposed additions below are
not claims that these features already exist.

------------------------------------------------------------------------

## 0. Purpose and implementation rules

This document defines how to evolve the current NeuroNinja gamification
system into a persistent multiplayer ninja world: personal digital land,
ninja training, skills, equipment, tactical battles, cooperative villain
raids and clan capital.

It is written for developers and AI coding agents working in the
existing repository.

### Non-negotiable rules

1.  **Extend, do not replace.** Preserve the existing `villainEngine`,
    `unifiedGamificationEngine`, `walletService`, `onlineArenaService`,
    `friend-duel-engine`, `challenge-engine`, Castle, Forge, Villains,
    Friends and Profile flows.
2.  **One economy.** Never create a second XP, coin wallet, level, chest
    inventory or stamina system.
3.  **Real life remains the main progression source.** Habits, tasks,
    focus, learning, health, finance discipline and digital-wellbeing
    actions drive the core progression. Do not reward endless gameplay
    more than real-life improvement.
4.  **Local-first personal experience; server-authoritative
    multiplayer.** SQLite caches personal state and supports offline
    use. MongoDB-backed APIs own shared land, PvP, raids, clan state and
    online rewards.
5.  **Never trust the client for competitive outcomes.** The server
    validates ownership, costs, damage, match result, raid contribution
    and reward settlement.
6.  **Idempotency everywhere.** Retry, duplicate tap, offline replay or
    app restart must never grant duplicate XP, coins, chest loot, battle
    damage or items.
7.  **Additive migrations.** Preserve existing player state, wallets,
    transactions, chests, weapons, castle buildings, domain mastery,
    badges, villains, duels and contributions.
8.  **Do not claim realtime when using polling.** Uploaded backend docs
    say the client uses HTTPS `fetch()` and no WebSocket transport.
    Begin with REST + polling; add realtime separately if justified.
9.  **Lightweight first.** Start with 2D/isometric rendering and sprite
    assets. Do not require Unity or a 3D engine for the first release.
10. **Inspect source before coding.** The uploaded docs describe the app
    architecture but do not reveal all live MongoDB models or
    route-handler internals. Verify actual repository source, backend
    routes, auth middleware, migrations and deployed endpoint status
    before implementation.

### Verified existing architecture from the uploaded docs

-   Expo SDK `~58.0.23`, React Native `0.88.1`, TypeScript, Expo Router.
-   `NinjaProvider`, `NinjaAlertProvider`.
-   SQLite database `neuroninja_lifeos.db`; migrations reportedly run
    through `PRAGMA user_version = 19`; `sync_outbox` handles offline
    mutations.
-   Existing remote base: `https://neuroninja.vercel.app/api/*`.
-   Existing RPG API contracts documented: `/api/rpg/sync`,
    `/api/rpg/leaderboard`, `/api/rpg/profile/:id`, `/api/rpg/raid`,
    `/api/rpg/clans`, friend requests and brain-game rooms.
-   Existing gamification modules and tables are listed below.

**Documentation boundary:** the uploaded docs do not fully specify the
live MongoDB collection names, Mongoose schemas, all Vercel route
internals, production status of every RPG endpoint or a realtime
transport. MongoDB collections and new `/api/realm/*` contracts in this
document are proposals. Reuse matching existing models/routes; do not
create duplicates without inspecting the backend.

------------------------------------------------------------------------

# 1. Product pillars and target experience

**Product statement: NeuroNinja --- Build Your Discipline. Become a
Legend.**

The user develops a ninja character and a digital world through
real-world actions. The Realm has six connected pillars:

1.  **Ninja Identity:** avatar, level, belt/rank, attributes, titles,
    badges and history.
2.  **Training Realm:** real-life actions become training mastery, skill
    unlocks and battle abilities.
3.  **Personal Land:** isometric village, buildings, decorations,
    defence layout and friend visits.
4.  **Armory & Loot:** weapons, armour, accessories, materials,
    crafting, chests and loadouts.
5.  **Battle & Shadow Realm:** existing villains, tactical PvE,
    asynchronous PvP, replays and cooperative raids.
6.  **Clan Realm:** clans, shared capital, construction, missions, raid
    participation and seasons.

### Design principles

-   Each level should unlock a meaningful choice, ability, building
    option or cosmetic.
-   Core sessions should be short and should encourage users to return
    to real-life activities.
-   Ranked combat should be fair and use normalized power bands.
-   Clan members should make persistent shared contributions.
-   Missed tasks or offline time must not cause catastrophic loss.
-   Friends/clans must never see private task titles, health
    measurements, finance records, screen usage, journal text or
    reminders.
-   Support reduced motion, readable contrast and low-end Android
    devices.

------------------------------------------------------------------------

# 2. Existing gamification baseline --- preserve it

This section records the uploaded documentation's current baseline.
Verify the implementation in source before changing it.

## 2.1 Existing engines

  ----------------------------------------------------------------------------------
  Existing module                    Documented              Evolution
                                     responsibility          
  ---------------------------------- ----------------------- -----------------------
  `villain-engine.ts`                Daily/weekly villain    Keep as real-life
                                     selection, damage and   action → villain
                                     counter-damage          adapter

  `unified-gamification-engine.ts`   Action damage, XP,      Keep as the single
                                     coins, Castle Stone,    progression/reward
                                     mastery, boss HP,       orchestrator
                                     chests, weapon/castle   
                                     effects                 

  `wallet-service.ts`                Coins, XP wallet,       Keep as canonical
                                     transaction ledger,     wallet ledger
                                     daily bonus and escrow  

  `online-arena-service.ts`          RPG profile sync,       Extend compatibly
                                     leaderboard, profiles,  
                                     clans, base raid and    
                                     friend calls            

  `friend-duel-engine.ts`            Asynchronous five-turn  Preserve; version
                                     friend castle siege and combat rules
                                     replay events           

  `challenge-engine.ts`              Habit, arena, Pomodoro  Reuse for real-life
                                     and detox challenge     missions
                                     evaluation              

  `battle-arena-service.ts`          Accountability arenas   Keep distinct from
                                     and participant         tactical PvP
                                     leaderboard             
  ----------------------------------------------------------------------------------

## 2.2 Existing real-life integrations

  ------------------------------------------------------------------------------------------------
  Source                  Existing documented hook                         New Realm connection
  ----------------------- ------------------------------------------------ -----------------------
  Habits                  `villainEngine.dealDamage('habit', 50, title)`   Discipline/vitality
                          plus habit reward                                training

  Tasks                   `villainEngine.dealDamage('task', 40, title)`    Discipline training

  Pomodoro                Duration-scaled damage, coins/XP, Focus Grove    Focus training
                          tree                                             

  Brain games             `ArenaEngine.recordScore`, difficulty/stars      Intelligence training
                          rewards, villain damage                          

  Body / health           Hydration, fasting, protein, breathwork and      Vitality/wisdom
                          wellness hooks                                   training

  Finance                 `dealActionDamage('task', 25, ...)`, finance     Financial mastery;
                          mastery                                          never expose amounts

  App blocker breach      `villainEngine.takeCounterDamage(...)`           Existing light
                                                                           distraction feedback

  Social verification     Approved proof awards coins and villain damage   Verification bonus
  ------------------------------------------------------------------------------------------------

**Required audit:** some documented feature paths call
`walletService.creditCoins(...)` as well as
`villainEngine.dealDamage(...)`, while `dealActionDamage` also credits
rewards. Inspect each real call path for duplicate crediting before
creating a central event dispatcher. The new architecture must give one
component ownership of each reward.

## 2.3 Existing documented economy and mechanics

  -----------------------------------------------------------------------
  Existing item                       Documented behaviour
  ----------------------------------- -----------------------------------
  XP                                  Player level; documented threshold
                                      `newLevel * 500`

  Coins                               Forge, store and general reward
                                      economy

  Castle Stone                        Castle upgrades

  Soul Shards                         Higher chest tiers; shield repair

  Stamina                             Online base raid cost documented as
                                      20; may recharge from eligible
                                      actions

  Domain mastery                      `finance`, `health`, `mind`,
                                      `focus`; documented threshold
                                      `level * 200` domain XP

  Ninja rank                          White, Yellow, Green, Blue, Red,
                                      Black, Shadow Master

  Daily villain                       Six-boss roster, 450--600 HP;
                                      Enraged after 20:00 local time

  Weekly Titan                        Three phases: Obsidian Armor, Void
                                      Storm, Enraged Colossus

  Castle                              Five upgradeable buildings, maximum
                                      level 10

  Weapons                             Seven seeded weapons, `wpn_hands`
                                      through `wpn_kusanagi`

  Friend duel                         Five-turn asynchronous siege, 0--3
                                      stars and replay events
  -----------------------------------------------------------------------

### Existing chest ranges (do not silently rebalance)

  Tier              Coins             XP   Castle Stone   Soul Shards
  -------- -------------- -------------- -------------- -------------
  Bamboo           20--44         50--99         15--34             0
  Jade            80--149       200--349        80--139             1
  Shadow         300--499       600--999       250--399             3
  Mythic     1,200--1,999   2,500--3,999     800--1,299            10

### Existing castle buildings

-   `tenshu` --- Tenshu Grand Keep.
-   `forge` --- Dojo Forge; documented crit bonus per level above 1.
-   `springs` --- Zen Hot Springs; documented HP restoration.
-   `gates` --- Sentry Watchtower Gates; documented breach defence
    reduction and durability.
-   `vault` --- Treasure Pavilion; unopened chests.

### Existing weapons

Bare Fists, Bamboo Shinai, Steel Kunai, Shadow Kusarigama, Titanium
Flowblade, Muramasa of Pure Focus, Divine Kusanagi. Keep existing IDs
and passive identifiers unless an explicit migration maps old items.

------------------------------------------------------------------------

# 3. Target app navigation

Add a dedicated Realm route group, subject to inspection of the current
Expo Router structure:

``` text
src/app/realm/
  _layout.tsx
  index.tsx
  land/index.tsx
  land/edit.tsx
  land/visit/[playerId].tsx
  training/index.tsx
  training/attributes.tsx
  training/skill-tree.tsx
  training/loadout.tsx
  armory/index.tsx
  armory/inventory.tsx
  armory/item/[itemId].tsx
  armory/chests.tsx
  battle/index.tsx
  battle/pve/[bossId].tsx
  battle/ranked.tsx
  battle/match/[matchId].tsx
  battle/replay/[matchId].tsx
  raids/index.tsx
  raids/[raidId].tsx
  clan/index.tsx
  clan/capital.tsx
  clan/members.tsx
  clan/missions.tsx
```

Do not delete `/lifeos/villains`, `/lifeos/castle`, `/lifeos/forge`,
`/lifeos/friends`, `/lifeos/profile` or `/lifeos/arena`. Keep them as
compatibility routes or deep-link them to the new Realm experience. Keep
the six existing main tabs initially; make Realm accessible from Dojo
and the ninja HUD.

Realm home: - Isometric personal land. - Ninja avatar, rank and level. -
Existing wallet resources. - Stamina and recovery state. - Active
training mission. - Daily villain / weekly raid status. - Unopened chest
indicator. - Friend/clan activity summary. - Quick return to real-life
tasks and focus sessions.

------------------------------------------------------------------------

# 4. Unified game event and reward pipeline

This is the most important integration. New systems must not award XP,
coins, mastery or chests independently.

## 4.1 Canonical event

Proposed TypeScript contract:

``` ts
type GameActionSource =
  | 'habit' | 'task' | 'pomodoro' | 'brain_game'
  | 'vitality_log' | 'mindful_gate' | 'finance'
  | 'verification' | 'daily_training' | 'weekly_training'
  | 'pve_battle' | 'pvp_match' | 'raid_contribution'
  | 'clan_mission';

interface GameActionEvent {
  eventId: string;             // UUID created once; reused on retry
  userId: string;
  source: GameActionSource;
  sourceEntityId?: string;
  actionKey: string;            // allowlisted semantic key
  occurredAt: string;           // ISO UTC
  timezone: string;
  domain?: 'finance' | 'health' | 'mind' | 'focus' | 'discipline' | 'combat';
  baseValue?: number;           // bounded, validated value
  verification: 'system' | 'self' | 'peer' | 'server';
  metadata?: Record<string, string | number | boolean>;
  schemaVersion: 1;
}
```

Never include private task text, habit names, health values, bank data,
merchant names, app names or raw screen usage in Realm event payloads.
The server allowlists sources and action keys and determines
eligibility, caps and reward amounts. Never trust client-supplied
`coinsEarned`, `xpEarned`, `damage`, `rarity` or `isWinner`.

## 4.2 Processing sequence

1.  Existing feature service completes and persists the real-world
    action.
2.  It emits one event with stable `eventId`.
3.  `unifiedGamificationEngine` checks local deduplication and
    calculates provisional offline progress from versioned reward
    configuration.
4.  Local SQLite transaction writes progression and pending sync
    command.
5.  UI shows provisional reward.
6.  `realm-sync-service` submits event to authenticated backend.
7.  MongoDB checks unique `(userId, eventId)` and server eligibility.
8.  Backend writes event receipt, reward ledger and relevant state
    exactly once.
9.  Client reconciles with canonical response.
10. Rejected/adjusted events create correction ledger entries; never
    silently rewrite history.

## 4.3 Idempotency and transaction safety

-   Unique `(userId, eventId)` for progression events.
-   Stable `idempotencyKey` for chest open, purchase, upgrade, battle
    action, raid attack and clan contribution.
-   Server checks ownership, preconditions and balance.
-   Apply state changes and ledger entry atomically using MongoDB
    transaction or equivalent conditional writes.
-   Duplicate requests return the original stored result.
-   Local SQLite writes use transactions and unique event references.
-   Competitive outcomes are server commands, not client-supplied
    deltas.

## 4.4 Reward configuration and anti-farming

Create a versioned `realm_reward_config_v1` for action XP, coins,
mastery, stamina, daily caps, diminishing returns, boss damage, chest
eligibility and milestones. Preserve existing values until a balance
audit is completed.

Anti-farming: - One reward per source completion ID. - Daily
eligible-event limits and diminishing returns. - Minimum valid Pomodoro
duration and state transitions. - Brain-game score plausibility
checks. - Verification bonus only once per proof. - No duplicate
feature + unified-engine credit. - No rewards for app opens, menu taps,
repeated chest animations or passive play time. - Bounded
wellness/finance rewards. - Reject future timestamps and replayed event
IDs.

------------------------------------------------------------------------

# 5. Phase 0 --- audit and stabilize current gamification

**Goal:** know exactly what is working before extending it.

Tasks: - Inspect `villain-engine.ts`, `unified-gamification-engine.ts`,
`wallet-service.ts`, `online-arena-service.ts`, `friend-duel-engine.ts`
and all callers. - Trace every `creditCoins`, `dealDamage`,
`dealActionDamage`, `awardDomainMastery`, `awardChest` and
`restoreHealth`. - Identify duplicate reward paths and choose one reward
owner per event. - Inspect actual backend route handlers and MongoDB
models for `/api/rpg/*`. - Verify auth middleware, user ID mapping and
request/response shapes. - Verify which online features are live versus
local fallback/demo data. - Inspect SQLite migration runner. Uploaded
docs report a discrepancy: `CURRENT_DB_VERSION = 10` while migration
blocks reportedly run through `PRAGMA user_version = 19`. Resolve from
source before new migrations. - Add baseline tests, economy snapshot and
feature flags.

**Exit gate:** verified architecture map, reward ownership understood,
migration plan approved, existing gamification regression tests passing.

------------------------------------------------------------------------

# 6. Phase 1 --- ninja identity, attributes and training

**Goal:** make the ninja a character that visibly develops through
real-world progress.

## 6.1 Six attributes

  -----------------------------------------------------------------------
  Attribute         Existing mapping  Real-life source  Gameplay
                                                        expression
  ----------------- ----------------- ----------------- -----------------
  Focus             Existing `focus`  Pomodoro, study,  Precision and
                    mastery           mindful gate      energy efficiency

  Discipline        Tasks/habits;     Habits, routines, Combo stability
                    possibly new      completed tasks   and consistency
                    mastery domain                      

  Vitality          Existing `health` Exercise,         Defence and
                    mastery           hydration, body   recovery
                                      goals             

  Intelligence      Existing `mind`   Brain games and   Tactical options
                    mastery           learning          

  Wisdom            New presentation  Reflection and    Support and
                    attribute         mindfulness       resistance

  Financial Mastery Existing          Budget review and Titles / utility
                    `finance` mastery savings goals     cosmetics; no
                                                        combat advantage
                                                        based on wealth
  -----------------------------------------------------------------------

The current documented `domain_mastery` table has four domains
(`finance`, `health`, `mind`, `focus`). Decide whether to extend it or
derive the six-attribute RPG presentation layer. Do not silently replace
the existing four domains.

## 6.2 Progression logic

-   Map each real-life event to exactly one primary attribute.
-   Optional secondary attribution must be small, justified and capped.
-   Use daily caps and diminishing returns.
-   Do not award mastery for opening a screen.
-   Show attribute level, progress and next unlock.
-   Keep private health/finance source details out of public profiles.

Proposed curve for new attributes only (not an existing formula):

``` ts
function attributeXpRequired(level: number) {
  return Math.round(150 * Math.pow(level, 1.35));
}
```

Simulate progression before release. Preserve existing player XP and
domain mastery formulas until a migration/balance review is approved.

## 6.3 Fighting styles and skill tree

-   **Shadow:** evasion, counter, stealth, precision.
-   **Lightning:** speed, combo and initiative.
-   **Flame:** burst damage and boss pressure.
-   **Wind:** stamina efficiency, defence and team support.

Example skills: Shadow Dash, Lightning Strike, Flame Burst, Wind Shield,
Dragon Focus.

Each skill definition includes stable ID, version, style, tier, unlock
requirements, resource cost, cooldown, PvE modifier, normalized PvP
modifier, animation/sound asset IDs and balance version.

Limit equipped active/passive skills. Skills are tactical choices, not
unlimited stacking multipliers.

## 6.4 Training missions

Training missions wrap existing records; they do not create duplicate
tasks or habits.

-   Valid Pomodoro → Focus Training.
-   Existing habit completion → Discipline or Vitality based on
    category.
-   Brain-game result → Intelligence Training.
-   Body activity → Vitality Training.
-   Routine completion → Discipline Training.
-   Weekly goal → Mastery Trial.

**Phase 1 acceptance:** existing rewards still work; one action yields
at most one event; attributes and skills persist; offline sync
reconciles; no private LifeOS details leak.

------------------------------------------------------------------------

# 7. Phase 2 --- personal isometric land

**Goal:** every player owns a persistent digital village.

## 7.1 Visual scope

-   2D/isometric tile grid.
-   Pan and bounded zoom.
-   Building placement, move, rotate and cancel.
-   Footprint/collision validation.
-   Building selection and contextual panel.
-   Upgrade animation.
-   Owner edit mode.
-   Friend read-only visit mode.
-   Local save and versioned server sync.
-   Lazy-loaded assets and low-memory fallback.

## 7.2 Buildings

Preserve the existing five: - `tenshu` --- Tenshu Grand Keep. - `forge`
--- Dojo Forge. - `springs` --- Zen Hot Springs. - `gates` --- Sentry
Watchtower Gates. - `vault` --- Treasure Pavilion.

Add later: - Dojo Academy --- training/skill slots. - Knowledge Library
--- intelligence/lore. - Vitality Garden --- health-themed progression
and cosmetics. - Ninja Barracks --- guard/defence visuals. - Spirit
Shrine --- rare-item utility.

Building bonuses should mainly unlock functionality, convenience and
cosmetics. Keep passive combat bonuses small and capped.

## 7.3 Placement and upgrade rules

Proposed placement model:

``` ts
interface LandBuildingPlacement {
  buildingInstanceId: string;
  definitionId: string;
  level: number;
  gridX: number;
  gridY: number;
  rotation: 0 | 90 | 180 | 270;
  state: 'ready' | 'upgrading';
  upgradeCompletesAt?: string;
}
```

-   Client previews placement; server validates owner, footprint,
    terrain, unlock, cost and collision.
-   Use integer grid coordinates; renderer converts to screen
    coordinates.
-   Layout has a monotonically increasing version.
-   Upgrade request includes idempotency key and `expectedVersion`.
-   Server checks keep level, building level cap, ownership and balance.
-   Server atomically debits resources and records ledger entry.
-   Upgrade completion uses server timestamp; client countdown is
    display only.
-   Offline requests remain pending and are not shown as completed until
    server confirms.

Keep the documented current castle cost multiplier (`×1.4` per level)
unchanged until economy simulation approves a new curve.

**Phase 2 acceptance:** place/move/rotate/upgrade; reject invalid layout
server-side; friends view only; layout survives reinstall/device sync;
old five buildings retain levels.

------------------------------------------------------------------------

# 8. Phase 3 --- inventory, equipment, chests and crafting

**Goal:** make loot useful through builds and collection.

## 8.1 Categories and item data

Slots/categories: - Main weapon, secondary weapon (later). - Helmet,
body armour, gloves, boots, amulet. - Active/passive skills. - Crafting
materials. - Cosmetics, skins and emotes.

Item definition: - `itemId`, `itemType`, `rarity`, `displayNameKey`,
`assetId`. - `baseStats`, `passiveEffectId`. - `unlockRequirements`,
`maxUpgradeLevel`, `salvageYield`, `balanceVersion`.

Owned instance: - `instanceId`, `ownerId`, `itemId`, `level`,
`isEquipped`, `acquiredAt`, `source`, `locked`, `version`.

Keep existing weapon IDs and map `equippedWeapon` into the new loadout
compatibly.

## 8.2 Rarity and builds

Rarity: Common, Uncommon, Rare, Epic, Legendary, Mythic.

Build identities: - Precision / critical. - Defence / counter. - Stamina
efficiency. - Boss damage. - Team support. - Skill cooldown.

Higher rarity must not automatically dominate every lower-rarity item.

## 8.3 Chest open flow

1.  Client submits owned chest ID + idempotency key.
2.  Server validates ownership and unopened state.
3.  Server uses secure server-side randomness and active loot config.
4.  Server atomically marks chest opened, grants items/resources and
    writes ledger.
5.  Server returns exact loot.
6.  Client plays reveal animation using returned loot.
7.  Duplicate request returns the same result; no reroll.

Never roll loot on the client. Preserve existing four chest reward
ranges initially; add item drops only after loot expected-value
simulation.

## 8.4 Craft, upgrade and salvage

-   Salvage duplicates into materials.
-   Craft only after recipe, materials, level and building requirements
    pass.
-   Upgrade consumes resources atomically.
-   Show exact salvage yield before confirmation.
-   Equipped/locked items cannot be accidentally salvaged.
-   Every mutation uses idempotency key and ledger.

**Phase 3 acceptance:** old weapons/chests remain; chest loot
server-owned; no duplicate rewards; no negative balance; equipment
persists across devices.

------------------------------------------------------------------------

# 9. Phase 4 --- tactical combat, PvE, friend duels and ranked PvP

**Goal:** evolve reward simulation into tactical battles.

## 9.1 Shared deterministic combat rules

Use one versioned rules module for daily/weekly villains, friend castle
duels, ranked PvP and raids.

Battle state contains: - `matchId`, ruleset version. - Attacker/defender
snapshots. - Normalized combat stats. - Equipment and skills. -
Server-controlled random seed. - Turn number and accepted action. -
Event log, winner and rewards.

Client renders animations and may predict UI; server owns competitive
outcomes.

## 9.2 Start asynchronous, not realtime

First format: 1. Server creates match from validated snapshots. 2.
Player submits one legal action per turn. 3. Server checks action
points, skill cooldown, stamina and turn order. 4. Server calculates
damage and appends replay event. 5. Defender uses saved defensive
strategy/AI or submits a response. 6. Match ends by HP, turn limit or
surrender. 7. Server settles trophies/rewards once.

This fits the current REST backend better than realtime action combat.
True realtime can be evaluated later.

## 9.3 Example calculation (proposed, tune before release)

``` ts
function calculateDamage(
  attack: number,
  defense: number,
  skillMultiplier: number,
  variance: number
) {
  const mitigated = attack * (100 / (100 + Math.max(0, defense)));
  return Math.max(1, Math.round(mitigated * skillMultiplier * variance));
}
```

This is a proposed sample formula, not the current NeuroNinja formula.
Add stat caps and test simulations. Keep existing real-life
`dealActionDamage` separate from tactical PvP damage.

## 9.4 Preserve and evolve current systems

-   Keep daily boss roster and 20:00 local Enraged rule.
-   Keep weekly Titan's three documented phases.
-   Add boss telegraphs, skill counters, replay and boss-specific
    mechanics.
-   Preserve current asynchronous five-turn `friend-duel-engine` and
    `friend_castle_duels`; version its battle format.
-   Use saved land defence layout for future siege mode.
-   Friendly duels have no permanent punitive loss.
-   Ranked mode uses hidden MMR, season trophies, normalized stat bands,
    attack limits and protection windows.
-   Do not trust client-supplied damage, stars, winner or reward.

Proposed replay event union:

``` ts
type BattleReplayEvent =
  | { type: 'MATCH_STARTED'; turn: number }
  | { type: 'ATTACK'; actorId: string; targetId: string; skillId?: string; damage: number }
  | { type: 'DEFEND'; actorId: string; preventedDamage: number }
  | { type: 'HEAL'; actorId: string; amount: number }
  | { type: 'STATUS_APPLIED'; targetId: string; statusId: string; duration: number }
  | { type: 'BUILDING_DAMAGED'; buildingInstanceId: string; damage: number }
  | { type: 'TURN_ENDED'; turn: number }
  | { type: 'MATCH_ENDED'; winnerId?: string; reason: string };
```

**Phase 4 acceptance:** existing villain combat works; old duels remain
readable; replay reproduces results; client cannot forge victory; ranked
combat is normalized and fair.

------------------------------------------------------------------------

# 10. Phase 5 --- cooperative Shadow Realm raids

**Goal:** several players fight one persistent boss whose HP is shared.

## 10.1 Raid lifecycle

States: `scheduled`, `active`, `boss_defeated`, `expired`, `settled`,
`cancelled`.

1.  Server publishes raid, schedule, boss HP, phases and reward config.
2.  Client fetches active/upcoming raids.
3.  Player joins if eligible.
4.  Player submits attack with idempotency key.
5.  Server validates membership, raid status, stamina, cooldown and
    attempt limit.
6.  Server calculates damage.
7.  MongoDB atomically updates shared boss HP and writes contribution.
8.  Other clients refresh through polling initially.
9.  Boss phase changes at server-defined thresholds.
10. Defeat locks new attacks and starts settlement.
11. Server grants personal and clan rewards exactly once.

## 10.2 Boss mechanics

Reuse the existing Titan three-phase foundation: - Phase 1 --- Obsidian
Armor. - Phase 2 --- Void Storm. - Phase 3 --- Enraged Colossus.

Future bosses: Void Oni (armour break), Flame Dragon (element windows),
Shadow King (counterattack), Crystal Titan (shield regeneration),
Ancient Serpent (multiple target segments).

## 10.3 Rewards and fairness

Track valid attacks, total server damage, participation tier,
completion, clan contribution and reward eligibility.

-   Modest participation reward for minimum valid contribution.
-   Capped contribution milestones.
-   Shared boss-defeat reward.
-   Clan completion reward.
-   Seasonal cosmetics/titles.
-   No unlimited rewards from repeated low-cost attacks.
-   Do not make one high-level player the only person able to finish a
    raid.
-   Players with limited time can still earn a modest participation
    reward.

## 10.4 Concurrency safety

Attack endpoint must: - Verify raid active state and version. -
Deduplicate `(raidId, userId, idempotencyKey)`. - Calculate damage
server-side. - Atomically decrement HP without going below zero. -
Insert contribution and combat event. - Trigger phase transition and
settlement once.

**Phase 5 acceptance:** multiple users share one persistent boss HP;
concurrent attacks are safe; retries do not double-count; phase and
reward settlement happen once.

------------------------------------------------------------------------

# 11. Phase 6 --- Clan Realm and shared capital

**Goal:** friends build a shared territory, not just appear on a
leaderboard.

## 11.1 Roles

-   Leader.
-   Co-leader.
-   Elder/moderator.
-   Member.

Every invite, removal, event, building upgrade and setting mutation must
check membership and role on the server.

## 11.2 Shared buildings

-   Clan Dojo --- clan training.
-   Raid Gate --- raid access.
-   Clan Treasury --- construction contributions ledger.
-   Defence Tower --- clan defence.
-   Spirit Shrine --- milestones and cosmetics.
-   Training Arena --- friendly competitions.

Each building has stable definition ID, level, requirements,
contribution ledger, upgrade state, permissions and version.

## 11.3 Contributions and missions

Contributions are voluntary, recorded individually, balance-checked and
immutable after project completion except audited correction. Leaders
cannot withdraw member contributions.

Example missions: - Collective focus sessions. - Combined verified habit
completions. - Brain-game event participation. - Raid completion. -
Weekly consistency score.

Only share privacy-safe aggregate counts. Do not reveal which member
completed a private habit unless they explicitly opt in.

## 11.4 Clan wars later

Only after clan capital and ranked PvP are stable: - Match clans by
active membership and MMR. - Fixed war window and attack limits. -
Server replay and result settlement. - Seasonal cosmetics/titles. -
Prevent clan hopping for duplicate rewards. - Define inactivity, ties
and cancellations.

**Phase 6 acceptance:** shared capital is server-authoritative;
permissions work; contributions are auditable; leaving a clan does not
erase personal assets; private LifeOS data is never exposed.

------------------------------------------------------------------------

# 12. Phase 7 --- seasons and world expansion

Add only after core land, combat and raids are stable: - Ranked
seasons. - Seasonal cosmetics. - Limited-time bosses. - Multiple land
biomes. - Clan wars. - Collections, titles and achievements. -
Tournaments and social events. - Economy balancing tools and admin
controls.

Season reset must never erase permanent player progression, inventory,
land or earned history.

------------------------------------------------------------------------

# 13. MongoDB backend and REST API plan

This is a proposed extension to the documented Vercel REST backend. The
docs list existing RPG APIs but do not show all live MongoDB model
definitions. Inspect and reuse matching models first.

## 13.1 Proposed collection domains

  -------------------------------------------------------------------------------------------
  Proposed collection/model    Purpose                 Important index
  ---------------------------- ----------------------- --------------------------------------
  `playerRpgProfiles`          Online RPG profile      Unique `userId`
                               extension               

  `gameActionEvents`           Idempotent progression  Unique `{ userId, eventId }`
                               receipts                

  `gameRewardLedger`           Immutable               Unique `transactionId`;
                               rewards/corrections     `{ userId, createdAt }`

  `realmLands`                 Personal land and       Unique `ownerId`
                               layout version          

  `realmBuildingInstances`     Building placements and `{ ownerId, landId }`
                               levels                  

  `realmInventories`           Item                    Unique `ownerId`
                               instances/materials     

  `realmLoadouts`              Equipped items and      Unique `{ ownerId, loadoutId }`
                               skills                  

  `realmBattleMatches`         PvE/PvP state           Unique `matchId`

  `realmBattleEvents`          Replay event stream     Unique `{ matchId, sequence }`

  `realmRaids`                 Shared boss state       Unique `raidId`;
                                                       `{ status, startsAt }`

  `realmRaidContributions`     Contribution ledger     Unique
                                                       `{ raidId, userId, idempotencyKey }`

  `clanCapitals`               Shared capital state    Unique `clanId`

  `clanCapitalContributions`   Member contributions    Unique `contributionId`

  `realmSeasons`               Ranked season config    Unique `seasonId`

  `realmMatchmakingRatings`    Hidden MMR              Unique `{ userId, seasonId }`

  `realmIdempotencyKeys`       Mutation response       Unique `{ userId, key }`
                               deduplication           
  -------------------------------------------------------------------------------------------

Use the existing account/user model. Do not duplicate credentials or
auth tokens. Do not duplicate the wallet if an existing canonical wallet
model exists.

## 13.2 Example profile contract

``` ts
interface RealmPlayerProfile {
  userId: string;
  profileVersion: number;
  playerLevel: number;
  ninjaBelt: string;
  avatarId: string;
  titleId?: string;
  domainMastery: Record<string, number>;
  attributes: {
    focus: number;
    discipline: number;
    vitality: number;
    intelligence: number;
    wisdom: number;
    financialMastery: number;
  };
  unlockedSkillIds: string[];
  equippedSkillIds: string[];
  equippedWeaponId: string; // existing weapon ID
  landId: string;
  clanId?: string;
  updatedAt: string;
}
```

Balances should be read from the existing canonical wallet rather than
duplicated as a second mutable source of truth.

## 13.3 Example raid contract

``` ts
interface RealmRaid {
  raidId: string;
  bossId: string;
  status: 'scheduled' | 'active' | 'boss_defeated' | 'expired' | 'settled';
  scope: 'global' | 'clan';
  clanId?: string;
  startsAt: string;
  endsAt: string;
  hp: number;
  maxHp: number;
  phase: number;
  rulesetVersion: string;
  rewardConfigVersion: string;
  version: number;
  settledAt?: string;
}
```

## 13.4 Existing endpoints to preserve

-   `POST /api/rpg/sync`
-   `GET /api/rpg/leaderboard?scope=global|clan|friends`
-   `GET /api/rpg/profile/:id`
-   `POST /api/rpg/raid`
-   `GET /api/rpg/raid`
-   `GET|POST /api/rpg/clans`
-   `POST /api/friends`
-   `POST /api/brain-games/rooms`

Extend them when semantics match; do not break their existing
request/response contracts.

## 13.5 Proposed additive endpoints

  ----------------------------------------------------------------------------------------------
  Method                  Endpoint                                       Purpose
  ----------------------- ---------------------------------------------- -----------------------
  GET                     `/api/realm/bootstrap`                         Profile summary, config
                                                                         versions, active events

  GET                     `/api/realm/land/:landId`                      Fetch land and visible
                                                                         buildings

  PUT                     `/api/realm/land/:landId/layout`               Save layout with
                                                                         expected version

  POST                    `/api/realm/buildings/upgrade`                 Validate and upgrade
                                                                         building

  GET                     `/api/realm/inventory`                         Fetch items and
                                                                         materials

  POST                    `/api/realm/inventory/equip`                   Equip item/skill
                                                                         loadout

  POST                    `/api/realm/chests/open`                       Server-side chest open

  POST                    `/api/realm/actions`                           Submit idempotent
                                                                         real-life event

  GET                     `/api/realm/training`                          Attributes, skills and
                                                                         training

  POST                    `/api/realm/skills/unlock`                     Validate skill unlock

  POST                    `/api/realm/battles/matchmaking`               Request ranked match

  POST                    `/api/realm/battles/:matchId/action`           Submit turn/action

  GET                     `/api/realm/battles/:matchId`                  Canonical match state

  GET                     `/api/realm/battles/:matchId/replay`           Replay events

  GET                     `/api/realm/raids`                             Active/upcoming raids

  POST                    `/api/realm/raids/:raidId/join`                Join raid

  POST                    `/api/realm/raids/:raidId/attack`              Server-validated attack

  GET                     `/api/realm/raids/:raidId`                     Boss HP, phase and
                                                                         contributions

  GET                     `/api/realm/clans/:clanId/capital`             Fetch clan capital

  POST                    `/api/realm/clans/:clanId/contributions`       Contribute resources

  POST                    `/api/realm/clans/:clanId/buildings/upgrade`   Upgrade clan building

  GET                     `/api/realm/seasons/current`                   Current season and
                                                                         rules
  ----------------------------------------------------------------------------------------------

All endpoints require existing auth, request validation, owner/role
checks, rate limits, server timestamps, consistent response envelopes
and idempotency for mutations. Use `expectedVersion` for mutable shared
resources; return `409 VERSION_CONFLICT` on stale writes.

------------------------------------------------------------------------

# 14. Expo / React Native implementation structure

Proposed service folder, adapted to current conventions:

``` text
src/services/shinobi-realm/
  realm-types.ts
  realm-config.ts
  realm-repository.ts
  realm-engine.ts
  realm-event-engine.ts
  realm-sync-service.ts
  land-engine.ts
  building-engine.ts
  training-engine.ts
  skill-engine.ts
  inventory-engine.ts
  equipment-engine.ts
  chest-engine.ts
  combat-rules.ts
  battle-engine.ts
  battle-replay-engine.ts
  raid-engine.ts
  clan-capital-service.ts
  matchmaking-service.ts
```

These are proposed boundaries; do not create unnecessary files if the
project has a simpler service convention.

### Client responsibilities

-   Render UI, isometric world, animations and replay.
-   Cache personal profile, land, inventory and building state.
-   Queue safe offline real-life progression events.
-   Show provisional reward feedback.
-   Request server confirmation for competitive/online actions.
-   Reconcile server state into SQLite.
-   Never calculate authoritative PvP/raid rewards.
-   Never trust client-side ownership flags.

### Proposed local SQLite cache tables

Only add after checking for existing equivalents: -
`realm_player_cache` - `realm_land_cache` - `realm_building_cache` -
`realm_inventory_cache` - `realm_loadout_cache` -
`realm_action_events` - `realm_battle_cache` -
`realm_battle_replay_cache` - `realm_raid_cache` - `realm_sync_cursor`

Use additive migrations. The uploaded docs report
`CURRENT_DB_VERSION = 10` but migration blocks through
`user_version = 19`; resolve this from source before choosing the next
version. Never rewrite released migration history. Test fresh install
and upgrade from a copy of the current database.

### Sync policy

**Offline-first personal data:** provisional real-life progression
events, layout drafts, cached profile/inventory/buildings, read-only
history/replay.

**Online authoritative commands:** chest opening, purchases,
crafting/upgrades, PvP matchmaking/turns, raid attacks/settlement, clan
contributions/permissions. If offline, show unavailable/pending; do not
fabricate success.

**Read-only server projections:** leaderboards, friend land visits, clan
capital, raid HP and season state. Cache with `fetchedAt` and version.

### Reconciliation

1.  Load local cache immediately.
2.  Show offline/last-synced status.
3.  Fetch Realm bootstrap when online/authenticated.
4.  Compare profile and config versions.
5.  Pull canonical snapshots.
6.  Submit eligible action events with original IDs.
7.  Apply server receipts/corrections.
8.  Remove acknowledged outbox commands.
9.  Preserve retry metadata on failures.
10. Never overwrite a newer local layout with a stale server snapshot.

------------------------------------------------------------------------

# 15. Rendering and asset plan

Recommended direction: - React Native for app shell and screens. - React
Native Skia as primary 2D/isometric renderer candidate, after SDK 58
compatibility and performance prototype. - Reanimated for UI transitions
and lightweight motion. - Rive only for selected interactive
characters/UI if runtime size, licensing and compatibility are
acceptable. - Sprite sheets/atlases for terrain, buildings, characters,
enemies, weapons and effects.

Do not add all libraries at once. Prototype Skia and sprite rendering
first.

Asset sets: 1. Terrain tiles: grass, stone, water, path, cliff, bridge.
2. Existing five castle buildings and future
academy/library/garden/barracks/shrine. 3. Ninja avatar: idle, walk,
attack, defend, hit, victory, training. 4. Weapons and armour. 5. Daily
villains, Titan and raid bosses. 6. Slash, impact, elemental, shield,
heal, level-up and chest effects. 7. Resource icons, rarity frames, rank
badges and skill icons. 8. UI and battle audio.

Keep a consistent camera angle, lighting and palette. Define sprite
size/atlas naming conventions. Lazy-load by Realm area, use low-memory
fallbacks and track asset licensing.

Performance requirements: - Realm home must not block app startup. -
Avoid full scene rerenders during camera movement. - Virtualize
inventory/leaderboards. - Compress textures and load assets on demand. -
Release scene resources on navigation. - Test repeated land visits and
long battles on low/mid-range Android.

------------------------------------------------------------------------

# 16. Economy, balance, security and privacy

## 16.1 Currency roles

  -----------------------------------------------------------------------
  Resource                            Purpose
  ----------------------------------- -----------------------------------
  XP                                  Overall player level/rank

  Coins                               Standard crafting, upgrades and
                                      store

  Castle Stone                        Personal land/castle construction

  Soul Shards                         Rare abilities, shield repair or
                                      special crafting

  Stamina                             Bounded battle/raid participation

  Domain mastery                      Real-life capability progression

  Crafting materials                  Item recipes/upgrades

  Raid Medals                         Optional raid cosmetic/clan shop
                                      currency only if needed
  -----------------------------------------------------------------------

Do not invent a new currency for every feature. Real-money dare escrow
remains separate from game currency; never conflate INR/paise with
coins, XP or Castle Stone.

## 16.2 Economy invariants

-   Balances never become negative.
-   Every balance change has a ledger entry.
-   Client never submits a balance.
-   Every spend uses a stable reference and idempotency key.
-   Rewards are bounded per user/day/source.
-   Chest retries never reroll.
-   Craft/salvage operations are atomic.
-   Clan leaders cannot withdraw member contributions.
-   Ranked PvP has no unlimited resource stealing.
-   Purchases cannot bypass ranked normalization.

## 16.3 Security and abuse prevention

-   Reuse existing auth middleware.
-   Scope every user-owned query to authenticated `userId`.
-   Validate land ownership, clan membership and role on every mutation.
-   Validate item ownership, cost, level, stamina, cooldown, match
    state, turn order and raid state.
-   Reject replayed events, stale timestamps, oversized payloads and
    unknown fields.
-   Rate-limit matchmaking, reward claims, chest opens and raid attacks.
-   Log audit events for disputes.
-   Use MongoDB transactions or conditional atomic writes for
    multi-document settlements.
-   Never expose task names, health values, women's health, finance
    transactions, merchant names, screen time by app, journal content,
    mood notes or calendar details in social payloads.
-   Friend requests require acceptance; provide block/report, clan
    moderation and privacy settings.
-   Do not expose email addresses in public profiles.

## 16.4 Fairness

Combat power is a server-derived estimate, not a currency or sole
matchmaking input. Derive from level band, equipment, skills and
attributes; cap it and normalize ranked battles. Paid items should be
cosmetic or bounded convenience, never competitive dominance. Do not use
real-money wagers for PvP outcomes.

------------------------------------------------------------------------

# 17. Observability, feature flags and rollout

Track non-sensitive metrics: - Realm load/render time and memory. -
Layout save/conflict counts. - Progression event
accepted/rejected/deduplicated counts. - Reward reconciliation
differences. - Chest open success and duplicate retry rate. -
Matchmaking wait and completion. - Replay render failures. - Raid
participation and boss completion. - Clan contribution distribution. -
API latency/errors. - Sync outbox backlog. - XP/coins generated versus
spent.

Suggested feature flags: - `realm_home_enabled` -
`realm_training_enabled` - `realm_land_editor_enabled` -
`realm_inventory_v2_enabled` - `realm_battle_v2_enabled` -
`realm_ranked_pvp_enabled` - `realm_raids_enabled` -
`realm_clan_capital_enabled`

Rollout: 1. Internal dev build. 2. Local profile/training prototype. 3.
Small cohort land editor. 4. Backend test environment for
inventory/chest. 5. Friend-only battle beta. 6. Seeded-account raid
test. 7. Closed clan capital beta. 8. Gradual production rollout with
server-side kill switches.

------------------------------------------------------------------------

# 18. Phase roadmap and exit gates

  -----------------------------------------------------------------------
  Phase                   Deliverables            Exit gate
  ----------------------- ----------------------- -----------------------
  **0 --- Audit**         Reward call graph,      Existing RPG regression
                          duplicate reward audit, suite passes; current
                          MongoDB/API inspection, backend and data model
                          migration audit, tests  are verified
                          and flags               

  **1 --- Ninja           Canonical events,       Every real-life action
  training**              idempotency, reward     rewards once; offline
                          config, six attributes, reconciliation works
                          skill tree, training UI 

  **2 --- Personal land** Isometric renderer,     Layout persists and
                          grid, five existing     version conflicts do
                          buildings, placement,   not lose data
                          upgrade, friend visit   

  **3 --- Armory**        Inventory, current      No duplicate
                          weapons mapping,        loot/spend; inventory
                          equipment, server chest persists across devices
                          open, crafting          

  **4 --- Combat**        Versioned tactical      Replay deterministic;
                          rules, PvE, friend duel client cannot forge
                          v2, replay, ranked MMR  results

  **5 --- Raids**         Shared boss HP, phases, Concurrent attacks and
                          attack contributions,   reward settlement are
                          settlement              safe

  **6 --- Clan capital**  Roles, shared           Permission and privacy
                          buildings,              tests pass
                          contributions, clan     
                          missions                

  **7 --- Seasons**       Seasonal cosmetics, new Permanent progress
                          biomes, events, clan    survives season reset;
                          wars                    economy remains bounded
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 19. Testing plan

### Unit tests

-   Reward by source, attribute mapping, XP/rank, skill prerequisites.
-   Building footprint/collision and upgrade costs.
-   Equipment stats, loot table version, chest idempotency.
-   Combat damage/mitigation and boss phase thresholds.
-   Raid caps and clan permissions.

### Integration tests

-   Habit → event → mastery/XP → villain damage → wallet ledger.
-   Pomodoro → focus mastery → reward exactly once.
-   Brain game → score validation → intelligence mastery.
-   Offline event → outbox → server receipt → reconciliation.
-   Chest open → server loot → inventory and ledger.
-   Building upgrade → debit → level change.
-   Battle action → replay.
-   Raid attack → shared HP → contribution → settlement.
-   Clan contribution → capital progress.
-   Logout/login → correct player's Realm state.

### Concurrency and abuse tests

-   Duplicate chest open with same key.
-   Two attacks against final boss HP simultaneously.
-   Duplicate raid attack.
-   Two devices editing same land.
-   Simultaneous clan contributions.
-   Stale battle turn.
-   Forged item stats/reward amount.
-   Replayed action event.
-   Excessive Pomodoro claims.
-   Invalid timestamps.
-   Editing another user's land.
-   Non-member clan mutation.

### Device tests

-   Low/mid-range Android.
-   Supported iOS build if applicable.
-   Offline/flaky network.
-   App killed during chest/upgrade request.
-   Background during battle.
-   Large inventory and replay.
-   Repeated navigation in/out of Realm.

Required project checks:

``` bash
npx expo lint
npx tsc --noEmit
```

Use development builds for custom native dependencies. Check Expo SDK 58
compatibility before adding native rendering packages.

------------------------------------------------------------------------

# 20. Definition of done

A feature is not done because its screen renders. It must include: -
TypeScript types and input validation. - Service-layer logic outside
route components. - Loading, empty, error and offline states. - Local
persistence where appropriate. - Backend auth/ownership validation for
online actions. - Idempotent mutations. - Ledger entries for economy
changes. - Migration and backward compatibility. - Privacy-safe
analytics. - Accessibility and reduced-motion handling. -
Unit/integration tests. - Expo lint and TypeScript checks. - Feature
flag / rollback path for server-dependent features.

------------------------------------------------------------------------

# 21. First implementation sprints

Do not begin with a giant multiplayer world. Build one complete vertical
slice.

### Sprint A --- reliability

1.  Inspect existing gamification source and backend.
2.  Map all reward entry points.
3.  Resolve duplicate reward paths.
4.  Add event IDs and idempotent reward processing.
5.  Test current XP, coin, chest and boss flows.

### Sprint B --- ninja training

1.  Add six-attribute presentation model.
2.  Map existing four mastery domains.
3.  Add skill definitions and unlock requirements.
4.  Build Training screen and skill tree.
5.  Connect real-life events through unified engine.

### Sprint C --- personal land

1.  Prototype isometric grid renderer.
2.  Render existing five castle buildings.
3.  Add placement/edit mode.
4.  Persist local layout.
5.  Add versioned backend sync.

### Sprint D --- loot

1.  Build inventory UI.
2.  Map current weapons into item instances.
3.  Add equipment slots.
4.  Make chest opening server-authoritative.
5.  Add materials and one crafting recipe.

### Sprint E --- one battle

1.  One tactical daily boss encounter.
2.  One friend duel with replay.
3.  Server-side battle result validation.
4.  Replay UI.
5.  Reward and replay consistency tests.

Then proceed to cooperative raids and clan capital.

------------------------------------------------------------------------

# 22. Final architecture rule

``` mermaid
flowchart TB
  subgraph LIFE["Existing NeuroNinja LifeOS"]
    H["Habits / Tasks / Routines"]
    F["Pomodoro / Study / Brain Games"]
    W["Health / Wellness / Finance"]
    D["Digital Wellbeing / Blocker"]
  end
  subgraph CORE["Existing core — preserve"]
    VE["villainEngine"]
    UGE["unifiedGamificationEngine"]
    WS["walletService"]
    SYNC["syncEngine + sync_outbox"]
  end
  subgraph REALM["New Shinobi Realm"]
    P["Ninja profile / attributes / skills"]
    LAND["Personal land / buildings"]
    INV["Inventory / chests / crafting"]
    BATTLE["PvE / friend duels / ranked PvP"]
    RAID["Persistent co-op raids"]
    CLAN["Clan capital / missions"]
  end
  subgraph CLOUD["Existing Vercel API + MongoDB"]
    AUTH["Existing authentication"]
    API["Existing /api/rpg/* + additive /api/realm/*"]
    DB[("MongoDB: authoritative shared game state")]
  end
  H --> VE
  F --> VE
  W --> UGE
  D --> VE
  VE --> UGE
  UGE --> WS
  UGE --> P
  UGE --> LAND
  UGE --> INV
  P --> SYNC
  LAND --> SYNC
  INV --> SYNC
  BATTLE <--> API
  RAID <--> API
  CLAN <--> API
  SYNC <--> API
  API <--> AUTH
  API <--> DB
```

**Central rule:** existing LifeOS actions feed one unified progression
engine. That engine develops the ninja and unlocks the Realm. Online
competitive and shared-world actions are validated by the backend and
MongoDB. SQLite keeps the personal experience fast and available
offline; MongoDB owns shared and competitive truth.

This is the path from the current NeuroNinja RPG reward system to a
persistent Shinobi Realm without discarding the systems already built.
