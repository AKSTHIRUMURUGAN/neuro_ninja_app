# 07 — Social, Verifiers, Custom Arena Rooms & Online Multiplayer Flows

This document provides a source-verified technical guide to **every social, accountability, and online multiplayer connection** in NeuroNinja across both **Mobile (`neuro_ninja`)** and **Web/Backend (`neuro_ninja_web`)**. It is designed for AI coding assistants and new developers who need to understand how users connect, verify each other, view profiles, play in custom rooms, duel, raid, and build clans.

---

## 1. High-Level Online Connection Map

```mermaid
flowchart TB
  subgraph MOBILE["Mobile App (neuro_ninja)"]
    VER["Verification UI & Service\n(verification-service.ts / verification-engine.ts)"]
    FRI["Friends & Clans Hub\n(lifeos/friends/index.tsx + OnlinePlayerModal.tsx)"]
    DUEL["Friend Castle Duel\n(friend-duel-engine.ts)"]
    ARENA_M["Brain Games Custom Room\n(arena-multiplayer-service.ts)"]
    REALM_M["Shinobi Realm\n(realm-engine.ts + src/app/realm/*)"]
  end

  subgraph WEB["Backend & Web (neuro_ninja_web — https://neuroninja.vercel.app)"]
    API_V["/api/verifiers, /api/verification-requests,\n/api/verify-invitation/[token]"]
    API_F["/api/friends, /api/rpg/profile/[userId],\n/api/rpg/leaderboard, /api/rpg/clans"]
    API_BG["/api/brain-games/rooms,\n/api/brain-games/rooms/[code](/submit)"]
    API_RAID["/api/rpg/raid (Base Skirmish)"]
    API_REALM["/api/realm/battles/*, /api/realm/raids/*,\n/api/realm/land/[landId], /api/realm/clans/[clanId]/*"]
  end

  subgraph MONGO["MongoDB (db: 'neuronninja')"]
    C_V[("verifiers, verificationRequests")]
    C_F[("friends, rpg_profiles, rpg_clans")]
    C_BG[("arena_rooms")]
    C_R[("rpg_battle_logs, realm_battle_matches,\nrealm_battle_events, realm_raids,\nrealm_raid_contributions, clan_capitals")]
  end

  VER <--> API_V <--> C_V
  FRI <--> API_F <--> C_F
  FRI <--> API_RAID <--> C_R
  ARENA_M <--> API_BG <--> C_BG
  REALM_M <--> API_REALM <--> C_R
```

---

## 2. Accountability Verifiers & Friend Verification

NeuroNinja allows users to assign a **Friend, Parent, Mentor, or Coach** as an **Accountability Verifier** on Habits and Tasks so real-world completion can be peer-verified.

### 2.1 Adding & Inviting a Verifier
1. **Mobile (`src/services/verification/verification-service.ts`)**:
   - `addVerifier({ verifierName, verifierEmail, relationship })` inserts a row into SQLite `verifiers` (`sync_status = 'pending'`) and enqueues `{ entity_type: 'verifier', action: 'invite' }` into `sync_outbox`.
2. **Backend (`neuro_ninja_web/app/api/verifiers/route.ts`)**:
   - `GET /api/verifiers`: Lists all verifiers owned by `authData.userId`.
   - `POST /api/verifiers`: Checks `users` for `verifierEmail`. Sets status to `'pending'` (if existing NeuroNinja user) or `'invited'` (if new), inserts into MongoDB `verifiers`, and sends an email with `${NEXT_PUBLIC_APP_URL}/verify-invitation/${newVerifier.id}`.
   - Acceptance/Resend/Delete: `/api/verifiers/[id]`, `/api/verifiers/[id]/resend`, `/api/verify-invitation/[token]`.

### 2.2 Verification Request & Proof Approval Flow
```mermaid
sequenceDiagram
  participant U as User (Mobile)
  participant DB as SQLite (verification_requests / verification_proofs)
  participant API as Web API (/api/verification-requests)
  participant V as Verifier (Friend / Email)
  participant G as realmEventEngine

  U->>DB: Complete Habit/Task with verifier_id != 'self'
  U->>API: POST /api/verification-requests (or outbox sync)
  API->>V: Email + In-App Notification with JWT verification token
  V->>API: Approve / Reject via /verification or API
  U->>G: verificationEngine.approveProof(proofId, verifierName)
  G->>G: emitAction({ dedupeKey: "verification:proofId", source: "verification", baseAmount: 75 })
```

- **Habit & Task Trigger**:
  - In `src/services/habits/habit-service.ts` (`toggleHabitToday`) and `src/services/tasks/task-engine.ts` (`toggleTaskComplete`), if `verifier_type !== 'self'` and `verifier_id` is set, a row is inserted into SQLite `verification_requests` with `status = 'pending'`.
- **Proof Submission & Review (`src/services/verification/verification-engine.ts`)**:
  - `submitProof(...)` writes to SQLite `verification_proofs`.
  - `approveProof(proofId, verifierName)` marks the proof `'verified'` and calls `realmEventEngine.emitAction({ dedupeKey: 'verification:' + proofId, source: 'verification', actionKey: 'social_proof_verified', baseAmount: 75 })` — awarding XP, Coins, Castle Stone, and Boss damage **once** per `proofId`.
  - `rejectProof(proofId, reason)` marks it `'rejected'` with feedback.

---

## 3. Friends, Seeing Profiles & Clans

### 3.1 Friend Requests & Friend List
- **Mobile**: `onlineArenaService.addFriendOnline(identifier)` in `src/services/gamification/online-arena-service.ts` sends `POST /api/friends` with `{ email }` or `{ friendCode }`.
- **Backend (`neuro_ninja_web/app/api/friends/route.ts` & `friends/[id]/route.ts`)**:
  - `GET /api/friends?status=accepted|pending`: Queries MongoDB `friends` where `$or: [{ userId }, { friendId }]`, populates public friend info (`id`, `name`, `email`, `level`, `xp`, `currentStreak`, `achievements`), and flags `isRequester` / `canAccept`.
  - `POST /api/friends`: Enforces plan limit via `checkPlanLimit(userId, 'friends')`, creates friendship doc, and sends in-app notification / email.

### 3.2 Viewing Another Player's Profile (`OnlinePlayerModal` & `/api/rpg/profile/[userId]`)
1. **Mobile UI**: Tapping any player on the Leaderboard, Clan, or Friends list in `src/app/lifeos/friends/index.tsx` opens `src/components/gamification/OnlinePlayerModal.tsx`.
2. **Data Fetch (`onlineArenaService.fetchPlayerProfile(userId)`)**:
   - Calls `GET /api/rpg/profile/${userId}` with Bearer JWT.
   - Backend (`neuro_ninja_web/app/api/rpg/profile/[userId]/route.ts`) reads `rpg_profiles` and returns:
     - `userId`, `ninjaTag`, `customName`, `customAvatar`, `playerLevel`, `ninjaBelt`
     - `equippedWeapon`, `trophies`, `league`, `dailyBossesSlain`, `weeklyBossesSlain`, `focusMinutesToday`
     - `domains`, `badges`, `citadel` (`tenshuLevel`, `gateDurability`, `defenseLevel`)
     - `isOnline` (`updatedAt` within last 5 minutes), `isShielded` (`shieldUntilIso > now`)
   - **Offline Fallback**: If offline or querying a seeded local friend, `fetchPlayerProfile` falls back to SQLite `ninja_friends`.
3. **Friend Village Visit (Shinobi Realm)**:
   - Navigate to `/realm/land?landId=land_<friendUserId>` (`src/app/realm/land.tsx`), which fetches `GET /api/realm/land/land_<friendUserId>` in **read-only mode** (`isOwner: false`, hiding Edit/Upgrade/Construct controls).
4. **Web Public Profile**: `neuro_ninja_web/app/p/[username]/` renders the shareable Shinobi Passport.

### 3.3 Leaderboards (`GET /api/rpg/leaderboard?scope=global|clan|friends`)
- Reads `rpg_profiles` sorted by `{ trophies: -1, playerLevel: -1 }` (limit 50):
  - `global`: All synced players.
  - `clan`: Filters by `clanId`.
  - `friends`: Queries `friends` (`status: 'accepted'`) for the user's friend IDs + self.
- League tiers (`getLeagueForTrophies`): `Bronze League` (<450), `Silver League` (450+), `Gold League` (900+), `Emerald Master` (1400+), `Obsidian Kage` (2000+).

### 3.4 Clans & Shared Clan Capital
- **Classic Clans (`/api/rpg/clans`)**:
  - `GET /api/rpg/clans`: Returns `myClanId`, `myClan`, and top 25 `rpg_clans` sorted by `totalTrophies`.
  - `POST /api/rpg/clans`: Supports `action: 'create' | 'join' | 'leave'`, updating `rpg_clans.memberIds` and `rpg_profiles.clanId`.
- **Shinobi Realm Clan Capital (`/api/realm/clans/[clanId]/*` & `src/app/realm/clan.tsx`)**:
  - `GET /api/realm/clans/[clanId]/capital`: Initializes/loads `clan_capitals` (`clan_dojo`, `raid_gate`, `clan_treasury`, `defense_tower` + aggregate privacy-safe `missions`).
  - `POST /api/realm/clans/[clanId]/contributions`: Idempotent Stone donation (`1–500` Castle Stone debited from `rpg_profiles.castleStone`, recorded in `clan_capital_contributions` and `game_reward_ledger`).
  - `POST /api/realm/clans/[clanId]/buildings/upgrade`: Leader-only upgrade once `stoneContributed >= stoneRequired`.

---

## 4. Neuro Arena Custom Rooms & Brain Games Multiplayer

NeuroNinja has **two complementary Custom Room implementations** — an offline-capable QR/Code Room engine on Mobile and a MongoDB-backed Room API on Web:

### 4.1 Mobile Deterministic Custom Room (`src/services/games/arena-multiplayer-service.ts`)
- **Room Creation (`createRoom(gameSlug)`)**:
  - Generates a random `seed` (`seeded-rng.ts`), `roomCode` (`ARENA-XXXX`), and `roomId`.
  - Stores active room in `AsyncStorage` (`@nn_arena_active_room_v1`) and attempts `tryPost('/api/arena/room/create', room)`.
- **QR & Manual Code Sharing (`buildRoomQrPayload` / `parseRoomQrOrCode`)**:
  - QR encodes `{ v: 1, type: 'arena_room', roomId, roomCode, gameSlug, seed }`.
  - **Offline Same-Board Guarantee**: If a friend enters `ARENA-XXXX` manually without network, `parseRoomQrOrCode` hashes the uppercase room code into a deterministic numeric `seed` so both players play the **exact same puzzle board** offline!

### 4.2 Online Brain Games Custom Rooms (`neuro_ninja_web/app/api/brain-games/rooms/*`)
- **Create / List (`app/api/brain-games/rooms/route.ts`)**:
  - `POST /api/brain-games/rooms`: Creates an `ARENA-XXXX` room in MongoDB `arena_rooms` with `status: 'waiting'`, `hostId`, `players: [hostPlayer]`, `settings` (`gameSlug`, `gameName`, `totalRounds`, `timePerRoundSeconds`, `level`, `isPrivate`), and server-generated `questions` (`generateRoomQuestions`). Returns `{ success: true, room }`.
    - *Developer Note*: In `online-arena-service.ts` L419, `createBrainDuelRoom()` reads `json?.data?.code || json?.code`, whereas `POST /api/brain-games/rooms` returns `{ success: true, room }` (`json.room.code`). Check/normalize this response key when wiring new mobile room callers.
  - `GET /api/brain-games/rooms`: Lists public (`isPrivate: false`) `'waiting'` rooms created within the last 15 minutes.
- **Join & Start (`app/api/brain-games/rooms/[code]/route.ts`)**:
  - `GET`: Fetches room state by uppercase `code`.
  - `POST`: Joins room (max 2 players; returns `'Room is already full'` if `players.length >= 2`).
  - `PATCH` (`{ action: 'start' }`): Sets `status = 'in_progress'`, `currentRound = 1`, `currentRoundStartedAt = Date.now()`.
- **Submit Round Answer (`app/api/brain-games/rooms/[code]/submit/route.ts`)**:
  - `POST` (`{ round, selectedAnswer, timeSpentMs }`): Server validates `selectedAnswer === currentQ.answer`, awards speed-scaled points (`100 + max(0, 50 - round(timeSpentMs / 200))`), updates `currentStreak`, advances `currentRound`, and settles `status = 'completed'` + `winnerUserId` on the final round.

---

## 5. Base Skirmishes, Friend Castle Duels, Tactical PvP & World Raids

| Mode | Mobile Entry | Backend Endpoint | Persistence | Key Mechanics |
| :--- | :--- | :--- | :--- | :--- |
| **Friend Castle Duel (v1)** | `FriendCastleDuelModal.tsx` (`friend-duel-engine.ts`) | Local / async replay | SQLite `friend_castle_duels` | 5-turn async siege against friend's Citadel, 0–3 stars, replay events. |
| **Online Base Skirmish** | `OnlinePlayerModal.tsx` (`onlineArenaService.executeOnlineBaseRaid`) | `POST /api/rpg/raid`, `GET /api/rpg/raid` | MongoDB `rpg_battle_logs`, `rpg_profiles` | Costs 20 Stamina; blocked if defender has active 12h Peace Shield (`409`); loots Coins, Stone & Trophies. |
| **Tactical PvE / Ranked PvP / Friend Duel v2** | `src/app/realm/battle.tsx` (`realmEngine.startMatch`) | `POST /api/realm/battles/matchmaking`, `POST .../action`, `GET .../replay` | MongoDB `realm_battle_matches`, `realm_battle_events` | Server-owned turn state, deterministic seed, normalized Ranked PvP stat bands, idempotent turns, full replay log. |
| **Co-op Shadow Realm Raids** | `src/app/realm/raids.tsx` (`realmEngine.attackRaid`) | `GET /api/realm/raids`, `POST .../join`, `POST .../attack` | MongoDB `realm_raids`, `realm_raid_contributions` | Shared persistent World Boss HP, 3 phases (`Obsidian Armor`, `Void Storm`, `Enraged Colossus`), optimistic `version` concurrency, 20 Stamina per strike. |
| **Accountability Battle Arenas** | `BattleArenaSection.tsx` (`battle-arena-service.ts`) | `/api/challenges/*` | AsyncStorage + MongoDB `challenges` | Multi-day habit/task challenge rooms with participant leaderboard & optional stakes. |

---

## 6. Privacy & Data-Boundary Rules (Social Payloads)

Across all public/social endpoints (`/api/rpg/profile/[userId]`, `/api/rpg/leaderboard`, `/api/realm/land/[landId]`, `/api/realm/raids/[raidId]`, `/api/realm/clans/[clanId]/capital`):
- **Never exposed**: Private task titles, habit names, journal entries, notes, financial amounts/merchants/EMIs, women's health/body measurements, or raw app screen-time logs.
- **Only exposed**: Ninja display name, avatar, Ninja Tag, level, belt rank, equipped weapon/gear, trophies, league, badges, domain mastery levels, Citadel/Land building layout, and aggregate raid/clan counts.
- **Verifier Exception**: Accountability Verifiers explicitly receive only the specific task/habit verification request they were assigned to review.
