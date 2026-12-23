import { Platform } from 'react-native';

export type HealthConnectAvailability = 'installed' | 'needs_update' | 'unavailable';

export interface HealthConnectSnapshot {
  steps: number;
  restingHr?: number;
  latestHr?: number;
  spo2Pct?: number;
  sleepMinutes?: number;
  activeCalories?: number;
  syncedAt: string;
}

const HC_READ_PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'HeartRate' },
  { accessType: 'read', recordType: 'RestingHeartRate' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'OxygenSaturation' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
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
      const startTime = new Date(Date.now() - hours * 3600_000).toISOString();
      const timeRangeFilter = { operator: 'between', startTime, endTime };

      const [stepsRes, hrRes, rhrRes, spo2Res, sleepRes, calRes] = await Promise.all([
        hc.readRecords('Steps', { timeRangeFilter }).catch(() => ({ records: [] })),
        hc.readRecords('HeartRate', { timeRangeFilter }).catch(() => ({ records: [] })),
        hc.readRecords('RestingHeartRate', { timeRangeFilter }).catch(() => ({ records: [] })),
        hc.readRecords('OxygenSaturation', { timeRangeFilter }).catch(() => ({ records: [] })),
        hc.readRecords('SleepSession', { timeRangeFilter }).catch(() => ({ records: [] })),
        hc.readRecords('ActiveCaloriesBurned', { timeRangeFilter }).catch(() => ({ records: [] })),
      ]);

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

      return {
        steps: Math.round(steps),
        latestHr,
        restingHr,
        spo2Pct,
        sleepMinutes: sleepMinutes > 0 ? sleepMinutes : undefined,
        activeCalories: activeCalories > 0 ? activeCalories : undefined,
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
