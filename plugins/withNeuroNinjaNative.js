const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withMainApplication,
} = require('expo/config-plugins');

const CUSTOM_PACKAGES = [
  'NinjaAlarmPackage()',
  'NinjaFinancePackage()',
  'NinjaLauncherPackage()',
  'NinjaOfflineSpeechPackage()',
  'NinjaTranslatePackage()',
];

const PROGUARD_MARKER = '# NeuroNinja native modules & voice/AI engines';
const PROGUARD_RULES = `
${PROGUARD_MARKER}
-keep class com.neuroninja.app.** { *; }
-keep class com.k2fsa.sherpa.onnx.** { *; }
-dontwarn com.k2fsa.sherpa.onnx.**
-keep class ai.onnxruntime.** { *; }
-dontwarn ai.onnxruntime.**
-keep class com.rnllama.** { *; }
-dontwarn com.rnllama.**
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**
-keep class com.google.android.gms.auth.api.** { *; }
-dontwarn com.google.android.gms.auth.api.**
`;

function ensurePermission(manifest, permissionName) {
  manifest['uses-permission'] = manifest['uses-permission'] || [];
  const exists = manifest['uses-permission'].some(
    (p) => p.$?.['android:name'] === permissionName
  );
  if (!exists) {
    manifest['uses-permission'].push({ $: { 'android:name': permissionName } });
  }
}

function upsertByName(list, item) {
  const name = item.$?.['android:name'];
  const idx = list.findIndex((entry) => entry.$?.['android:name'] === name);
  if (idx >= 0) {
    list[idx] = item;
  } else {
    list.push(item);
  }
}

/**
 * Reproduces NeuroNinja's custom Kotlin modules, MainActivity, MainApplication packages,
 * AndroidManifest services/receivers/launcher filters, Gradle dependencies/pickFirsts,
 * ProGuard rules, and raw alarm audio assets across `expo prebuild` and EAS Build.
 */
module.exports = function withNeuroNinjaNative(config) {
  // 1. Copy custom Kotlin files + raw alarm wavs + ProGuard keep rules
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const androidRoot = cfg.modRequest.platformProjectRoot;

      const srcKtDir = path.join(projectRoot, 'native-android', 'com', 'neuroninja', 'app');
      const dstKtDir = path.join(androidRoot, 'app', 'src', 'main', 'java', 'com', 'neuroninja', 'app');
      if (fs.existsSync(srcKtDir)) {
        fs.mkdirSync(dstKtDir, { recursive: true });
        for (const file of fs.readdirSync(srcKtDir)) {
          if (file.endsWith('.kt')) {
            fs.copyFileSync(path.join(srcKtDir, file), path.join(dstKtDir, file));
          }
        }
      }

      const srcSoundsDir = path.join(projectRoot, 'assets', 'sounds');
      const dstRawDir = path.join(androidRoot, 'app', 'src', 'main', 'res', 'raw');
      if (fs.existsSync(srcSoundsDir)) {
        fs.mkdirSync(dstRawDir, { recursive: true });
        for (const file of fs.readdirSync(srcSoundsDir)) {
          if (file.endsWith('.wav')) {
            fs.copyFileSync(path.join(srcSoundsDir, file), path.join(dstRawDir, file));
          }
        }
      }

      const srcLibsDir = path.join(projectRoot, 'native-android', 'libs');
      const dstLibsDir = path.join(androidRoot, 'app', 'libs');
      if (fs.existsSync(srcLibsDir)) {
        fs.mkdirSync(dstLibsDir, { recursive: true });
        for (const file of fs.readdirSync(srcLibsDir)) {
          if (file.endsWith('.aar') || file.endsWith('.jar')) {
            fs.copyFileSync(path.join(srcLibsDir, file), path.join(dstLibsDir, file));
          }
        }
      }

      const srcKeystoreProps = path.join(projectRoot, 'keystores', 'keystore.properties');
      const dstKeystoreProps = path.join(androidRoot, 'keystore.properties');
      if (fs.existsSync(srcKeystoreProps)) {
        fs.copyFileSync(srcKeystoreProps, dstKeystoreProps);
      }

      const proguardPath = path.join(androidRoot, 'app', 'proguard-rules.pro');
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes(PROGUARD_MARKER)) {
          fs.writeFileSync(proguardPath, `${current.trimEnd()}\n${PROGUARD_RULES}`, 'utf8');
        }
      }

      return cfg;
    },
  ]);

  // 2. Register custom ReactPackages in MainApplication.kt
  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    const anchor = '// add(MyReactNativePackage())';
    for (const pkg of CUSTOM_PACKAGES) {
      if (!contents.includes(pkg)) {
        if (contents.includes(anchor)) {
          contents = contents.replace(anchor, `${anchor}\n          add(${pkg})`);
        } else {
          contents = contents.replace(
            'PackageList(this).packages.apply {',
            `PackageList(this).packages.apply {\n          add(${pkg})`
          );
        }
      }
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  // 3. Patch android/app/build.gradle (ML Kit, onnxruntime pickFirst, Windows CMake staging, keystore.properties)
  config = withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;

    const mlkitDep = 'implementation("com.google.mlkit:text-recognition:16.0.1")';
    const mlkitTranslateDep = 'implementation("com.google.mlkit:translate:17.0.3")';
    const mlkitLangIdDep = 'implementation("com.google.mlkit:language-id:17.0.6")';
    const workManagerDep = 'implementation("androidx.work:work-runtime-ktx:2.9.1")';
    const onnxDep = 'implementation("com.microsoft.onnxruntime:onnxruntime-android:1.19.2")';
    const sherpaDep = 'implementation(files("libs/sherpa-onnx.aar"))';
    if (!contents.includes('com.google.mlkit:text-recognition')) {
      contents = contents.replace(
        'implementation("com.facebook.react:react-android")',
        `implementation("com.facebook.react:react-android")\n    ${mlkitDep}`
      );
    }
    if (!contents.includes('com.google.mlkit:translate')) {
      contents = contents.replace(
        'implementation("com.facebook.react:react-android")',
        `implementation("com.facebook.react:react-android")\n    ${mlkitTranslateDep}`
      );
    }
    if (!contents.includes('com.google.mlkit:language-id')) {
      contents = contents.replace(
        'implementation("com.facebook.react:react-android")',
        `implementation("com.facebook.react:react-android")\n    ${mlkitLangIdDep}`
      );
    }
    if (!contents.includes('androidx.work:work-runtime-ktx')) {
      contents = contents.replace(
        'implementation("com.facebook.react:react-android")',
        `implementation("com.facebook.react:react-android")\n    ${workManagerDep}`
      );
    }
    if (!contents.includes('com.microsoft.onnxruntime:onnxruntime-android')) {
      contents = contents.replace(
        'implementation("com.facebook.react:react-android")',
        `implementation("com.facebook.react:react-android")\n    ${onnxDep}`
      );
    }
    if (!contents.includes('libs/sherpa-onnx.aar')) {
      contents = contents.replace(
        'implementation("com.facebook.react:react-android")',
        `implementation("com.facebook.react:react-android")\n    ${sherpaDep}`
      );
    }

    if (!contents.includes("**/libonnxruntime.so")) {
      if (contents.includes('jniLibs {')) {
        contents = contents.replace(
          'jniLibs {',
          "jniLibs {\n            pickFirsts += ['**/libonnxruntime.so']"
        );
      } else if (contents.includes('android {')) {
        contents = contents.replace(
          'android {',
          "android {\n    packagingOptions {\n        jniLibs {\n            pickFirsts += ['**/libonnxruntime.so']\n        }\n    }"
        );
      }
    }

    if (!contents.includes('buildStagingDirectory file("C:/nn_cxx")') && contents.includes('defaultConfig {')) {
      const cmakeBlock = `    if (System.getProperty('os.name').toLowerCase().contains('windows')) {\n        externalNativeBuild {\n            cmake {\n                buildStagingDirectory file("C:/nn_cxx")\n            }\n        }\n    }\n    signingConfigs {`;
      contents = contents.replace('    signingConfigs {', cmakeBlock);
    }

    if (!contents.includes("signingConfigs.release") && contents.includes('signingConfigs {')) {
      const releaseSigning = `        release {\n            def ksPropsFile = rootProject.file('keystore.properties')\n            if (ksPropsFile.exists()) {\n                def ksProps = new Properties()\n                ksProps.load(new FileInputStream(ksPropsFile))\n                storeFile file(ksProps['storeFile'])\n                storePassword ksProps['storePassword']\n                keyAlias ksProps['keyAlias']\n                keyPassword ksProps['keyPassword']\n            } else if (project.hasProperty('allowDebugReleaseSign')) {\n                storeFile file('debug.keystore')\n                storePassword 'android'\n                keyAlias 'androiddebugkey'\n                keyPassword 'android'\n            } else {\n                throw new GradleException("Missing keystore.properties for release signing.")\n            }\n        }`;
      contents = contents.replace('    signingConfigs {', `    signingConfigs {\n${releaseSigning}`);
      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
        '$1signingConfig signingConfigs.release'
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  // 4. Patch AndroidManifest.xml (extra permissions, services, receivers, MainActivity HOME/configChanges)
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (manifest.application?.[0]?.$) {
      manifest.application[0].$['android:allowBackup'] = 'false';
    }

    const extraPermissions = [
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      'android.permission.VIBRATE',
      'android.permission.ACCESS_NETWORK_STATE',
      'android.permission.ACCESS_WIFI_STATE',
      'android.permission.CHANGE_WIFI_MULTICAST_STATE',
    ];
    for (const perm of extraPermissions) {
      ensurePermission(manifest, perm);
    }

    // Prevent Google Play Console duplicate ACCESS_FINE_LOCATION error when rxandroidble2 injects
    // <uses-permission-sdk-23 android:name="android.permission.ACCESS_FINE_LOCATION"/> without maxSdkVersion
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    manifest['uses-permission-sdk-23'] = manifest['uses-permission-sdk-23'] || [];
    const hasSdk23FineLocRemove = manifest['uses-permission-sdk-23'].some(
      (p) => p.$?.['android:name'] === 'android.permission.ACCESS_FINE_LOCATION'
    );
    if (!hasSdk23FineLocRemove) {
      manifest['uses-permission-sdk-23'].push({
        $: {
          'android:name': 'android.permission.ACCESS_FINE_LOCATION',
          'tools:node': 'remove',
        },
      });
    }

    manifest['uses-feature'] = manifest['uses-feature'] || [];
    const optionalFeatures = [
      'android.hardware.camera',
      'android.hardware.camera.autofocus',
      'android.hardware.microphone',
    ];
    for (const feat of optionalFeatures) {
      const existing = manifest['uses-feature'].find((f) => f.$?.['android:name'] === feat);
      if (existing) {
        existing.$['android:required'] = 'false';
      } else {
        manifest['uses-feature'].push({
          $: { 'android:name': feat, 'android:required': 'false' },
        });
      }
    }

    manifest.queries = manifest.queries || [{}];
    const queries = manifest.queries[0];
    queries.intent = queries.intent || [];
    const hasLauncherQuery = queries.intent.some((i) =>
      i.action?.some((a) => a.$?.['android:name'] === 'android.intent.action.MAIN')
    );
    if (!hasLauncherQuery) {
      queries.intent.push({
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
      });
    }

    const app = manifest.application?.[0];
    if (!app) return cfg;

    app.$['android:enableOnBackInvokedCallback'] = 'false';

    app.service = app.service || [];
    upsertByName(app.service, {
      $: {
        'android:name': '.NinjaWakeWordService',
        'android:enabled': 'true',
        'android:exported': 'false',
        'android:foregroundServiceType': 'microphone',
      },
    });
    upsertByName(app.service, {
      $: {
        'android:name': '.NinjaFinanceNotificationListener',
        'android:label': 'NeuroNinja Finance Auto-Capture',
        'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        'android:exported': 'true',
      },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }],
        },
      ],
    });

    app.receiver = app.receiver || [];
    upsertByName(app.receiver, {
      $: {
        'android:name': '.NinjaAlarmReceiver',
        'android:enabled': 'true',
        'android:exported': 'false',
      },
    });
    upsertByName(app.receiver, {
      $: {
        'android:name': '.NinjaAlarmBootReceiver',
        'android:enabled': 'true',
        'android:exported': 'true',
      },
      'intent-filter': [
        {
          action: [
            { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
            { $: { 'android:name': 'android.intent.action.TIME_SET' } },
            { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
            { $: { 'android:name': 'android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED' } },
          ],
        },
      ],
    });

    const mainActivity = (app.activity || []).find(
      (a) => a.$?.['android:name'] === '.MainActivity'
    );
    if (mainActivity) {
      mainActivity.$['android:resumeWhilePausing'] = 'true';
      const cfgChanges = mainActivity.$['android:configChanges'] || '';
      if (!cfgChanges.includes('assetsPaths')) {
        mainActivity.$['android:configChanges'] = cfgChanges
          ? `${cfgChanges}|assetsPaths`
          : 'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths';
      }
      mainActivity['intent-filter'] = mainActivity['intent-filter'] || [];
      const hasHomeFilter = mainActivity['intent-filter'].some((f) =>
        f.category?.some((c) => c.$?.['android:name'] === 'android.intent.category.HOME')
      );
      if (!hasHomeFilter) {
        mainActivity['intent-filter'].push({
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [
            { $: { 'android:name': 'android.intent.category.HOME' } },
            { $: { 'android:name': 'android.intent.category.DEFAULT' } },
          ],
        });
      }
    }

    return cfg;
  });

  // 5. Tune Gradle memory/parallelism in gradle.properties so EAS Free Tier builders do not OOM-kill the daemon
  config = withGradleProperties(config, (cfg) => {
    const upsertProp = (key, value) => {
      const idx = cfg.modResults.findIndex((item) => item.type === 'property' && item.key === key);
      if (idx >= 0) {
        cfg.modResults[idx].value = value;
      } else {
        cfg.modResults.push({ type: 'property', key, value });
      }
    };

    upsertProp('org.gradle.jvmargs', '-Xmx2048m -XX:MaxMetaspaceSize=384m');
    upsertProp('kotlin.daemon.jvmargs', '-Xmx1024m -XX:MaxMetaspaceSize=256m');
    upsertProp('org.gradle.parallel', 'false');
    upsertProp('org.gradle.workers.max', '1');
    upsertProp('reactNativeArchitectures', 'arm64-v8a,armeabi-v7a');
    upsertProp('rnllamaVariants', 'rnllama');
    upsertProp('android.kotlinVersion', '2.2.0');
    return cfg;
  });

  return config;
};
