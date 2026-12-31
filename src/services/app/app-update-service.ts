import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';
import { syncEngine } from '../sync/sync-engine';
import { isDeviceOnline } from '../network/network-guard';

export type UpdateMode = 'none' | 'optional' | 'mandatory';

export interface RemoteVersionInfo {
  platform: string;
  latestBuild: number;
  minimumBuild: number;
  version: string;
  notes: string;
  storeUrl: string;
  marketUrl: string;
}

export interface UpdateCheckResult {
  mode: UpdateMode;
  installedBuild: number;
  installedVersion: string;
  remote: RemoteVersionInfo | null;
}

const SNOOZE_KEY = '@nn_update_snooze_v1';
const SNOOZE_MS = 24 * 60 * 60 * 1000;
const AUTO_CHECK_COOLDOWN_MS = 30 * 60 * 1000;
const DEFAULT_STORE_URL = 'https://play.google.com/store/apps/details?id=com.neuroninja.app';
const DEFAULT_MARKET_URL = 'market://details?id=com.neuroninja.app';

let lastAutoCheckAt = 0;

export function getInstalledAppVersion(): { buildNumber: number; versionName: string } {
  const nativeBuild = Number(Application.nativeBuildVersion);
  const configBuild = Number(Constants.expoConfig?.android?.versionCode);
  const buildNumber =
    Number.isFinite(nativeBuild) && nativeBuild > 0
      ? nativeBuild
      : Number.isFinite(configBuild) && configBuild > 0
        ? configBuild
        : 1;

  const versionName =
    Application.nativeApplicationVersion ||
    Constants.expoConfig?.version ||
    '1.0.2';

  return { buildNumber, versionName };
}

async function isSnoozedForBuild(latestBuild: number): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(SNOOZE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { build?: number; until?: number };
    return parsed.build === latestBuild && typeof parsed.until === 'number' && Date.now() < parsed.until;
  } catch {
    return false;
  }
}

export async function snoozeOptionalUpdate(latestBuild: number): Promise<void> {
  try {
    await AsyncStorage.setItem(
      SNOOZE_KEY,
      JSON.stringify({ build: latestBuild, until: Date.now() + SNOOZE_MS })
    );
  } catch {
    // ignore storage errors
  }
}

export async function openPlayStoreListing(
  storeUrl = DEFAULT_STORE_URL,
  marketUrl = DEFAULT_MARKET_URL
): Promise<void> {
  try {
    if (Platform.OS === 'android') {
      const canOpenMarket = await Linking.canOpenURL(marketUrl);
      if (canOpenMarket) {
        await Linking.openURL(marketUrl);
        return;
      }
    }
    await Linking.openURL(storeUrl);
  } catch {
    try {
      await Linking.openURL(DEFAULT_STORE_URL);
    } catch {
      // ignore
    }
  }
}

export async function checkForAppUpdate(options?: { force?: boolean }): Promise<UpdateCheckResult> {
  const { buildNumber: installedBuild, versionName: installedVersion } = getInstalledAppVersion();
  const force = Boolean(options?.force);

  if (Platform.OS === 'web') {
    return { mode: 'none', installedBuild, installedVersion, remote: null };
  }

  if (!force && Date.now() - lastAutoCheckAt < AUTO_CHECK_COOLDOWN_MS) {
    return { mode: 'none', installedBuild, installedVersion, remote: null };
  }
  if (!(await isDeviceOnline(false))) {
    return { mode: 'none', installedBuild, installedVersion, remote: null };
  }
  lastAutoCheckAt = Date.now();

  try {
    const apiUrl = await syncEngine.getApiUrl();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    const res = await fetch(`${apiUrl}/api/app/version?platform=${Platform.OS}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return { mode: 'none', installedBuild, installedVersion, remote: null };
    }

    const data = (await res.json()) as Partial<RemoteVersionInfo>;
    const latestBuild = Number(data.latestBuild ?? installedBuild);
    const minimumBuild = Number(data.minimumBuild ?? 1);

    const remote: RemoteVersionInfo = {
      platform: String(data.platform || Platform.OS),
      latestBuild: Number.isFinite(latestBuild) ? latestBuild : installedBuild,
      minimumBuild: Number.isFinite(minimumBuild) ? minimumBuild : 1,
      version: String(data.version || installedVersion),
      notes: String(data.notes || 'Bug fixes and performance improvements.'),
      storeUrl: String(data.storeUrl || DEFAULT_STORE_URL),
      marketUrl: String(data.marketUrl || DEFAULT_MARKET_URL),
    };

    if (installedBuild < remote.minimumBuild) {
      return { mode: 'mandatory', installedBuild, installedVersion, remote };
    }

    if (installedBuild < remote.latestBuild) {
      if (!force && (await isSnoozedForBuild(remote.latestBuild))) {
        return { mode: 'none', installedBuild, installedVersion, remote };
      }
      return { mode: 'optional', installedBuild, installedVersion, remote };
    }

    return { mode: 'none', installedBuild, installedVersion, remote };
  } catch {
    // Offline-safe: fail silently so users are never blocked when offline
    return { mode: 'none', installedBuild, installedVersion, remote: null };
  }
}
