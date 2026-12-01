
# NeuroNinja Social Multiplayer — Product & Technical Architecture

**Status:** Finalized product architecture  
**Target stack:** Expo SDK 58 / React Native 0.88 / TypeScript / Expo Router / SQLite / MongoDB / Vercel API  
**Product mode:** Competitive + cooperative; asynchronous + live rooms; friends-only progress visibility by default  
**Document purpose:** Implementation-ready product and engineering specification.  
**Boundary:** Existing app facts below are drawn from the uploaded NeuroNinja architecture documentation. New Realm collections, endpoints, scoring rules and workflows are proposals. Reconcile them against the actual backend repository before implementation.

---

## 0. Executive decision

NeuroNinja Social Realm is a multiplayer productivity layer over the existing LifeOS and RPG systems. It turns validated real-life actions—habit completions, tasks, focus sessions, learning and selected wellness actions—into private-to-friends progress events that power challenges, duels, cooperative raids, clans and leaderboards.

The multiplayer system must not create a second wallet, XP system, level system, habit tracker or combat engine. It consumes canonical productivity events and delegates personal progression to the existing gamification pipeline. Multiplayer scores are a separate, bounded competition score, not a replacement for lifetime XP.

### Final decisions

| Decision | Final value |
|---|---|
| Competition model | Both competitive and cooperative |
| Room timing | Both asynchronous and live |
| Default progress visibility | Friends only |
| Personal progression | Existing personal progression remains canonical |
| Multiplayer scoring | Separate, season/room-scoped points |
| Reward authority | Authenticated backend validates and settles competitive rewards |
| Offline support | SQLite cache + existing `sync_outbox` |
| Initial transport | REST + polling; realtime transport is a later enhancement |
| Social data | Privacy-safe activity summaries only |
| Primary experience | Friends challenge each other or work together to improve real-life consistency |

### Product promise

**Become better together.** Players do not need to be online at the same time to compete. When they are online together, they can join short focus sessions, training rooms and live tournaments. Real-life progress is the source of game progress; gameplay itself must never become a better way to farm rewards than doing the activity.

---

# 1. Existing NeuroNinja baseline to preserve

The following items are documented in the uploaded codebase architecture and gamification documents. They are not assumptions about a new greenfield app.

## 1.1 Client and backend foundation

- Expo SDK `~58.0.23`, React Native `0.88.1`, TypeScript, Expo Router.
- `NinjaProvider` and `NinjaAlertProvider`.
- SQLite database `neuroninja_lifeos.db`, with a documented migration history through v1–v19 and `sync_outbox`.
- Remote API base documented as `https://neuroninja.vercel.app/api/*`.
- Existing app is local-first; HTTPS `fetch()` is documented. The reviewed documentation does not establish an existing WebSocket transport.
- New screens belong in `src/app/`; reusable components, hooks, contexts and services belong outside `src/app/`.
- New SQLite schema changes belong in `src/services/database/migrations.ts`.
- Run `npx expo lint` and `npx tsc --noEmit`.
- Expo Go is not sufficient for validating every native module; use the project development build for full native testing.

## 1.2 Existing gamification engines and their roles

| Existing module | Documented responsibility | Multiplayer integration |
|---|---|---|
| `villain-engine.ts` / `villainEngine` | Daily/weekly villains, damage and counter-damage | Continue personal villain combat; optionally emit a sanitized activity event after a valid action |
| `unified-gamification-engine.ts` / `unifiedGamificationEngine` | Action damage, XP, coins, Castle Stone, mastery, boss HP, chests, weapon/castle effects | Keep the canonical personal reward orchestrator |
| `wallet-service.ts` / `walletService` | Coins, XP wallet, transaction ledger, daily bonus and escrow | Continue to own personal currency and transaction ledger |
| `challenge-engine.ts` | Habit, arena, Pomodoro and detox challenge evaluation | Reuse its completion concepts/adapters; do not let a second engine double-award personal rewards |
| `battle-arena-service.ts` | Accountability arenas and participant leaderboard | Preserve this meaning; bridge compatible challenge data rather than silently replacing it |
| `friend-duel-engine.ts` | Asynchronous five-turn friend castle siege and replay events | Preserve the current duel format; add new room-based duel modes separately |
| `online-arena-service.ts` | RPG sync, leaderboard, profiles, clans, base raid and friend calls | Extend compatibly and reuse its existing endpoint contracts |
| `arena-multiplayer-service.ts` | Existing brain-game room relay | Reuse for brain-game rooms; do not confuse it with productivity challenge rooms |

## 1.3 Existing productivity event sources

Documented hooks include:

- Habits: `villainEngine.dealDamage('habit', 50, title)` plus existing habit reward handling.
- Tasks: `villainEngine.dealDamage('task', 40, title)`.
- Pomodoro: duration-scaled villain damage and wallet XP/coins.
- Brain games: `ArenaEngine.recordScore(...)`, difficulty/stars rewards and villain damage.
- Wellness/body features: existing hydration, fasting, nutrition, breathwork and check-in hooks.
- Finance discipline: `unifiedGamificationEngine.dealActionDamage('task', 25, ...)` and finance mastery.
- App blocker breach: `villainEngine.takeCounterDamage(...)`; **breach telemetry must not be exposed socially**.
- Verification: approved proof can award personal rewards and villain damage.

**Critical rule:** Social Realm listens to a canonical, deduplicated `ProductivityEvent` after the originating feature has persisted a successful completion. It must not call `dealDamage`, `creditCoins` or `creditXP` again for the same completion.

## 1.4 Existing multiplayer contracts documented

The backend documentation lists these existing endpoints:

- `POST /api/rpg/sync`
- `GET /api/rpg/leaderboard?scope=global|clan|friends&clanId=...`
- `GET /api/rpg/profile/:id`
- `POST /api/rpg/raid` and `GET /api/rpg/raid`
- `GET|POST /api/rpg/clans`
- `POST /api/friends`
- `POST /api/brain-games/rooms`
- Existing room relay: `POST /api/arena/room/create`, `GET /api/arena/room`, `POST /api/arena/room/join`, `POST /api/arena/room/score`

Reuse these where their existing semantics match. New endpoints in this document use `/api/realm/*` as a proposed namespace, not a claim that these routes already exist.

## 1.5 Existing architecture issues to verify before coding

1. The docs report `CURRENT_DB_VERSION = 10` while migration blocks reportedly run through `PRAGMA user_version = 19`. Inspect the real migration runner before adding a migration. Never rewrite a released migration.
2. Inspect the actual MongoDB models, route handlers, auth middleware and user ID mapping. The docs do not fully specify live MongoDB schemas.
3. Verify which `/api/rpg/*`, friend and room endpoints are deployed and production-ready.
4. Confirm whether existing `friend_castle_duels`, `ninja_friends`, battle arena storage and brain-game rooms are local-only, cloud-backed or hybrid.
5. Confirm the canonical source of a user's friend relationship before using it as authorization for private progress.

---

# 2. Product architecture and experience pillars

Social Realm has six connected experiences:

1. **Friends:** friend requests, accepted connections, profiles, privacy and blocks.
2. **Challenge Rooms:** create a room, invite friends, compete or cooperate, asynchronously or live.
3. **Friend Battles:** habit wars, focus duels, task rush and existing castle duels.
4. **Co-op Realm:** shared boss raids, group missions and clan goals.
5. **Social Activity:** friend-safe progress feed, reactions, cheers and invitations.
6. **Leagues:** weekly friend rankings, category leaderboards and seasonal progression.

The Social Realm should be one coherent destination in the app, not a separate game with unrelated XP and currency.

## 2.1 Product navigation

Add a Social Realm entry to the existing navigation without removing Dojo, Armory, Gates, LifeOS, Analytics or Settings.

Suggested Social Realm tabs:

- **Home:** active rooms, pending invitations, friend activity and weekly overview.
- **Friends:** friend list, requests, profile cards and privacy controls.
- **Rooms:** create, browse eligible friend rooms, join by invitation/code, active and past rooms.
- **Raids:** current cooperative boss and team contributions.
- **Leagues:** friends leaderboard and weekly category rankings.

Deep links:
- `/social`
- `/social/friends`
- `/social/friends/[friendId]`
- `/social/rooms`
- `/social/rooms/create`
- `/social/rooms/[roomId]`
- `/social/rooms/[roomId]/result`
- `/social/raids`
- `/social/leagues`
- `/social/activity`
- `/social/settings`

Use the route names only after checking the existing Expo Router tree for collisions.

## 2.2 Social profile

A friend-visible profile should contain only:
- Display name, avatar and optional status.
- Ninja rank / public title.
- Selected badges and cosmetic appearance.
- Selected aggregate progress (for example, weekly challenge points).
- Active public-to-friends challenge participation.
- Friend-safe achievements.
- Optional castle/world preview if the owner enables it.

Never expose by default:
- Habit titles or private habit categories.
- Task names, descriptions, notes or deadlines.
- Journal or reminder content.
- Finance transactions, balances or finance categories.
- Health measurements, medical details, cycle data or mental-health logs.
- App usage history, blocked app names, breach records or screen-time detail.
- Calendar events or precise schedules.
- Proof photos or attachments unless a specific challenge requires a user-approved share.

Use aggregate events such as `habit_goal_completed` with no habit title, rather than sharing source records.

---

# 3. Social graph and friend system

## 3.1 Friend lifecycle

`REQUESTED → ACCEPTED → (optional) MUTED / BLOCKED → REMOVED`

Rules:
- A user can send a request by friend code, exact username or a supported contact discovery flow.
- Do not expose whether an arbitrary email address has an account.
- A friend connection requires acceptance from both users.
- Either side can remove, mute or block.
- Blocking immediately prevents room invitations, profile access, direct challenge creation, reactions and feed visibility.
- A blocked user cannot re-add the blocker until the block is removed.
- A user can leave a room without removing the friendship.
- Friend count and invite rate limits prevent spam.

## 3.2 Friendship permissions

A friendship is not blanket consent to all data. Use explicit capabilities:

- `canViewProfile`
- `canViewSharedProgress`
- `canInviteToRoom`
- `canSendGift`
- `canVisitWorld`
- `canSendReaction`

The owner can disable any capability. A room invitation can be rejected without affecting friendship.

## 3.3 Friend profile visibility

Default visibility is `friends`. A user may choose `private` for a profile or specific progress categories. Public profile discovery is not enabled by this product decision. If public profile pages are introduced later, it must be a separate opt-in.

---

# 4. Challenge room system

A room is the main multiplayer container. It has a mode, template, participants, rules, schedule, event ledger, standings and settlement.

## 4.1 Room modes

### Competitive
Players or teams compete on a normalized challenge score. They do not steal each other's resources or damage each other's personal castle.

### Cooperative
Players contribute toward a shared target. Each participant also receives an individual contribution score, so effort is visible without making the team outcome depend on one person.

### Team versus team
Two or more teams compete. Team totals use normalized per-player contribution, not simply the largest team size.

## 4.2 Room timing

### Asynchronous
- Participants complete activities at their own time during the room window.
- The app syncs event receipts when online.
- Standings update on refresh/poll.
- No simultaneous presence is required.
- This is the default for habit wars and multi-day productivity challenges.

### Live
- A scheduled or immediately started session with a defined start/end.
- Participants join a lobby and ready up.
- The server issues a session epoch and start time.
- The session can include focus timers, short training rounds, live team missions or synchronous brain games.
- The room must remain usable if a participant briefly disconnects.
- Live presence is not proof of productivity. Only eligible completion events score.

**Transport decision:** initial release uses REST plus short-interval polling while a room screen is open. Do not label this as WebSocket realtime. Add a managed realtime channel or WebSocket later if polling latency, scale and hosting constraints justify it.

## 4.3 Room lifecycle

`DRAFT → OPEN → LOCKED → ACTIVE → SETTLING → COMPLETED`

Alternative terminal states:
- `CANCELLED`
- `EXPIRED`
- `DISPUTED`
- `ARCHIVED`

Transitions:
1. Creator creates a draft and selects a template.
2. Server validates creator eligibility and room configuration.
3. Creator invites accepted friends or creates a private invite code.
4. Participants join; server validates membership, friend relationship, capacity and block state.
5. Room locks at start time or when host starts it.
6. Server snapshots the rule version and participant roster.
7. Valid productivity events are attributed to room participants.
8. Server updates score projections.
9. Room reaches end time or host ends a permitted live session.
10. Server settles the result exactly once.
11. Results and replay events are immutable; corrections are appended as adjustments.

## 4.4 Room limits (initial configuration)

| Setting | Initial limit |
|---|---:|
| Participants in a friend room | 2–12 |
| Teams | 2–4 |
| Room invite lifetime | 24 hours |
| Default async duration | 1–7 days |
| Maximum async duration | 30 days |
| Live session duration | 5–120 minutes |
| Active rooms per user | 10 |
| Pending invites per user | 30 |
| Join code length | 8–10 characters, high entropy |
| Poll interval while active | 5–10 seconds initially; tune with telemetry |

These are launch defaults, not hard-coded product truths. Keep them in server configuration.

---

# 5. Room templates and gameplay rules

All room templates use the same underlying room lifecycle and event ledger. The template defines eligible event types, scoring weights, caps, tie-breaks and rewards.

## 5.1 Habit War

**Purpose:** friendly competition over a selected time window.

- Players choose a number of personal habits or a shared target category.
- Habit names remain private. Other players see progress counts and points.
- Each participant can map their own habits to the challenge's permitted category.
- A completion contributes once per habit occurrence.
- Rest days and schedules are respected; a rest day is not a failure.
- Daily cap prevents users with many tiny habits from dominating.
- Result ranks by normalized consistency score, then completed eligible days, then tie.

Example:
- Player A selects reading and exercise.
- Player B selects coding practice and meditation.
- Each contributes completed scheduled habit occurrences; titles remain private.
- Both compete on a normalized completion ratio with a minimum eligible target count.

## 5.2 Focus Duel

**Purpose:** compare focused work without rewarding idle timers.

- Participants join a shared live session or asynchronous focus window.
- A focus session only counts when the existing Deep Work engine records a valid completion.
- Minimum duration, pause rules and maximum daily credited minutes come from versioned configuration.
- A live room can show an anonymized focus timer and presence state.
- Do not expose the participant's intent/title unless they explicitly share it.
- A completed focus block gives room points, not duplicate XP or coins.

## 5.3 Task Rush

**Purpose:** finish a set of tasks in a deadline window.

- Each user privately selects tasks to map to the room.
- The room receives only task completion events and difficulty bands, not titles.
- Points are awarded by server-defined difficulty tier and completion.
- Task creation itself does not score.
- Reopening or toggling a task cannot score twice.
- Overdue tasks do not incur negative points.

## 5.4 Streak Survival

**Purpose:** encourage consistent habits over 3, 7 or 14 days.

- Users select a target frequency that matches their own schedule.
- Scoring is based on eligible scheduled days, not calendar days blindly.
- Rest days and user-defined non-scheduled days are excluded.
- One missed day does not destroy the whole room score.
- Comeback points reward returning after a missed eligible day, with a cap.
- No streak freeze can be bought to win a room.

## 5.5 All-Rounder Challenge

**Purpose:** reward balanced productivity.

- Categories: habits, focus, tasks, learning/brain games and optional wellness.
- Each category has a maximum weight; one category cannot supply the entire score.
- Users can opt out of wellness categories.
- Finance, medical and sensitive personal data never become score inputs.
- Score normalizes across category participation and scheduled opportunities.

## 5.6 Brain Game Duel

- Reuse existing `arena-multiplayer-service.ts` and `/api/brain-games/rooms` where appropriate.
- Brain-game score submissions must be validated by the existing game rules and server receipt.
- Avoid creating a second room relay if the existing one already supports the exact mode.
- Store a reference to the game result in the Social Realm room event ledger.
- Do not credit personal wallet rewards twice.

## 5.7 Friend Castle Duel

- Preserve the existing `friend-duel-engine.ts` five-turn asynchronous siege and replay format.
- It remains a distinct tactical duel, not a substitute for habit/focus challenges.
- A room can offer a castle duel as a bonus event or optional activity, but participation must not be required to complete a productivity challenge.
- Existing duel rewards and rules should be versioned and regression-tested before modification.

## 5.8 Co-op Mission

- Room participants share a target such as 40 completed habits or 600 validated focus minutes.
- Contributions are normalized by each participant's target and daily cap.
- Group milestones unlock team rewards.
- Each player also earns a personal participation reward based on their contribution.
- A participant who contributes nothing does not receive the same contribution bonus as active members, but the group should not lose all rewards due to one inactive member.

## 5.9 Live Training Room

- Host selects a session length and activity template.
- Participants join, ready up and start at server-defined time.
- The app can provide a shared countdown, encouragement and presence.
- Each user's actual completed focus or training activity is validated separately.
- Live presence alone awards no productivity score.
- If the host disconnects, the room continues until its scheduled end or a server-defined grace period.

## 5.10 Team Tournament

- Bracket sizes: 4, 8 or 16 participants at launch.
- Tournament rounds can be async or live.
- Matchups use a predeclared template and score rules.
- No participant can change challenge rules after bracket lock.
- Byes and no-shows are deterministic and transparent.
- Tournament rewards are cosmetic / bounded and must not overwhelm normal progression.

---

# 6. Scoring system

## 6.1 Separate score domains

Keep these values separate:

1. **Personal XP / Coins / Castle Stone / Soul Shards / Stamina / mastery:** existing personal progression and wallet.
2. **Room Points (RP):** ephemeral score for one room.
3. **League Points (LP):** weekly competitive ranking, derived from room outcomes and eligible activities.
4. **Contribution Score (CS):** individual contribution to a co-op goal.
5. **Lifetime achievements:** non-spendable records/badges, not a currency.

Never convert room points into wallet coins at an unrestricted rate. Room points should not be spendable currency.

## 6.2 Base event points

Initial configurable defaults:

| Eligible event | Base room points | Conditions |
|---|---:|---|
| Scheduled habit completion | 20 | One completion per occurrence |
| Important task completion | 25 | Server-mapped difficulty tier |
| Standard task completion | 15 | Completion only |
| Valid 25-minute focus block | 30 | Valid completed session |
| Valid 50-minute focus block | 60 | Capped; no linear unlimited farming |
| Brain-game result | 10–30 | Based on validated difficulty/result |
| Daily target met | +20 | Once per local day |
| 3-day consistency milestone | +30 | Once per challenge |
| 7-day consistency milestone | +70 | Once per challenge |
| Team milestone | +10–50 | Shared target, versioned |
| Cheer / reaction | 0 | Social interaction never farms score |

These are initial balancing defaults. Preserve existing personal reward values until an economy audit is complete.

## 6.3 Normalized completion score

For habit and task challenges, use a completion ratio:

`completionRatio = min(eligibleCompleted / eligibleTarget, 1)`

`consistencyScore = completionRatio × categoryWeight × 100`

The room score should combine:
- normalized completion ratio,
- consistency across eligible days,
- bounded difficulty weight,
- category balance for All-Rounder.

Avoid raw counts alone because users have different schedules and numbers of habits.

## 6.4 Focus scoring

Use validated focus minutes with diminishing returns:

- First valid 25-minute block: full block score.
- Additional blocks: continue scoring within a per-day cap.
- After the configured cap: no further room points that day.
- A paused, abandoned or impossible-duration session does not score.
- Do not reward screen-on time or room presence.

## 6.5 Competitive ranking and tie-breaks

Sort by:
1. Total normalized room score.
2. Number of eligible days with progress.
3. Number of completed milestones.
4. Earliest timestamp at which the final score was reached, only if needed.
5. Otherwise declare a tie.

Never use paid purchases, equipment power, weapon multiplier or castle level as a competitive tie-breaker.

## 6.6 Cooperative scoring

`teamProgress = sum(min(memberContribution / memberTarget, memberCap))`

Each member has an individual target based on their selected challenge setup. The team target is set from the sum of configured member targets. Do not let one high-volume participant carry an unlimited share.

## 6.7 League points

Suggested initial weekly settlement:
- Room win: +20 LP.
- Room draw: +10 LP.
- Room participation: +5 LP.
- Co-op completion: +10 LP.
- Co-op contribution bonus: +0–10 LP based on normalized contribution.
- Tournament finish: capped placement bonus.
- Abandoned rooms: no win points; no automatic negative LP for ordinary inactivity.

Weekly leagues should use a bounded score window or seasonal reset so early adopters do not permanently dominate.

## 6.8 Rewards

Use rewards primarily for cosmetics, titles, badges, avatar effects, castle decorations and bounded existing progression rewards.

If an existing wallet reward is granted:
- Server settlement creates one reward transaction.
- Use a stable idempotency key.
- The reward is applied through the existing wallet/reward ownership path.
- Client cannot choose reward amount or reward tier.
- No reward for merely creating a room, sending an invite, opening the room or reacting.
- Participation rewards require at least one valid contribution.

---

# 7. Event architecture and integration with existing engines

## 7.1 Canonical productivity event

Introduce a small event adapter layer. It should receive a successful source completion from existing feature services and write a privacy-safe event to the local queue.

Proposed event shape:

```ts
type ProductivityEvent = {
  eventId: string;                 // stable UUID generated once at source completion
  userId: string;
  source: 'habit' | 'task' | 'pomodoro' | 'brain_game' | 'wellness';
  sourceRecordId: string;          // opaque source ID, never shown to friends
  eventType:
    | 'habit_completed'
    | 'task_completed'
    | 'focus_session_completed'
    | 'brain_game_completed'
    | 'wellness_goal_completed';
  occurredAt: string;              // ISO timestamp from client; server bounds-checks
  localDay: string;                // user's local date; server validates timezone policy
  durationMinutes?: number;
  difficultyBand?: 'easy' | 'standard' | 'challenging';
  category?: 'habits' | 'focus' | 'tasks' | 'learning' | 'wellness';
  sourceVersion: string;
  proofRef?: string;               // opaque verified proof receipt; never raw media
};
```

Do not include habit title, task title, note, journal content, finance values, health measurements, app names or raw proof attachments.

The backend should derive the user identity from the authenticated session, not trust `userId` from the payload.

## 7.2 Event flow

1. Feature service persists completion locally.
2. Existing personal reward flow executes once through its existing owner.
3. Event adapter creates a stable `eventId`.
4. SQLite stores the event and an outbox command in one transaction.
5. UI can show provisional room contribution if the user is in an active room.
6. Sync engine submits the event to authenticated backend.
7. Backend checks event ownership, eligibility, room membership, schedule, event ID, caps and rule version.
8. Backend writes event receipt and room contribution atomically.
9. Backend returns accepted/rejected/adjusted status.
10. Client reconciles local room state with canonical server state.

## 7.3 Integration points

| Source | Existing owner | Social Realm adapter |
|---|---|---|
| Habit completion | `habit-service.ts` + existing villain/wallet path | Emit `habit_completed` after completion transaction succeeds |
| Task completion | `task-engine.ts` + existing villain path | Emit `task_completed` after first valid completion |
| Focus session | `deep-work-engine.ts` | Emit completed duration after valid session finalization |
| Brain game | `arena-engine.ts` / room relay | Attach validated game result reference |
| Wellness | existing body/health engines | Emit opt-in generic milestone only; exclude sensitive values |
| Verification | verification engine/service | Attach accepted proof receipt, not media |
| Friend Castle Duel | `friend-duel-engine.ts` | Store duel reference as optional room result event |

**Do not** call `villainEngine.dealDamage()` or `walletService.creditCoins()` from the social adapter. The existing feature path already owns personal rewards.

## 7.4 Existing engine responsibility boundaries

- `villainEngine`: personal villain selection, attack/counterattack and personal boss logic.
- `unifiedGamificationEngine`: canonical personal action reward calculation and progression.
- `walletService`: canonical personal currency ledger.
- `challenge-engine`: existing local challenge evaluation; reuse/adapt carefully.
- `battle-arena-service`: existing accountability arena; keep its domain meaning.
- `friend-duel-engine`: existing five-turn friend castle siege; preserve.
- `online-arena-service`: existing online profile, friends, clans, raids and leaderboard integration.
- `realm-room-service` (new): room lifecycle and client cache.
- `realm-event-adapter` (new): converts source completions into privacy-safe events.
- `realm-sync-service` (new): submits queued events and reconciles server receipts.
- `realm-score-service` (server): calculates scores from accepted event receipts.
- `realm-settlement-service` (server): finalizes outcomes and rewards.

---

# 8. Proposed MongoDB data model

These are proposed collections. Before creating them, inspect existing Mongoose models and reuse or extend existing collections where semantically equivalent. Avoid duplicate `friends`, `clans`, `raids`, `rooms`, profile or leaderboard collections.

## 8.1 `friendships`

One canonical relationship document per unordered user pair.

```ts
{
  _id: ObjectId,
  userLow: ObjectId,
  userHigh: ObjectId,
  status: 'pending' | 'accepted' | 'blocked' | 'removed',
  requestedBy: ObjectId,
  permissions: {
    canViewProfile: boolean,
    canViewSharedProgress: boolean,
    canInviteToRoom: boolean,
    canSendGift: boolean,
    canVisitWorld: boolean,
    canSendReaction: boolean
  },
  mutedBy: ObjectId[],
  blockedBy: ObjectId[],
  createdAt: Date,
  acceptedAt?: Date,
  updatedAt: Date
}
```

Indexes:
- Unique `{ userLow: 1, userHigh: 1 }`.
- `{ userLow: 1, status: 1, updatedAt: -1 }`.
- `{ userHigh: 1, status: 1, updatedAt: -1 }`.

Normalize pair ordering before every write. Do not create two documents for the same friendship.

## 8.2 `realm_rooms`

```ts
{
  _id: ObjectId,
  roomCodeHash?: string,
  createdBy: ObjectId,
  title: string,
  template:
    | 'habit_war'
    | 'focus_duel'
    | 'task_rush'
    | 'streak_survival'
    | 'all_rounder'
    | 'brain_game_duel'
    | 'friend_castle_duel'
    | 'coop_mission'
    | 'live_training'
    | 'team_tournament',
  mode: 'competitive' | 'cooperative' | 'team_vs_team',
  timing: 'async' | 'live',
  visibility: 'invited_friends',
  status:
    | 'draft' | 'open' | 'locked' | 'active'
    | 'settling' | 'completed' | 'cancelled'
    | 'expired' | 'disputed' | 'archived',
  capacity: number,
  teamCount?: number,
  startsAt: Date,
  endsAt: Date,
  joinClosesAt: Date,
  ruleVersion: string,
  rules: {
    eligibleCategories: string[],
    eligibleEventTypes: string[],
    dailyPointCap: number,
    perEventCaps: Record<string, number>,
    scoreWeights: Record<string, number>,
    targetByParticipant?: Record<string, number>,
    tieBreakPolicy: string,
    rewardConfigVersion: string
  },
  participantIds: ObjectId[],
  teamIds?: ObjectId[],
  currentRevision: number,
  createdAt: Date,
  updatedAt: Date,
  settledAt?: Date
}
```

Indexes:
- `{ participantIds: 1, status: 1, endsAt: 1 }`.
- `{ createdBy: 1, createdAt: -1 }`.
- `{ status: 1, startsAt: 1 }`.
- Unique sparse index on `roomCodeHash` if private room codes are persisted.

Do not store plaintext invite codes. Store a hash and enforce expiry/attempt limits.

## 8.3 `realm_room_participants`

```ts
{
  _id: ObjectId,
  roomId: ObjectId,
  userId: ObjectId,
  role: 'host' | 'participant' | 'moderator',
  status: 'invited' | 'joined' | 'ready' | 'active' | 'left' | 'removed',
  teamId?: ObjectId,
  joinedAt?: Date,
  readyAt?: Date,
  leftAt?: Date,
  score: {
    roomPoints: number,
    normalizedScore: number,
    contributionScore: number,
    acceptedEventCount: number,
    eligibleDays: number,
    completedDays: number
  },
  lastSeenAt?: Date,
  result?: {
    rank?: number,
    outcome?: 'win' | 'draw' | 'loss' | 'completed' | 'participated',
    rewardReceiptId?: ObjectId
  }
}
```

Indexes:
- Unique `{ roomId: 1, userId: 1 }`.
- `{ userId: 1, status: 1, joinedAt: -1 }`.
- `{ roomId: 1, 'score.roomPoints': -1 }`.

## 8.4 `realm_productivity_events`

A server-accepted event receipt, not a mirror of the user's private source record.

```ts
{
  _id: ObjectId,
  eventId: string,
  userId: ObjectId,
  source: string,
  sourceRecordHash: string,
  eventType: string,
  occurredAt: Date,
  receivedAt: Date,
  localDay: string,
  durationMinutes?: number,
  difficultyBand?: string,
  category?: string,
  validationStatus: 'accepted' | 'rejected' | 'adjusted',
  validationReasons?: string[],
  sourceVersion: string,
  ruleVersion: string
}
```

Indexes:
- Unique `{ userId: 1, eventId: 1 }`.
- `{ userId: 1, occurredAt: -1 }`.
- `{ validationStatus: 1, receivedAt: 1 }`.

Do not put raw habit/task text, raw proof media or sensitive health/finance data in this collection.

## 8.5 `realm_room_contributions`

```ts
{
  _id: ObjectId,
  roomId: ObjectId,
  participantId: ObjectId,
  userId: ObjectId,
  productivityEventId: ObjectId,
  eventId: string,
  eventType: string,
  pointsAwarded: number,
  normalizedValue: number,
  scoringConfigVersion: string,
  acceptedAt: Date,
  adjustmentOf?: ObjectId
}
```

Indexes:
- Unique `{ roomId: 1, userId: 1, eventId: 1 }`.
- `{ roomId: 1, userId: 1, acceptedAt: -1 }`.
- `{ roomId: 1, pointsAwarded: -1 }`.

## 8.6 `realm_room_invites`

```ts
{
  _id: ObjectId,
  roomId: ObjectId,
  inviterId: ObjectId,
  inviteeId: ObjectId,
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'revoked',
  tokenHash?: string,
  expiresAt: Date,
  createdAt: Date,
  respondedAt?: Date
}
```

Indexes:
- `{ inviteeId: 1, status: 1, createdAt: -1 }`.
- Unique `{ roomId: 1, inviteeId: 1 }`.
- TTL `{ expiresAt: 1 }` for expired invite cleanup, if TTL semantics match retention requirements.

## 8.7 `realm_room_events`

Append-only room timeline / replay events.

```ts
{
  _id: ObjectId,
  roomId: ObjectId,
  sequence: number,
  actorId?: ObjectId,
  type:
    | 'room_created' | 'participant_joined' | 'participant_left'
    | 'room_started' | 'progress_accepted' | 'milestone_reached'
    | 'team_progress' | 'room_completed' | 'reward_settled'
    | 'moderation_action',
  publicPayload: Record<string, unknown>,
  createdAt: Date
}
```

Indexes:
- Unique `{ roomId: 1, sequence: 1 }`.
- `{ roomId: 1, createdAt: 1 }`.

Payload must be privacy-safe. Do not store source titles or raw private records.

## 8.8 `realm_league_seasons`

```ts
{
  _id: ObjectId,
  seasonKey: string,
  startsAt: Date,
  endsAt: Date,
  status: 'scheduled' | 'active' | 'settling' | 'completed',
  rulesVersion: string,
  createdAt: Date
}
```

Unique `{ seasonKey: 1 }`; index `{ status: 1, startsAt: 1 }`.

## 8.9 `realm_league_entries`

```ts
{
  _id: ObjectId,
  seasonId: ObjectId,
  userId: ObjectId,
  friendGroupKey?: string,
  leagueTier: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'shadow',
  leaguePoints: number,
  wins: number,
  draws: number,
  participations: number,
  completedChallenges: number,
  rankSnapshot?: number,
  updatedAt: Date
}
```

Unique `{ seasonId: 1, userId: 1 }`; index `{ seasonId: 1, leagueTier: 1, leaguePoints: -1 }`.

Friends-only leaderboard queries must filter to the caller's accepted friend set and any room-eligible participants. Never return arbitrary private profiles.

## 8.10 `realm_activity_feed`

```ts
{
  _id: ObjectId,
  actorId: ObjectId,
  audience: 'friends',
  eventType: string,
  safePayload: Record<string, unknown>,
  sourceEventId?: string,
  createdAt: Date,
  expiresAt?: Date
}
```

Indexes:
- `{ actorId: 1, createdAt: -1 }`.
- `{ createdAt: -1 }`.
- TTL `{ expiresAt: 1 }` only for feed retention.

Only generate feed entries for user-approved shareable events. Feed read queries must enforce friendship, block and visibility permissions server-side.

## 8.11 Existing clans and raids

Do not automatically create `realm_clans` or `realm_raids` if existing `clans`, `clan_members`, `clan_raid_contributions`, `weekly_villains` or `/api/rpg/clans` and `/api/rpg/raid` already represent the same concepts. Phase 2 should inspect and extend the existing canonical data model.

---

# 9. API contracts

All endpoints require authenticated user context. The server derives `userId` from the session/token. All mutation endpoints accept an `Idempotency-Key` header where duplicate submission could change state.

Response envelope:

```json
{
  "ok": true,
  "data": {},
  "meta": {
    "requestId": "opaque-id",
    "serverTime": "2026-12-01T12:00:00.000Z"
  }
}
```

Error envelope:

```json
{
  "ok": false,
  "error": {
    "code": "ROOM_NOT_JOINABLE",
    "message": "This room is no longer accepting participants."
  },
  "meta": { "requestId": "opaque-id" }
}
```

## 9.1 Friends

| Method | Proposed route | Purpose |
|---|---|---|
| POST | `/api/realm/friends/requests` | Send request by friend code / supported identifier |
| GET | `/api/realm/friends/requests` | List incoming/outgoing requests |
| POST | `/api/realm/friends/requests/:requestId/accept` | Accept |
| POST | `/api/realm/friends/requests/:requestId/decline` | Decline |
| GET | `/api/realm/friends` | Accepted friend list |
| DELETE | `/api/realm/friends/:friendId` | Remove |
| POST | `/api/realm/friends/:friendId/block` | Block |
| DELETE | `/api/realm/friends/:friendId/block` | Unblock |
| PATCH | `/api/realm/friends/:friendId/permissions` | Update relationship capabilities |

Prefer adapting existing `POST /api/friends` and its data model rather than duplicating it.

## 9.2 Rooms

| Method | Proposed route | Purpose |
|---|---|---|
| POST | `/api/realm/rooms` | Create room |
| GET | `/api/realm/rooms` | List caller's rooms |
| GET | `/api/realm/rooms/:roomId` | Room snapshot |
| PATCH | `/api/realm/rooms/:roomId` | Update draft settings / permitted host settings |
| POST | `/api/realm/rooms/:roomId/invites` | Invite accepted friends |
| POST | `/api/realm/rooms/join-by-code` | Join by invite code |
| POST | `/api/realm/rooms/:roomId/join` | Join invited room |
| POST | `/api/realm/rooms/:roomId/leave` | Leave |
| POST | `/api/realm/rooms/:roomId/ready` | Ready up in live room |
| POST | `/api/realm/rooms/:roomId/start` | Host starts eligible live room |
| POST | `/api/realm/rooms/:roomId/end` | Host requests early end, if permitted |
| GET | `/api/realm/rooms/:roomId/events?afterSequence=N` | Poll room event stream |
| GET | `/api/realm/rooms/:roomId/leaderboard` | Room standings |
| GET | `/api/realm/rooms/:roomId/result` | Final result / replay |

### Create room request

```json
{
  "template": "habit_war",
  "mode": "competitive",
  "timing": "async",
  "title": "7-day Ninja Discipline",
  "startsAt": "2026-12-02T00:00:00.000Z",
  "endsAt": "2026-12-09T00:00:00.000Z",
  "capacity": 6,
  "rules": {
    "eligibleCategories": ["habits", "focus"],
    "dailyPointCap": 100
  },
  "inviteeIds": ["friend-id-1", "friend-id-2"]
}
```

Server validates all fields and applies a versioned ruleset. Client cannot submit arbitrary point weights, reward amounts, user IDs or score totals.

## 9.3 Productivity event submission

| Method | Proposed route | Purpose |
|---|---|---|
| POST | `/api/realm/events/batch` | Submit queued privacy-safe completion events |
| GET | `/api/realm/events/receipts?after=...` | Fetch accepted/rejected receipts |

Request:

```json
{
  "events": [
    {
      "eventId": "stable-uuid",
      "source": "pomodoro",
      "sourceRecordId": "opaque-local-id",
      "eventType": "focus_session_completed",
      "occurredAt": "2026-12-02T08:30:00.000Z",
      "localDay": "2026-12-02",
      "durationMinutes": 25,
      "category": "focus",
      "sourceVersion": "1"
    }
  ]
}
```

Server derives `userId`; source IDs are opaque and are not rendered to friends. Batch size is capped. Duplicate event IDs return the original receipt.

## 9.4 Social feed and reactions

| Method | Proposed route | Purpose |
|---|---|---|
| GET | `/api/realm/feed?cursor=...` | Friend-only activity feed |
| POST | `/api/realm/feed/:activityId/reactions` | Add permitted reaction |
| DELETE | `/api/realm/feed/:activityId/reactions/:reactionId` | Remove reaction |

Reaction types: `cheer`, `clap`, `fire`, `support`, `congrats`. Reactions award no XP, coins, room points or LP.

## 9.5 Leaderboards

| Method | Proposed route | Purpose |
|---|---|---|
| GET | `/api/realm/leaderboards/friends?period=week` | Friends weekly board |
| GET | `/api/realm/leaderboards/category/:category?period=week` | Category ranking |
| GET | `/api/realm/leagues/me` | Current tier and position |
| GET | `/api/realm/leagues/season/:seasonId` | Season board |

Existing `/api/rpg/leaderboard?scope=friends|clan|global` remains the RPG profile/rank leaderboard unless its current implementation already supports the desired productivity ranking. Do not silently change the meaning of an existing endpoint.

## 9.6 Raids and clans

Prefer extending:
- `GET|POST /api/rpg/clans`
- `GET|POST /api/rpg/raid`
- Existing `clan_raid_contributions` and weekly villain data.

If current raid endpoint is a one-player base raid rather than a shared cooperative mission, add a separate contract:
- `POST /api/realm/raids/:raidId/join`
- `POST /api/realm/raids/:raidId/contribute`
- `GET /api/realm/raids/:raidId`
- `GET /api/realm/raids/:raidId/contributions`

Do not make a client-submitted `damage` value authoritative. The backend computes raid contribution from accepted event receipts and a versioned raid rule.

## 9.7 Realtime / polling contract

Initial version:
- Room snapshot returns `revision` and `serverTime`.
- Poll `GET /events?afterSequence=N`.
- Server returns ordered events and `nextSequence`.
- Client applies only events with a higher sequence.
- If sequence gap detected, fetch full snapshot.
- Use exponential backoff when app is backgrounded or network is poor.
- Stop polling when room is closed or screen is not active.

Later version:
- Add WebSocket / managed pub-sub channel for room events.
- Keep REST as source of truth and reconnect/resync via sequence number.
- Presence heartbeat is informational only, not score evidence.

---

# 10. Client architecture: Expo / React Native

## 10.1 Proposed structure

```text
src/
  app/
    social/
      _layout.tsx
      index.tsx
      friends/
      rooms/
      raids/
      leagues/
      activity/
      settings/
  components/
    social/
      FriendCard.tsx
      FriendRequestCard.tsx
      RoomCard.tsx
      RoomLobby.tsx
      RoomLeaderboard.tsx
      RoomProgressCard.tsx
      RoomTimeline.tsx
      LiveSessionControls.tsx
      SocialFeedItem.tsx
      LeagueTierCard.tsx
      PrivacyVisibilitySheet.tsx
  hooks/
    use-social-friends.ts
    use-realm-room.ts
    use-room-events.ts
    use-social-feed.ts
    use-realm-leaderboard.ts
  services/
    social/
      friendship-service.ts
      realm-room-service.ts
      realm-event-adapter.ts
      realm-sync-service.ts
      realm-feed-service.ts
      realm-leaderboard-service.ts
      realm-privacy-service.ts
      realm-types.ts
      realm-config.ts
```

Keep route files focused on navigation and screen composition. Put validation, persistence and business logic in services.

## 10.2 Local SQLite additions

Add only after verifying the actual migration version. Proposed tables:

- `realm_room_cache`
- `realm_room_participants_cache`
- `realm_room_event_cache`
- `realm_productivity_event_outbox`
- `realm_event_receipts`
- `realm_friend_cache`
- `realm_invite_cache`
- `realm_feed_cache`

Suggested local fields:
- server IDs and revisions,
- status,
- safe display fields,
- event ID,
- sync state,
- retry count,
- last error,
- timestamps.

Do not duplicate full personal habit/task records into social tables. Store references and safe projections only.

Use existing `sync_outbox` if its entity/action model can safely support these commands. If a dedicated outbox is required, define a clear single sync owner and avoid submitting the same event through both queues.

## 10.3 Offline behaviour

- User can browse cached friends, rooms and last-known standings.
- User can complete their normal habits/tasks/focus sessions offline.
- Local event adapter creates a stable event ID and queues a room-eligible event.
- UI shows contribution as **Pending sync**, not confirmed.
- Server later accepts, adjusts or rejects.
- Reconciliation updates room points and standings.
- If room expires before sync, server applies the room's late-event policy.
- A local clock change cannot extend the server room window.
- Never allow offline clients to settle a room or award final competitive rewards.

## 10.4 Live room presence

- `joined`, `ready`, `active`, `disconnected` are presence labels only.
- Last-seen timestamps are coarse and short-lived.
- Do not expose precise online activity to non-friends.
- No background polling when app is backgrounded unless required by a permitted system task.
- Push notifications are event-based and user-configurable.

## 10.5 Rendering and animation

- Use existing React Native components and Reanimated for room progress and lightweight battle feedback.
- Start with 2D UI, avatar cards, progress bars and event timelines.
- No requirement for Unity or 3D engine.
- Keep animations short and skippable.
- Respect reduced-motion and low-end Android performance.
- A battle animation is a visual representation of server-confirmed contribution, not the source of truth.

---

# 11. Server architecture and transaction rules

## 11.1 Service boundaries

Proposed backend modules (names are illustrative; align with current repository conventions):

- `realm-friendship-service`
- `realm-room-service`
- `realm-invite-service`
- `realm-event-validation-service`
- `realm-scoring-service`
- `realm-settlement-service`
- `realm-feed-service`
- `realm-leaderboard-service`
- `realm-moderation-service`

Route handlers should be thin:
1. authenticate,
2. parse and validate request,
3. call service,
4. return typed response.

## 11.2 Atomic operations

Use MongoDB transactions where supported or conditional writes with unique indexes for:
- room join + participant insertion,
- event receipt + room contribution,
- room finalization + reward ledger creation,
- league point settlement,
- invite acceptance,
- clan contribution.

Unique indexes are mandatory safeguards, not optional performance improvements.

## 11.3 Idempotency

Use:
- `(userId, eventId)` for event receipt.
- `(roomId, userId, eventId)` for room contribution.
- `(roomId, userId)` for participant membership.
- `(roomId, settlementVersion)` for final settlement.
- `(userId, idempotencyKey)` for reward commands.
- `(seasonId, userId)` for league entry.

A duplicate request returns the original outcome. It must never grant duplicate score or rewards.

## 11.4 Rule versioning

Every room stores immutable:
- `ruleVersion`
- `scoringConfigVersion`
- `rewardConfigVersion`

Do not recalculate an active room using a newly deployed scoring config. New rules apply to newly created rooms or explicitly versioned future rounds.

---

# 12. Anti-cheat, integrity and abuse prevention

## 12.1 Trust boundaries

The client is untrusted. Never accept these as authoritative:
- score total,
- room points,
- XP or coins,
- boss damage,
- match winner,
- challenge completion ratio,
- participant count,
- room end time,
- reward amount,
- proof approval.

The client submits source event references and supporting metadata. The server decides eligibility and score.

## 12.2 Validation checks

For every event:
- authenticated user owns the source record or valid receipt;
- event ID has not been used;
- source completion exists or can be verified;
- timestamp is within acceptable bounds;
- room was active for the event time;
- participant had joined before event occurrence;
- event type is allowed by room template;
- event has not exceeded per-event/daily/category caps;
- duration is plausible and meets minimum rules;
- source record was not reversed/deleted where that invalidates credit;
- user is not blocked or removed from the room;
- reward/score config version matches the room snapshot.

## 12.3 Anti-farming

- One score contribution per source completion ID.
- No points for room opens, app opens, invitation spam, presence, reactions or repeated animations.
- Daily event caps and diminishing returns.
- Minimum valid focus duration and valid start/finish state.
- Brain-game score validation against game rules.
- Verification proof can contribute only after approved verification.
- Wellness events use bounded generic milestones; do not score sensitive measurements.
- Do not allow multiple source hooks to emit two social events for one completion.
- Exclude cancelled, reversed or test/demo records.
- Flag suspicious repeated timing patterns for review, not automatic public accusation.

## 12.4 Live-room integrity

- Server owns start/end timestamps and room epoch.
- Ready status does not generate points.
- Client timer is display-only.
- Reconnect uses server snapshot and sequence cursor.
- Host cannot alter scoring rules after lock.
- Host cannot remove a participant to erase their accepted contribution.
- Disconnect grace period is configurable.
- If server-side session validation fails, the event is pending or rejected; do not invent offline live proof.

## 12.5 Abuse and moderation

- Block, mute, report and leave-room actions.
- Invite and reaction rate limits.
- Join-code attempt throttling.
- Room title/content length limits and sanitization.
- User-controlled feed mute.
- No open global chat in MVP.
- No location sharing.
- No direct messages required for first release.
- Moderation audit log for room removals and disputes.
- A user can report a room or participant without exposing their private activity records.

---

# 13. Privacy, consent and data retention

Default visibility is friends-only, with server-side enforcement on every profile, room, feed and leaderboard query.

## 13.1 Consent model

- Users must accept a friend request before friend progress is visible.
- Room participation requires explicit join/accept action.
- Room creation discloses which categories contribute to score.
- Habit/task titles remain private.
- Users can leave a room and revoke future sharing; already-settled historical results may remain as anonymized or minimal records according to the published retention policy.
- Users can disable friend activity feed generation.
- Push notifications can be disabled per category.

## 13.2 Data minimization

Store only what the room needs:
- opaque event ID,
- generic event type/category,
- validated timestamp/day,
- bounded duration/difficulty band,
- score contribution and rule version.

Do not copy sensitive source data into MongoDB social collections.

## 13.3 Retention proposal

- Invite tokens: expire after configured lifetime.
- Presence: retain only short-lived last-seen state.
- Feed events: configurable retention (for example, 90 days), then delete or aggregate.
- Room replay events: retain according to user-visible product policy.
- Security/audit records: retain only as long as needed for abuse investigation and legal obligations.
- Account deletion: remove or anonymize social data and invalidate outstanding invites/tokens, subject to legal retention requirements.

Publish a clear privacy notice before launch. Confirm applicable Indian DPDP requirements and age-related obligations with qualified counsel before enabling social features for minors.

---

# 14. UX flows

## 14.1 Create a challenge room

1. User opens Social Realm → Rooms → Create.
2. Selects Competitive, Cooperative or Team vs Team.
3. Selects a template: Habit War, Focus Duel, Task Rush, Streak Survival, All-Rounder, Co-op Mission or Live Training.
4. Selects Async or Live.
5. Selects duration / start time.
6. Chooses categories and sets personal target mapping.
7. Sees a privacy preview: what friends see and what stays private.
8. Invites accepted friends.
9. Reviews room rules and creates.
10. Invitees receive in-app/push invitation.
11. Room lobby shows accepted, pending and declined participants.
12. At start, room locks its rules and begins.

## 14.2 Join an asynchronous room

1. Open invitation.
2. View room type, duration, categories, points rules and participant list.
3. Accept or decline.
4. Map personal habits/tasks to the allowed categories.
5. Complete normal LifeOS activities.
6. Room progress updates after server acceptance.
7. View standings and milestones.
8. At end, view results and rematch.

## 14.3 Join a live room

1. Open invite or scheduled room.
2. Join lobby.
3. Review activity and privacy details.
4. Mark Ready.
5. Server starts room at agreed time.
6. Shared timer / presence display appears.
7. Each user's actual focus/training completion is validated independently.
8. Reconnect if needed; fetch missed room events.
9. Room settles and shows result.

## 14.4 Co-op raid

1. User opens Raids and joins current friend/clan raid.
2. Server returns boss state, phase and allowed mission categories.
3. User selects a mission.
4. Completes normal activity.
5. Accepted event receipt contributes server-computed damage.
6. Boss HP and contribution board update.
7. Group reaches phase/defeat milestone.
8. Server settles individual and group rewards.
9. Replay shows each contribution without exposing source titles.

## 14.5 Friend leaderboard

1. Open Leagues.
2. Server resolves accepted friends and privacy permissions.
3. Show weekly productivity categories and rank.
4. Tapping a friend opens only their permitted profile projection.
5. User can send cheer or challenge.
6. User cannot inspect private habit/task records.

## 14.6 Leave, block or report

- Leave room: stops future contribution; previously accepted contributions remain in room history.
- Block participant: immediately hides their profile/feed, blocks new invites and triggers room policy for existing shared rooms.
- Report: creates a moderation case with room ID and safe event references, not private source content.
- Delete friendship: removes friend visibility and future invitations.

---

# 15. Notifications and social engagement

Notification categories:
- Friend request received.
- Challenge invitation.
- Room starting soon.
- Friend completed a shared milestone.
- Room milestone reached.
- Your turn / contribution opportunity in a co-op raid.
- Challenge result available.
- Weekly league settled.

Rules:
- Rate-limit repeated notifications.
- Batch low-priority updates.
- Quiet hours respected.
- No shame language.
- No notifications for private health, finance, blocker breach or missed habit details.
- Push content uses generic wording; sensitive details require opening the app.
- User can mute individual rooms, friends or categories.

Suggested social reactions: Cheer, Clap, Fire, Support, Congrats. Reactions do not award score.

---

# 16. Analytics and success metrics

Measure product health without collecting private activity content.

Core metrics:
- Friend request acceptance rate.
- Percentage of users with at least one accepted friend.
- Room creation → invite → join conversion.
- Room completion rate.
- Async vs live room adoption.
- Average active participants per room.
- Repeat room creation / rematch rate.
- Valid contribution events per participant.
- Co-op mission completion rate.
- Weekly friend leaderboard return rate.
- Notification opt-out and mute rates.
- Disputes, rejected events and anti-cheat flags.
- App crash/performance impact while room is active.

North-star candidate: **weekly users completing at least one real-life productivity action in a friend or co-op challenge**, not minutes spent inside Social Realm.

Guardrail metrics:
- No increase in missed or abandoned productivity sessions due to game mechanics.
- No increase in notification disable rate from excessive social alerts.
- No disproportionate score advantage from high habit count or paid equipment.
- Low duplicate reward rate (target zero).
- Low privacy incident rate (target zero).

---

# 17. Phased implementation roadmap

Build in increments. Each phase must pass its exit gate before expanding.

## Phase 0 — Source audit and compatibility (required)

Tasks:
- Inspect current friend schema and `/api/friends`.
- Inspect `/api/rpg/*`, `/api/arena/room/*`, `/api/brain-games/rooms`.
- Inspect `online-arena-service.ts`, `arena-multiplayer-service.ts`, `friend-duel-engine.ts`, `challenge-engine.ts`, `battle-arena-service.ts`.
- Trace current authentication and user ID mapping.
- Inspect MongoDB models, indexes and deployment constraints.
- Inspect SQLite migration runner and resolve `CURRENT_DB_VERSION` vs `user_version` discrepancy.
- Trace one habit, task and Pomodoro completion end-to-end; identify the exact point after persistence where a social event can be emitted.
- Verify no duplicate wallet reward paths.
- Add tests around existing friend duel and room relay behaviour.
- Define a feature flag `social_realm_enabled`.

**Exit gate:** source map, reuse/extend decision for each existing model and endpoint, migration plan, passing baseline tests.

## Phase 1 — Friends and privacy foundation

Build:
- Friend request and acceptance flows.
- Accepted friends list.
- Remove, mute, block and report.
- Friend-only profile projection.
- Privacy permissions.
- Server-side authorization tests.

**Exit gate:** user A cannot read user B's private profile/progress without accepted friendship and permission. Blocking prevents new access immediately.

## Phase 2 — Async room MVP

Build:
- Room create, invite, join, leave and list.
- Habit War, Focus Duel and Task Rush.
- Room lifecycle and immutable rule snapshots.
- SQLite room cache and offline outbox.
- Room standings and result page.
- REST polling by sequence number.
- Server-authoritative score.

**Exit gate:** two to twelve friends can complete a room without being online together; duplicate/offline event submissions do not duplicate points.

## Phase 3 — Productivity event adapter and reconciliation

Build:
- `ProductivityEvent` contract.
- Habit/task/focus source adapters.
- Stable event IDs.
- Local outbox integration.
- Server receipt validation.
- Pending/accepted/rejected UI.
- Privacy-safe feed event generation.

**Exit gate:** a single real-life completion grants personal rewards once and room points at most once. Source titles never leave the private feature store.

## Phase 4 — Social feed and friend leagues

Build:
- Friend activity feed.
- Reactions.
- Friends weekly leaderboard.
- Category rankings.
- League tier snapshots and weekly settlement.
- Notification preferences and batching.

**Exit gate:** all feed and leaderboard queries enforce friendship/block/visibility permissions; reactions cannot farm score.

## Phase 5 — Live rooms

Build:
- Lobby and ready states.
- Server start/end epoch.
- Shared timer and presence.
- Live Training and live Focus Duel.
- Polling optimization and reconnect recovery.
- Live room disconnect grace period.

**Exit gate:** reconnecting clients recover canonical state; presence and client timers cannot create score.

## Phase 6 — Cooperative raids and clan integration

Build:
- Reuse current weekly villain / clan contribution model where valid.
- Co-op room mission.
- Individual contribution + group target.
- Boss phase display.
- Group and personal reward settlement.
- Clan mission board.

**Exit gate:** server-computed contributions are idempotent; no member can submit arbitrary damage; one inactive member cannot erase others' earned rewards.

## Phase 7 — Tournaments, team-vs-team and social world expansion

Build:
- 4/8/16 player tournaments.
- Team vs team rooms.
- Friend-world visits and safe gifts if the existing land system is ready.
- Seasonal events.
- More challenge templates after telemetry supports them.

**Exit gate:** tournament bracket and settlement are deterministic, auditable and resistant to collusion/duplicate submissions.

---

# 18. Recommended first release scope

Do not launch every multiplayer idea at once. First release should contain:

1. Friends and privacy.
2. Create/invite/join room.
3. Async Habit War.
4. Async Focus Duel.
5. Async Task Rush.
6. Friends-only room leaderboard.
7. Basic friend activity feed with reactions.
8. Result screen and rematch.
9. Offline pending event sync.
10. Server-authoritative score and duplicate protection.

Defer:
- Live room presence,
- clan-wide social chat,
- global public profiles,
- gifts with economic value,
- tournaments,
- world visits,
- complex 3D battle animations.

This gives users a complete social loop with manageable backend complexity.

---

# 19. Testing strategy and acceptance criteria

## Unit tests
- Score normalization and caps.
- Rule version immutability.
- Habit rest-day handling.
- Focus duration and daily cap.
- Task difficulty mapping.
- Tie-break determinism.
- League settlement.
- Duplicate event ID rejection.
- Privacy-safe payload serialization.

## Integration tests
- Friend request → accept → private profile access.
- Block → room invite rejected.
- Create room → invite → join → complete event → standings update.
- Offline completion → outbox → sync → receipt → score reconciliation.
- Duplicate batch replay → one contribution.
- Room end → one settlement.
- Existing personal reward path still executes once.
- Existing Friend Castle Duel replay still works.
- Existing brain-game room relay still works.

## Security tests
- User cannot submit another user's event.
- User cannot join a room without invitation/friend eligibility.
- User cannot read room details after removal/block where policy denies access.
- Client-supplied score/reward/damage values are ignored.
- Invite code brute force is rate-limited.
- Feed cannot expose private task/habit titles.
- Leaderboard only includes eligible friends.
- Room owner cannot change rules after lock.

## Mobile tests
- Android low-memory device.
- App background/foreground while room active.
- Network loss and reconnect.
- Duplicate taps.
- Device clock changed.
- Timezone/daylight boundary.
- Push permission denied.
- Reduced-motion setting.
- App killed during pending sync.

## Definition of done
- Existing personal XP, wallet, villain, chest, mastery and castle progression are unchanged except for explicitly tested compatible improvements.
- One source completion cannot create duplicate personal or social rewards.
- All social reads are authorized server-side.
- Offline contributions reconcile correctly.
- Async rooms work end-to-end.
- Live room presence never acts as proof of productivity.
- Room rules are versioned and immutable after start.
- No private habit/task/health/finance/blocker content appears in social responses.
- `npx expo lint` passes.
- `npx tsc --noEmit` passes.
- Backend tests and migration checks pass.
- Feature flag supports staged rollout and emergency disable.

---

# 20. Architecture overview

```mermaid
flowchart TB
  subgraph App["Expo / React Native"]
    UI["Social Realm UI"]
    FRIENDS["Friendship Service"]
    ROOMS["Realm Room Service"]
    ADAPTER["Productivity Event Adapter"]
    SYNC["Realm Sync Service"]
    CACHE["SQLite Cache + Outbox"]
  end

  subgraph Existing["Existing NeuroNinja Core"]
    LIFEOS["Habits / Tasks / Deep Work / Games"]
    VILLAIN["Villain Engine"]
    UNIFIED["Unified Gamification Engine"]
    WALLET["Wallet Service"]
    DUEL["Friend Duel Engine"]
    ONLINE["Online Arena Service"]
  end

  subgraph Backend["Vercel API / MongoDB"]
    AUTH["Auth + Authorization"]
    FRIENDAPI["Friendship API"]
    ROOMAPI["Room API"]
    VALIDATOR["Event Validation"]
    SCORE["Scoring Service"]
    SETTLE["Settlement Service"]
    FEED["Feed + Leaderboards"]
    DB[("MongoDB")]
  end

  LIFEOS --> VILLAIN
  LIFEOS --> UNIFIED
  UNIFIED --> WALLET
  LIFEOS --> ADAPTER
  DUEL --> ONLINE
  UI --> FRIENDS
  UI --> ROOMS
  FRIENDS --> FRIENDAPI
  ROOMS --> CACHE
  ADAPTER --> CACHE
  CACHE --> SYNC
  SYNC --> AUTH
  AUTH --> FRIENDAPI
  AUTH --> ROOMAPI
  AUTH --> VALIDATOR
  VALIDATOR --> SCORE
  SCORE --> DB
  ROOMAPI --> DB
  FRIENDAPI --> DB
  SCORE --> SETTLE
  SETTLE --> DB
  FEED --> DB
  ONLINE --> ROOMAPI
```

---

# 21. Final engineering rules

1. Extend existing NeuroNinja services; do not create a parallel progression economy.
2. The personal reward path runs once. Social Realm receives a separate privacy-safe event.
3. Existing Friend Castle Duels and brain-game room relay are preserved and integrated, not replaced.
4. Server-authoritative scoring, membership, room timing and rewards.
5. Friend-only visibility is enforced on the server, not merely hidden in the UI.
6. Async rooms are the first release; live rooms are added after the event pipeline is reliable.
7. REST + polling is the documented initial transport; WebSocket is a later decision.
8. Use stable event IDs, unique indexes, idempotency and immutable rule versions.
9. Keep private habit/task details and sensitive LifeOS domains out of social payloads.
10. Reward real-life productivity more than app engagement.
11. Resolve actual schema and migration discrepancies from source before implementation.
12. Roll out behind feature flags with tests and telemetry.

**Final product direction:** NeuroNinja becomes a friendly multiplayer productivity RPG where friends can compete asynchronously, train together live, complete shared missions, defeat bosses as a team and celebrate each other's real-life progress—without exposing private personal data or turning the app itself into a distraction.
