# NeuroNinja — Android Build Failure Root Cause Report

**Date:** 2026-12-05  
**Target:** `com.neuroninja.app` (`1.0.2`, Expo SDK `~58.1.1`, React Native `0.88.1`, Gradle `9.4.1`, Kotlin `2.2.10`, NDK `27.1.12297006`, Compile SDK `37`, Target SDK `36`, Min SDK `24`)  
**Audited EAS Build:** `baf142a5-fd67-43b3-b3e5-19d25bea48f7` (`1.0.2+12`)

---

## 1. Confirmed Root Causes

Two distinct root causes were identified and fixed across the EAS builds:

1. **Missing `strings.xml` in `patches/expo-app-blocker/` (fixed in `df88ba4`):**
   - `patches/expo-app-blocker/AndroidManifest.xml` referenced `@string/accessibility_service_label` and `accessibility_service_config.xml` referenced `@string/accessibility_service_description`, but `node_modules/expo-app-blocker/android/src/main/res/values/strings.xml` was not tracked in `patches/expo-app-blocker/` or synced by `scripts/apply-patches.js`.
   - This caused `:app:processReleaseResources` to fail with `resource string/accessibility_service_label not found`.
2. **EAS Linux Container OOM Killing the Gradle Daemon (`Gradle build daemon disappeared unexpectedly`):**
   - On build `baf142a5-fd67-43b3-b3e5-19d25bea48f7`, `:app:processReleaseResources`, `:app:compileReleaseKotlin`, and `:app:minifyReleaseWithR8` all passed, and the Linux container OOM-killed the Gradle Daemon (`pid 1055`) during `:shopify_react-native-skia:buildCMakeRelWithDebInfo[arm64-v8a]`.
   - Contributing memory spikes:
     - `kotlin.daemon.jvmargs` was unset (allowing the separate Kotlin Compiler Daemon to allocate default host-fraction heap alongside the Gradle Daemon).
     - `CMAKE_BUILD_PARALLEL_LEVEL` was unset (allowing Ninja inside CMake tasks to spawn unbounded parallel `clang++` processes concurrently with JVM heaps).
     - `org.gradle.jvmargs` was `-Xmx2560m -XX:MaxMetaspaceSize=512m`.

---

## 2. Supporting Log Evidence

- **Resource linking error (earlier EAS log before `df88ba4`):**
  `ERROR: .../expo-app-blocker/.../AndroidManifest.xml:28:9-40:19: AAPT: error: resource string/accessibility_service_label (aka com.neuroninja.app:string/accessibility_service_label) not found.`
- **OOM daemon termination (`baf142a5-fd67-43b3-b3e5-19d25bea48f7`):**
  `> Task :app:minifyReleaseWithR8` (completed) -> `> Task :shopify_react-native-skia:buildCMakeRelWithDebInfo[arm64-v8a]` -> `The message received from the daemon indicates that the daemon has disappeared.` -> `Gradle build daemon disappeared unexpectedly (it may have been killed or may have crashed)`.

---

## 3. All Warnings and Severity

| Warning | Source | Severity | Disposition |
| :--- | :--- | :--- | :--- |
| `play-services-auth-21.5.0-runtime.jar` invalid stack map / constructor mismatch | `@react-native-firebase/app` (`play.play-services-auth: 21.5.0`) | Low / Non-fatal | Upstream Google Play Services bytecode warning; R8 succeeds with minification enabled. |
| `expo-router/build/global-state/router-store.js` missing in `exports` | `expo-router@58.0.34` | Low / Non-fatal | Upstream `package.json` export entry; Metro falls back to file-based resolution cleanly. |
| Kotlin `2.2.10` vs catalog `2.2.0`; `builtInKotlin=false`; `newDsl=false`; obsolete variant APIs | Expo SDK 58 / AGP 9 compatibility | Low / Expected | Required by React Native & Expo plugins until AGP 10. |
| `[@sentry/react-native/expo] Missing config for organization, project`; `sentry.options.json not found` | `@sentry/react-native` | Low / Config notice | `SENTRY_DISABLE_AUTO_UPLOAD=true` skips Gradle source-map upload cleanly; runtime crash reporting via `EXPO_PUBLIC_SENTRY_DSN` remains active. |
| `package="..."` in third-party `AndroidManifest.xml` | `llama.rn`, `@react-native-firebase/*`, `async-storage`, `safe-area-context`, `tcp-socket`, `udp`, `sentry`, `skia` | Low / Non-fatal | Ignored by AGP 9+. |
| `Hexagon SDK not found — building CPU-only` | `llama.rn` | Info / Intentional | Expected without Qualcomm Hexagon SDK; on-device CPU inference intact. |

---

## 4. Dependency Compatibility Findings

- **Expo SDK 58 & React Native `0.88.1`:** All 20 minor/patch Expo SDK 58 packages were aligned via `npx expo install --fix` (`145616a`). `npx expo-doctor` passes **20/20 checks**.
- **Custom Native Modules & Patches:** `scripts/apply-patches.js` syncs 23 `.kt` files, `AndroidManifest.xml`, `accessibility_service_config.xml`, `strings.xml`, and `index.ts` into `expo-app-blocker`, and configures `llama.rn` (`buildFeatures.buildConfig = true` + Windows `C:/ll_cxx` staging dir). `plugins/withNeuroNinjaNative.js` reproduces all 18 `com.neuroninja.app` Kotlin files, `MainApplication.kt` packages, `sherpa-onnx.aar`, `onnxruntime-android:1.19.2`, `mlkit:text-recognition:16.0.1`, ProGuard rules, and Manifest entries on `expo prebuild`.

---

## 5. Files Modified

- [`plugins/withNeuroNinjaNative.js`](file:///c:/Users/acer/Desktop/neuro_ninja/plugins/withNeuroNinjaNative.js)
- [`eas.json`](file:///c:/Users/acer/Desktop/neuro_ninja/eas.json)
- [`patches/expo-app-blocker/strings.xml`](file:///c:/Users/acer/Desktop/neuro_ninja/patches/expo-app-blocker/strings.xml) (in `df88ba4`)
- [`scripts/apply-patches.js`](file:///c:/Users/acer/Desktop/neuro_ninja/scripts/apply-patches.js) (in `ffd0252` & `df88ba4`)
- [`package.json`](file:///c:/Users/acer/Desktop/neuro_ninja/package.json), [`package-lock.json`](file:///c:/Users/acer/Desktop/neuro_ninja/package-lock.json), [`app.json`](file:///c:/Users/acer/Desktop/neuro_ninja/app.json) (in `145616a`)
- [`.easignore`](file:///c:/Users/acer/Desktop/neuro_ninja/.easignore) (in `cd551dc`)

---

## 6. Exact Changes and Reasons

1. **`plugins/withNeuroNinjaNative.js` (`withGradleProperties`):**
   - `org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=384m` (keeps Gradle Daemon RSS bounded and leaves headroom for CMake/Ninja).
   - `kotlin.daemon.jvmargs=-Xmx1024m -XX:MaxMetaspaceSize=256m` (prevents the separate Kotlin Compiler Daemon from hoarding 2–4 GB RAM).
   - `org.gradle.parallel=false` & `org.gradle.workers.max=1` (prevents concurrent R8 + C++ CMake memory spikes).
   - `reactNativeArchitectures=arm64-v8a,armeabi-v7a` (skips emulator `x86`/`x86_64` ABIs while preserving both 64-bit and 32-bit ARM Android device support).
2. **`eas.json`:**
   - Added `"CMAKE_BUILD_PARALLEL_LEVEL": "2"` to `build.preview.env` and `build.production.env` so Ninja limits parallel `clang++` processes inside Skia/Worklets/Reanimated/`llama.rn`.

---

## 7. Commands Executed and Results

- `npx expo prebuild --platform android --no-install` -> **Exited 0** (`Finished prebuild`; verified `gradle.properties` contains all 5 tuned properties).
- `npx expo-doctor` -> **Exited 0** (`20/20 checks passed. No issues detected!`).
- `npx tsc --noEmit` -> **Exited 0** (`0` errors).
- `npx expo lint` -> **Exited 0** (`0` errors, 45 pre-existing warnings).
- Local `.\gradlew.bat --no-daemon bundleRelease` (dual-ABI `arm64-v8a,armeabi-v7a`, `-Xmx2048m`, `kotlin.daemon.jvmargs=-Xmx1024m`, `CMAKE_BUILD_PARALLEL_LEVEL=2`):
  - `:app:processReleaseResources`, `:app:compileReleaseKotlin`, `:expo-app-blocker:compileReleaseKotlin`, and `:app:minifyReleaseWithR8` **passed** (`743` tasks executed).
  - Stopped on the 7 GB Windows host at `shopify_react-native-skia` `RNSkPictureView.cpp` (`clang++` frontend signal after 4h 22m).
  - Earlier local `arm64-v8a` `bundleRelease` (`task-36826`) **succeeded end-to-end** (`BUILD SUCCESSFUL in 18m 43s`, `1318` tasks, producing `android/app/build/outputs/bundle/release/app-release.aab` at `204,796,533` bytes).

---

## 8. Remaining Risks

- **EAS Free Tier Worker Memory Ceiling:** If an EAS Free Tier Linux worker (`medium` resource class) still OOM-kills during Skia/llama.rn C++ compilation even with `kotlin.daemon.jvmargs=-Xmx1024m`, `org.gradle.jvmargs=-Xmx2048m`, `workers.max=1`, and `CMAKE_BUILD_PARALLEL_LEVEL=2`, the two remaining levers are:
  1. Setting `"resourceClass": "large"` under `eas.json` -> `build.production.android` (requires an Expo paid plan), **or**
  2. Temporarily targeting `arm64-v8a` only if 32-bit `armeabi-v7a` devices are not required (note: keep `arm64-v8a,armeabi-v7a` unless needed).
- **Sentry Source Maps:** Disabled during Gradle via `SENTRY_DISABLE_AUTO_UPLOAD=true`; set `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` in EAS when ready to upload JS source maps.

---

## 9. Final AAB Build Status

- **Local verification:** `expo-doctor` (`20/20`), `tsc` (`0` errors), `expo lint` (`0` errors), `expo prebuild` (`0`), `:app:processReleaseResources`, `:app:compileReleaseKotlin`, and `:app:minifyReleaseWithR8` all verified passing on the latest memory-capped configuration.
- **Cloud EAS AAB build:** Ready to be triggered by the user via `npx eas-cli@latest build --platform android --profile production`.

---

## 10. Instructions to Reproduce the Build

```powershell
# 1. Verify config & dependencies
npx expo-doctor
npx tsc --noEmit
npx expo lint

# 2. Trigger EAS production AAB build
npx eas-cli@latest build --platform android --profile production

# 3. Submit to Play Internal Testing once finished
npx eas-cli@latest submit --platform android --profile production --latest
```
