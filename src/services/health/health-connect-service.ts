import { Linking, Platform } from 'react-native';

export type HealthConnectAvailability = 'installed' | 'needs_update' | 'unavailable';

export interface HealthConnectDiagnostics {
  stepsRecords: number;
  hrRecords: number;
  rhrRecords: number;
  spo2Records: number;
  sleepSessions: number;
  bpRecords: number;
  dataOrigins: string[];
  windowHours: number;
}

export interface HealthConnectSnapshot {
  steps: number;
  restingHr?: number;
  latestHr?: number;
  spo2Pct?: number;
  sleepMinutes?: number;
  activeCalories?: number;
  hrvMs?: number;
  vo2Max?: number;
  bodyTempC?: number;
  respRate?: number;
  diagnostics?: HealthConnectDiagnostics;
  syncedAt: string;
}

const HC_READ_PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'HeartRate' },
  { accessType: 'read', recordType: 'RestingHeartRate' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'OxygenSaturation' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'HeartRateVariabilityRmssd' },
  { accessType: 'read', recordType: 'BodyTemperature' },
  { accessType: 'read', recordType: 'RespiratoryRate' },
  { accessType: 'read', recordType: 'BloodPressure' },
] as const;

let cachedModule: any = undefined;

function loadNativeHealthConnect(): any {
  if (Platform.OS !== 'android') return null;
  if (cachedModule !== undefined) return cachedModule;
  try {
    // Lazy dynamic require so the JS bundle never crashes before native rebuild
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = require('react-native-health-connect');
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

export const healthConnectService = {
  isNativePackageInstalled(): boolean {
    return Boolean(loadNativeHealthConnect());
  },

  async checkAvailability(): Promise<HealthConnectAvailability> {
    const hc = loadNativeHealthConnect();
    if (!hc) return 'unavailable';
    try {
      const status = await hc.getSdkStatus();
      // 3 = SDK_AVAILABLE, 2 = SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED
      if (status === 3) return 'installed';
      if (status === 2) return 'needs_update';
      return 'unavailable';
    } catch {
      return 'unavailable';
    }
  },

  async initialize(): Promise<boolean> {
    const hc = loadNativeHealthConnect();
    if (!hc) return false;
    try {
      return Boolean(await hc.initialize());
    } catch {
      return false;
    }
  },

  async getGrantedPermissionCount(): Promise<{ granted: number; total: number }> {
    const hc = loadNativeHealthConnect();
    const total = HC_READ_PERMISSIONS.length;
    if (!hc) return { granted: 0, total };
    try {
      await hc.initialize();
      const list = await hc.getGrantedPermissions?.();
      const grantedCount = Array.isArray(list) ? list.length : 0;
      return { granted: grantedCount, total: Math.max(total, grantedCount) };
    } catch {
      return { granted: 0, total };
    }
  },

  async openHealthConnectSettings(): Promise<void> {
    const hc = loadNativeHealthConnect();
    try {
      if (hc?.openHealthConnectSettings) {
        await hc.openHealthConnectSettings();
        return;
      }
    } catch {
      // fall through to Android intent
    }
    try {
      await Linking.sendIntent('androidx.health.ACTION_HEALTH_CONNECT_SETTINGS');
    } catch {
      await Linking.openSettings().catch(() => {});
    }
  },

  async openPlayStoreForHealthConnect(): Promise<void> {
    await Linking.openURL('market://details?id=com.google.android.apps.healthdata').catch(() =>
      Linking.openURL('https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata').catch(() => {})
    );
  },

  async openBoatCrestApp(): Promise<boolean> {
    try {
      await Linking.sendIntent('android.intent.action.MAIN', [
        { key: 'package', value: 'com.coveiot.android.boat' },
      ]);
      return true;
    } catch {
      try {
        await Linking.openURL('market://details?id=com.coveiot.android.boat');
        return false;
      } catch {
        return false;
      }
    }
  },

  async openGoogleFitApp(): Promise<boolean> {
    try {
      await Linking.sendIntent('android.intent.action.MAIN', [
        { key: 'package', value: 'com.google.android.apps.fitness' },
      ]);
      return true;
    } catch {
      try {
        await Linking.openURL('market://details?id=com.google.android.apps.fitness');
        return false;
      } catch {
        return false;
      }
    }
  },

  async requestPermissions(): Promise<{ granted: boolean; reason?: string }> {
    const hc = loadNativeHealthConnect();
    if (!hc) {
      return {
        granted: false,
        reason: 'Install react-native-health-connect & rebuild APK to enable Google Health Connect.',
      };
    }
    try {
      await hc.initialize();
      const granted = await hc.requestPermission([...HC_READ_PERMISSIONS]);
      return { granted: Array.isArray(granted) && granted.length > 0 };
    } catch (e: any) {
      return { granted: false, reason: e?.message || 'Permission request cancelled.' };
    }
  },

  async syncLatestWindow(hours = 24): Promise<HealthConnectSnapshot | null> {
    const hc = loadNativeHealthConnect();
    if (!hc) return null;
    try {
      const initialized = await hc.initialize();
      if (!initialized) return null;

      const endTime = new Date().toISOString();
      const startTime24 = new Date(Date.now() - hours * 3600_000).toISOString();
      const bioWindowHours = Math.max(hours, 72);
      const startTime72 = new Date(Date.now() - bioWindowHours * 3600_000).toISOString();
      const todayFilter = { operator: 'between', startTime: startTime24, endTime };
      const bioFilter = { operator: 'between', startTime: startTime72, endTime };

      const [stepsRes, hrRes, rhrRes, spo2Res, sleepRes, calRes, hrvRes, tempRes, respRes, bpRes, vo2Res] = await Promise.all([
        hc.readRecords('Steps', { timeRangeFilter: todayFilter }).catch(() => ({ records: [] })),
        hc.readRecords('HeartRate', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
        hc.readRecords('RestingHeartRate', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
        hc.readRecords('OxygenSaturation', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
        hc.readRecords('SleepSession', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
        hc.readRecords('ActiveCaloriesBurned', { timeRangeFilter: todayFilter }).catch(() => ({ records: [] })),
        hc.readRecords('HeartRateVariabilityRmssd', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
        hc.readRecords('BodyTemperature', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
        hc.readRecords('RespiratoryRate', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
        hc.readRecords('BloodPressure', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
        hc.readRecords('Vo2Max', { timeRangeFilter: bioFilter }).catch(() => ({ records: [] })),
      ]);

      const originSet = new Set<string>();
      const collectOrigins = (arr: any[]) => {
        for (const r of arr ?? []) {
          const pkg = r?.metadata?.dataOrigin;
          if (typeof pkg === 'string' && pkg.trim()) originSet.add(pkg.trim());
        }
      };
      collectOrigins(stepsRes?.records);
      collectOrigins(hrRes?.records);
      collectOrigins(rhrRes?.records);
      collectOrigins(spo2Res?.records);
      collectOrigins(sleepRes?.records);
      collectOrigins(bpRes?.records);

      const steps = (stepsRes?.records ?? []).reduce(
        (acc: number, r: any) => acc + Number(r?.count ?? 0),
        0
      );

      const hrRecords = hrRes?.records ?? [];
      const lastHrRec = hrRecords[hrRecords.length - 1];
      const latestHr = Number(
        lastHrRec?.samples?.[lastHrRec.samples.length - 1]?.beatsPerMinute ?? 0
      ) || undefined;

      const rhrRecords = rhrRes?.records ?? [];
      const restingHr =
        Number(rhrRecords[rhrRecords.length - 1]?.beatsPerMinute ?? 0) || undefined;

      const spo2Records = spo2Res?.records ?? [];
      const spo2Pct =
        Number(spo2Records[spo2Records.length - 1]?.percentage ?? 0) || undefined;

      const sleepMinutes = (sleepRes?.records ?? []).reduce((acc: number, s: any) => {
        const ms =
          new Date(s?.endTime ?? 0).getTime() - new Date(s?.startTime ?? 0).getTime();
        return acc + (ms > 0 ? Math.round(ms / 60000) : 0);
      }, 0);

      const activeCalories = Math.round(
        (calRes?.records ?? []).reduce(
          (acc: number, r: any) => acc + Number(r?.energy?.inKilocalories ?? 0),
          0
        )
      );

      const hrvRecords = hrvRes?.records ?? [];
      const hrvMs = Number(hrvRecords[hrvRecords.length - 1]?.heartRateVariabilityMillis ?? 0) || undefined;

      const tempRecords = tempRes?.records ?? [];
      const rawTemp = Number(tempRecords[tempRecords.length - 1]?.temperature?.inCelsius ?? 0);
      const bodyTempC = rawTemp > 30 && rawTemp < 45 ? Math.round(rawTemp * 10) / 10 : undefined;

      const respRecords = respRes?.records ?? [];
      const respRate = Number(respRecords[respRecords.length - 1]?.rate ?? 0) || undefined;

      const vo2Records = vo2Res?.records ?? [];
      const vo2Raw = Number(vo2Records[vo2Records.length - 1]?.vo2MillilitersPerMinuteKilogram ?? 0);
      const vo2Max = vo2Raw > 10 && vo2Raw < 95 ? Math.round(vo2Raw * 10) / 10 : undefined;

      return {
        steps: Math.round(steps),
        latestHr,
        restingHr,
        spo2Pct,
        sleepMinutes: sleepMinutes > 0 ? sleepMinutes : undefined,
        activeCalories: activeCalories > 0 ? activeCalories : undefined,
        hrvMs: hrvMs ? Math.round(hrvMs) : undefined,
        vo2Max,
        bodyTempC,
        respRate: respRate ? Math.round(respRate) : undefined,
        diagnostics: {
          stepsRecords: (stepsRes?.records ?? []).length,
          hrRecords: hrRecords.length,
          rhrRecords: rhrRecords.length,
          spo2Records: spo2Records.length,
          sleepSessions: (sleepRes?.records ?? []).length,
          bpRecords: (bpRes?.records ?? []).length,
          dataOrigins: Array.from(originSet),
          windowHours: bioWindowHours,
        },
        syncedAt: new Date().toISOString(),
      };
    } catch {
      return null;
    }
  },

  async pushHydration(ml: number): Promise<boolean> {
    const hc = loadNativeHealthConnect();
    if (!hc || ml <= 0) return false;
    try {
      const now = new Date();
      const start = new Date(now.getTime() - 1000).toISOString();
      await hc.insertRecords([
        {
          recordType: 'Hydration',
          startTime: start,
          endTime: now.toISOString(),
          volume: { value: ml / 1000, unit: 'liters' },
        },
      ]);
      return true;
    } catch {
      return false;
    }
  },
};
