import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ExpoAppBlocker from 'expo-app-blocker';

const FOCUS_LOCK_JS_KEY = '@neuroninja_active_focus_lock_v1';

export interface FocusSessionLockInfo {
  active: boolean;
  sessionName?: string;
  endsAtMs?: number;
  strictMode?: boolean;
  packages?: string[];
}
import type {
  PermissionStatus,
  AndroidBlockableApp,
  IOSBlockedItem,
} from 'expo-app-blocker';

import {
  loadNinjaSettings,
  saveNinjaSettings,
  recordIntercept,
  recordEarnedUnlock,
} from '../storage';

class BlockerEngine {
  private isConfigured = false;
  private iconCache = new Map<string, string>();

  /**
   * Retrieves cached base64 icon for a package if available.
   */
  public getCachedIcon(packageName: string): string | null {
    return this.iconCache.get(packageName) ?? null;
  }

  /**
   * Manually store an icon into the runtime cache.
   */
  public registerIcon(packageName: string, iconBase64: string): void {
    if (packageName && iconBase64) {
      this.iconCache.set(packageName, iconBase64);
    }
  }

  /**
   * Initializes native runtime configuration for Android and cleans initial intercepts.
   */
  public async initialize(): Promise<void> {
    if (this.isConfigured) return;

    if (Platform.OS === 'android') {
      try {
        ExpoAppBlocker.configureAndroid({
          overlayTitle: 'NeuroNinja Focus Shield',
          overlayText: '{appName} is sealed. Tap to breach or enter the Dojo.',
          overlayBackgroundColor: '#070A11',
          overlayTitleColor: '#10B981',
          overlayTextColor: '#94A3B8',
          overlayTitleFontSize: 24,
          overlayTextFontSize: 15,
          overlayTitleBold: true,
          overlayPadding: 32,
          overlayShowSpinner: true,
          overlaySpinnerColor: '#10B981',
          notificationTitle: 'NeuroNinja Focus Guard',
          notificationText: 'Distraction shield active. Stay focused.',
        });
      } catch (err) {
        console.warn('[BlockerEngine] Failed to configure Android native overlay:', err);
      }
    }

    // Drain any intercepts that occurred while closed
    await this.syncPendingIntercepts();
    this.isConfigured = true;
  }

  /**
   * Checks current permission status across iOS and Android.
   */
  public async checkPermissions(): Promise<PermissionStatus> {
    try {
      if (Platform.OS === 'web') {
        return {
          allGranted: true,
          details: { platform: 'android', overlay: true, usageStats: true, notifications: true },
        };
      }
      return await ExpoAppBlocker.getPermissionStatus();
    } catch (e) {
      console.warn('[BlockerEngine] getPermissionStatus error:', e);
      return {
        allGranted: false,
        details: { platform: 'android', overlay: false, usageStats: false, notifications: false },
      };
    }
  }

  /**
   * Requests Screen Time authorization on iOS. (On Android, user must be routed to settings)
   */
  public async requestPermissions(): Promise<PermissionStatus> {
    try {
      if (Platform.OS === 'ios') {
        return await ExpoAppBlocker.requestPermissions();
      }
      return await this.checkPermissions();
    } catch (e) {
      console.warn('[BlockerEngine] requestPermissions error:', e);
      return await this.checkPermissions();
    }
  }

  /**
   * Android helper: open Display over other apps
   */
  public openOverlaySettings(): void {
    if (Platform.OS === 'android') {
      ExpoAppBlocker.openOverlaySettings();
    }
  }

  /**
   * Android helper: open Usage Access
   */
  public openUsageStatsSettings(): void {
    if (Platform.OS === 'android') {
      ExpoAppBlocker.openUsageStatsSettings();
    }
  }

  /**
   * Android helper: fetch installed apps with package names and labels.
   * includeIcons = false gives ultra-fast 10ms boot time (no Base64 PNG compression).
   */
  public async getInstalledApps(includeIcons: boolean = false): Promise<AndroidBlockableApp[]> {
    if (Platform.OS !== 'android') return [];
    try {
      const apps = await ExpoAppBlocker.getInstalledApps(includeIcons);
      if (includeIcons) {
        apps.forEach((app) => {
          if (app.packageName && app.iconBase64) {
            this.iconCache.set(app.packageName, app.iconBase64);
          }
        });
      }
      return apps;
    } catch (e) {
      console.warn('[BlockerEngine] getInstalledApps error:', e);
      return [];
    }
  }

  /**
   * Android helper: fetch individual app icon on demand (lazy loading)
   */
  public async getAppIcon(packageName: string): Promise<string | null> {
    if (this.iconCache.has(packageName)) {
      return this.iconCache.get(packageName) ?? null;
    }
    try {
      const icon = await ExpoAppBlocker.getAppIcon(packageName);
      if (icon) {
        this.iconCache.set(packageName, icon);
      }
      return icon;
    } catch {
      return null;
    }
  }

  /**
   * Android helper: fetch real device Screen-on Time & foreground app usage for today
   */
  public async getRealUsageStats(): Promise<ExpoAppBlocker.RealUsageStatsResult> {
    if (Platform.OS !== 'android') {
      return {
        totalScreenTimeMinutes: 0,
        appUsageMinutes: {},
        startTimeMs: Date.now(),
        endTimeMs: Date.now(),
      };
    }
    try {
      return await ExpoAppBlocker.getRealUsageStats();
    } catch (e) {
      console.warn('[BlockerEngine] getRealUsageStats error:', e);
      return {
        totalScreenTimeMinutes: 0,
        appUsageMinutes: {},
        startTimeMs: Date.now(),
        endTimeMs: Date.now(),
      };
    }
  }

  /**
   * Arm the shield (apply blocking to the user's selected apps).
   */
  public async armShield(): Promise<void> {
    const settings = await loadNinjaSettings();

    if (Platform.OS === 'ios') {
      if (settings.iosBlockedItems && settings.iosBlockedItems.length > 0) {
        await ExpoAppBlocker.setBlockConfiguration({
          blockedItems: settings.iosBlockedItems,
          isActive: true,
        });
      }
    } else if (Platform.OS === 'android') {
      if (settings.androidBlockedPackages && settings.androidBlockedPackages.length > 0) {
        ExpoAppBlocker.setBlockedApps(settings.androidBlockedPackages);
        ExpoAppBlocker.startMonitoring();
      }
    }

    await saveNinjaSettings({ shieldActive: true });
  }

  /**
   * Disarm the shield (clear all blocks).
   */
  public async disarmShield(): Promise<void> {
    if (Platform.OS === 'ios') {
      ExpoAppBlocker.clearAllBlocks();
    } else if (Platform.OS === 'android') {
      ExpoAppBlocker.stopMonitoring();
      ExpoAppBlocker.setBlockedApps([]);
    }

    await saveNinjaSettings({ shieldActive: false });
  }

  /**
   * Update iOS blocked items & persist.
   */
  public async updateIOSSelection(
    selectionData: string,
    items: IOSBlockedItem[],
    shouldArmNow: boolean
  ): Promise<void> {
    await saveNinjaSettings({
      iosSelectionData: selectionData,
      iosBlockedItems: items,
    });

    if (shouldArmNow && Platform.OS === 'ios') {
      if (items.length > 0) {
        await ExpoAppBlocker.setBlockConfiguration({
          blockedItems: items,
          isActive: true,
        });
      } else {
        ExpoAppBlocker.clearAllBlocks();
      }
    }
  }

  /**
   * Update Android blocked package names & persist.
   */
  public async updateAndroidSelection(
    packages: string[],
    shouldArmNow: boolean
  ): Promise<void> {
    await saveNinjaSettings({
      androidBlockedPackages: packages,
    });

    if (shouldArmNow && Platform.OS === 'android') {
      ExpoAppBlocker.setBlockedApps(packages);
      if (packages.length > 0) {
        ExpoAppBlocker.startMonitoring();
      } else {
        ExpoAppBlocker.stopMonitoring();
      }
    }
  }

  /**
   * Grants temporary focus pass (budget) in minutes.
   */
  public async grantTemporaryUnlock(minutes: number, packageName?: string): Promise<void> {
    try {
      await ExpoAppBlocker.temporaryUnlock(minutes, packageName);
      await recordEarnedUnlock(minutes);
    } catch (e) {
      console.warn('[BlockerEngine] temporaryUnlock error:', e);
    }
  }

  /**
   * Immediately terminates active unlock pass and restores shields.
   */
  public async relockNow(): Promise<void> {
    try {
      await ExpoAppBlocker.relockApps();
    } catch (e) {
      console.warn('[BlockerEngine] relockNow error:', e);
    }
  }

  /**
   * Checks if temporary unlock is currently active.
   */
  public isUnlocked(): boolean {
    if (Platform.OS === 'ios') {
      return ExpoAppBlocker.isTemporarilyUnlocked();
    }
    return ExpoAppBlocker.getRemainingUnlockTime() > 0;
  }

  /**
   * Returns remaining unlock time in seconds.
   */
  public getRemainingUnlockSeconds(): number {
    try {
      return ExpoAppBlocker.getRemainingUnlockTime();
    } catch {
      return 0;
    }
  }

  /**
   * Drains intercepts recorded by native background monitors and saves to analytics.
   */
  public async syncPendingIntercepts(): Promise<number> {
    try {
      const intercepts = ExpoAppBlocker.drainPendingIntercepts();
      if (intercepts && intercepts.length > 0) {
        await recordIntercept(intercepts.length);
        return intercepts.length;
      }
    } catch (e) {
      console.warn('[BlockerEngine] drainPendingIntercepts error:', e);
    }
    return 0;
  }

  /**
   * Check if user pressed shield button while app was closed (iOS).
   */
  public checkAndClearPendingUnlock(): boolean {
    if (Platform.OS === 'ios') {
      return ExpoAppBlocker.checkAndClearPendingUnlock();
    }
    return false;
  }

  /**
   * Subscribe to real-time shield button taps (iOS).
   */
  public addPendingUnlockListener(onTap: () => void): { remove: () => void } | null {
    if (Platform.OS === 'ios') {
      return ExpoAppBlocker.addPendingUnlockListener(onTap);
    }
    return null;
  }

  // ─────────────────────────────────────────────────────────────
  // Floating Doomscroll HUD Widget Controls (Android)
  // ─────────────────────────────────────────────────────────────

  public setFloatingHudEnabled(enabled: boolean): void {
    ExpoAppBlocker.setFloatingHudEnabled(enabled);
  }

  public isFloatingHudEnabled(): boolean {
    return ExpoAppBlocker.isFloatingHudEnabled();
  }

  public setHudShowScrollCounter(enabled: boolean): void {
    try {
      (ExpoAppBlocker as any).setHudShowScrollCounter?.(enabled);
    } catch {}
  }

  public isHudShowScrollCounterEnabled(): boolean {
    try {
      return (ExpoAppBlocker as any).isHudShowScrollCounterEnabled?.() ?? true;
    } catch {
      return true;
    }
  }

  public setMonitoredHudPackages(packages: string[]): void {
    ExpoAppBlocker.setMonitoredHudPackages(packages);
  }

  public getMonitoredHudPackages(): string[] {
    return ExpoAppBlocker.getMonitoredHudPackages();
  }

  public setDoomscrollAlertThresholds(minutes: number, scrolls: number): void {
    ExpoAppBlocker.setDoomscrollAlertThresholds(minutes, scrolls);
  }

  public setEyeShieldConfig(config: {
    enabled: boolean;
    mode: 'EYE_SAFE' | 'LOW_DOPAMINE';
    intensity: number;
    colorHex?: string;
    allAppChildMode: boolean;
    autoOnScrollLimit: boolean;
    scrollLimit: number;
    limitScope?: 'session' | 'daily';
  }): void {
    ExpoAppBlocker.setEyeShieldConfig(config);
  }

  public getEyeShieldConfig(): {
    enabled: boolean;
    mode: 'EYE_SAFE' | 'LOW_DOPAMINE';
    intensity: number;
    colorHex?: string;
    allAppChildMode: boolean;
    autoOnScrollLimit: boolean;
    scrollLimit: number;
    limitScope?: 'session' | 'daily';
  } {
    return ExpoAppBlocker.getEyeShieldConfig();
  }

  public openSystemGrayscaleSettings(): void {
    ExpoAppBlocker.openSystemGrayscaleSettings();
  }

  public setStudyLockConfig(
    enabled: boolean,
    allowedPackages: string[],
    durationMinutes = 30
  ): void {
    ExpoAppBlocker.setStudyLockConfig(enabled, allowedPackages, durationMinutes);
  }

  public getStudyLockConfig(): {
    enabled: boolean;
    allowedPackages: string[];
    expiresAtMs: number;
  } {
    return ExpoAppBlocker.getStudyLockConfig();
  }

  public openAccessibilitySettings(): void {
    if (Platform.OS === 'android') {
      ExpoAppBlocker.openAccessibilitySettings();
    }
  }

  public isAccessibilityServiceRunning(): boolean {
    if (Platform.OS !== 'android') return false;
    return ExpoAppBlocker.isAccessibilityServiceRunning();
  }

  public pauseAccessibilityForPayment(): boolean {
    if (Platform.OS !== 'android') return false;
    try {
      return Boolean((ExpoAppBlocker as any).pauseAccessibilityForPayment?.());
    } catch {
      return false;
    }
  }

  public async checkAccessibilityPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    return await ExpoAppBlocker.checkAccessibilityPermission();
  }

  public async checkBatteryOptimizationPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    return await ExpoAppBlocker.checkBatteryOptimizationPermission();
  }

  public requestIgnoreBatteryOptimization(): boolean {
    if (Platform.OS !== 'android') return true;
    return ExpoAppBlocker.requestIgnoreBatteryOptimization();
  }

  public getDeviceManufacturer(): string {
    if (Platform.OS !== 'android') return 'apple';
    return ExpoAppBlocker.getDeviceManufacturer();
  }

  public openAutostartSettings(): boolean {
    if (Platform.OS !== 'android') return false;
    return ExpoAppBlocker.openAutostartSettings();
  }

  // ─────────────────────────────────────────────────────────────
  // Reels & Short-Video Guardian (Competitor Parity)
  // ─────────────────────────────────────────────────────────────

  public isSurgicalReelsBlockEnabled(): boolean {
    return ExpoAppBlocker.isSurgicalReelsBlockEnabled();
  }

  public setSurgicalReelsBlockEnabled(enabled: boolean): void {
    ExpoAppBlocker.setSurgicalReelsBlockEnabled(enabled);
  }

  public getReelDailyBudget(): number {
    return ExpoAppBlocker.getReelDailyBudget();
  }

  public setReelDailyBudget(budget: number): void {
    ExpoAppBlocker.setReelDailyBudget(budget);
  }

  public getTodayReelsCount(): number {
    return ExpoAppBlocker.getTodayReelsCount();
  }

  public getTodayInstagramCount(): number {
    return ExpoAppBlocker.getTodayInstagramCount();
  }

  public getTodayYoutubeCount(): number {
    return ExpoAppBlocker.getTodayYoutubeCount();
  }

  public getShortFormBreakdown(): ExpoAppBlocker.ShortFormBreakdown {
    return ExpoAppBlocker.getShortFormBreakdown();
  }

  public resetTodayReelsCount(): void {
    ExpoAppBlocker.resetTodayReelsCount();
  }

  public getBrainStateScore(): number {
    return ExpoAppBlocker.getBrainStateScore();
  }

  // ─────────────────────────────────────────────────────────────
  // Notification Suppression & Vault Engine (Regain Parity)
  // ─────────────────────────────────────────────────────────────

  public async isNotificationListenerGranted(): Promise<boolean> {
    return await ExpoAppBlocker.isNotificationListenerGranted();
  }

  public async getNotificationListenerStatus(): Promise<{ granted: boolean; connected: boolean }> {
    return await ExpoAppBlocker.getNotificationListenerStatus();
  }

  public rebindNotificationListener(): boolean {
    return ExpoAppBlocker.rebindNotificationListener();
  }

  public refreshConsolidatedNotification(): boolean {
    return ExpoAppBlocker.refreshConsolidatedNotification();
  }

  public openNotificationListenerSettings(): boolean {
    return ExpoAppBlocker.openNotificationListenerSettings();
  }

  public async getSuppressedNotifications(): Promise<ExpoAppBlocker.SuppressedNotification[]> {
    return await ExpoAppBlocker.getSuppressedNotifications();
  }

  public clearSuppressedNotification(id: string): boolean {
    return ExpoAppBlocker.clearSuppressedNotification(id);
  }

  public clearAllSuppressedNotifications(): boolean {
    return ExpoAppBlocker.clearAllSuppressedNotifications();
  }

  public setNotificationFilterEnabled(enabled: boolean): void {
    ExpoAppBlocker.setNotificationFilterEnabled(enabled);
  }

  public isNotificationFilterEnabled(): boolean {
    return ExpoAppBlocker.isNotificationFilterEnabled();
  }

  public getVipPackages(): string[] {
    return ExpoAppBlocker.getVipPackages();
  }

  public setVipPackages(packages: string[]): void {
    ExpoAppBlocker.setVipPackages(packages);
  }

  // ─────────────────────────────────────────────────────────────
  // Safe Internet Guardian (Network & DNS Protection Engine)
  // ─────────────────────────────────────────────────────────────

  public prepareGuardianVpn(): boolean {
    return ExpoAppBlocker.prepareGuardianVpn();
  }

  public startGuardianVpn(): boolean {
    return ExpoAppBlocker.startGuardianVpn();
  }

  public stopGuardianVpn(): boolean {
    return ExpoAppBlocker.stopGuardianVpn();
  }

  public isGuardianVpnActive(): boolean {
    return ExpoAppBlocker.isGuardianVpnActive();
  }

  public getGuardianStats(): ExpoAppBlocker.GuardianStats {
    return ExpoAppBlocker.getGuardianStats();
  }

  public setGuardianCategoryConfigs(
    adult: boolean,
    malware: boolean,
    ads: boolean,
    violence: boolean
  ): void {
    ExpoAppBlocker.setGuardianCategoryConfigs(adult, malware, ads, violence);
  }

  public setGuardianCustomLists(
    allowlist: string[],
    blocklist: string[]
  ): void {
    ExpoAppBlocker.setGuardianCustomLists(allowlist, blocklist);
  }

  public resetGuardianStats(): void {
    ExpoAppBlocker.resetGuardianStats();
  }

  public setGuardianDnsServer(primaryIp: string, secondaryIp: string, label: string): boolean {
    try {
      return Boolean((ExpoAppBlocker as any).setGuardianDnsServer?.(primaryIp, secondaryIp, label));
    } catch {
      return false;
    }
  }

  public getGuardianDnsServer(): { primaryIp: string; secondaryIp: string; label: string } {
    try {
      const res = (ExpoAppBlocker as any).getGuardianDnsServer?.();
      if (res && res.primaryIp) return res;
    } catch {
      // ignore
    }
    return {
      primaryIp: '94.140.14.15',
      secondaryIp: '94.140.15.16',
      label: 'AdGuard DNS Family',
    };
  }

  public getPrivateDnsStatus(): { supported: boolean; isActive: boolean; serverName: string } {
    try {
      const res = (ExpoAppBlocker as any).getPrivateDnsStatus?.();
      if (res) return res;
    } catch {
      // ignore
    }
    return { supported: false, isActive: false, serverName: '' };
  }

  public openPrivateDnsSettings(): boolean {
    try {
      return Boolean((ExpoAppBlocker as any).openPrivateDnsSettings?.());
    } catch {
      return false;
    }
  }

  public async verifyDnsBlocking(domain: string): Promise<{
    domain: string;
    resolvedIp: string;
    blocked: boolean;
    status: string;
  }> {
    try {
      const res = await (ExpoAppBlocker as any).verifyDnsBlocking?.(domain);
      if (res) return res;
    } catch {
      // ignore
    }
    return { domain, resolvedIp: '', blocked: false, status: 'unavailable' };
  }

  public async getWeeklyUsageStats(): Promise<
    {
      dateKey: string;
      dayLabel: string;
      totalMinutes: number;
      unlocksCount: number;
      totalOpens: number;
      notificationsCount?: number;
      apps: {
        packageName: string;
        name: string;
        minutes: number;
        opens: number;
        notifications?: number;
      }[];
    }[]
  > {
    try {
      const res = await (ExpoAppBlocker as any).getWeeklyUsageStats?.();
      if (Array.isArray(res)) return res;
    } catch {
      // ignore
    }
    return [];
  }

  public async getAppDetailedStats(packageName: string): Promise<{
    packageName: string;
    daily: {
      dateKey: string;
      dayLabel: string;
      minutes: number;
      opens: number;
      notifications: number;
    }[];
    hourlyToday: {
      hour: number;
      minutes: number;
      opens: number;
      notifications: number;
    }[];
  } | null> {
    try {
      const res = await (ExpoAppBlocker as any).getAppDetailedStats?.(packageName);
      if (res && res.daily) return res;
    } catch {
      // ignore
    }
    return null;
  }

  public openAppNotificationSettings(packageName: string): boolean {
    try {
      return Boolean((ExpoAppBlocker as any).openAppNotificationSettings?.(packageName));
    } catch {
      return false;
    }
  }

  public isSuppressAllNonVip(): boolean {
    return ExpoAppBlocker.isSuppressAllNonVip();
  }

  public setSuppressAllNonVip(enabled: boolean): void {
    ExpoAppBlocker.setSuppressAllNonVip(enabled);
  }

  public hasWriteSecureSettings(): boolean {
    return ExpoAppBlocker.hasWriteSecureSettings();
  }

  public isPaymentAppProtectionActive(): boolean {
    return ExpoAppBlocker.isPaymentAppProtectionActive();
  }

  public setAccessibilityServiceEnabled(enabled: boolean): boolean {
    return ExpoAppBlocker.setAccessibilityServiceEnabled(enabled);
  }

  public isAccessibilityServiceEnabled(): boolean {
    return ExpoAppBlocker.isAccessibilityServiceEnabled();
  }

  public isPackageBlocked(packageName: string): boolean {
    return ExpoAppBlocker.isPackageBlocked(packageName);
  }

  public isCurfewActive(): boolean {
    return ExpoAppBlocker.isCurfewActive();
  }

  public async isDeviceAdminActive(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    try {
      const mod = NativeModules.NinjaMascotOverlayModule as
        | { isDeviceAdminActive?: () => Promise<boolean> }
        | undefined;
      return mod?.isDeviceAdminActive ? await mod.isDeviceAdminActive() : false;
    } catch {
      return false;
    }
  }

  public async requestDeviceAdmin(
    explanation = 'Protects NeuroNinja from being uninstalled during Strict Focus Mode.'
  ): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    try {
      const mod = NativeModules.NinjaMascotOverlayModule as
        | { requestDeviceAdmin?: (exp: string) => Promise<boolean> }
        | undefined;
      return mod?.requestDeviceAdmin ? await mod.requestDeviceAdmin(explanation) : false;
    } catch {
      return false;
    }
  }

  public async startFocusSessionLock(params: {
    sessionName: string;
    endsAtMs: number;
    strictMode: boolean;
    packages: string[];
  }): Promise<void> {
    await AsyncStorage.setItem(
      FOCUS_LOCK_JS_KEY,
      JSON.stringify({ active: true, ...params })
    ).catch(() => {});

    if (Platform.OS === 'android') {
      try {
        const mod = NativeModules.NinjaMascotOverlayModule as
          | {
              startFocusSessionLock?: (
                name: string,
                endsAtMs: number,
                strict: boolean,
                pkgs: string[]
              ) => Promise<boolean>;
            }
          | undefined;
        if (mod?.startFocusSessionLock) {
          await mod.startFocusSessionLock(
            params.sessionName,
            params.endsAtMs,
            params.strictMode,
            params.packages
          );
        }
      } catch {}
    }
  }

  public async stopFocusSessionLock(): Promise<void> {
    await AsyncStorage.removeItem(FOCUS_LOCK_JS_KEY).catch(() => {});
    if (Platform.OS === 'android') {
      try {
        const mod = NativeModules.NinjaMascotOverlayModule as
          | { stopFocusSessionLock?: () => Promise<boolean> }
          | undefined;
        if (mod?.stopFocusSessionLock) {
          await mod.stopFocusSessionLock();
        }
      } catch {}
    }
  }

  public async getFocusSessionLock(): Promise<FocusSessionLockInfo> {
    if (Platform.OS === 'android') {
      try {
        const mod = NativeModules.NinjaMascotOverlayModule as
          | { getFocusSessionLock?: () => Promise<FocusSessionLockInfo> }
          | undefined;
        if (mod?.getFocusSessionLock) {
          const nativeInfo = await mod.getFocusSessionLock();
          if (nativeInfo?.active) return nativeInfo;
        }
      } catch {}
    }
    try {
      const raw = await AsyncStorage.getItem(FOCUS_LOCK_JS_KEY);
      if (!raw) return { active: false };
      const parsed = JSON.parse(raw) as FocusSessionLockInfo;
      if (!parsed.active || !parsed.endsAtMs || Date.now() >= parsed.endsAtMs) {
        return { active: false };
      }
      return parsed;
    } catch {
      return { active: false };
    }
  }
}

export const blockerEngine = new BlockerEngine();

