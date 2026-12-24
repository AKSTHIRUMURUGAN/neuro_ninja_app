import { Linking, NativeModules, Platform } from 'react-native';

export type PrivacyRiskLevel = 'red' | 'yellow' | 'green';

export interface AuditedApp {
  packageName: string;
  appName: string;
  hasCamera: boolean;
  hasMic: boolean;
  hasLocation: boolean;
  hasContacts: boolean;
  hasSms: boolean;
  hasOverlay: boolean;
  isUnknownSource: boolean;
  lastUsedMs: number;
  risk: PrivacyRiskLevel;
  riskReason: string;
  sensitiveCount: number;
}

export interface PrivacyAuditSummary {
  nativeAvailable: boolean;
  score: number;
  totalApps: number;
  cameraCount: number;
  micCount: number;
  locationCount: number;
  contactsCount: number;
  smsCount: number;
  unknownRiskyCount: number;
  backgroundActiveCount: number;
  redCount: number;
  yellowCount: number;
  greenCount: number;
  apps: AuditedApp[];
}

const NativeAudit = NativeModules.NinjaPrivacyAuditModule as
  | {
      auditInstalledApps?: () => Promise<Omit<AuditedApp, 'risk' | 'riskReason' | 'sensitiveCount'>[]>;
      openAppSettings?: (pkg: string) => Promise<boolean>;
      promptUninstall?: (pkg: string) => Promise<boolean>;
      openPrivacyDashboard?: () => Promise<boolean>;
      openPrivacySettings?: () => Promise<boolean>;
    }
  | undefined;

function classifyApp(
  raw: Omit<AuditedApp, 'risk' | 'riskReason' | 'sensitiveCount'>
): AuditedApp {
  const sensitiveCount =
    (raw.hasCamera ? 1 : 0) +
    (raw.hasMic ? 1 : 0) +
    (raw.hasLocation ? 1 : 0) +
    (raw.hasContacts ? 1 : 0) +
    (raw.hasSms ? 1 : 0) +
    (raw.hasOverlay ? 1 : 0);

  let risk: PrivacyRiskLevel = 'green';
  let riskReason = 'Minimal sensor access';

  if (raw.isUnknownSource && (raw.hasCamera || raw.hasMic || raw.hasSms || raw.hasContacts || raw.hasOverlay)) {
    risk = 'red';
    riskReason = 'Unknown install source with sensitive access';
  } else if (raw.hasSms && (raw.hasCamera || raw.hasMic)) {
    risk = 'red';
    riskReason = 'High-sensitivity combo (SMS + Camera/Mic)';
  } else if (sensitiveCount >= 2) {
    risk = 'yellow';
    riskReason = `${sensitiveCount} sensitive permissions granted`;
  } else if (raw.isUnknownSource) {
    risk = 'yellow';
    riskReason = 'Installed outside Play Store';
  } else if (sensitiveCount === 1) {
    risk = 'green';
    riskReason = 'Single standard permission';
  }

  return {
    ...raw,
    sensitiveCount,
    risk,
    riskReason,
  };
}

export const privacyAuditService = {
  isNativeAvailable(): boolean {
    return Platform.OS === 'android' && Boolean(NativeAudit?.auditInstalledApps);
  },

  async runAudit(): Promise<PrivacyAuditSummary> {
    if (!this.isNativeAvailable() || !NativeAudit?.auditInstalledApps) {
      return {
        nativeAvailable: false,
        score: 100,
        totalApps: 0,
        cameraCount: 0,
        micCount: 0,
        locationCount: 0,
        contactsCount: 0,
        smsCount: 0,
        unknownRiskyCount: 0,
        backgroundActiveCount: 0,
        redCount: 0,
        yellowCount: 0,
        greenCount: 0,
        apps: [],
      };
    }

    const rawList = await NativeAudit.auditInstalledApps();
    const apps = (rawList ?? []).map(classifyApp).sort((a, b) => {
      const rank = { red: 0, yellow: 1, green: 2 };
      if (rank[a.risk] !== rank[b.risk]) return rank[a.risk] - rank[b.risk];
      return b.sensitiveCount - a.sensitiveCount;
    });

    const cameraCount = apps.filter((a) => a.hasCamera).length;
    const micCount = apps.filter((a) => a.hasMic).length;
    const locationCount = apps.filter((a) => a.hasLocation).length;
    const contactsCount = apps.filter((a) => a.hasContacts).length;
    const smsCount = apps.filter((a) => a.hasSms).length;
    const unknownRiskyCount = apps.filter((a) => a.isUnknownSource && a.sensitiveCount > 0).length;
    const backgroundActiveCount = apps.filter((a) => a.lastUsedMs > 0).length;
    const redCount = apps.filter((a) => a.risk === 'red').length;
    const yellowCount = apps.filter((a) => a.risk === 'yellow').length;
    const greenCount = apps.filter((a) => a.risk === 'green').length;

    const penalty = redCount * 16 + Math.min(24, yellowCount * 3);
    const score = Math.max(15, Math.min(100, 100 - penalty));

    return {
      nativeAvailable: true,
      score,
      totalApps: apps.length,
      cameraCount,
      micCount,
      locationCount,
      contactsCount,
      smsCount,
      unknownRiskyCount,
      backgroundActiveCount,
      redCount,
      yellowCount,
      greenCount,
      apps,
    };
  },

  async openAppSettings(pkg: string): Promise<void> {
    if (Platform.OS === 'android' && NativeAudit?.openAppSettings) {
      await NativeAudit.openAppSettings(pkg).catch(() => {});
      return;
    }
    await Linking.openSettings().catch(() => {});
  },

  async promptUninstall(pkg: string): Promise<void> {
    if (Platform.OS === 'android' && NativeAudit?.promptUninstall) {
      await NativeAudit.promptUninstall(pkg).catch(() => {});
    }
  },

  async openPrivacyDashboard(): Promise<void> {
    if (Platform.OS === 'android' && NativeAudit?.openPrivacyDashboard) {
      await NativeAudit.openPrivacyDashboard().catch(() => {});
      return;
    }
    await Linking.openSettings().catch(() => {});
  },

  async openPrivacySettings(): Promise<void> {
    if (Platform.OS === 'android' && NativeAudit?.openPrivacySettings) {
      await NativeAudit.openPrivacySettings().catch(() => {});
      return;
    }
    await Linking.openSettings().catch(() => {});
  },
};
