import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { getRealUsageStats, setBlockedApps, setCurfewConfig } from 'expo-app-blocker';
import { syncEngine } from '../sync/sync-engine';
import { blockerEngine } from '../blocker/blocker-engine';

const FAMILY_STATE_KEY = '@nn_family_remote_state_v1';

export interface RemoteAppLimit {
  packageName: string;
  appName: string;
  dailyLimitMinutes: number;
  locked: boolean;
}

export interface RemoteTimeExtension {
  requestId: string;
  packageName: string;
  appName: string;
  extraMinutes: number;
  status: 'pending' | 'approved' | 'denied';
  requestedAt: string;
}

export interface RemoteFamilyPolicy {
  updatedAt: string;
  eyeShield: {
    enabled: boolean;
    mode: 'EYE_SAFE' | 'LOW_DOPAMINE';
    intensity: number;
    allAppChildMode: boolean;
    autoOnScrollLimit: boolean;
    scrollLimit: number;
    limitScope?: 'session' | 'daily';
  };
  studyLock: {
    enabled: boolean;
    allowedPackages: string[];
    allowedLabels: string[];
    durationMinutes: number;
    expiresAtMs: number;
  };
  bedtimeCurfew: {
    enabled: boolean;
    startTime: string;
    endTime: string;
  };
  safeContentSearch: {
    enabled: boolean;
    dnsProfile: 'family' | 'adult';
  };
  appLimits: RemoteAppLimit[];
  extensions: RemoteTimeExtension[];
}

export interface ChildTelemetrySnapshot {
  deviceId: string;
  deviceName: string;
  platform: string;
  updatedAt: string;
  totalScreenTimeMinutes: number;
  todayReelsCount: number;
  eyeShieldActive: boolean;
  studyLockActive: boolean;
  safeSearchActive: boolean;
  topApps: { packageName: string; appName: string; usedMinutes: number }[];
  pendingRequests: RemoteTimeExtension[];
}

export interface FamilyLinkState {
  role: 'parent' | 'child';
  roomId: string;
  pairCode: string;
  secretToken: string;
  pairedDeviceName: string | null;
  connectionStatus: 'unpaired' | 'connected' | 'local_only';
  lastSyncedAt: string | null;
  policy: RemoteFamilyPolicy;
  childTelemetry: ChildTelemetrySnapshot | null;
}

export const DEFAULT_POLICY: RemoteFamilyPolicy = {
  updatedAt: new Date().toISOString(),
  eyeShield: {
    enabled: false,
    mode: 'EYE_SAFE',
    intensity: 35,
    allAppChildMode: false,
    autoOnScrollLimit: true,
    scrollLimit: 10,
  },
  studyLock: {
    enabled: false,
    allowedPackages: [],
    allowedLabels: [],
    durationMinutes: 30,
    expiresAtMs: 0,
  },
  bedtimeCurfew: {
    enabled: true,
    startTime: '21:30',
    endTime: '06:30',
  },
  safeContentSearch: {
    enabled: true,
    dnsProfile: 'family',
  },
  appLimits: [
    { packageName: 'com.google.android.youtube', appName: 'YouTube', dailyLimitMinutes: 30, locked: false },
    { packageName: 'com.instagram.android', appName: 'Instagram', dailyLimitMinutes: 15, locked: false },
    { packageName: 'com.zhiliaoapp.musically', appName: 'TikTok', dailyLimitMinutes: 15, locked: false },
  ],
  extensions: [],
};

function generatePairCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `NINJA-${num}`;
}

function generateRoomId(): string {
  return `fam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

class FamilyRemoteService {
  private cachedState: FamilyLinkState | null = null;

  async loadState(): Promise<FamilyLinkState> {
    if (this.cachedState) return this.cachedState;
    try {
      const raw = await AsyncStorage.getItem(FAMILY_STATE_KEY);
      if (raw) {
        this.cachedState = JSON.parse(raw) as FamilyLinkState;
        return this.cachedState;
      }
    } catch {}

    const initial: FamilyLinkState = {
      role: 'parent',
      roomId: generateRoomId(),
      pairCode: generatePairCode(),
      secretToken: Math.random().toString(36).slice(2, 12),
      pairedDeviceName: null,
      connectionStatus: 'unpaired',
      lastSyncedAt: null,
      policy: DEFAULT_POLICY,
      childTelemetry: null,
    };
    this.cachedState = initial;
    await this.saveState(initial);
    return initial;
  }

  private async saveState(state: FamilyLinkState): Promise<void> {
    this.cachedState = state;
    await AsyncStorage.setItem(FAMILY_STATE_KEY, JSON.stringify(state)).catch(() => {});
  }

  buildQrPayload(state: FamilyLinkState): string {
    return JSON.stringify({
      v: 1,
      app: 'neuroninja',
      roomId: state.roomId,
      pairCode: state.pairCode,
      secretToken: state.secretToken,
    });
  }

  parseQrOrCode(raw: string): { roomId?: string; pairCode: string; secretToken?: string } {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as {
          roomId?: string;
          pairCode?: string;
          secretToken?: string;
        };
        if (parsed.pairCode) {
          return {
            roomId: parsed.roomId,
            pairCode: parsed.pairCode,
            secretToken: parsed.secretToken,
          };
        }
      } catch {}
    }
    return { pairCode: trimmed.toUpperCase() };
  }

  async regeneratePairing(): Promise<FamilyLinkState> {
    const cur = await this.loadState();
    const next: FamilyLinkState = {
      ...cur,
      roomId: generateRoomId(),
      pairCode: generatePairCode(),
      secretToken: Math.random().toString(36).slice(2, 12),
      connectionStatus: 'unpaired',
      pairedDeviceName: null,
    };
    await this.saveState(next);
    await this.tryRelayPost('/api/family/pair/create', {
      roomId: next.roomId,
      pairCode: next.pairCode,
      secretToken: next.secretToken,
      policy: next.policy,
    });
    return next;
  }

  async joinAsChild(rawQrOrCode: string, parentPin?: string): Promise<FamilyLinkState> {
    const cur = await this.loadState();
    if (cur.role === 'child' && cur.roomId) {
      if (!parentPin) {
        throw new Error('Parent PIN required to re-pair a supervised child device.');
      }
      const { parentalControlService } = await import('./parental-control-service');
      const ok = await parentalControlService.verifyParentPin(parentPin);
      if (!ok) {
        throw new Error('Invalid Parent PIN. Re-pairing denied.');
      }
    }
    const parsed = this.parseQrOrCode(rawQrOrCode);
    const deviceName = Device.modelName || `${Platform.OS.toUpperCase()} Child Device`;
    const roomId = parsed.roomId || `fam_${parsed.pairCode.replace(/[^A-Z0-9]/gi, '')}`;

    const serverRes = await this.tryRelayPost('/api/family/pair/join', {
      roomId,
      pairCode: parsed.pairCode,
      secretToken: parsed.secretToken,
      deviceName,
      platform: Platform.OS,
    });

    if (cur.role === 'child' && cur.roomId && !serverRes.ok) {
      throw new Error('Could not verify new pairing with server. Existing pairing preserved.');
    }

    const next: FamilyLinkState = {
      ...cur,
      role: 'child',
      roomId,
      pairCode: parsed.pairCode,
      secretToken: parsed.secretToken || cur.secretToken,
      pairedDeviceName: 'Parent Guardian',
      connectionStatus: serverRes.ok ? 'connected' : 'local_only',
      lastSyncedAt: new Date().toISOString(),
    };
    await this.saveState(next);
    await this.pushChildTelemetry();
    return next;
  }

  async setRole(role: 'parent' | 'child', parentPin?: string): Promise<FamilyLinkState> {
    const cur = await this.loadState();
    if (cur.role === 'child' && role === 'parent') {
      if (!parentPin) {
        throw new Error('Parent Guardian PIN required to switch to Parent mode.');
      }
      const { parentalControlService } = await import('./parental-control-service');
      const ok = await parentalControlService.verifyParentPin(parentPin);
      if (!ok) {
        throw new Error('Invalid Parent Guardian PIN.');
      }
    }
    const next: FamilyLinkState = { ...cur, role };
    await this.saveState(next);
    return next;
  }

  async pushParentPolicy(partial: Partial<RemoteFamilyPolicy>): Promise<FamilyLinkState> {
    const cur = await this.loadState();
    const updatedPolicy: RemoteFamilyPolicy = {
      ...cur.policy,
      ...partial,
      updatedAt: new Date().toISOString(),
    };
    const res = await this.tryRelayPost('/api/family/policy', {
      roomId: cur.roomId,
      pairCode: cur.pairCode,
      policy: updatedPolicy,
    });

    const next: FamilyLinkState = {
      ...cur,
      policy: updatedPolicy,
      connectionStatus: res.ok ? 'connected' : cur.connectionStatus === 'connected' ? 'connected' : 'local_only',
      lastSyncedAt: res.ok ? new Date().toISOString() : cur.lastSyncedAt,
    };
    await this.saveState(next);

    // If testing on single device or child mode is active, apply locally too
    if (cur.role === 'child') {
      await this.applyPolicyToLocalDevice(updatedPolicy);
    }
    return next;
  }

  async syncNow(): Promise<FamilyLinkState> {
    const cur = await this.loadState();
    if (cur.role === 'parent') {
      const res = await this.tryRelayGet<{
        pairedDeviceName?: string;
        telemetry?: ChildTelemetrySnapshot;
        policy?: RemoteFamilyPolicy;
      }>(`/api/family/state?roomId=${encodeURIComponent(cur.roomId)}`);

      if (res.ok && res.data) {
        const next: FamilyLinkState = {
          ...cur,
          pairedDeviceName: res.data.pairedDeviceName || cur.pairedDeviceName,
          connectionStatus: res.data.pairedDeviceName ? 'connected' : cur.connectionStatus,
          childTelemetry: res.data.telemetry || cur.childTelemetry,
          lastSyncedAt: new Date().toISOString(),
        };
        await this.saveState(next);
        return next;
      }
      // Fallback: collect local real UsageStats preview if unpaired/offline
      const localTelemetry = await this.collectLocalTelemetry();
      const next: FamilyLinkState = {
        ...cur,
        childTelemetry: cur.childTelemetry || localTelemetry,
      };
      await this.saveState(next);
      return next;
    } else {
      await this.pushChildTelemetry();
      const res = await this.tryRelayGet<{ policy?: RemoteFamilyPolicy }>(
        `/api/family/policy?roomId=${encodeURIComponent(cur.roomId)}`
      );
      if (res.ok && res.data?.policy) {
        await this.applyPolicyToLocalDevice(res.data.policy);
        const next: FamilyLinkState = {
          ...cur,
          policy: res.data.policy,
          connectionStatus: 'connected',
          lastSyncedAt: new Date().toISOString(),
        };
        await this.saveState(next);
        return next;
      }
      return cur;
    }
  }

  async collectLocalTelemetry(): Promise<ChildTelemetrySnapshot> {
    const deviceName = Device.modelName || 'Android Device';
    let totalMin = 0;
    let topApps: { packageName: string; appName: string; usedMinutes: number }[] = [];
    if (Platform.OS === 'android') {
      try {
        const stats = await getRealUsageStats();
        totalMin = stats.totalScreenTimeMinutes || 0;
        const entries = Object.entries(stats.appUsageMinutes || {})
          .filter(([, mins]) => mins > 0)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6);
        topApps = entries.map(([pkg, mins]) => ({
          packageName: pkg,
          appName: pkg.split('.').pop() || pkg,
          usedMinutes: mins,
        }));
      } catch {}
    }

    const eye = blockerEngine.getEyeShieldConfig();
    const study = blockerEngine.getStudyLockConfig();
    const cur = await this.loadState();

    return {
      deviceId: cur.roomId,
      deviceName,
      platform: Platform.OS,
      updatedAt: new Date().toISOString(),
      totalScreenTimeMinutes: totalMin,
      todayReelsCount: blockerEngine.getTodayReelsCount(),
      eyeShieldActive: eye.enabled,
      studyLockActive: study.enabled,
      safeSearchActive: cur.policy.safeContentSearch.enabled,
      topApps,
      pendingRequests: cur.policy.extensions.filter((e) => e.status === 'pending'),
    };
  }

  async pushChildTelemetry(): Promise<void> {
    const cur = await this.loadState();
    const telemetry = await this.collectLocalTelemetry();
    await this.tryRelayPost('/api/family/telemetry', {
      roomId: cur.roomId,
      telemetry,
    });
    await this.saveState({ ...cur, childTelemetry: telemetry });
  }

  async requestExtension(packageName: string, appName: string, extraMinutes = 15): Promise<void> {
    const cur = await this.loadState();
    const req: RemoteTimeExtension = {
      requestId: `ext_${Date.now()}`,
      packageName,
      appName,
      extraMinutes,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    };
    const nextPolicy: RemoteFamilyPolicy = {
      ...cur.policy,
      extensions: [req, ...cur.policy.extensions.slice(0, 9)],
      updatedAt: new Date().toISOString(),
    };
    await this.pushParentPolicy(nextPolicy);
  }

  async respondExtension(requestId: string, approve: boolean, extraMinutes = 15): Promise<FamilyLinkState> {
    const cur = await this.loadState();
    const target = cur.policy.extensions.find((e) => e.requestId === requestId);
    const updated = cur.policy.extensions.map((e) =>
      e.requestId === requestId
        ? { ...e, status: approve ? ('approved' as const) : ('denied' as const), extraMinutes }
        : e
    );
    if (approve && target) {
      try {
        await blockerEngine.grantTemporaryUnlock(extraMinutes, target.packageName);
      } catch {}
    }
    return this.pushParentPolicy({ extensions: updated });
  }

  async applyPolicyToLocalDevice(policy: RemoteFamilyPolicy): Promise<void> {
    if (Platform.OS !== 'android') return;
    blockerEngine.setEyeShieldConfig(policy.eyeShield);
    blockerEngine.setStudyLockConfig(
      policy.studyLock.enabled,
      policy.studyLock.allowedPackages,
      policy.studyLock.durationMinutes
    );
    const parseHhMm = (hhmm: string, fallback: number): number => {
      const [h, m] = hhmm.split(':').map(Number);
      if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
      return h * 60 + m;
    };
    setCurfewConfig(
      policy.bedtimeCurfew.enabled,
      parseHhMm(policy.bedtimeCurfew.startTime, 21 * 60 + 30),
      parseHhMm(policy.bedtimeCurfew.endTime, 6 * 60 + 30),
      true
    );
    const lockedPkgs = policy.appLimits.filter((a) => a.locked).map((a) => a.packageName);
    if (lockedPkgs.length > 0) {
      setBlockedApps(lockedPkgs);
    }
    // Apply approved extensions idempotently (at most once per requestId)
    const REDEEMED_EXT_KEY = '@nn_family_redeemed_extensions_v1';
    let redeemedIds: string[] = [];
    try {
      const rawRedeemed = await AsyncStorage.getItem(REDEEMED_EXT_KEY);
      if (rawRedeemed) redeemedIds = JSON.parse(rawRedeemed);
    } catch {}
    const redeemedSet = new Set<string>(Array.isArray(redeemedIds) ? redeemedIds : []);
    let changed = false;
    for (const ext of policy.extensions) {
      if (ext.status === 'approved' && !redeemedSet.has(ext.requestId)) {
        try {
          await blockerEngine.grantTemporaryUnlock(ext.extraMinutes, ext.packageName);
          redeemedSet.add(ext.requestId);
          changed = true;
        } catch {}
      }
    }
    if (changed) {
      const bounded = Array.from(redeemedSet).slice(-100);
      await AsyncStorage.setItem(REDEEMED_EXT_KEY, JSON.stringify(bounded)).catch(() => {});
    }
  }

  private async tryRelayPost(path: string, body: unknown): Promise<{ ok: boolean }> {
    try {
      const base = await syncEngine.getApiUrl();
      const token = await syncEngine.getAuthToken();
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(t);
      return { ok: res.ok };
    } catch {
      return { ok: false };
    }
  }

  private async tryRelayGet<T>(path: string): Promise<{ ok: boolean; data?: T }> {
    try {
      const base = await syncEngine.getApiUrl();
      const token = await syncEngine.getAuthToken();
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${base}${path}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: controller.signal,
      });
      clearTimeout(t);
      if (!res.ok) return { ok: false };
      const data = (await res.json()) as T;
      return { ok: true, data };
    } catch {
      return { ok: false };
    }
  }
}

export const familyRemoteService = new FamilyRemoteService();
