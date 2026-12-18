import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import { getDatabase } from '../database/database';
import { blockerEngine } from '../blocker/blocker-engine';
import {
  generateRandomHex,
  getSecureItem,
  hashSecretWithSalt,
  setSecureItem,
  verifySecretHash,
} from '../security/secure-store';
import {
  setCurfewConfig,
  isCurfewActive,
  setParentalPinHash,
  getParentalPinHash,
} from 'expo-app-blocker';
import type {
  ParentalConfig,
  AppQuota,
  ParentalAuditLog,
  EmergencyPassResult,
} from './parental-types';

class ParentalControlService {
  /**
   * Get active parental control configuration
   */
  async getConfig(): Promise<ParentalConfig> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{
      id: number;
      pin_hash: string;
      curfew_enabled: number;
      curfew_start_time: string;
      curfew_end_time: string;
      daily_total_quota_minutes: number;
      strict_curfew_active: number;
      emergency_contacts_json: string;
      updated_at: string;
    }>('SELECT * FROM parental_controls WHERE id = 1');

    // Retrieve biometric toggle and security question from lifeos_state
    const bioRow = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM lifeos_state WHERE key = 'parental_biometrics_enabled'"
    );
    const biometricsEnabled = bioRow?.value_json === '1';

    const secQRow = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM lifeos_state WHERE key = 'parental_security_q'"
    );
    const securityQuestion = secQRow?.value_json || 'What is your primary focus goal?';

    const secARow = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM lifeos_state WHERE key = 'parental_security_a'"
    );
    const securityAnswerHash = secARow?.value_json || 'focus';

    const pairingRow = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM lifeos_state WHERE key = 'guardian_pairing_key'"
    );
    const guardianPairingKey = pairingRow?.value_json || 'GUARD-7729';

    const remoteLockRow = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM lifeos_state WHERE key = 'parental_remote_lock_enabled'"
    );
    const remoteLockEnabled = remoteLockRow?.value_json === '1';

    if (!row) {
      return {
        id: 1,
        pinHash: '0000',
        curfewEnabled: true,
        curfewStartTime: '21:30',
        curfewEndTime: '06:30',
        dailyTotalQuotaMinutes: 120,
        strictCurfewActive: true,
        remoteLockEnabled,
        biometricsEnabled,
        emergencyContacts: ['100', '112'],
        securityQuestion,
        securityAnswerHash,
        guardianPairingKey,
        updatedAt: new Date().toISOString(),
      };
    }

    let contacts: string[] = ['100', '112'];
    try {
      contacts = JSON.parse(row.emergency_contacts_json || '[]');
    } catch {}

    return {
      id: row.id,
      pinHash: row.pin_hash,
      curfewEnabled: row.curfew_enabled === 1,
      curfewStartTime: row.curfew_start_time,
      curfewEndTime: row.curfew_end_time,
      dailyTotalQuotaMinutes: row.daily_total_quota_minutes,
      strictCurfewActive: row.strict_curfew_active === 1,
      remoteLockEnabled,
      biometricsEnabled,
      emergencyContacts: contacts,
      securityQuestion,
      securityAnswerHash,
      guardianPairingKey,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Biometric Authentication (FaceID / Fingerprint) via expo-local-authentication
   */
  private failedAttempts = 0;
  private lockoutUntilMs = 0;

  async authenticateWithBiometrics(): Promise<boolean> {
    try {
      const config = await this.getConfig();
      if (!config.biometricsEnabled) {
        return false;
      }

      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();

      if (!hasHardware || !isEnrolled) {
        return false;
      }

      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock NeuroNinja Guardian Controls',
        fallbackLabel: 'Use Master PIN',
        cancelLabel: 'Cancel',
        disableDeviceFallback: true,
      });

      if (res.success) {
        this.failedAttempts = 0;
        this.lockoutUntilMs = 0;
        await this.logAuditEvent('biometric_unlock', undefined, 'Parental controls unlocked via Biometrics');
      }
      return res.success;
    } catch (e) {
      console.warn('[ParentalControlService] Biometric auth error:', e);
      return false;
    }
  }

  /**
   * Verify master parent PIN with salted hash & exponential lockout
   */
  async verifyParentPin(enteredPin: string): Promise<boolean> {
    if (Date.now() < this.lockoutUntilMs) {
      return false;
    }
    const config = await this.getConfig();
    const clean = enteredPin.trim();
    const valid = await verifySecretHash(clean, config.pinHash);
    if (!valid) {
      this.failedAttempts += 1;
      if (this.failedAttempts >= 5) {
        const backoffMs = Math.min(5 * 60_000, 15_000 * Math.pow(2, this.failedAttempts - 5));
        this.lockoutUntilMs = Date.now() + backoffMs;
      }
      await this.logAuditEvent('settings_tamper_attempt', undefined, 'Invalid master PIN attempt recorded');
      return false;
    }
    this.failedAttempts = 0;
    this.lockoutUntilMs = 0;
    // Upgrade legacy plaintext PIN to salted SHA-256 on first valid verify
    if (!config.pinHash.startsWith('sha256$')) {
      await this.updateParentPin(clean).catch(() => {});
    }
    return true;
  }

  /**
   * Update master parent PIN (stored as salted SHA-256 hash)
   */
  async updateParentPin(newPin: string): Promise<void> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const cleanPin = newPin.trim();
    const hashed = await hashSecretWithSalt(cleanPin);

    await db.runAsync(
      'UPDATE parental_controls SET pin_hash = ?, updated_at = ? WHERE id = 1',
      [hashed, now]
    );

    try {
      setParentalPinHash(hashed);
    } catch {}

    await this.logAuditEvent('parent_override', undefined, 'Master Parent PIN was updated');
  }

  /**
   * Update biometric enablement
   */
  async updateBiometrics(enabled: boolean): Promise<void> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      "INSERT OR REPLACE INTO lifeos_state (key, value_json, updated_at) VALUES ('parental_biometrics_enabled', ?, ?)",
      [enabled ? '1' : '0', now]
    );
  }

  private async getOrCreateEmergencySecret(): Promise<string> {
    const KEY = '@nn_guardian_emergency_hmac_key_v1';
    const existing = await getSecureItem(KEY);
    if (existing) return existing;
    const created = await generateRandomHex(32);
    await setSecureItem(KEY, created);
    return created;
  }

  /**
   * Generate today's 4-digit Emergency Override Code keyed by per-install secret
   */
  async getEmergencyOverrideCode(): Promise<string> {
    const config = await this.getConfig();
    const secret = await this.getOrCreateEmergencySecret();
    const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const digest = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${secret}:${today}:${config.pinHash}`
    );
    const num = parseInt(digest.slice(0, 8), 16);
    const codeNum = (num % 9000) + 1000;
    return codeNum.toString();
  }

  /**
   * Redeem a 15-minute emergency focus pass using the parent's daily emergency override code
   */
  async redeemEmergencyPass(enteredCode: string): Promise<EmergencyPassResult> {
    if (Date.now() < this.lockoutUntilMs) {
      return {
        success: false,
        message: 'Too many invalid attempts. Wait before trying again.',
        durationMinutes: 0,
      };
    }
    const expected = await this.getEmergencyOverrideCode();
    if (enteredCode.trim() !== expected) {
      this.failedAttempts += 1;
      if (this.failedAttempts >= 5) {
        this.lockoutUntilMs = Date.now() + 30_000;
      }
      await this.logAuditEvent('settings_tamper_attempt', undefined, 'Invalid emergency override code attempt');
      return {
        success: false,
        message: 'Invalid emergency code. Request the current 4-digit daily code from your guardian.',
        durationMinutes: 0,
      };
    }

    this.failedAttempts = 0;
    this.lockoutUntilMs = 0;
    await blockerEngine.grantTemporaryUnlock(15).catch(() => {});
    await this.logAuditEvent('emergency_pass_granted', undefined, '15-minute emergency pass granted via Daily Code');
    return {
      success: true,
      message: 'Emergency pass validated! 15 minutes of unlocked focus granted.',
      durationMinutes: 15,
    };
  }

  /**
   * Update bedtime curfew settings & push to native Android AppBlockerService
   */
  async updateCurfew(
    enabled: boolean,
    startTime: string,
    endTime: string,
    strict: boolean
  ): Promise<void> {
    const db = await getDatabase();
    const now = new Date().toISOString();

    await db.runAsync(
      `UPDATE parental_controls 
       SET curfew_enabled = ?, curfew_start_time = ?, curfew_end_time = ?, strict_curfew_active = ?, updated_at = ?
       WHERE id = 1`,
      [enabled ? 1 : 0, startTime, endTime, strict ? 1 : 0, now]
    );

    // Parse start & end into minutes from midnight
    const [startH, startM] = startTime.split(':').map((n) => parseInt(n, 10) || 0);
    const [endH, endM] = endTime.split(':').map((n) => parseInt(n, 10) || 0);
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    // Enforce in native SharedPreferences
    try {
      setCurfewConfig(enabled, startMinutes, endMinutes, strict);
    } catch {}

    await this.logAuditEvent(
      'parent_override',
      undefined,
      `Curfew updated to ${startTime} - ${endTime} (enabled: ${enabled}, strict: ${strict})`
    );
    await this.enqueueParentalSync();
  }

  /**
   * Check if bedtime curfew is active right now
   */
  async isCurfewActiveNow(): Promise<boolean> {
    try {
      return isCurfewActive();
    } catch {
      const config = await this.getConfig();
      if (!config.curfewEnabled) return false;
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const [startH, startM] = config.curfewStartTime.split(':').map(Number);
      const [endH, endM] = config.curfewEndTime.split(':').map(Number);
      const start = startH * 60 + startM;
      const end = endH * 60 + endM;

      if (start <= end) return nowMinutes >= start && nowMinutes <= end;
      return nowMinutes >= start || nowMinutes <= end;
    }
  }

  /**
   * Get all registered app quotas
   */
  async getAppQuotas(): Promise<AppQuota[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      package_name: string;
      app_name: string;
      daily_limit_minutes: number;
      is_curfew_blocked: number;
    }>('SELECT * FROM app_quotas ORDER BY daily_limit_minutes ASC');

    return rows.map((r) => ({
      packageName: r.package_name,
      appName: r.app_name,
      dailyLimitMinutes: r.daily_limit_minutes,
      isCurfewBlocked: r.is_curfew_blocked === 1,
    }));
  }

  /**
   * Add or update an app quota
   */
  async saveAppQuota(packageName: string, appName: string, limitMinutes: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO app_quotas (package_name, app_name, daily_limit_minutes, is_curfew_blocked)
       VALUES (?, ?, ?, 1)`,
      [packageName, appName, limitMinutes]
    );

    await this.logAuditEvent('parent_override', packageName, `Set quota of ${limitMinutes}m for ${appName}`);
    await this.enqueueParentalSync();
  }

  /**
   * Remove an app quota
   */
  async removeAppQuota(packageName: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM app_quotas WHERE package_name = ?', [packageName]);
    await this.logAuditEvent('parent_override', packageName, `Removed quota for ${packageName}`);
    await this.enqueueParentalSync();
  }

  async deleteAppQuota(packageName: string): Promise<void> {
    return this.removeAppQuota(packageName);
  }

  /**
   * Log parental security audit event
   */
  async logAuditEvent(
    eventType: ParentalAuditLog['eventType'],
    packageName?: string,
    details: string = ''
  ): Promise<void> {
    try {
      const db = await getDatabase();
      const id = 'audit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const now = new Date().toISOString();

      await db.runAsync(
        'INSERT INTO parental_audit_logs (id, event_type, package_name, details, created_at) VALUES (?, ?, ?, ?, ?)',
        [id, eventType, packageName ?? null, details, now]
      );
    } catch (e) {
      console.warn('[ParentalControlService] Audit log error:', e);
    }
  }

  /**
   * Retrieve recent security audit events
   */
  async getAuditLogs(limit: number = 30): Promise<ParentalAuditLog[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      event_type: string;
      package_name: string | null;
      details: string | null;
      created_at: string;
    }>('SELECT * FROM parental_audit_logs ORDER BY created_at DESC LIMIT ?', [limit]);

    return rows.map((r) => ({
      id: r.id,
      eventType: r.event_type as ParentalAuditLog['eventType'],
      packageName: r.package_name ?? undefined,
      details: r.details || '',
      createdAt: r.created_at,
    }));
  }

  async exportSyncPayload() {
    const [config, appQuotas, auditLogs] = await Promise.all([
      this.getConfig(),
      this.getAppQuotas(),
      this.getAuditLogs(30),
    ]);
    return {
      source: 'mobile' as const,
      config: {
        curfewEnabled: config.curfewEnabled,
        curfewStartTime: config.curfewStartTime,
        curfewEndTime: config.curfewEndTime,
        dailyTotalQuotaMinutes: config.dailyTotalQuotaMinutes,
        strictCurfewActive: config.strictCurfewActive,
        remoteLockEnabled: Boolean(config.remoteLockEnabled),
        blockedPackages: appQuotas.map((q) => q.packageName),
        updatedAt: config.updatedAt,
      },
      appQuotas,
      auditLogs,
    };
  }

  private async enqueueParentalSync(): Promise<void> {
    try {
      const { enqueueSyncItem, syncEngine } = await import('../sync/sync-engine');
      const payload = await this.exportSyncPayload();
      await enqueueSyncItem('parental_controls', '1', 'upsert', payload);
      void syncEngine.syncNow();
    } catch (e) {
      console.warn('[ParentalControlService] enqueueParentalSync failed:', e);
    }
  }

  async applyRemoteState(remote: {
    config?: {
      curfewEnabled?: boolean;
      curfewStartTime?: string;
      curfewEndTime?: string;
      dailyTotalQuotaMinutes?: number;
      strictCurfewActive?: boolean;
      remoteLockEnabled?: boolean;
      updatedAt?: string;
    };
    appQuotas?: AppQuota[];
    customAllowed?: string[];
    customBlocked?: string[];
    commandId?: string;
    commandSource?: 'web' | 'mobile';
    updatedAt?: string;
  }): Promise<boolean> {
    if (!remote?.config) return false;

    const db = await getDatabase();
    const localCfg = await this.getConfig();
    const lastCmdRow = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM lifeos_state WHERE key = 'last_parental_command_id'"
    );
    const lastCmdId = lastCmdRow?.value_json || '';
    const isNewWebCommand =
      remote.commandSource === 'web' && Boolean(remote.commandId) && remote.commandId !== lastCmdId;
    const remoteTs = new Date(remote.updatedAt || remote.config.updatedAt || 0).getTime();
    const localTs = new Date(localCfg.updatedAt || 0).getTime();

    if (!isNewWebCommand && remoteTs <= localTs) {
      return false;
    }

    const curfewEnabled = remote.config.curfewEnabled ?? localCfg.curfewEnabled;
    const curfewStartTime = remote.config.curfewStartTime ?? localCfg.curfewStartTime;
    const curfewEndTime = remote.config.curfewEndTime ?? localCfg.curfewEndTime;
    const strictCurfewActive = remote.config.strictCurfewActive ?? localCfg.strictCurfewActive;
    const dailyTotalQuotaMinutes =
      typeof remote.config.dailyTotalQuotaMinutes === 'number'
        ? remote.config.dailyTotalQuotaMinutes
        : localCfg.dailyTotalQuotaMinutes;
    const remoteLockEnabled = Boolean(remote.config.remoteLockEnabled);
    const now = remote.updatedAt || new Date().toISOString();

    await db.runAsync(
      `INSERT OR REPLACE INTO parental_controls (
        id, pin_hash, curfew_enabled, curfew_start_time, curfew_end_time,
        daily_total_quota_minutes, strict_curfew_active, emergency_contacts_json, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        localCfg.pinHash,
        curfewEnabled ? 1 : 0,
        curfewStartTime,
        curfewEndTime,
        dailyTotalQuotaMinutes,
        strictCurfewActive ? 1 : 0,
        JSON.stringify(localCfg.emergencyContacts),
        now,
      ]
    );

    if (Array.isArray(remote.appQuotas)) {
      await db.runAsync('DELETE FROM app_quotas');
      for (const q of remote.appQuotas) {
        if (!q.packageName) continue;
        await db.runAsync(
          `INSERT OR REPLACE INTO app_quotas (package_name, app_name, daily_limit_minutes, is_curfew_blocked)
           VALUES (?, ?, ?, ?)`,
          [q.packageName, q.appName || q.packageName, q.dailyLimitMinutes || 30, q.isCurfewBlocked ? 1 : 0]
        );
      }
    }

    await db.runAsync(
      "INSERT OR REPLACE INTO lifeos_state (key, value_json, updated_at) VALUES ('parental_remote_lock_enabled', ?, ?)",
      [remoteLockEnabled ? '1' : '0', now]
    );
    if (remote.commandId) {
      await db.runAsync(
        "INSERT OR REPLACE INTO lifeos_state (key, value_json, updated_at) VALUES ('last_parental_command_id', ?, ?)",
        [remote.commandId, now]
      );
    }

    // Push curfew & remote lock to native Android AppBlockerService
    const [startH, startM] = curfewStartTime.split(':').map((n) => parseInt(n, 10) || 0);
    const [endH, endM] = curfewEndTime.split(':').map((n) => parseInt(n, 10) || 0);
    try {
      setCurfewConfig(curfewEnabled, startH * 60 + startM, endH * 60 + endM, strictCurfewActive);
    } catch {}

    try {
      const { blockerEngine } = await import('../blocker/blocker-engine');
      if (Array.isArray(remote.customAllowed) || Array.isArray(remote.customBlocked)) {
        blockerEngine.setGuardianCustomLists(
          remote.customAllowed ?? [],
          remote.customBlocked ?? []
        );
      }
      if (remoteLockEnabled) {
        await blockerEngine.armShield();
        await blockerEngine.relockNow();
      } else if (localCfg.remoteLockEnabled && !remoteLockEnabled) {
        await blockerEngine.disarmShield();
      }
    } catch {}

    if (isNewWebCommand) {
      await this.logAuditEvent(
        'parent_override',
        undefined,
        `Web remote applied: Lock=${remoteLockEnabled ? 'ON' : 'OFF'}, Quota=${dailyTotalQuotaMinutes}m, Curfew=${curfewStartTime}-${curfewEndTime}`
      );
    }

    return true;
  }
}

export const parentalControlService = new ParentalControlService();
