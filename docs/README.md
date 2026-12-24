# NeuroNinja — Complete Architecture & Developer Documentation

Welcome to the **NeuroNinja** (`neuro_ninja`) technical documentation suite. This documentation is structured so both **new human developers** and **AI coding assistants** can immediately understand the entire codebase: directory structure, Expo/React Native stack, local SQLite & native Android `SharedPreferences` schemas, remote REST APIs, native Android blocker/accessibility/reels engine, gamification connecting flows, all 59 Expo Router files (2 layouts + 57 screens), and all 38+2 service modules.

---

## 1. Documentation Index

| Document | Scope & What You Will Find |
| :--- | :--- |
| **[01 — Code Structure & Stack](./01-CODE-STRUCTURE-AND-STACK.md)** | Expo SDK `~58.0.23` + React Native `0.88.1` (`reactCompiler: true`), `package.json`, `app.json`, `eas.json`, `src/` conventions, `NinjaProvider` & `NinjaAlertProvider`, custom hooks, `scripts/apply-patches.js`, and `patches/expo-app-blocker/`. |
| **[02 — Backend APIs & Database](./02-BACKEND-API-AND-DATABASE.md)** | Local-first SQLite database (`neuroninja_lifeos.db`, migrations v1–v19, all tables/columns/indexes, `wellbeing_daily`, `sync_outbox`), `AsyncStorage` key inventory, Android `SharedPreferences`, and remote REST endpoints under `https://neuroninja.vercel.app/api/*` (Auth, Sync, Family Remote, Online Arena, Razorpay, Gmail). |
| **[03 — Native Android & Blocker Engine](./03-NATIVE-ANDROID-AND-BLOCKER-ENGINE.md)** | `ExpoAppBlockerModule` JS↔Kotlin bridge, `BlockerEngine`, `NinjaAccessibilityService`, `ShortVideoDetector` / `ReelDetectionWorker` / `ReelTrackerEngine`, `SurgicalReelsBlocker`, `FloatingHudManager`, `EyeProtectionOverlayManager`, `GuardianVpnService`, `NinjaNotificationListener`, `PaymentAppSecurityController`, native alarms, and wake-word/voice services. |
| **[04 — Gamification & Connecting Flows](./04-GAMIFICATION-AND-CONNECTING-FLOWS.md)** | End-to-end Mermaid flowcharts & code traces connecting Habits, Tasks, Deep Work, Mission Alarms, Brain Games, Vitality, Finance, and App Blocker Breaches (`blocked.tsx`) to `villainEngine`, `unifiedGamificationEngine`, `walletService`, `dareService`, Mystery Chests, Dojo Forge, Ninja Castle, Challenges, and Friend/Online Duels. |
| **[05 — All Pages & Routes Reference](./05-ALL-PAGES-AND-ROUTES-REFERENCE.md)** | Complete reference for all **59 route files** under `src/app/` (2 layouts + 57 screens across root, `(tabs)`, `alarms`, `analytics`, `dojo-games`, `family`, `focus`, `guardian`, `habits`, `notifications`, `reminders`, `settings`, and `lifeos/*`). |
| **[06 — Features & Services Catalog](./06-FEATURES-AND-SERVICES-CATALOG.md)** | Module-by-module catalog of all **38 service directories** and **2 root service modules** (`storage.ts`, `intruder-audit.ts`) under `src/services/`, detailing exports, storage, dependencies, and UI/gamification links. |
| **[07 — Social, Verifiers, Arena Rooms & Online Flows](./07-SOCIAL-VERIFIERS-ARENA-ROOMS-AND-ONLINE-FLOWS.md)** | Complete guide to Accountability Verifiers, Friends, viewing other players' profiles, Brain Games Custom Rooms (offline QR/seed + online `arena_rooms`), Base Skirmishes, Tactical PvP, Co-op Shadow Raids, Clan Capital, and privacy boundaries. |
| **[08 — Product Overview, Feature Flows, Gamification & Core Logic Guide](./08-PRODUCT-FEATURE-FLOW-AND-GAMIFICATION-GUIDE.md)** | **Start here for new devs & users:** pain points solved, competitor matrix & how NeuroNinja wins, 6 clay mascot buddies, end-to-end feature flows, `realmEventEngine` gamification, verification/privacy logic, and a light technical day-1 map. |
| **[09 — Complete Gamification, Shinobi Realm, Bosses, Chests & Raids](./09-GAMIFICATION-REALM-BOSSES-CHESTS-AND-RAIDS.md)** | Deep verified guide to all `/realm/*` screens, Daily Boss roster & 8 PM Enrage, Weekly Titan (*Akuma*) 3 phases, Shadow Raids, Personal Land village catalog, Training (6 attributes / 4 styles), Armory/Crafting, Chest loot tables, Dojo Forge (7 weapons), Ninja Castle (5 buildings), and offline vs online boundaries. |

---

## 2. System-Wide Architecture

```mermaid
flowchart TB
  subgraph UI["Frontend — Expo Router (src/app/ — 59 route files)"]
    TABS["(tabs): Dojo, Armory, Gates, LifeOS, Analytics, Settings"]
    LIFEOS["lifeos/* (Tasks, Calendar, Routines, Finance, Villains, Castle, Forge, Arena, Guardian)"]
    FOCUS["focus/* (Pomodoro, Ghost Launcher, Study Rooms) & blocked.tsx"]
    ALARMS["alarms/* (Mission Alarms, Ring) & habits/* & dojo-games/*"]
  end

  subgraph CTX["React Contexts & Hooks (src/context/, src/hooks/)"]
    NP["NinjaProvider (ninja-context.tsx)"]
    NAP["NinjaAlertProvider (ninja-alert-context.tsx)"]
    BACK["useNinjaBack (Ghost Launcher / Tabs back routing)"]
  end

  subgraph SVC["Service Layer (src/services/ — 38 domains + 2 root modules)"]
    BL["blockerEngine (blocker-engine.ts)"]
    GAMI["villainEngine + unifiedGamificationEngine + walletService + dareService"]
    FEAT["habits, tasks, alarms, focus, finance, body, sleep, routines, ai, voice"]
    SYNC["syncEngine + authService + familyRemoteService + onlineArenaService"]
  end

  subgraph LOCAL["Local Persistence"]
    SQL["expo-sqlite: neuroninja_lifeos.db\n(WAL, v1–v19 migrations, sync_outbox)"]
    AS["AsyncStorage\n(@nn_*, @neuroninja_*)"]
  end

  subgraph NATIVE["Native Android Engine (expo-app-blocker & android/app)"]
    MOD["ExpoAppBlockerModule.kt"]
    ACC["NinjaAccessibilityService + ShortVideoDetector\n+ ReelTrackerEngine + SurgicalReelsBlocker"]
    SVC_AND["AppBlockerService + FloatingHudManager\n+ EyeProtectionOverlayManager + GuardianVpnService"]
    PREFS["SharedPreferences\n(expo_app_blocker_prefs, guardian_domain_prefs)"]
  end

  subgraph CLOUD["Remote Backend (https://neuroninja.vercel.app/api/*)"]
    API["Auth, Cloud Sync, Family Remote Policy,\nOnline Arena, Razorpay, Gmail Sync"]
  end

  UI --> CTX
  UI --> SVC
  CTX --> SVC
  SVC --> SQL
  SVC --> AS
  BL <--> MOD
  MOD --> ACC
  MOD --> SVC_AND
  MOD <--> PREFS
  SYNC <--> API
```

---

## 3. Quick Start for New Developers

### Prerequisites & Setup
1. **Install dependencies** (note `postinstall` automatically runs `scripts/apply-patches.js` to sync `patches/expo-app-blocker/` into `node_modules/expo-app-blocker/` and patch `llama.rn` Gradle config):
   ```bash
   npm install
   ```
2. **Start the Expo development server**:
   ```bash
   npx expo start
   ```
3. **Run lint and typecheck** (required before declaring any task done):
   ```bash
   npx expo lint
   npx tsc --noEmit
   ```
4. **Native Android / Development Builds**:
   Because NeuroNinja relies on custom native modules (`expo-app-blocker`, `llama.rn`, `react-native-reanimated`, etc.), **Expo Go is not sufficient** for full native blocker/AI testing. Use a development build:
   ```bash
   npx expo run:android
   # or cloud build via EAS:
   npx eas-cli@latest build --profile development
   ```

---

## 4. Guide for AI Coding Assistants

When working inside `neuro_ninja`, follow these rules (also codified in `AGENTS.md`):
1. **Expo SDK 58 / RN 0.88**: Never guess Expo or React Native APIs from memory—check `package.json` (`expo ~58.0.23`) and fetch `https://docs.expo.dev/versions/v58.0.0/` or `https://docs.expo.dev/llms.txt` when touching Expo APIs.
2. **Expo Router (`src/app/`)**: Keep all screens and `_layout.tsx` navigators inside `src/app/`. Keep components, hooks, contexts, and services outside `src/app/`.
3. **Native Blocker Edits**: Any edits to `expo-app-blocker` Kotlin/TS code **must** be reflected in `patches/expo-app-blocker/` (or synced via `scripts/apply-patches.js`), otherwise `npm install` will overwrite `node_modules/expo-app-blocker/`.
4. **Local-First Persistence**: New features should persist to `neuroninja_lifeos.db` via `src/services/database/migrations.ts` and enqueue cloud changes into `sync_outbox` when synced remotely.
5. **Gamification Hook-In**: New user actions that reward progress should route through `villainEngine.dealDamage(...)` / `unifiedGamificationEngine.dealActionDamage(...)` so XP, Coins, Soul Shards, Stamina, Domain Mastery, Boss HP, and Chests stay unified.
6. **Verify Before Finishing**: Always run `npx expo lint` and `npx tsc --noEmit` after edits.
