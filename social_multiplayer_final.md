# NeuroNinja Social Multiplayer — Final Product & Technical Architecture

**Status:** Finalized architecture  
**Stack:** Expo SDK 58, React Native 0.88, TypeScript, Expo Router, SQLite, MongoDB, Vercel API  
**Decisions:** Competitive + cooperative; asynchronous + live rooms; friends-only progress visibility by default.

> **Product promise: Become better together.** Real-life productivity creates game progress. Friends turn that progress into friendly competition, cooperation and shared achievements.

**Source boundary:** Existing app facts below come from the uploaded NeuroNinja architecture documents. New `/api/realm/*` contracts, collections and scoring rules are proposals. Inspect the actual repository and deployed backend before implementation.

---

## 1. Final decisions

| Area | Decision |
|---|---|
| Multiplayer | Competitive, cooperative and team-vs-team |
| Room timing | Async and live |
| Visibility | Friends only by default |
| Personal progression | Existing XP, wallet, mastery, villains and castle remain canonical |
| Room score | Separate, bounded, non-spendable points |
| League score | Weekly/seasonal ranking, separate from lifetime XP |
| Reward authority | Backend validates and settles |
| Offline | SQLite cache + existing `sync_outbox` |
| Initial transport | REST + polling; WebSocket later if justified |
| Social data | Privacy-safe summaries, never raw LifeOS records |

A friend may see selected aggregate progress, but must not automatically see private habit names, task titles, notes, finance data, health measurements, app usage, blocker breaches, journal content or schedules.

## 2. Existing architecture: preserve and extend

The uploaded docs describe:
- Expo SDK `~58.0.23`, React Native `0.88.1`, TypeScript and Expo Router.
- `NinjaProvider`, `NinjaAlertProvider`.
- SQLite `neuroninja_lifeos.db`, migration history documented through v1–v19, and `sync_outbox`.
- Remote base `https://neuroninja.vercel.app/api/*`.
- HTTPS `fetch()` for current API calls; no existing WebSocket transport was established in the reviewed docs.
- New screens under `src/app/`; components, hooks, contexts and services outside it.
- Migrations in `src/services/database/migrations.ts`.
- Required checks: `npx expo lint`, `npx tsc --noEmit`.

### Existing engines and integration responsibilities

| Existing module | Documented role | Social Realm integration |
|---|---|---|
| `villain-engine.ts` / `villainEngine` | Daily/weekly villains, damage and counter-damage | Keep personal villain combat; do not award its rewards again |
| `unified-gamification-engine.ts` | Personal action damage, XP, coins, Castle Stone, mastery, boss HP, chests, equipment/building effects | Remains canonical personal progression/reward orchestrator |
| `wallet-service.ts` | Coins, XP wallet, transaction ledger, daily bonus, escrow | Remains canonical wallet |
| `challenge-engine.ts` | Habit, arena, Pomodoro and detox challenge evaluation | Reuse/adapt for source evaluation; avoid double credit |
| `battle-arena-service.ts` | Accountability arenas and participant leaderboard | Preserve its current domain meaning |
| `friend-duel-engine.ts` | Asynchronous five-turn friend castle siege and replay | Preserve; integrate as a separate duel mode |
| `online-arena-service.ts` | RPG sync, profile, leaderboard, clans, raid and friend calls | Extend compatibly |
| `arena-multiplayer-service.ts` | Existing brain-game room relay | Reuse for brain-game rooms |

Existing productivity hooks documented:
- Habits: `villainEngine.dealDamage('habit', 50, title)`.
- Tasks: `villainEngine.dealDamage('task', 40, title)`.
- Pomodoro: duration-scaled damage and existing wallet rewards.
- Brain games: `ArenaEngine.recordScore(...)` and existing rewards.
- Wellness/body: existing hydration, fasting, nutrition, breathwork and check-in hooks.
- Finance: existing `unifiedGamificationEngine` and finance mastery hooks.
- Blocker breach: `villainEngine.takeCounterDamage(...)`; never expose breach records socially.
- Verification: approved proof can award existing personal rewards.

**Non-negotiable:** Social Realm receives a separate privacy-safe event after a source completion succeeds. It must not call `dealDamage`, `creditCoins` or `creditXP` again for that same completion.

### Existing APIs documented

- `POST /api/rpg/sync`
- `GET /api/rpg/leaderboard?scope=global|clan|friends`
- `GET /api/rpg/profile/:id`
- `POST /api/rpg/raid`, `GET /api/rpg/raid`
- `GET|POST /api/rpg/clans`
- `POST /api/friends`
- `POST /api/brain-games/rooms`
- Existing brain-game relay: `/api/arena/room/create`, `/api/arena/room`, `/api/arena/room/join`, `/api/arena/room/score`

Reuse matching endpoints and models. `/api/realm/*` below is a proposed namespace, not a claim that those routes already exist.

### Required source audit

The docs report `CURRENT_DB_VERSION = 10` while migration blocks reportedly run through `PRAGMA user_version = 19`. Resolve this discrepancy from the real migration runner before adding a migration. Also inspect actual MongoDB models, route handlers, auth middleware, user ID mapping, friend data, and deployed endpoint status. Do not create duplicate friends/clans/raids/rooms collections if equivalents already exist.

---

## 3. Social Realm product structure

Add a Social Realm destination without removing Dojo, Armory, Gates, LifeOS, Analytics or Settings.

Suggested tabs:
- **Home:** active rooms, invitations, friend activity, weekly summary.
- **Friends:** friend requests, list, profiles, privacy controls.
- **Rooms:** create, join, active and completed rooms.
- **Raids:** co-op boss, team missions and contributions.
- **Leagues:** friend leaderboard, category rankings and weekly tiers.

Suggested Expo Router paths (check for collisions first):
`/social`, `/social/friends`, `/social/friends/[friendId]`, `/social/rooms`, `/social/rooms/create`, `/social/rooms/[roomId]`, `/social/rooms/[roomId]/result`, `/social/raids`, `/social/leagues`, `/social/activity`, `/social/settings`.

### Friend profiles

Friends can see only:
- Display name, avatar, optional status.
- Ninja rank/title and selected badges.
- Selected cosmetic/castle preview.
- Aggregate shared progress and active challenges.
- Friend-safe achievements.

Never expose by default:
- Habit/task titles or descriptions.
- Journal, notes, reminders or calendar details.
- Finance transactions, balances or categories.
- Health measurements, medical details, cycle data or mental-health logs.
- App usage, blocked app names, breach records or screen-time details.
- Proof photos or attachments unless a particular challenge explicitly requires and the user approves sharing.

---

## 4. Friends and permissions

Friend lifecycle:

`REQUESTED → ACCEPTED → MUTED / BLOCKED / REMOVED`

Rules:
1. Request by friend code or exact username; do not reveal whether arbitrary emails have accounts.
2. Friendship requires acceptance.
3. Either side can mute, remove or block.
4. Block immediately prevents profile/feed access, room invites, reactions and new challenge creation between those users.
5. Room participation requires an explicit join/accept action.
6. A user can decline an invitation without affecting friendship.
7. Rate-limit requests and invitations.

Relationship capabilities:
`canViewProfile`, `canViewSharedProgress`, `canInviteToRoom`, `canSendGift`, `canVisitWorld`, `canSendReaction`.

Default profile visibility is friends-only. Public profile discovery is not part of this decision; add it only as a separate opt-in product change.

---

## 5. Room system

A room is the multiplayer container: template + mode + timing + participants + rules + event ledger + standings + settlement.

### Modes
- **Competitive:** players/teams compete on normalized challenge score.
- **Cooperative:** everyone contributes to a shared target; individual contribution remains visible.
- **Team vs team:** two or more teams compete with normalized per-player contributions, not raw team size.

### Timing
**Asynchronous**
- Players complete activities at their own time during the room window.
- No simultaneous presence required.
- Best for habit wars and multi-day challenges.
- Standings update on refresh/poll.

**Live**
- Scheduled or immediate lobby with ready-up and server-defined start/end.
- Suitable for shared focus sessions, training rounds and synchronous brain games.
- Presence is informational, not proof of productivity.
- A brief disconnect must not erase accepted progress.

**Transport:** first release uses REST + polling while a room screen is active. Do not call it WebSocket realtime. Add WebSocket/managed pub-sub later if measured needs justify it. REST remains source of truth.

### Lifecycle

`DRAFT → OPEN → LOCKED → ACTIVE → SETTLING → COMPLETED`

Terminal alternatives: `CANCELLED`, `EXPIRED`, `DISPUTED`, `ARCHIVED`.

1. Host creates draft and selects template.
2. Server validates eligibility and room settings.
3. Host invites accepted friends or generates a private invite code.
4. Invitees join; server checks membership, capacity, friendship and block state.
5. At start, server locks participant roster and rule version.
6. Valid productivity events are attributed to room participants.
7. Server computes scores.
8. Room ends by schedule or permitted host action.
9. Server settles exactly once.
10. Result/replay is immutable; corrections are appended as adjustments.

Suggested launch limits (server-configurable):
- 2–12 participants; 2–4 teams.
- Async default 1–7 days, max 30 days.
- Live 5–120 minutes.
- Invite expires after 24 hours.
- Max 10 active rooms/user.
- Poll every 5–10 seconds only while active screen is visible; back off in background.

---

## 6. Room templates and rules

| Template | Gameplay | Integrity rule |
|---|---|---|
| **Habit War** | Friends compare completion consistency over 3/7/14 days | Habit names private; respect scheduled days/rest days; cap daily points |
| **Focus Duel** | Async focus windows or live shared Pomodoro | Only completed valid Deep Work sessions count; no idle timer points |
| **Task Rush** | Complete selected personal tasks before deadline | Titles private; task creation/reopening/toggle cannot score twice |
| **Streak Survival** | Maintain selected habit frequency | Score eligible scheduled days, not calendar days blindly; comeback allowed |
| **All-Rounder** | Habits + focus + tasks + learning | Category weights capped; one category cannot dominate |
| **Brain Game Duel** | Compete on validated game result | Reuse existing arena room relay where possible |
| **Friend Castle Duel** | Existing five-turn castle siege | Preserve `friend-duel-engine.ts`; separate from productivity room scoring |
| **Co-op Mission** | Group completes shared target | Individual contribution and group target both tracked |
| **Live Training** | Shared scheduled session, timer and presence | Presence alone scores zero; personal completion validated independently |
| **Team Tournament** | 4/8/16 player bracket, async or live | Rules locked before bracket begins; deterministic byes/no-shows |

### Habit War detail
Each player maps their own private habits to allowed categories. One player may select reading/exercise; another may select coding/meditation. Compare normalized completion ratio and eligible-day consistency, not raw habit count. Rest days are not failures.

### Focus Duel detail
Use the existing Deep Work engine's finalized session. Minimum duration, pause policy and daily cap are server-configured. Intent/title is private unless explicitly shared.

### Task Rush detail
Only completion scores. Use server-defined difficulty bands. Overdue tasks do not cause negative points.

### Co-op detail
Participants have individual targets. Team progress is normalized by target and capped per participant. One inactive member cannot erase rewards already earned by others.

---

## 7. Scoring and rewards

Keep five score domains separate:

1. **Personal progression:** existing XP, coins, Castle Stone, Soul Shards, Stamina and mastery.
2. **Room Points (RP):** score for one room; non-spendable.
3. **League Points (LP):** weekly/seasonal competition.
4. **Contribution Score (CS):** individual co-op contribution.
5. **Achievements:** badges/history, not currency.

### Initial configurable room point values

| Event | RP | Conditions |
|---|---:|---|
| Scheduled habit completion | 20 | Once per occurrence |
| Important task completion | 25 | Server-mapped difficulty |
| Standard task completion | 15 | Completion only |
| Valid 25-min focus block | 30 | Valid completed session |
| Valid 50-min focus block | 60 | Subject to diminishing returns/cap |
| Valid brain-game result | 10–30 | Validated difficulty/result |
| Daily target met | +20 | Once per local day |
| 3-day consistency milestone | +30 | Once per challenge |
| 7-day consistency milestone | +70 | Once per challenge |
| Team milestone | +10–50 | Versioned shared target |
| Cheer/reaction | 0 | No score farming |

These are proposed starting values, not existing game economy values.

### Normalization

`completionRatio = min(eligibleCompleted / eligibleTarget, 1)`

`consistencyScore = completionRatio × categoryWeight × 100`

Use normalized completion, eligible-day consistency, bounded difficulty and category balance. Do not use raw counts alone.

Focus scoring uses validated blocks and diminishing returns. After a configured per-day cap, further focus minutes grant no additional room points that day.

### Competitive ranking
1. Normalized room score.
2. Eligible days with progress.
3. Completed milestones.
4. Earliest final-score timestamp only if a deterministic tie-break is necessary.
5. Otherwise declare a tie.

Never use paid purchases, weapon multipliers, castle level or equipment power as a tie-breaker.

### League settlement (proposed)
- Room win: +20 LP.
- Draw: +10 LP.
- Valid participation: +5 LP.
- Co-op completion: +10 LP.
- Co-op contribution bonus: +0–10 LP.
- Tournament placement: capped bonus.
- Ordinary inactivity does not automatically deduct LP.

Weekly tiers: Bronze, Silver, Gold, Platinum, Diamond, Shadow. Reset or use a bounded seasonal window so early users cannot dominate permanently.

### Rewards
Prefer cosmetics, titles, badges, avatar effects and castle decorations. Existing wallet rewards are allowed only through the canonical backend reward path with a unique idempotency key. No reward for creating a room, sending invites, opening screens, presence or reactions. Participation rewards require at least one valid contribution.

---

## 8. Productivity event architecture

### Privacy-safe event contract

```ts
type ProductivityEvent = {
  eventId: string; // stable UUID created once at source completion
  source: 'habit' | 'task' | 'pomodoro' | 'brain_game' | 'wellness';
  sourceRecordId: string; // opaque reference, never shown to friends
  eventType:
    | 'habit_completed'
    | 'task_completed'
    | 'focus_session_completed'
    | 'brain_game_completed'
    | 'wellness_goal_completed';
  occurredAt: string;
  localDay: string;
  durationMinutes?: number;
  difficultyBand?: 'easy' | 'standard' | 'challenging';
  category?: 'habits' | 'focus' | 'tasks' | 'learning' | 'wellness';
  sourceVersion: string;
  proofRef?: string; // opaque verified receipt, never raw media
};
```

The server derives `userId` from authenticated context. Do not include titles, descriptions, notes, finance values, health measurements, app names or raw proof attachments.

### Event flow
1. Feature service persists completion locally.
2. Existing personal reward flow executes once.
3. Adapter creates stable event ID.
4. SQLite writes event and outbox command in one transaction.
5. UI may show **Pending sync** contribution.
6. Sync submits event to backend.
7. Backend validates ownership, event ID, room membership, schedule, caps and rule version.
8. Backend writes accepted receipt and room contribution atomically.
9. Client reconciles accepted/rejected/adjusted receipt.
10. Any correction is appended; never silently rewrite ledger history.

### Source integration

| Source | Existing owner | New adapter hook |
|---|---|---|
| Habits | `habit-service.ts` + current reward path | Emit after successful completion transaction |
| Tasks | `task-engine.ts` + current reward path | Emit after first valid completion |
| Focus | `deep-work-engine.ts` | Emit finalized valid duration |
| Brain games | `arena-engine.ts` / existing room relay | Attach validated game-result reference |
| Wellness | Existing body/health engines | Optional generic milestone only; no measurements |
| Verification | Verification engine/service | Attach accepted proof receipt only |
| Friend Castle Duel | `friend-duel-engine.ts` | Optional room reference/replay |

The social adapter must not invoke personal reward methods. The originating feature already owns them.

---

## 9. Proposed MongoDB schemas

**All collections below are proposals.** Inspect existing models first and reuse equivalent collections. Do not create duplicate friends, clans, raids, rooms or leaderboard models.

### 9.1 `friendships`

```ts
{
  _id: ObjectId,
  userLow: ObjectId, userHigh: ObjectId, // sorted pair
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
  createdAt: Date, acceptedAt?: Date, updatedAt: Date
}
```
Indexes: unique `{userLow:1,userHigh:1}`; `{userLow:1,status:1,updatedAt:-1}`; `{userHigh:1,status:1,updatedAt:-1}`. Normalize pair ordering before writes.

### 9.2 `realm_rooms`

```ts
{
  _id: ObjectId, createdBy: ObjectId,
  roomCodeHash?: string,
  title: string,
  template: 'habit_war'|'focus_duel'|'task_rush'|'streak_survival'|
    'all_rounder'|'brain_game_duel'|'friend_castle_duel'|
    'coop_mission'|'live_training'|'team_tournament',
  mode: 'competitive'|'cooperative'|'team_vs_team',
  timing: 'async'|'live',
  visibility: 'invited_friends',
  status: 'draft'|'open'|'locked'|'active'|'settling'|'completed'|
    'cancelled'|'expired'|'disputed'|'archived',
  capacity: number, teamCount?: number,
  startsAt: Date, endsAt: Date, joinClosesAt: Date,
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
  participantIds: ObjectId[], currentRevision: number,
  createdAt: Date, updatedAt: Date, settledAt?: Date
}
```
Indexes: `{participantIds:1,status:1,endsAt:1}`, `{createdBy:1,createdAt:-1}`, `{status:1,startsAt:1}`; unique sparse `{roomCodeHash:1}`. Persist only a hash of invite codes.

### 9.3 `realm_room_participants`

```ts
{
  _id: ObjectId, roomId: ObjectId, userId: ObjectId,
  role: 'host'|'participant'|'moderator',
  status: 'invited'|'joined'|'ready'|'active'|'left'|'removed',
  teamId?: ObjectId, joinedAt?: Date, readyAt?: Date, leftAt?: Date,
  score: {
    roomPoints: number, normalizedScore: number,
    contributionScore: number, acceptedEventCount: number,
    eligibleDays: number, completedDays: number
  },
  lastSeenAt?: Date,
  result?: { rank?: number, outcome?: 'win'|'draw'|'loss'|'completed'|'participated',
             rewardReceiptId?: ObjectId }
}
```
Indexes: unique `{roomId:1,userId:1}`, `{userId:1,status:1,joinedAt:-1}`, `{roomId:1,'score.roomPoints':-1}`.

### 9.4 `realm_productivity_events`

```ts
{
  _id: ObjectId, eventId: string, userId: ObjectId,
  source: string, sourceRecordHash: string, eventType: string,
  occurredAt: Date, receivedAt: Date, localDay: string,
  durationMinutes?: number, difficultyBand?: string, category?: string,
  validationStatus: 'accepted'|'rejected'|'adjusted',
  validationReasons?: string[], sourceVersion: string, ruleVersion: string
}
```
Indexes: unique `{userId:1,eventId:1}`, `{userId:1,occurredAt:-1}`, `{validationStatus:1,receivedAt:1}`. No raw personal content.

### 9.5 `realm_room_contributions`

```ts
{
  _id: ObjectId, roomId: ObjectId, participantId: ObjectId,
  userId: ObjectId, productivityEventId: ObjectId, eventId: string,
  eventType: string, pointsAwarded: number, normalizedValue: number,
  scoringConfigVersion: string, acceptedAt: Date, adjustmentOf?: ObjectId
}
```
Indexes: unique `{roomId:1,userId:1,eventId:1}`, `{roomId:1,userId:1,acceptedAt:-1}`, `{roomId:1,pointsAwarded:-1}`.

### 9.6 `realm_room_invites`

```ts
{
  _id: ObjectId, roomId: ObjectId, inviterId: ObjectId, inviteeId: ObjectId,
  status: 'pending'|'accepted'|'declined'|'expired'|'revoked',
  tokenHash?: string, expiresAt: Date, createdAt: Date, respondedAt?: Date
}
```
Indexes: `{inviteeId:1,status:1,createdAt:-1}`, unique `{roomId:1,inviteeId:1}`, TTL `{expiresAt:1}` if retention requirements allow.

### 9.7 `realm_room_events`

Append-only replay/timeline:
```ts
{
  _id: ObjectId, roomId: ObjectId, sequence: number,
  actorId?: ObjectId,
  type: 'room_created'|'participant_joined'|'participant_left'|
    'room_started'|'progress_accepted'|'milestone_reached'|
    'team_progress'|'room_completed'|'reward_settled'|'moderation_action',
  publicPayload: Record<string, unknown>, createdAt: Date
}
```
Indexes: unique `{roomId:1,sequence:1}`, `{roomId:1,createdAt:1}`. Payload must be privacy-safe.

### 9.8 `realm_league_seasons`

```ts
{ _id:ObjectId, seasonKey:string, startsAt:Date, endsAt:Date,
  status:'scheduled'|'active'|'settling'|'completed',
  rulesVersion:string, createdAt:Date }
```
Unique `{seasonKey:1}`; index `{status:1,startsAt:1}`.

### 9.9 `realm_league_entries`

```ts
{
  _id:ObjectId, seasonId:ObjectId, userId:ObjectId,
  leagueTier:'bronze'|'silver'|'gold'|'platinum'|'diamond'|'shadow',
  leaguePoints:number, wins:number, draws:number, participations:number,
  completedChallenges:number, rankSnapshot?:number, updatedAt:Date
}
```
Unique `{seasonId:1,userId:1}`; index `{seasonId:1,leagueTier:1,leaguePoints:-1}`. Friends board filters to accepted friends and permitted profiles.

### 9.10 `realm_activity_feed`

```ts
{
  _id:ObjectId, actorId:ObjectId, audience:'friends',
  eventType:string, safePayload:Record<string,unknown>,
  sourceEventId?:string, createdAt:Date, expiresAt?:Date
}
```
Indexes: `{actorId:1,createdAt:-1}`, `{createdAt:-1}`, optional TTL `{expiresAt:1}`. Feed generation requires shareable event permission; queries enforce friendship, block and visibility.

**Clans/raids:** first inspect existing `clans`, `clan_members`, `clan_raid_contributions`, `weekly_villains` and `/api/rpg/clans`/`raid`. Extend the canonical model rather than duplicating it.

---

## 10. API contracts

All endpoints require authentication. Server derives user ID from the session/token. Mutations use `Idempotency-Key` where retries could alter state.

Response:
```json
{
  "ok": true,
  "data": {},
  "meta": { "requestId": "opaque-id", "serverTime": "2026-12-01T12:00:00.000Z" }
}
```

Error:
```json
{
  "ok": false,
  "error": { "code": "ROOM_NOT_JOINABLE", "message": "This room is no longer accepting participants." },
  "meta": { "requestId": "opaque-id" }
}
```

### Friends

| Method | Proposed route | Purpose |
|---|---|---|
| POST | `/api/realm/friends/requests` | Send friend request |
| GET | `/api/realm/friends/requests` | Incoming/outgoing requests |
| POST | `/api/realm/friends/requests/:id/accept` | Accept |
| POST | `/api/realm/friends/requests/:id/decline` | Decline |
| GET | `/api/realm/friends` | Accepted friends |
| DELETE | `/api/realm/friends/:friendId` | Remove |
| POST | `/api/realm/friends/:friendId/block` | Block |
| DELETE | `/api/realm/friends/:friendId/block` | Unblock |
| PATCH | `/api/realm/friends/:friendId/permissions` | Update permissions |

Prefer adapting existing `POST /api/friends` if it already provides this capability.

### Rooms

| Method | Proposed route | Purpose |
|---|---|---|
| POST | `/api/realm/rooms` | Create |
| GET | `/api/realm/rooms` | List caller rooms |
| GET | `/api/realm/rooms/:roomId` | Snapshot |
| PATCH | `/api/realm/rooms/:roomId` | Update permitted draft settings |
| POST | `/api/realm/rooms/:roomId/invites` | Invite friends |
| POST | `/api/realm/rooms/join-by-code` | Join via code |
| POST | `/api/realm/rooms/:roomId/join` | Join invited room |
| POST | `/api/realm/rooms/:roomId/leave` | Leave |
| POST | `/api/realm/rooms/:roomId/ready` | Live ready-up |
| POST | `/api/realm/rooms/:roomId/start` | Host starts eligible live room |
| POST | `/api/realm/rooms/:roomId/end` | Request early end |
| GET | `/api/realm/rooms/:roomId/events?afterSequence=N` | Poll ordered events |
| GET | `/api/realm/rooms/:roomId/leaderboard` | Standings |
| GET | `/api/realm/rooms/:roomId/result` | Result/replay |

Create request:
```json
{
  "template": "habit_war",
  "mode": "competitive",
  "timing": "async",
  "title": "7-day Ninja Discipline",
  "startsAt": "2026-12-02T00:00:00.000Z",
  "endsAt": "2026-12-09T00:00:00.000Z",
  "capacity": 6,
  "rules": { "eligibleCategories": ["habits","focus"], "dailyPointCap": 100 },
  "inviteeIds": ["friend-id-1","friend-id-2"]
}
```
Server validates config and snapshots a versioned ruleset. Client cannot submit arbitrary score weights, reward amounts or participant totals.

### Event, feed and league endpoints

| Method | Proposed route | Purpose |
|---|---|---|
| POST | `/api/realm/events/batch` | Submit queued privacy-safe events |
| GET | `/api/realm/events/receipts?after=...` | Fetch validation receipts |
| GET | `/api/realm/feed?cursor=...` | Friend-only feed |
| POST | `/api/realm/feed/:activityId/reactions` | Add reaction |
| DELETE | `/api/realm/feed/:activityId/reactions/:reactionId` | Remove reaction |
| GET | `/api/realm/leaderboards/friends?period=week` | Friend weekly board |
| GET | `/api/realm/leaderboards/category/:category?period=week` | Category ranking |
| GET | `/api/realm/leagues/me` | Current tier |
| GET | `/api/realm/leagues/season/:seasonId` | Season board |

Reaction types: `cheer`, `clap`, `fire`, `support`, `congrats`. Reactions award zero score.

Existing `/api/rpg/leaderboard` remains the RPG profile/rank board unless source inspection confirms it already supports productivity score semantics. Do not silently change existing endpoint meaning.

### Raids
Reuse current clan/raid endpoints and collections if they already model shared contribution. If the existing `/api/rpg/raid` is only a one-player base raid, proposed additions:
- `POST /api/realm/raids/:raidId/join`
- `POST /api/realm/raids/:raidId/contribute`
- `GET /api/realm/raids/:raidId`
- `GET /api/realm/raids/:raidId/contributions`

Never accept client-submitted damage as authoritative. Backend computes damage from accepted event receipts and raid rules.

### Polling contract
Room snapshot returns `revision`, `serverTime` and `nextSequence`. Client polls events after its last sequence, applies only newer events, and fetches a full snapshot if a sequence gap appears. Use exponential backoff in background/poor network. Stop polling when room closes or screen is inactive. Later WebSocket events still reconcile against REST snapshot/sequence.

---

## 11. Expo client implementation

Suggested structure (adapt to actual tree):

```text
src/app/social/...
src/components/social/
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
src/hooks/
  use-social-friends.ts
  use-realm-room.ts
  use-room-events.ts
  use-social-feed.ts
  use-realm-leaderboard.ts
src/services/social/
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

### SQLite
After verifying the migration version, consider:
- `realm_room_cache`
- `realm_room_participants_cache`
- `realm_room_event_cache`
- `realm_productivity_event_outbox`
- `realm_event_receipts`
- `realm_friend_cache`
- `realm_invite_cache`
- `realm_feed_cache`

Use existing `sync_outbox` if its entity/action contract safely supports these events. Do not send the same event through two queues. Cache safe projections and opaque references, not copies of personal habit/task records.

### Offline
- Cached friends, rooms and last-known standings remain viewable.
- Normal LifeOS actions work offline.
- Event gets stable ID and is queued.
- UI shows **Pending sync**, not confirmed score.
- Server accepts/adjusts/rejects later.
- Local clock cannot extend server room window.
- Offline client cannot settle rooms or award final competitive rewards.

### UI/animation
Use existing React Native UI and Reanimated for lightweight progress/battle feedback. Start with 2D cards, avatars, progress bars and event timelines. No Unity/3D requirement. Animations are skippable and represent server-confirmed events only. Respect reduced motion and low-end Android devices.

---

## 12. Backend transaction and idempotency rules

Service boundaries (illustrative):
- `realm-friendship-service`
- `realm-room-service`
- `realm-invite-service`
- `realm-event-validation-service`
- `realm-scoring-service`
- `realm-settlement-service`
- `realm-feed-service`
- `realm-leaderboard-service`
- `realm-moderation-service`

Route handlers authenticate, validate, call services and return typed results.

Unique/idempotency keys:
- `(userId,eventId)` event receipt.
- `(roomId,userId,eventId)` room contribution.
- `(roomId,userId)` participant membership.
- `(roomId,settlementVersion)` room settlement.
- `(userId,idempotencyKey)` reward command.
- `(seasonId,userId)` league entry.

Use MongoDB transactions where supported or conditional writes plus unique indexes. A duplicate request returns its original result. Active rooms store immutable `ruleVersion`, `scoringConfigVersion` and `rewardConfigVersion`; config updates apply only to new rooms.

---

## 13. Anti-cheat and abuse prevention

### Never trust client values
Never accept client-supplied score totals, room points, XP, coins, damage, match winner, completion ratio, participant count, room end time or reward amount as authoritative.

### Validate each event
- Authenticated user owns the source record/receipt.
- Event ID unused.
- Source completion exists or is verifiable.
- Timestamp within bounds and room active at event time.
- Participant joined before event occurrence.
- Event type allowed by template.
- Daily/per-event/category caps not exceeded.
- Duration plausible and meets minimum.
- Source record not reversed/deleted where that invalidates credit.
- User not blocked/removed.
- Rule version matches room snapshot.

### Anti-farming
- One social contribution per source completion ID.
- No points for room opens, app opens, invites, presence, reactions or animations.
- Daily caps and diminishing returns.
- Minimum valid focus duration and start/finish transitions.
- Brain-game score validated against game rules.
- Verification proof contributes only after approval.
- Wellness events are generic bounded milestones; no sensitive measurements.
- Prevent duplicate feature hooks.
- Exclude cancelled/test/demo records.
- Flag suspicious patterns for review rather than public accusation.

### Live integrity
Server owns start/end timestamps and session epoch. Client timer is display-only. Host cannot alter rules after lock or erase accepted contributions by removing a participant. Reconnect fetches canonical snapshot and sequence. Presence earns zero.

### Abuse controls
- Block, mute, report, leave.
- Invite/reaction rate limits and join-code attempt throttling.
- Room title length limits and sanitization.
- No open global chat or location sharing in MVP.
- Moderation audit log for removals/disputes.
- Reports include room ID and safe event references, not private source data.

---

## 14. Privacy, consent and retention

- Friend request must be accepted before friend progress appears.
- Room participation is explicit opt-in.
- Room creation previews categories and exactly what others can see.
- Habit/task titles remain private.
- User can leave and revoke future sharing.
- Feed generation can be disabled.
- Push categories are configurable.
- Every server read enforces friendship, block and visibility rules.

Store only room-required data: opaque event ID, generic event type/category, validated timestamp/day, bounded duration/difficulty, contribution and rule version. Do not copy raw private source data into social collections.

Retention proposal:
- Invite tokens expire.
- Presence is short-lived.
- Feed events have configurable retention (e.g. 90 days) then delete/aggregate.
- Replay retention follows published policy.
- Audit records retained only as needed for abuse/legal requirements.
- Account deletion removes/anonymizes social data and invalidates invites, subject to legal obligations.

Before launch, review applicable Indian DPDP and age-related obligations with qualified counsel, especially if minors can use social features.

---

## 15. UX flows

### Create room
1. Social Realm → Rooms → Create.
2. Choose Competitive, Cooperative or Team vs Team.
3. Choose template.
4. Choose Async or Live.
5. Set duration/start time.
6. Select categories and map personal habits/tasks privately.
7. Preview privacy disclosure.
8. Invite accepted friends.
9. Review rules and create.
10. Invitees accept/decline; lobby shows states.
11. At start, server locks rules and begins.

### Join async room
1. Open invitation and inspect type, duration, categories, rules and participants.
2. Accept/decline.
3. Map private activities to permitted categories.
4. Complete normal LifeOS activities.
5. See pending then server-accepted contribution.
6. View standings/milestones.
7. See result and rematch.

### Join live room
1. Open invite/scheduled room.
2. Join lobby and review privacy.
3. Ready up.
4. Server starts.
5. Shared timer/presence appears.
6. Personal completion validated independently.
7. Reconnect using server sequence.
8. Room settles and shows result.

### Co-op raid
1. Join current friend/clan raid.
2. Server returns boss phase and allowed mission categories.
3. Select a mission and complete normal activity.
4. Accepted receipt creates server-computed damage.
5. Boss HP/contribution board updates.
6. Team reaches milestone/defeat.
7. Server settles personal and group rewards.
8. Replay shows contributions without source titles.

### Leave/block/report
- Leaving stops future contributions; accepted history remains.
- Blocking hides profile/feed, blocks new invites and applies existing-room policy.
- Reporting creates a moderation case without private activity content.
- Removing friendship removes future access/invites.

---

## 16. Notifications and engagement

Notification types:
- Friend request.
- Challenge invitation.
- Room starting soon.
- Shared milestone.
- Co-op contribution opportunity.
- Result ready.
- Weekly league settled.

Rate-limit and batch low-priority updates. Respect quiet hours. No shame language. No push content revealing private health, finance, blocker or missed-habit details. Allow mute per room, friend and category.

---

## 17. Analytics

North-star candidate: **weekly users completing at least one real-life productivity action in a friend/co-op challenge**, not time spent inside Social Realm.

Measure:
- Friend request acceptance.
- Users with at least one accepted friend.
- Room create → invite → join conversion.
- Room completion and rematch rate.
- Async/live adoption.
- Active participants per room.
- Valid contributions per participant.
- Co-op mission completion.
- Friend leaderboard return rate.
- Notification mute/opt-out.
- Disputes, rejected events and anti-cheat flags.

Guardrails:
- No duplicate reward rate (target zero).
- No privacy incident (target zero).
- No advantage from paid equipment or high habit count.
- No rise in productivity abandonment caused by game mechanics.
- No excessive notification opt-outs.

---

## 18. Implementation phases

### Phase 0 — Audit and compatibility (required)
- Inspect friend schema and `/api/friends`.
- Inspect `/api/rpg/*`, `/api/arena/room/*`, `/api/brain-games/rooms`.
- Inspect `online-arena-service.ts`, `arena-multiplayer-service.ts`, `friend-duel-engine.ts`, `challenge-engine.ts`, `battle-arena-service.ts`.
- Inspect Mongo models, auth middleware, user ID mapping and indexes.
- Resolve SQLite migration version discrepancy.
- Trace habit/task/Pomodoro completion to exact persistence and reward points.
- Verify no duplicate reward path.
- Add baseline tests and `social_realm_enabled` feature flag.

**Exit:** verified reuse map, migration plan and passing baseline tests.

### Phase 1 — Friends and privacy
Build requests, accept/decline, friend list, remove/mute/block/report, friend-safe profile projection and permissions.

**Exit:** private profile/progress inaccessible without accepted friendship + permission; block applies immediately.

### Phase 2 — Async room MVP
Build create/invite/join/leave/list, Habit War, Focus Duel, Task Rush, immutable rules, standings, result/rematch, SQLite cache and REST polling.

**Exit:** 2–12 friends complete an async room without being online together; retries do not duplicate points.

### Phase 3 — Event adapter and reconciliation
Build stable privacy-safe events for habits/tasks/focus, outbox integration, receipts, pending/accepted/rejected UI and feed projections.

**Exit:** one real-life completion grants personal rewards once and room points at most once; titles never leave private feature store.

### Phase 4 — Feed and leagues
Build friend activity feed, reactions, friends weekly/category boards, league snapshots/settlement and notification controls.

**Exit:** every query enforces friend/block/visibility; reactions cannot farm score.

### Phase 5 — Live rooms
Build lobby, ready-up, server epoch, shared timer/presence, Live Training, live Focus Duel, polling/reconnect.

**Exit:** reconnect restores canonical state; presence/client timer cannot create score.

### Phase 6 — Co-op raids and clans
Extend existing weekly villain/clan contribution model where valid; add co-op missions, personal + group targets, boss phase, settlement and clan mission board.

**Exit:** server computes contribution; arbitrary damage rejected; inactive member cannot erase others' rewards.

### Phase 7 — Tournaments and world expansion
Build 4/8/16 brackets, team-vs-team, seasonal events, friend-world visits/gifts when land system is ready.

**Exit:** deterministic auditable brackets and settlement.

### First public release
Include friends/privacy, room creation/invites, async Habit War/Focus Duel/Task Rush, friends-only room leaderboard, basic activity feed/reactions, result/rematch, offline pending sync and server-authoritative score.

Defer live rooms, global profiles, open chat, economically valuable gifts, tournaments, world visits and complex 3D animation.

---

## 19. Testing and definition of done

### Unit
- Score normalization/caps.
- Rest-day handling.
- Focus duration and caps.
- Task difficulty mapping.
- Tie-break determinism.
- League settlement.
- Duplicate event rejection.
- Rule version immutability.
- Privacy-safe serialization.

### Integration
- Request → accept → profile access.
- Block → invite rejected.
- Create → invite → join → event → standings.
- Offline completion → outbox → sync → receipt → reconciliation.
- Duplicate batch → one contribution.
- Room end → one settlement.
- Existing personal reward executes once.
- Friend Castle Duel replay unchanged.
- Brain-game relay unchanged.

### Security
- Cannot submit another user's event.
- Cannot join without invitation/eligibility.
- Cannot read blocked/private room data.
- Client-supplied score/damage/reward ignored.
- Join-code brute force throttled.
- Feed excludes private titles.
- Leaderboard returns eligible friends only.
- Host cannot change rules after lock.

### Mobile
Android low-memory device, app background/foreground, network loss/reconnect, duplicate taps, device clock changes, timezone boundaries, push denied, reduced motion and app killed during sync.

### Definition of done
- Existing XP, wallet, villain, chest, mastery and castle progression unchanged except tested compatible improvements.
- No duplicate personal or social rewards.
- All social reads authorized server-side.
- Offline reconciliation works.
- Async rooms end-to-end.
- Live presence never proves productivity.
- Room rules immutable after start.
- No private LifeOS data in social responses.
- `npx expo lint` and `npx tsc --noEmit` pass.
- Backend tests/migration checks pass.
- Feature flag supports staged rollout and emergency disable.

---

## 20. Architecture overview

```mermaid
flowchart TB
  subgraph App["Expo / React Native"]
    UI["Social Realm UI"]
    FRIENDS["Friendship Service"]
    ROOMS["Room Service"]
    ADAPTER["Productivity Event Adapter"]
    SYNC["Realm Sync Service"]
    CACHE["SQLite Cache + Outbox"]
  end
  subgraph Core["Existing NeuroNinja Core"]
    LIFEOS["Habits / Tasks / Deep Work / Games"]
    VILLAIN["Villain Engine"]
    UNIFIED["Unified Gamification Engine"]
    WALLET["Wallet Service"]
    DUEL["Friend Duel Engine"]
  end
  subgraph Cloud["Vercel API / MongoDB"]
    AUTH["Auth + Authorization"]
    FRIENDAPI["Friendship API"]
    ROOMAPI["Room API"]
    VALIDATOR["Event Validation"]
    SCORE["Scoring"]
    SETTLE["Settlement"]
    FEED["Feed + Leaderboards"]
    DB[("MongoDB")]
  end
  LIFEOS --> VILLAIN
  LIFEOS --> UNIFIED
  UNIFIED --> WALLET
  LIFEOS --> ADAPTER
  DUEL --> ROOMAPI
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
```

---

## 21. Final engineering rules

1. Extend existing services; do not create a parallel progression economy.
2. Personal reward path runs once; Social Realm receives a separate safe event.
3. Preserve Friend Castle Duel and brain-game room relay.
4. Server-authoritative scoring, membership, timing and rewards.
5. Friends-only visibility enforced server-side.
6. Async rooms first; live rooms after event pipeline is reliable.
7. REST + polling first; WebSocket only after measured need.
8. Stable event IDs, unique indexes, idempotency and immutable rule versions.
9. Private habit/task and sensitive LifeOS data never enter social payloads.
10. Reward real-life productivity more than app engagement.
11. Verify actual models/routes/migrations before implementation.
12. Roll out behind feature flags.

**Final direction:** NeuroNinja becomes a friendly multiplayer productivity RPG where friends compete asynchronously, train together live, complete shared missions, defeat bosses as a team and celebrate each other's real-life progress—without exposing private personal data or turning the app into a distraction.

