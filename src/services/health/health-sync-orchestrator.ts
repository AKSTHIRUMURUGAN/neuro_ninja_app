import AsyncStorage from '@react-native-async-storage/async-storage';
import { healthConnectService } from './health-connect-service';
import { bleWatchService } from './ble-watch-service';
import { getDailySteps } from './vitals-service';

export type HealthDataSource = 'health_connect' | 'ble_watch' | 'pedometer' | 'accelerometer' | 'manual';

export const SOURCE_PRIORITY: HealthDataSource[] = [
  'health_connect',
  'ble_watch',
  'pedometer',
  'accelerometer',
  'manual',
];

export interface HealthSyncMeta {
  lastSyncedAt: string | null;
  primarySource: HealthDataSource;
  healthConnectAvailable: boolean;
  healthConnectNativeReady: boolean;
  bleNativeReady: boolean;
  steps: number;
  goalSteps: number;
  latestHr?: number;
  restingHr?: number;
  spo2Pct?: number;
  sleepMinutes?: number;
}

const META_KEY = '@neuroninja_health_sync_meta_v1';
const THROTTLE_MS = 15 * 60 * 1000;

export async function getHealthSyncMeta(): Promise<HealthSyncMeta> {
  const [raw, stepsRec, hcAvail] = await Promise.all([
    AsyncStorage.getItem(META_KEY).catch(() => null),
    getDailySteps().catch(() => ({ steps: 0, goalSteps: 8000, source: 'manual' })),
    healthConnectService.checkAvailability().catch(() => 'unavailable' as const),
  ]);

  let saved: Partial<HealthSyncMeta> = {};
  if (raw) {
    try {
      saved = JSON.parse(raw) as Partial<HealthSyncMeta>;
    } catch {
      saved = {};
    }
  }

  return {
    lastSyncedAt: saved.lastSyncedAt ?? null,
    primarySource: (saved.primarySource as HealthDataSource) ?? 'pedometer',
    healthConnectAvailable: hcAvail === 'installed',
    healthConnectNativeReady: healthConnectService.isNativePackageInstalled(),
    bleNativeReady: bleWatchService.isNativePackageInstalled(),
    steps: Math.max(saved.steps ?? 0, stepsRec.steps ?? 0),
    goalSteps: stepsRec.goalSteps ?? 8000,
    latestHr: saved.latestHr,
    restingHr: saved.restingHr,
    spo2Pct: saved.spo2Pct,
    sleepMinutes: saved.sleepMinutes,
  };
}

export async function runUnifiedHealthSync(force = false): Promise<HealthSyncMeta> {
  const current = await getHealthSyncMeta();
  if (!force && current.lastSyncedAt) {
    const age = Date.now() - new Date(current.lastSyncedAt).getTime();
    if (age < THROTTLE_MS) return current;
  }

  let next: HealthSyncMeta = { ...current };
  const hcSnap = await healthConnectService.syncLatestWindow(24);
  if (hcSnap) {
    next = {
      ...next,
      steps: Math.max(hcSnap.steps, current.steps),
      latestHr: hcSnap.latestHr ?? next.latestHr,
      restingHr: hcSnap.restingHr ?? next.restingHr,
      spo2Pct: hcSnap.spo2Pct ?? next.spo2Pct,
      sleepMinutes: hcSnap.sleepMinutes ?? next.sleepMinutes,
      primarySource: 'health_connect',
      lastSyncedAt: hcSnap.syncedAt,
    };
  } else {
    next.lastSyncedAt = new Date().toISOString();
  }

  await AsyncStorage.setItem(META_KEY, JSON.stringify(next));
  return next;
}

export async function clearSyncedHealthCache(): Promise<void> {
  await AsyncStorage.removeItem(META_KEY);
}
