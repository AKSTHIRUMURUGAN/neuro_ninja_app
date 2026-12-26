#!/usr/bin/env node
/**
 * Pre-build Play Store / Internal Track version check & auto-bump.
 *
 * Checks:
 *  1. Google Play Developer API (if keystores/play-service-account.json or GOOGLE_PLAY_JSON_KEY exists)
 *  2. Public Play Store listing (https://play.google.com/store/apps/details?id=com.neuroninja.app)
 *  3. Local deployed ledger (scripts/deployed-version.json)
 *
 * If the local versionCode is already deployed/built (or matches Play Store),
 * increments versionCode in both app.json and android/app/build.gradle.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const APP_JSON_PATH = path.join(ROOT, 'app.json');
const BUILD_GRADLE_PATH = path.join(ROOT, 'android', 'app', 'build.gradle');
const LEDGER_PATH = path.join(__dirname, 'deployed-version.json');
const PACKAGE_NAME = 'com.neuroninja.app';

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const MARK_BUILT = args.has('--mark-built');

function readLocalVersions() {
  const appJson = JSON.parse(fs.readFileSync(APP_JSON_PATH, 'utf8'));
  const gradleSrc = fs.readFileSync(BUILD_GRADLE_PATH, 'utf8');

  const appCode = Number(appJson?.expo?.android?.versionCode ?? 0);
  const appName = String(appJson?.expo?.version ?? '1.0.0');

  const codeMatch = gradleSrc.match(/versionCode\s+(\d+)/);
  const nameMatch = gradleSrc.match(/versionName\s+"([^"]+)"/);

  const gradleCode = codeMatch ? Number(codeMatch[1]) : appCode;
  const gradleName = nameMatch ? nameMatch[1] : appName;

  return {
    appJson,
    gradleSrc,
    versionCode: Math.max(appCode, gradleCode),
    versionName: gradleName || appName,
  };
}

function writeLocalVersionCode(nextCode) {
  const appJson = JSON.parse(fs.readFileSync(APP_JSON_PATH, 'utf8'));
  if (!appJson.expo) appJson.expo = {};
  if (!appJson.expo.android) appJson.expo.android = {};
  appJson.expo.android.versionCode = nextCode;
  fs.writeFileSync(APP_JSON_PATH, JSON.stringify(appJson, null, 2) + '\n', 'utf8');

  const gradleSrc = fs.readFileSync(BUILD_GRADLE_PATH, 'utf8');
  const updatedGradle = gradleSrc.replace(/versionCode\s+\d+/, `versionCode ${nextCode}`);
  fs.writeFileSync(BUILD_GRADLE_PATH, updatedGradle, 'utf8');
}

function readLedger() {
  try {
    if (fs.existsSync(LEDGER_PATH)) {
      return JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
    }
  } catch {
    // ignore corrupt ledger
  }
  return { packageName: PACKAGE_NAME, versionCode: 0, versionName: '' };
}

function writeLedger(versionCode, versionName) {
  const payload = {
    packageName: PACKAGE_NAME,
    versionCode,
    versionName,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

function httpRequest(url, options = {}, body = null) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { timeout: 10000, ...options }, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => resolve({ status: res.statusCode || 0, data }));
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Request timeout'));
    });
    if (body) req.write(body);
    req.end();
  });
}

async function fetchPublicPlayVersion() {
  try {
    const url = `https://play.google.com/store/apps/details?id=${PACKAGE_NAME}&hl=en`;
    const res = await httpRequest(url, {
      method: 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (res.status === 404) {
      return { available: false, reason: 'HTTP 404 (Internal/Closed Testing listing)' };
    }
    if (res.status !== 200) {
      return { available: false, reason: `HTTP ${res.status}` };
    }
    const match = res.data.match(/\[\[\["(\d+\.\d+\.\d+)"\]\]/);
    if (match) {
      return { available: true, versionName: match[1] };
    }
    return { available: false, reason: 'Version string not found in Play Store HTML' };
  } catch (err) {
    return { available: false, reason: err.message };
  }
}

async function fetchPlayDeveloperApiVersionCode() {
  const keyPath =
    process.env.GOOGLE_PLAY_JSON_KEY ||
    path.join(ROOT, 'keystores', 'play-service-account.json');
  if (!fs.existsSync(keyPath)) return null;

  try {
    const creds = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claim = Buffer.from(
      JSON.stringify({
        iss: creds.client_email,
        scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: 'https://oauth2.googleapis.com/token',
        exp: now + 3600,
        iat: now,
      })
    ).toString('base64url');

    const sign = crypto.createSign('RSA-SHA256');
    sign.update(`${header}.${claim}`);
    const sig = sign.sign(creds.private_key, 'base64url');
    const assertion = `${header}.${claim}.${sig}`;

    const tokenBody = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString();

    const tokenRes = await httpRequest(
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      },
      tokenBody
    );
    const tokenJson = JSON.parse(tokenRes.data);
    if (!tokenJson.access_token) return null;

    const authHeaders = {
      Authorization: `Bearer ${tokenJson.access_token}`,
      'Content-Type': 'application/json',
    };

    const editRes = await httpRequest(
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits`,
      { method: 'POST', headers: authHeaders },
      '{}'
    );
    const editJson = JSON.parse(editRes.data);
    if (!editJson.id) return null;

    const tracksRes = await httpRequest(
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editJson.id}/tracks`,
      { method: 'GET', headers: authHeaders }
    );
    const tracksJson = JSON.parse(tracksRes.data);
    let maxCode = 0;
    for (const track of tracksJson.tracks || []) {
      for (const rel of track.releases || []) {
        for (const vc of rel.versionCodes || []) {
          const n = Number(vc);
          if (n > maxCode) maxCode = n;
        }
      }
    }
    return maxCode > 0 ? maxCode : null;
  } catch (err) {
    console.warn(`[VersionCheck] Play Developer API check skipped: ${err.message}`);
    return null;
  }
}

async function main() {
  const local = readLocalVersions();

  if (MARK_BUILT) {
    if (!DRY_RUN) {
      writeLedger(local.versionCode, local.versionName);
    }
    console.log(
      `[VersionCheck] Recorded built versionCode=${local.versionCode} (${local.versionName}) in deployed-version.json`
    );
    return;
  }

  const ledger = readLedger();
  const playApiCode = await fetchPlayDeveloperApiVersionCode();
  const publicPlay = await fetchPublicPlayVersion();

  console.log(`[VersionCheck] Local: versionCode=${local.versionCode}, versionName=${local.versionName}`);
  if (playApiCode) {
    console.log(`[VersionCheck] Play Developer API highest versionCode: ${playApiCode}`);
  }
  if (publicPlay.available) {
    console.log(`[VersionCheck] Public Play Store versionName: ${publicPlay.versionName}`);
  } else {
    console.log(`[VersionCheck] Public Play Store (${PACKAGE_NAME}): ${publicPlay.reason}`);
  }
  console.log(`[VersionCheck] Local deployed ledger: versionCode=${ledger.versionCode}`);

  const highestDeployedCode = Math.max(playApiCode || 0, ledger.versionCode || 0);
  const publicVersionMatches =
    publicPlay.available && publicPlay.versionName === local.versionName;

  if (highestDeployedCode >= local.versionCode || publicVersionMatches) {
    const nextCode = Math.max(local.versionCode, highestDeployedCode) + 1;
    if (DRY_RUN) {
      console.log(
        `[VersionCheck] [DRY-RUN] Already deployed -> would bump versionCode ${local.versionCode} -> ${nextCode} in app.json & android/app/build.gradle`
      );
    } else {
      writeLocalVersionCode(nextCode);
      console.log(
        `[VersionCheck] Already deployed -> bumped versionCode ${local.versionCode} -> ${nextCode} in app.json & android/app/build.gradle`
      );
    }
  } else {
    console.log(`[VersionCheck] versionCode ${local.versionCode} is newer than deployed (${highestDeployedCode}). Keeping ${local.versionCode}.`);
  }
}

main().catch((err) => {
  console.error('[VersionCheck] Unexpected error:', err);
  process.exit(1);
});
