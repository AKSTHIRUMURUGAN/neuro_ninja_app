# TASK: Diagnose and Fix NeuroNinja Android EAS Production Build Failure

You are a senior React Native, Expo, Android Gradle, Kotlin, CMake and C++ build engineer.

Your task is to investigate and FIX the actual Android production AAB build failure in the NeuroNinja project. Do not merely explain the logs or suggest random configuration changes.

## 1. Build environment

- App: NeuroNinja
- Android application ID: `com.neuroninja.app`
- Current version: `1.0.2+12`
- Expo SDK: 58
- React Native: 0.88.1
- Gradle: 9.4.1
- Kotlin Gradle plugin: 2.2.10
- Android Gradle Plugin: inspect actual installed version
- Compile SDK: 37
- Target SDK: 36
- Min SDK: 24
- NDK: 27.1.12297006

Major native dependencies:
- react-native-reanimated
- react-native-worklets
- @shopify/react-native-skia
- llama.rn
- @react-native-firebase/app
- analytics
- crashlytics
- messaging
- perf
- remote-config
- Custom Expo native modules
- Custom Kotlin Android modules

## 2. Confirmed build failure

The EAS build executes:

`gradlew :app:bundleRelease`

Final error:

`Gradle build daemon disappeared unexpectedly (it may have been killed or may have crashed)`

The last active tasks include:

- `:shopify_react-native-skia:buildCMakeRelWithDebInfo[arm64-v8a]`
- `:react-native-reanimated:buildCMakeRelWithDebInfo`
- `:react-native-worklets:buildCMakeRelWithDebInfo`
- Native CMake compilation for ARM64 and ARM32.

The most likely cause is resource exhaustion or a native Gradle daemon crash, but this is not conclusively proven.

## 3. Mandatory investigation

Before modifying anything:

1. Inspect package.json and the complete lockfile.
2. Inspect app.json/app.config.js and eas.json.
3. Inspect android/gradle.properties and Gradle wrapper configuration.
4. Inspect settings.gradle, root build.gradle and app/build.gradle.
5. Inspect Expo config plugins and expo-build-properties configuration.
6. Inspect all custom native Kotlin modules.
7. Inspect installed versions of Expo Router, Reanimated, Worklets, Skia and llama.rn.
8. Check official compatibility requirements for Expo SDK 58 and React Native 0.88.1.
9. Inspect whether AGP 9.4.1 / Gradle 9.4.1 is actually supported by all installed React Native and Expo dependencies.
10. Determine whether the New Architecture and all native dependencies are configured consistently.
11. Investigate whether native C++ compilation exceeds available EAS memory.
12. Check whether the Gradle daemon crashed due to OOM, segmentation fault, external process termination or an actual native compiler crash. Inspect any available daemon crash logs.

Do not assume the daemon failure is automatically caused by memory.

## 4. Investigate each warning

### A. R8 / Google Play Services

Investigate:

`play-services-auth-21.5.0-runtime.jar`

R8 reports invalid stack map tables and constructor mismatch warnings.

Determine:
- Which dependency introduces this version.
- Whether conflicting Google Play Services versions exist.
- Whether the installed R8/AGP combination is compatible.
- Whether the warning affects the final release artifact.

Do not disable R8 or minification as a shortcut.

### B. Expo Router

Investigate missing:

`expo-router/build/global-state/router-store.js`

Check installed package contents, exports, lockfile integrity, duplicate installations and version compatibility.

Fix the underlying dependency issue without breaking Expo Router navigation.

### C. Gradle / Kotlin compatibility

Investigate:
- Kotlin plugin 2.2.10 vs version catalog 2.2.0.
- Deprecated `android.builtInKotlin=false`.
- Deprecated `android.newDsl=false`.
- Obsolete applicationVariants, testVariants, unitTestVariants and libraryVariants APIs.
- Compatibility between AGP, Gradle, Expo modules and React Native.

Do not blindly remove legacy configuration. First identify which dependency requires it and choose a compatible supported configuration.

### D. Sentry

Investigate missing organization/project configuration and `sentry.options.json`.

Determine whether Sentry source maps and native crash reporting are configured correctly for production.

### E. Android manifests

Review namespace warnings from:
- llama.rn
- React Native Firebase
- Async Storage
- Safe Area Context
- TCP/UDP sockets
- Sentry
- Skia

Avoid directly editing node_modules without a durable patch or upstream-compatible fix.

### F. CPU-only llama.rn

Hexagon SDK is unavailable and llama.rn falls back to CPU-only.

Determine whether this is intentional and whether it affects compilation or only runtime acceleration.

Do not remove offline AI functionality.

## 5. Fix native build resource usage

Investigate:
- Gradle parallel execution.
- Maximum Gradle workers.
- JVM heap and metaspace.
- Kotlin daemon memory.
- CMake parallel compilation.
- Concurrent native compilation across multiple libraries.
- ARM64 and ARM32 compilation requirements.
- EAS build machine resource limits.

Implement conservative, reproducible build settings.

Evaluate ARM64-only compilation as an optional optimization if the product's supported-device requirements permit it. Do not silently remove 32-bit device support.

Do not arbitrarily increase JVM heap beyond available machine memory.

Do not disable native modules simply to make the build pass.

## 6. Required execution process

Follow this sequence:

PHASE 1 — Audit:
Produce a dependency compatibility report and identify confirmed versus suspected issues.

PHASE 2 — Root cause:
Identify the most probable daemon termination mechanism and supporting evidence.

PHASE 3 — Fix:
Make the smallest safe and durable changes to the actual repository.

PHASE 4 — Validate:
Run appropriate checks in order:

- npm dependency and lockfile validation
- Expo dependency compatibility checks
- Expo config validation
- TypeScript validation
- Android debug build where feasible
- Android release AAB build
- R8/minification validation
- Native library and ABI verification

Use the actual available environment. Do not claim a build passed unless the command completed successfully.

PHASE 5 — Regression prevention:
Check that Firebase, Sentry, offline llama.rn, custom Kotlin modules, alarms, notifications, app blocker, Skia animations and Reanimated functionality remain intact.

## 7. Non-negotiable rules

- Do not rewrite the application.
- Do not remove working product functionality.
- Do not replace native functionality with JavaScript workarounds.
- Do not disable R8, Crashlytics or Sentry to hide warnings.
- Do not randomly upgrade every dependency.
- Do not make speculative changes without inspecting the repository.
- Do not suppress errors without fixing their causes.
- Preserve the existing Expo and React Native architecture.
- Make all persistent changes reproducible through package configuration, Gradle configuration, config plugins or patch-package where appropriate.
- Preserve existing project conventions.

## 8. Final deliverables

Create `ANDROID_BUILD_FAILURE_ROOT_CAUSE_REPORT.md` containing:

1. Confirmed root cause.
2. Supporting log evidence.
3. All warnings and their severity.
4. Dependency compatibility findings.
5. Files modified.
6. Exact changes and reasons.
7. Commands executed and their results.
8. Remaining risks.
9. Final AAB build status.
10. Instructions to reproduce the successful build.

IMPORTANT: Do not stop after producing the report. Actually investigate, implement fixes, run validation and attempt the production release build.

Success means a reproducibly generated Android release AAB with all essential NeuroNinja features preserved.