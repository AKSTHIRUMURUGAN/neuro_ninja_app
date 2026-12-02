For NeuroNinja, I recommend React Native Skia + Reanimated + Gesture Handler for the game-rendering layer, while keeping the rest of the app in normal React Native.

The important distinction: don't turn the entire productivity app into a game engine. Build the Social Realm as a lightweight game experience inside your existing Expo app.
Recommended NeuroNinja game stack










React Native Skia

Render the personal ninja land, buildings, characters, weapons, effects, health bars and battle scenes.













React Native Reanimated

Smooth character movement, attacks, rewards, transitions, progress effects and UI animation.













React Native Gesture Handler

Touch controls, map dragging, pinch-to-zoom, building selection and interaction.













Sprite sheets and optimized assets

Reuse character, enemy, weapon and effect animations instead of rendering everything as complex React components.



Why this is the right choice for NeuroNinja
Your existing app already has Expo, React Native, Kotlin Android modules, SQLite and a MongoDB backend. Adding an embedded game engine such as Godot or Unity would increase complexity and app size.
Requirement	Recommended solution
Isometric ninja village	Skia
Building placement and upgrades	Skia + Gesture Handler
Ninja movement and attacks	Skia + Reanimated
Villain battles	Skia + Reanimated
Chests and reward animations	Reanimated
Friend avatars and leaderboards	Normal React Native
Multiplayer rooms and raids	Existing backend APIs
Game progress and persistence	Existing engines + SQLite + MongoDB

Important: Skia handles rendering, not the multiplayer backend or game rules. Keep scoring, damage, rewards, room membership and leaderboard calculations on your server.
Expo SDK 58 installation
Your documented project uses Expo SDK 58 and React Native 0.88. The SDK 58 documentation lists compatible versions of Reanimated and Gesture Handler. 
Expo documentation+2


Install using Expo's version resolver:
npx expo install @shopify/react-native-skia
npx expo install react-native-reanimated react-native-worklets
npx expo install react-native-gesture-handler


Then check compatibility:
npx expo install --check
npx expo-doctor
npx tsc --noEmit


Since NeuroNinja includes native Kotlin modules, test using your development build, not just Expo Go.
Suggested game-rendering architecture
src/
├── app/
│   └── social/
│       ├── index.tsx
│       ├── village.tsx
│       ├── battle.tsx
│       ├── rooms/
│       └── raids/
│
├── components/
│   └── game/
│       ├── GameCanvas.tsx
│       ├── VillageRenderer.tsx
│       ├── NinjaRenderer.tsx
│       ├── BuildingRenderer.tsx
│       ├── VillainRenderer.tsx
│       ├── BattleEffects.tsx
│       └── GameCamera.tsx
│
├── game/
│   ├── engine/
│   │   ├── game-loop.ts
│   │   ├── game-state.ts
│   │   └── collision.ts
│   ├── rendering/
│   │   ├── sprites.ts
│   │   └── animations.ts
│   ├── village/
│   ├── combat/
│   └── assets/
│
└── services/
    └── social/
        ├── realm-room-service.ts
        ├── realm-event-adapter.ts
        └── realm-sync-service.ts


My recommended development order
1. Village prototype
   
   Build an isometric village with movable camera, buildings, ninja character and touch controls.
2. Character animations
   
   Add idle, walk, run, attack, damage, victory and defeat animations.
3. Personal productivity integration
   
   Completing habits upgrades buildings, completing focus sessions earns training progress, and finishing tasks damages villains.
4. Friend multiplayer
   
   Visit friends' villages, compare progress, create challenge rooms and display shared milestones.
5. Co-op battles
   
   Friends contribute validated productivity actions to defeat shared bosses.
One performance recommendation: use sprite atlases, reuse rendered assets, avoid excessive particle effects and keep the game loop independent of React component re-renders. This will matter especially on lower-end Android phones.