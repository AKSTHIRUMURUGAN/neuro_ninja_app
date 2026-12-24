import AsyncStorage from '@react-native-async-storage/async-storage';
import { healthConnectService, type HealthConnectDiagnostics } from './health-connect-service';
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

export type BridgeStatus = 'synced' | 'empty_source' | 'no_permissions';

export interface HealthSyncMeta {
  lastSyncedAt: string | null;
  primarySource: HealthDataSource;
  bridgeStatus?: BridgeStatus;
  healthConnectAvailable: boolean;
  healthConnectNativeReady: boolean;
  bleNativeReady: boolean;
  steps: number;
  goalSteps: number;
  latestHr?: number;
  restingHr?: number;
  spo2Pct?: number;
  sleepMinutes?: number;
  sleepScore?: number;
  activeCalories?: number;
  hrvMs?: number;
  vo2Max?: number;
  bodyTempC?: number;
  respRate?: number;
  diagnostics?: HealthConnectDiagnostics;
}

export interface StressEstimate {
  score: number; // 0-100 (lower = calmer)
  label: 'Calm' | 'Balanced' | 'Elevated' | 'High';
  color: string;
  basis: string;
}

/**
 * Estimates stress cleanly from live HR / Resting HR / HRV / Sleep when no native HC stress score exists.
 */
export function computeStressEstimate(params: {
  latestHr?: number;
  restingHr?: number;
  hrvMs?: number;
  sleepScore?: number;
}): StressEstimate | undefined {
  const { latestHr, restingHr, hrvMs, sleepScore } = params;
  if (!latestHr && !hrvMs) return undefined;

  let score = 42;
  const parts: string[] = [];

  if (latestHr && restingHr && restingHr > 35) {
    const diff = latestHr - restingHr;
    score += Math.max(-18, Math.min(35, diff * 1.15));
    parts.push('HR vs RHR');
  } else if (latestHr) {
    score += Math.max(-18, Math.min(34, (latestHr - 72) * 1.05));
    parts.push('HR');
  }

  if (hrvMs) {
    score += Math.max(-22, Math.min(24, (58 - hrvMs) * 0.65));
    parts.push('HRV');
  }

  if (sleepScore) {
    score += Math.max(-10, Math.min(14, (78 - sleepScore) * 0.35));
    parts.push('Sleep');
  }

  const clamped = Math.max(10, Math.min(96, Math.round(score)));
  if (clamped <= 35) return { score: clamped, label: 'Calm', color: '#10B981', basis: parts.join(' · ') };
  if (clamped <= 60) return { score: clamped, label: 'Balanced', color: '#38BDF8', basis: parts.join(' · ') };
  if (clamped <= 78) return { score: clamped, label: 'Elevated', color: '#F59E0B', basis: parts.join(' · ') };
  return { score: clamped, label: 'High', color: '#EF4444', basis: parts.join(' · ') };
}

export function computeSleepScore(sleepMinutes?: number): number | undefined {
  if (!sleepMinutes || sleepMinutes <= 0) return undefined;
  // Optimal target: 7.5–9h (450–540 min) = 92–100 score
  if (sleepMinutes >= 450 && sleepMinutes <= 540) {
    return Math.min(100, Math.round(92 + ((sleepMinutes - 450) / 90) * 8));
  }
  if (sleepMinutes < 450) {
    return Math.max(20, Math.round((sleepMinutes / 450) * 92));
  }
  return Math.max(70, Math.round(100 - ((sleepMinutes - 540) / 120) * 18));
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
    sleepScore: computeSleepScore(saved.sleepMinutes),
    activeCalories: saved.activeCalories,
    hrvMs: saved.hrvMs,
    vo2Max: saved.vo2Max,
    bodyTempC: saved.bodyTempC,
    respRate: saved.respRate,
    bridgeStatus: saved.bridgeStatus,
    diagnostics: saved.diagnostics,
  };
}

export async function runUnifiedHealthSync(force = false): Promise<HealthSyncMeta> {
  const current = await getHealthSyncMeta();
  if (!force && current.lastSyncedAt) {
    const age = Date.now() - new Date(current.lastSyncedAt).getTime();
    if (age < THROTTLE_MS) return current;
  }

  let next: HealthSyncMeta = { ...current };
  const perms = await healthConnectService.getGrantedPermissionCount().catch(() => ({ granted: 0, total: 0 }));
  const hcSnap = await healthConnectService.syncLatestWindow(24);
  if (hcSnap) {
    const mergedSleep = hcSnap.sleepMinutes ?? next.sleepMinutes;
    const d = hcSnap.diagnostics;
    const hasBioData = Boolean(
      (d && (d.hrRecords > 0 || d.rhrRecords > 0 || d.spo2Records > 0 || d.sleepSessions > 0 || d.stepsRecords > 0)) ||
      hcSnap.latestHr ||
      hcSnap.spo2Pct ||
      hcSnap.steps > 0
    );
    const bridgeStatus: BridgeStatus =
      perms.granted === 0 ? 'no_permissions' : hasBioData ? 'synced' : 'empty_source';
    next = {
      ...next,
      steps: Math.max(hcSnap.steps, current.steps),
      latestHr: hcSnap.latestHr ?? next.latestHr,
      restingHr: hcSnap.restingHr ?? next.restingHr,
      spo2Pct: hcSnap.spo2Pct ?? next.spo2Pct,
      sleepMinutes: mergedSleep,
      sleepScore: computeSleepScore(mergedSleep),
      activeCalories: hcSnap.activeCalories ?? next.activeCalories,
      hrvMs: hcSnap.hrvMs ?? next.hrvMs,
      vo2Max: hcSnap.vo2Max ?? next.vo2Max,
      bodyTempC: hcSnap.bodyTempC ?? next.bodyTempC,
      respRate: hcSnap.respRate ?? next.respRate,
      diagnostics: d,
      bridgeStatus,
      primarySource: hasBioData ? 'health_connect' : next.primarySource,
      lastSyncedAt: hcSnap.syncedAt,
    };
  } else {
    next.bridgeStatus = perms.granted === 0 ? 'no_permissions' : 'empty_source';
    next.lastSyncedAt = new Date().toISOString();
  }

  await AsyncStorage.setItem(META_KEY, JSON.stringify(next));
  return next;
}

export async function clearSyncedHealthCache(): Promise<void> {
  await AsyncStorage.removeItem(META_KEY);
}
