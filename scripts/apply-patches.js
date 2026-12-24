const fs = require('fs');
const path = require('path');

const patchesDir = path.join(__dirname, '..', 'patches', 'expo-app-blocker');
const blockerRoot = path.join(__dirname, '..', 'node_modules', 'expo-app-blocker');
const javaTargetDir = path.join(blockerRoot, 'android', 'src', 'main', 'java', 'expo', 'modules', 'appblocker');
const xmlTargetFile = path.join(blockerRoot, 'android', 'src', 'main', 'res', 'xml', 'accessibility_service_config.xml');
const stringsTargetFile = path.join(blockerRoot, 'android', 'src', 'main', 'res', 'values', 'strings.xml');
const drawableTargetDir = path.join(blockerRoot, 'android', 'src', 'main', 'res', 'drawable');
const manifestTargetFile = path.join(blockerRoot, 'android', 'src', 'main', 'AndroidManifest.xml');
const tsIndexTargetFile = path.join(blockerRoot, 'src', 'index.ts');

if (fs.existsSync(patchesDir) && fs.existsSync(blockerRoot)) {
  const files = fs.readdirSync(patchesDir);
  for (const file of files) {
    const src = path.join(patchesDir, file);
    if (file.endsWith('.kt') && fs.existsSync(javaTargetDir)) {
      fs.copyFileSync(src, path.join(javaTargetDir, file));
      console.log(`[apply-patches] Synced ${file} to java/expo/modules/appblocker`);
    } else if (file === 'accessibility_service_config.xml') {
      fs.mkdirSync(path.dirname(xmlTargetFile), { recursive: true });
      fs.copyFileSync(src, xmlTargetFile);
      console.log(`[apply-patches] Synced ${file} to res/xml`);
    } else if (file === 'strings.xml') {
      fs.mkdirSync(path.dirname(stringsTargetFile), { recursive: true });
      fs.copyFileSync(src, stringsTargetFile);
      console.log(`[apply-patches] Synced ${file} to res/values`);
    } else if (file.endsWith('.webp')) {
      fs.mkdirSync(drawableTargetDir, { recursive: true });
      fs.copyFileSync(src, path.join(drawableTargetDir, file));
      console.log(`[apply-patches] Synced ${file} to res/drawable`);
    } else if (file === 'AndroidManifest.xml') {
      fs.copyFileSync(src, manifestTargetFile);
      console.log(`[apply-patches] Synced ${file} to android/src/main`);
    } else if (file === 'index.ts.patchfile') {
      fs.copyFileSync(src, tsIndexTargetFile);
      console.log(`[apply-patches] Synced ${file} to src/index.ts`);
    }
  }
}

// Ensure llama.rn enables buildConfig for AGP 9+ and uses short CMake staging dir on Windows
const llamaBuildGradle = path.join(__dirname, '..', 'node_modules', 'llama.rn', 'android', 'build.gradle');
if (fs.existsSync(llamaBuildGradle)) {
  let raw = fs.readFileSync(llamaBuildGradle, 'utf8');
  let changed = false;
  if (!raw.includes('buildFeatures') && raw.includes('android {')) {
    raw = raw.replace('android {\n', 'android {\n  buildFeatures {\n    buildConfig true\n  }\n');
    changed = true;
    console.log('[apply-patches] Enabled buildFeatures.buildConfig in llama.rn');
  }
  if (!raw.includes('C:/ll_cxx') && raw.includes('android {')) {
    raw = raw.replace(
      'android {\n',
      "android {\n  if (System.getProperty('os.name').toLowerCase().contains('windows')) {\n    externalNativeBuild {\n      cmake {\n        buildStagingDirectory file(\"C:/ll_cxx\")\n      }\n    }\n  }\n"
    );
    changed = true;
    console.log('[apply-patches] Set Windows buildStagingDirectory C:/ll_cxx in llama.rn');
  }
  if (changed) {
    fs.writeFileSync(llamaBuildGradle, raw, 'utf8');
  }
}
