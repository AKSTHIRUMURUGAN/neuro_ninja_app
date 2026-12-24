import { deleteSecureItem, getSecureItem, setSecureItem } from '../security/secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDatabase } from '../database/database';
import {
  getUnsyncedWellbeingDays,
  markWellbeingDaysSynced,
  upsertWellbeingDays,
  type WellbeingDayRecord,
} from '../database/wellbeing-store';

export interface CloudUserProfile {
  id: string;
  email: string;
  name: string;
  photoURL?: string;
  provider?: string;
  plan?: string;
  level?: number;
  xp?: number;
  coins?: number;
  currentStreak?: number;
  longestStreak?: number;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  pendingCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
  errorMessage?: string;
  user: CloudUserProfile | null;
  apiUrl: string;
  isAuthenticated: boolean;
  authExpired: boolean;
}

const STORAGE_KEYS = {
  API_URL: '@nn_cloud_api_url',
  AUTH_TOKEN: '@nn_cloud_jwt_token',
  USER_PROFILE: '@nn_cloud_user_profile',
  LAST_SYNCED_AT: '@nn_last_synced_at',
};

// Official production web URL for bidirectional sync
export const DEFAULT_PRODUCTION_API_URL = 'https://neuroninja.vercel.app';

class SyncEngine {
  private listeners = new Set<(status: SyncStatus) => void>();
  private currentState: SyncState = 'idle';
  private lastErrorMessage?: string;
  private isSyncing = false;
  private authExpiredFlag = false;

  public subscribe(listener: (status: SyncStatus) => void): () => void {
    this.listeners.add(listener);
    void this.getStatus().then(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    void this.getStatus().then((status) => {
      this.listeners.forEach((l) => l(status));
    });
  }

  public async getApiUrl(): Promise<string> {
    const saved = await AsyncStorage.getItem(STORAGE_KEYS.API_URL);
    return saved?.trim() || DEFAULT_PRODUCTION_API_URL;
  }

  public async setApiUrl(url: string): Promise<void> {
    const cleanUrl = url.trim().replace(/\/+$/, '');
    let parsed: URL;
    try {
      parsed = new URL(cleanUrl);
    } catch {
      throw new Error('Invalid API URL.');
    }
    const isLocalDevHost =
      __DEV__ &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '10.0.2.2');
    const isAllowedProdHost = parsed.protocol === 'https:' && parsed.hostname === 'neuroninja.vercel.app';
    if (!isAllowedProdHost && !isLocalDevHost) {
      throw new Error('API URL must use https://neuroninja.vercel.app (or local dev host in __DEV__).');
    }
    const previousUrl = await this.getApiUrl();
    if (previousUrl !== cleanUrl) {
      await this.logout();
    }
    await AsyncStorage.setItem(STORAGE_KEYS.API_URL, cleanUrl);
    this.notify();
  }

  public async getAuthToken(): Promise<string | null> {
    return await getSecureItem(STORAGE_KEYS.AUTH_TOKEN);
  }

  public async getUserProfile(): Promise<CloudUserProfile | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.USER_PROFILE);
    return raw ? JSON.parse(raw) : null;
  }

  public async getPendingOutboxCount(): Promise<number> {
    try {
      const db = await getDatabase();
      const row = await db.getFirstAsync<{ count: number }>(
        "SELECT COUNT(*) as count FROM sync_outbox WHERE status = 'pending'"
      );
      return row?.count ?? 0;
    } catch {
      return 0;
    }
  }

  public async getFailedOutboxCount(): Promise<number> {
    try {
      const db = await getDatabase();
      const row = await db.getFirstAsync<{ count: number }>(
        "SELECT COUNT(*) as count FROM sync_outbox WHERE status = 'failed'"
      );
      return row?.count ?? 0;
    } catch {
      return 0;
    }
  }

  public async clearFailedOutbox(): Promise<void> {
    try {
      const db = await getDatabase();
      await db.runAsync("DELETE FROM sync_outbox WHERE status = 'failed'");
      this.notify();
    } catch (err) {
      console.warn('[SyncEngine] Failed to clear failed outbox:', err);
    }
  }

  private async handleUnauthorizedResponse(source: string): Promise<void> {
    console.warn(`[SyncEngine] 401 Unauthorized detected during ${source}; clearing stale token.`);
    await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
    this.authExpiredFlag = true;
    this.currentState = 'error';
    this.lastErrorMessage = 'Session expired. Please sign in again.';
    this.notify();
  }

  public async getStatus(): Promise<SyncStatus> {
    const [apiUrl, token, user, pendingCount, failedCount, lastSyncedAt] = await Promise.all([
      this.getApiUrl(),
      this.getAuthToken(),
      this.getUserProfile(),
      this.getPendingOutboxCount(),
      this.getFailedOutboxCount(),
      AsyncStorage.getItem(STORAGE_KEYS.LAST_SYNCED_AT),
    ]);

    return {
      state: this.currentState,
      pendingCount,
      failedCount,
      lastSyncedAt,
      errorMessage: this.lastErrorMessage,
      user: this.authExpiredFlag ? null : user,
      apiUrl,
      isAuthenticated: Boolean(token && user && !this.authExpiredFlag),
      authExpired: this.authExpiredFlag,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // Cloud Auth
  // ─────────────────────────────────────────────────────────────

  public async login(
    email: string,
    pass: string
  ): Promise<{ success: boolean; error?: string; user?: CloudUserProfile }> {
    try {
      this.currentState = 'syncing';
      this.notify();

      const apiUrl = await this.getApiUrl();
      const res = await fetch(`${apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password: pass }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Login failed. Check your credentials.');
      }

      if (!data.token) {
        throw new Error('Authentication server did not return a session token.');
      }
      await setSecureItem(STORAGE_KEYS.AUTH_TOKEN, data.token);
      if (data.user) {
        await AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(data.user));
      }

      this.authExpiredFlag = false;
      this.currentState = 'synced';
      this.lastErrorMessage = undefined;
      this.notify();

      // Trigger immediate initial synchronization
      void this.syncNow();
      return { success: true, user: data.user };
    } catch (err: any) {
      this.currentState = 'error';
      this.lastErrorMessage = err?.message || 'Login failed';
      this.notify();
      return { success: false, error: this.lastErrorMessage };
    }
  }

  public async register(
    email: string,
    pass: string,
    name: string
  ): Promise<{ success: boolean; error?: string; user?: CloudUserProfile }> {
    try {
      this.currentState = 'syncing';
      this.notify();

      const apiUrl = await this.getApiUrl();
      const res = await fetch(`${apiUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password: pass, name: name.trim() }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Registration failed');
      }

      // Automatically sign in with credentials
      return await this.login(email, pass);
    } catch (err: any) {
      this.currentState = 'error';
      this.lastErrorMessage = err?.message || 'Registration failed';
      this.notify();
      return { success: false, error: this.lastErrorMessage };
    }
  }

  public async loginWithOAuth(
    user: { uid: string; email: string; displayName?: string; photoURL?: string },
    provider: 'google' | 'facebook' | 'twitter' = 'google',
    isNewUser: boolean = false
  ): Promise<{ success: boolean; error?: string; user?: CloudUserProfile }> {
    try {
      this.currentState = 'syncing';
      this.notify();

      const apiUrl = await this.getApiUrl();
      const res = await fetch(`${apiUrl}/api/auth/oauth-handler`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user, provider, isNewUser }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'OAuth Sign-In failed');
      }

      if (!data.token) {
        throw new Error('OAuth server did not return a session token.');
      }
      await setSecureItem(STORAGE_KEYS.AUTH_TOKEN, data.token);
      const profile: CloudUserProfile = {
        id: data.user?.id || user.uid,
        email: data.user?.email || user.email,
        name: data.user?.name || user.displayName || 'Ninja User',
        photoURL: data.user?.photoURL || user.photoURL,
        provider,
      };
      await AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(profile));

      this.authExpiredFlag = false;
      this.currentState = 'synced';
      this.lastErrorMessage = undefined;
      this.notify();

      void this.syncNow();
      return { success: true, user: profile };
    } catch (err: any) {
      this.currentState = 'error';
      this.lastErrorMessage = err?.message || 'OAuth Sign-In failed';
      this.notify();
      return { success: false, error: this.lastErrorMessage };
    }
  }

  public async setExternalSession(
    token: string,
    user: Partial<CloudUserProfile>
  ): Promise<CloudUserProfile> {
    const profile: CloudUserProfile = {
      id: user.id || 'ninja_' + Date.now(),
      email: user.email || '',
      name: user.name || 'Ninja Explorer',
      photoURL: user.photoURL,
      provider: user.provider || 'google',
    };
    await setSecureItem(STORAGE_KEYS.AUTH_TOKEN, token);
    await AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(profile));
    this.authExpiredFlag = false;
    this.currentState = 'synced';
    this.lastErrorMessage = undefined;
    this.notify();
    void this.syncNow();
    return profile;
  }

  public async refreshProfile(): Promise<CloudUserProfile | null> {
    const token = await this.getAuthToken();
    const apiUrl = await this.getApiUrl();
    if (!token) return null;

    try {
      const res = await fetch(`${apiUrl}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Cookie: `auth-token=${token}`,
        },
      });

      if (res.status === 401) {
        await this.handleUnauthorizedResponse('refreshProfile');
        return null;
      }

      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          const profile: CloudUserProfile = {
            id: data.user.id,
            email: data.user.email,
            name: data.user.name,
            photoURL: data.user.photoURL,
            provider: data.user.provider,
            plan: data.user.plan,
            level: data.user.level,
            xp: data.user.xp,
            coins: data.user.coins,
            currentStreak: data.user.currentStreak,
            longestStreak: data.user.longestStreak,
          };
          await AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(profile));
          this.notify();
          return profile;
        }
      }
    } catch (err) {
      console.warn('[SyncEngine] Failed to refresh profile:', err);
    }
    return null;
  }

  private async clearLocalCredentialsAndOutbox(): Promise<void> {
    await deleteSecureItem(STORAGE_KEYS.AUTH_TOKEN);
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.USER_PROFILE,
      STORAGE_KEYS.LAST_SYNCED_AT,
    ]);
    await deleteSecureItem('neuroninja_ai_provider_config_v1').catch(() => {});
    try {
      const db = await getDatabase();
      await db.runAsync('DELETE FROM sync_outbox');
      await db.runAsync("DELETE FROM lifeos_state WHERE key = 'finance_gmail_oauth_token'");
    } catch {
      // Ignore if DB not initialized
    }
  }

  public async logout(): Promise<void> {
    await this.clearLocalCredentialsAndOutbox();
    this.authExpiredFlag = false;
    this.currentState = 'idle';
    this.lastErrorMessage = undefined;
    this.notify();
  }

  public async deleteAccount(): Promise<{ success: boolean; error?: string }> {
    const token = await this.getAuthToken();
    const apiUrl = await this.getApiUrl();
    let serverDeleted = false;
    let errorMsg: string | undefined;

    if (token) {
      try {
        const res = await fetch(`${apiUrl}/api/account/delete`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        serverDeleted = res.ok;
        if (!res.ok) {
          errorMsg = `Server returned ${res.status}`;
        }
      } catch (e: any) {
        errorMsg = e?.message || 'Network unavailable';
      }
    }

    await this.clearLocalCredentialsAndOutbox();
    this.authExpiredFlag = false;
    this.currentState = 'idle';
    this.lastErrorMessage = undefined;
    this.notify();

    return { success: serverDeleted || !token, error: errorMsg };
  }

  // ─────────────────────────────────────────────────────────────
  // Bi-Directional Synchronization Loop
  // ─────────────────────────────────────────────────────────────

  public async syncNow(): Promise<{ success: boolean; syncedItems: number; error?: string }> {
    if (this.isSyncing) {
      return { success: true, syncedItems: 0 };
    }

    const token = await this.getAuthToken();
    const apiUrl = await this.getApiUrl();

    // If not logged in, remain in offline local mode
    if (!token) {
      this.currentState = 'offline';
      this.notify();
      return { success: false, syncedItems: 0, error: 'No cloud account connected' };
    }

    this.isSyncing = true;
    this.currentState = 'syncing';
    this.notify();

    let syncedCount = 0;

    try {
      // Step 1: Drain pending local Outbox mutations to Web
      syncedCount = await this.drainOutbox(apiUrl, token);

      // Step 2: Pull remote deltas from server (Last-Write-Wins)
      await this.pullRemoteDeltas(apiUrl, token);

      // Step 3: Refresh user level, coins, and streak
      await this.refreshProfile();

      // Step 4: Record successful sync timestamp
      const now = new Date().toISOString();
      await AsyncStorage.setItem(STORAGE_KEYS.LAST_SYNCED_AT, now);

      this.authExpiredFlag = false;
      this.currentState = 'synced';
      this.lastErrorMessage = undefined;
      this.notify();
      return { success: true, syncedItems: syncedCount };
    } catch (err: any) {
      console.warn('[SyncEngine] Sync error:', err);
      this.currentState = 'offline';
      this.lastErrorMessage = err?.message || 'Network unavailable';
      this.notify();
      return { success: false, syncedItems: syncedCount, error: this.lastErrorMessage };
    } finally {
      this.isSyncing = false;
    }
  }

  private async drainOutbox(apiUrl: string, token: string): Promise<number> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<any>(
      "SELECT * FROM sync_outbox WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100"
    );

    if (!rows || rows.length === 0) return 0;
    let successCount = 0;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      Cookie: `auth-token=${token}`,
    };

    for (const item of rows) {
      try {
        const payload = JSON.parse(item.payload_json);
        let endpoint = '';
        const method = item.action === 'DELETE' ? 'DELETE' : 'POST';

        switch (item.entity_type) {
          case 'habit_completion': {
            const res = await fetch(`${apiUrl}/api/habits/${payload.habitId}/update-completion`, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                date: payload.date,
                state: payload.status,
                confirmForfeit: true,
              }),
            });
            if (res.ok || res.status === 404) {
              await db.runAsync('DELETE FROM sync_outbox WHERE outbox_id = ?', item.outbox_id);
              successCount++;
            } else {
              await db.runAsync(
                "UPDATE sync_outbox SET attempts = attempts + 1, last_error = ? WHERE outbox_id = ?",
                `HTTP ${res.status}`,
                item.outbox_id
              );
            }
            continue;
          }
          case 'habit':
            endpoint = `${apiUrl}/api/habits`;
            break;
          case 'task':
            endpoint = `${apiUrl}/api/tasks`;
            break;
          case 'journal':
            endpoint = `${apiUrl}/api/journal`;
            break;
          case 'note':
            endpoint = `${apiUrl}/api/notes`;
            break;
          case 'finance_transaction':
            endpoint = `${apiUrl}/api/expenses`;
            break;
          case 'finance_salary':
            endpoint = `${apiUrl}/api/finance/salary`;
            break;
          case 'finance_emi':
            endpoint = `${apiUrl}/api/finance/emi`;
            break;
          case 'finance_investment':
            endpoint = `${apiUrl}/api/finance/investments`;
            break;
          case 'finance_networth':
            endpoint = `${apiUrl}/api/finance/net-worth-items`;
            break;
          case 'finance_category':
            endpoint = `${apiUrl}/api/categories`;
            break;
          case 'finance_member':
            endpoint = `${apiUrl}/api/finance/members`;
            break;
          case 'finance_goal':
            endpoint = `${apiUrl}/api/goals`;
            break;
          case 'finance_profile':
            endpoint = `${apiUrl}/api/finance/profile`;
            break;
          case 'finance_account':
            endpoint = `${apiUrl}/api/finance/accounts`;
            break;
          case 'finance_split':
            endpoint = `${apiUrl}/api/finance/splits`;
            break;
          case 'body_water':
            endpoint = `${apiUrl}/api/body/water`;
            break;
          case 'body_fasting':
            endpoint = `${apiUrl}/api/body/fasting`;
            break;
          case 'body_meals':
            endpoint = `${apiUrl}/api/body/meals`;
            break;
          case 'body_mental':
            endpoint = `${apiUrl}/api/body/mental-health`;
            break;
          case 'body_metrics':
            endpoint = `${apiUrl}/api/body/metrics`;
            break;
          case 'store_orders':
            endpoint = `${apiUrl}/api/store/order`;
            break;
          case 'shopping_lists':
            endpoint = `${apiUrl}/api/shopping/sync`;
            break;
          case 'user_stats':
            endpoint = `${apiUrl}/api/user/sync-stats`;
            break;
          case 'parental_controls':
            endpoint = `${apiUrl}/api/parental-controls`;
            break;
          case 'guardian_links': {
            if (payload?.email) {
              const res = await fetch(`${apiUrl}/api/parent-link`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ childEmail: payload.email }),
              });
              if (res.status === 401) {
                await this.handleUnauthorizedResponse('drainOutbox');
                throw new Error('Session expired. Please sign in again.');
              }
              if (res.ok || res.status === 400 || res.status === 404) {
                await db.runAsync('DELETE FROM sync_outbox WHERE outbox_id = ?', item.outbox_id);
                successCount++;
                continue;
              }
            }
            await db.runAsync('DELETE FROM sync_outbox WHERE outbox_id = ?', item.outbox_id);
            successCount++;
            continue;
          }
          case 'verifier': {
            if (item.action === 'delete') {
              const res = await fetch(`${apiUrl}/api/verifiers/${item.entity_id}`, {
                method: 'DELETE',
                headers,
              });
              if (res.status === 401) {
                await this.handleUnauthorizedResponse('drainOutbox');
                throw new Error('Session expired. Please sign in again.');
              }
              if (res.ok || res.status === 404 || res.status === 409) {
                await db.runAsync('DELETE FROM sync_outbox WHERE outbox_id = ?', item.outbox_id);
                successCount++;
              } else {
                const nextAttempts = (item.attempts ?? 0) + 1;
                await db.runAsync(
                  'UPDATE sync_outbox SET status = ?, attempts = ?, last_error = ? WHERE outbox_id = ?',
                  nextAttempts >= 5 ? 'failed' : 'pending',
                  nextAttempts,
                  `HTTP ${res.status}`,
                  item.outbox_id
                );
              }
              continue;
            }

            const vEmail = String(payload.verifierEmail || '').trim().toLowerCase();
            const res = await fetch(`${apiUrl}/api/verifiers`, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                verifierEmail: vEmail,
                verifierName: payload.verifierName,
                relationship: payload.relationship || 'friend',
              }),
            });
            if (res.status === 401) {
              await this.handleUnauthorizedResponse('drainOutbox');
              throw new Error('Session expired. Please sign in again.');
            }
            let serverVerifier: any = null;
            if (res.ok) {
              serverVerifier = await res.json();
            } else if (res.status === 400 && vEmail) {
              const listRes = await fetch(`${apiUrl}/api/verifiers`, { headers });
              if (listRes.ok) {
                const list = await listRes.json();
                if (Array.isArray(list)) {
                  serverVerifier = list.find(
                    (v: any) => String(v.verifierEmail || '').toLowerCase() === vEmail
                  );
                }
              }
            }
            if (serverVerifier) {
              await db.runAsync(
                `UPDATE verifiers SET user_id = ?, status = ?, sync_status = 'synced' WHERE id = ? OR LOWER(verifier_email) = ?`,
                serverVerifier.verifierId || null,
                serverVerifier.status || 'pending',
                item.entity_id,
                vEmail
              );
              await db.runAsync('DELETE FROM sync_outbox WHERE outbox_id = ?', item.outbox_id);
              successCount++;
            } else {
              const nextAttempts = (item.attempts ?? 0) + 1;
              const isPermanent = res.status === 400 || res.status === 422 || nextAttempts >= 5;
              await db.runAsync(
                'UPDATE sync_outbox SET status = ?, attempts = ?, last_error = ? WHERE outbox_id = ?',
                isPermanent ? 'failed' : 'pending',
                nextAttempts,
                `HTTP ${res.status}`,
                item.outbox_id
              );
            }
            continue;
          }
          case 'verification_request': {
            if (item.action === 'verify' || item.action === 'reject' || item.action === 'respond') {
              const res = await fetch(`${apiUrl}/api/verification-requests/${item.entity_id}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify({
                  action: payload.action || item.action,
                  verifierNotes: payload.verifierNotes,
                }),
              });
              if (res.status === 401) {
                await this.handleUnauthorizedResponse('drainOutbox');
                throw new Error('Session expired. Please sign in again.');
              }
              if (res.ok || res.status === 404 || res.status === 409) {
                await db.runAsync('DELETE FROM sync_outbox WHERE outbox_id = ?', item.outbox_id);
                successCount++;
              } else {
                const nextAttempts = (item.attempts ?? 0) + 1;
                const isPermanent = res.status === 400 || res.status === 403 || res.status === 422 || nextAttempts >= 5;
                await db.runAsync(
                  'UPDATE sync_outbox SET status = ?, attempts = ?, last_error = ? WHERE outbox_id = ?',
                  isPermanent ? 'failed' : 'pending',
                  nextAttempts,
                  `HTTP ${res.status}`,
                  item.outbox_id
                );
              }
              continue;
            }

            // Resolve Web verifierId (users.id) from local verifiers table or remote /api/verifiers
            let resolvedVerifierId = String(payload.verifierId || '');
            let verifierEmail = payload.verifierEmail ? String(payload.verifierEmail).trim().toLowerCase() : '';
            const localV = await db.getFirstAsync<{ user_id: string | null; verifier_email: string }>(
              'SELECT user_id, verifier_email FROM verifiers WHERE id = ? OR user_id = ? OR LOWER(verifier_email) = ?',
              resolvedVerifierId,
              resolvedVerifierId,
              verifierEmail
            );
            if (localV) {
              verifierEmail = verifierEmail || localV.verifier_email.toLowerCase();
              if (localV.user_id && localV.user_id !== 'local_user') {
                resolvedVerifierId = localV.user_id;
              }
            }
            if (!resolvedVerifierId || resolvedVerifierId.startsWith('vrf_') || resolvedVerifierId === 'local_user') {
              const listRes = await fetch(`${apiUrl}/api/verifiers`, { headers });
              if (listRes.ok) {
                const list = await listRes.json();
                if (Array.isArray(list)) {
                  const match = list.find(
                    (v: any) =>
                      (verifierEmail && String(v.verifierEmail || '').toLowerCase() === verifierEmail) ||
                      v.id === resolvedVerifierId
                  );
                  if (match?.verifierId) {
                    resolvedVerifierId = match.verifierId;
                    await db.runAsync(
                      'UPDATE verifiers SET user_id = ? WHERE id = ? OR LOWER(verifier_email) = ?',
                      match.verifierId,
                      payload.verifierId,
                      verifierEmail
                    );
                  }
                }
              }
            }

            let res = await fetch(`${apiUrl}/api/verification-requests`, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                taskId: payload.taskId || undefined,
                habitId: payload.habitId || undefined,
                verifierId: resolvedVerifierId,
                verifierEmail: verifierEmail || undefined,
                date: payload.date || undefined,
                proofUrl: payload.proofUrl || undefined,
                notes: payload.notes || undefined,
              }),
            });

            // If task wasn't on Web yet, push it and retry once
            if (res.status === 404 && payload.taskId) {
              const taskRow = await db.getFirstAsync<any>('SELECT * FROM tasks WHERE task_id = ?', payload.taskId);
              if (taskRow) {
                await fetch(`${apiUrl}/api/tasks`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    id: taskRow.task_id,
                    title: taskRow.title,
                    description: taskRow.description || '',
                    status: taskRow.status || 'completed',
                    completed: taskRow.status === 'completed',
                    priority: taskRow.priority || 'medium',
                    category: taskRow.list_id || 'inbox',
                  }),
                });
                res = await fetch(`${apiUrl}/api/verification-requests`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    taskId: payload.taskId || undefined,
                    habitId: payload.habitId || undefined,
                    verifierId: resolvedVerifierId,
                    notes: payload.notes || undefined,
                  }),
                });
              }
            }

            if (res.status === 401) {
              await this.handleUnauthorizedResponse('drainOutbox');
              throw new Error('Session expired. Please sign in again.');
            }
            if (res.ok) {
              const created = await res.json();
              const serverId = created?.id;
              if (serverId && serverId !== item.entity_id) {
                await db.runAsync(
                  `UPDATE verification_requests SET id = ?, sync_status = 'synced' WHERE id = ?`,
                  serverId,
                  item.entity_id
                );
              } else {
                await db.runAsync(
                  `UPDATE verification_requests SET sync_status = 'synced' WHERE id = ?`,
                  item.entity_id
                );
              }
              await db.runAsync('DELETE FROM sync_outbox WHERE outbox_id = ?', item.outbox_id);
              successCount++;
            } else {
              const nextAttempts = (item.attempts ?? 0) + 1;
              const isPermanent = res.status === 400 || res.status === 404 || res.status === 422 || nextAttempts >= 5;
              await db.runAsync(
                'UPDATE sync_outbox SET status = ?, attempts = ?, last_error = ? WHERE outbox_id = ?',
                isPermanent ? 'failed' : 'pending',
                nextAttempts,
                `HTTP ${res.status}`,
                item.outbox_id
              );
            }
            continue;
          }
          default:
            await db.runAsync(
              "UPDATE sync_outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE outbox_id = ?",
              `Unsupported entity_type: ${item.entity_type}`,
              item.outbox_id
            );
            continue;
        }

        const res = await fetch(endpoint, {
          method,
          headers,
          body: JSON.stringify(payload),
        });

        if (res.status === 401) {
          await this.handleUnauthorizedResponse('drainOutbox');
          throw new Error('Session expired. Please sign in again.');
        }

        if (res.ok || res.status === 404) {
          // Successfully synchronized or already deleted on remote
          await db.runAsync('DELETE FROM sync_outbox WHERE outbox_id = ?', item.outbox_id);
          successCount++;
        } else {
          const nextAttempts = (item.attempts ?? 0) + 1;
          const isPermanentClientError = res.status === 400 || res.status === 422 || nextAttempts >= 5;
          await db.runAsync(
            'UPDATE sync_outbox SET status = ?, attempts = ?, last_error = ? WHERE outbox_id = ?',
            isPermanentClientError ? 'failed' : 'pending',
            nextAttempts,
            `HTTP ${res.status}`,
            item.outbox_id
          );
        }
      } catch (err: any) {
        if (err?.message === 'Session expired. Please sign in again.') {
          throw err;
        }
        const nextAttempts = (item.attempts ?? 0) + 1;
        await db.runAsync(
          'UPDATE sync_outbox SET status = ?, attempts = ?, last_error = ? WHERE outbox_id = ?',
          nextAttempts >= 5 ? 'failed' : 'pending',
          nextAttempts,
          err?.message || 'Network error',
          item.outbox_id
        );
        throw err; // Stop batch on offline failure
      }
    }

    return successCount;
  }

  private async pullRemoteDeltas(apiUrl: string, token: string): Promise<void> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Cookie: `auth-token=${token}`,
    };

    const db = await getDatabase();

    // 1. Pull Habits
    try {
      const hRes = await fetch(`${apiUrl}/api/habits`, { headers });
      if (hRes.status === 401) {
        await this.handleUnauthorizedResponse('pullRemoteDeltas');
        throw new Error('Session expired. Please sign in again.');
      }
      if (hRes.ok) {
        const habits = await hRes.json();
        if (Array.isArray(habits)) {
          for (const h of habits) {
            const hId = h.id || h.habit_id;
            if (!hId) continue;
            await db.runAsync(
              `INSERT INTO habits_v2 (
                habit_id, title, frequency, schedule_json, category, icon, color,
                rest_days_json, recovery_window_days, challenge_target_days, reward_points, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(habit_id) DO UPDATE SET
                title = excluded.title,
                frequency = excluded.frequency,
                schedule_json = excluded.schedule_json,
                category = excluded.category,
                icon = excluded.icon,
                color = excluded.color,
                rest_days_json = excluded.rest_days_json,
                challenge_target_days = excluded.challenge_target_days,
                reward_points = excluded.reward_points`,
              [
                hId,
                h.title || 'Habit',
                h.frequency || 'daily',
                JSON.stringify(h.schedule || h.targetDays || []),
                h.category || 'mind',
                h.icon || 'leaf-outline',
                h.color || '#10B981',
                JSON.stringify(h.restDays || []),
                h.recoveryWindowDays ?? 1,
                h.targetDaysCount ?? h.challenge_target_days ?? 21,
                h.rewardPoints ?? 10,
                h.createdAt || new Date().toISOString(),
              ]
            );

            // Fetch completions for this habit
            try {
              const compRes = await fetch(`${apiUrl}/api/habits/${hId}/completions?limit=100`, { headers });
              if (compRes.ok) {
                const compData = await compRes.json();
                if (Array.isArray(compData)) {
                  for (const c of compData) {
                    if (!c.date) continue;
                    const dateStr = typeof c.date === 'string' ? c.date.split('T')[0] : '';
                    if (!dateStr) continue;
                    const status = c.status || (c.completed ? 'completed' : 'not_attempted');
                    if (status === 'not_attempted') {
                      await db.runAsync('DELETE FROM habit_checkins WHERE habit_id = ? AND date = ?', hId, dateStr);
                    } else {
                      await db.runAsync(
                        `INSERT INTO habit_checkins (checkin_id, habit_id, date, status, notes)
                         VALUES (?, ?, ?, ?, ?)
                         ON CONFLICT(habit_id, date) DO UPDATE SET
                           status = excluded.status,
                           notes = excluded.notes`,
                        `chk_${hId}_${dateStr}`,
                        hId,
                        dateStr,
                        status,
                        c.notes || null
                      );
                    }
                  }
                }
              }
            } catch {
              // Ignore single habit completions network errors
            }
          }
        }
      }
    } catch (err) {
      console.warn('[SyncEngine] Pull habits failed:', err);
    }

    // 2. Pull Tasks
    try {
      const tRes = await fetch(`${apiUrl}/api/tasks`, { headers });
      if (tRes.ok) {
        const tData = await tRes.json();
        const tasks = Array.isArray(tData) ? tData : (tData.tasks || tData.data || []);
        for (const t of tasks) {
          const tId = t.id || t.task_id;
          if (!tId) continue;
          await db.runAsync(
            `INSERT INTO tasks (
              task_id, title, description, status, priority, list_id,
              due_at_utc, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(task_id) DO UPDATE SET
              title = excluded.title,
              description = excluded.description,
              status = excluded.status,
              priority = excluded.priority,
              list_id = excluded.list_id,
              due_at_utc = excluded.due_at_utc,
              updated_at = excluded.updated_at
            WHERE excluded.updated_at >= tasks.updated_at`,
            [
              tId,
              t.title || 'Task',
              t.description || null,
              t.status || 'inbox',
              t.priority || 'normal',
              t.listId || null,
              t.dueAt || t.dueDate || null,
              t.createdAt || new Date().toISOString(),
              t.updatedAt || new Date().toISOString(),
            ]
          );
        }
      }
    } catch (err) {
      console.warn('[SyncEngine] Pull tasks failed:', err);
    }

    // 3. Pull Finance Expenses & Transactions
    try {
      const eRes = await fetch(`${apiUrl}/api/expenses`, { headers });
      if (eRes.ok) {
        const eData = await eRes.json();
        const items = Array.isArray(eData) ? eData : (eData.expenses || eData.data || []);
        for (const exp of items) {
          const expId = exp.id || exp._id;
          if (!expId) continue;
          const txDate = exp.date || exp.timestamp || new Date().toISOString();
          const nowIso = new Date().toISOString();
          await db.runAsync(
            `INSERT INTO finance_transactions_v2 (
              id, amount, type, category, category_group, spent_on, payment_method,
              date, description, source, merchant_name, utr_ref, confidence, is_verified,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              amount = excluded.amount,
              type = excluded.type,
              category = excluded.category,
              category_group = excluded.category_group,
              spent_on = excluded.spent_on,
              payment_method = excluded.payment_method,
              date = excluded.date,
              description = excluded.description,
              updated_at = excluded.updated_at`,
            [
              expId,
              Number(exp.amount) || 0,
              exp.type || 'expense',
              exp.category || 'General',
              exp.categoryGroup || 'personal',
              exp.spentOn || 'personal',
              exp.paymentMethod || 'upi',
              txDate,
              exp.description || '',
              exp.source || 'cloud_sync',
              exp.merchantName || null,
              exp.utrRef || null,
              typeof exp.confidence === 'number' ? exp.confidence : 1.0,
              exp.isVerified === false ? 0 : 1,
              exp.createdAt || txDate,
              exp.updatedAt || nowIso,
            ]
          );
        }
      }
    } catch (err) {
      console.warn('[SyncEngine] Pull expenses failed:', err);
    }

    // 4. Pull Journal Entries
    try {
      const jRes = await fetch(`${apiUrl}/api/journal?limit=100`, { headers });
      if (jRes.ok) {
        const data = await jRes.json();
        const entries = data.entries || [];
        for (const e of entries) {
          await db.runAsync(
            `INSERT INTO journal_entries (
              id, type, date, title, content, mood_rating, energy_rating,
              tags_json, morning_data_json, evening_data_json, rant_data_json,
              is_burned, created_at, updated_at, sync_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
            ON CONFLICT(id) DO UPDATE SET
              type = excluded.type,
              date = excluded.date,
              title = excluded.title,
              content = excluded.content,
              mood_rating = excluded.mood_rating,
              energy_rating = excluded.energy_rating,
              tags_json = excluded.tags_json,
              morning_data_json = excluded.morning_data_json,
              evening_data_json = excluded.evening_data_json,
              rant_data_json = excluded.rant_data_json,
              is_burned = excluded.is_burned,
              updated_at = excluded.updated_at,
              sync_status = 'synced'
            WHERE excluded.updated_at >= journal_entries.updated_at`,
            [
              e.id,
              e.type || 'morning',
              e.date,
              e.title || null,
              e.content || '',
              e.moodRating ?? null,
              e.energyRating ?? null,
              JSON.stringify(e.tags || []),
              e.morningData ? JSON.stringify(e.morningData) : null,
              e.eveningData ? JSON.stringify(e.eveningData) : null,
              e.rantData ? JSON.stringify(e.rantData) : null,
              e.isBurned ? 1 : 0,
              e.createdAt || new Date().toISOString(),
              e.updatedAt || new Date().toISOString(),
            ]
          );
        }
      }
    } catch (err) {
      console.warn('[SyncEngine] Pull journal failed:', err);
    }

    // 5. Pull Notes
    try {
      const nRes = await fetch(`${apiUrl}/api/notes`, { headers });
      if (nRes.ok) {
        const data = await nRes.json();
        const notes = data.data?.notes || [];
        for (const n of notes) {
          await db.runAsync(
            `INSERT INTO notes (
              id, title, content, tags_json, category, is_pinned, is_archived,
              created_at, updated_at, sync_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
            ON CONFLICT(id) DO UPDATE SET
              title = excluded.title,
              content = excluded.content,
              tags_json = excluded.tags_json,
              category = excluded.category,
              is_pinned = excluded.is_pinned,
              is_archived = excluded.is_archived,
              updated_at = excluded.updated_at,
              sync_status = 'synced'
            WHERE excluded.updated_at >= notes.updated_at`,
            [
              n.id,
              n.title || 'Untitled',
              n.content || '',
              JSON.stringify(n.tags || []),
              n.category || 'General',
              n.isPinned ? 1 : 0,
              n.isArchived ? 1 : 0,
              n.createdAt || new Date().toISOString(),
              n.updatedAt || new Date().toISOString(),
            ]
          );
        }
      }
    } catch (err) {
      console.warn('[SyncEngine] Pull notes failed:', err);
    }

    await this.syncWellbeingData().catch(() => {});

    // 7. Bidirectional Parental Controls Sync
    try {
      const { parentalControlService } = await import('../guardian/parental-control-service');
      const pcRes = await fetch(`${apiUrl}/api/parental-controls`, { headers });
      if (pcRes.ok) {
        const pcJson = await pcRes.json();
        const remotePc = pcJson?.data;
        if (remotePc?.commandId === 'init' && remotePc?.commandSource === 'mobile') {
          const localPayload = await parentalControlService.exportSyncPayload();
          await fetch(`${apiUrl}/api/parental-controls`, {
            method: 'POST',
            headers,
            body: JSON.stringify(localPayload),
          });
        } else if (remotePc) {
          await parentalControlService.applyRemoteState(remotePc);
        }
      }
    } catch (err) {
      console.warn('[SyncEngine] Pull parental controls failed:', err);
    }

    // 6. Pull Verifiers & Verification Requests
    try {
      const [vRes, vrRes] = await Promise.all([
        fetch(`${apiUrl}/api/verifiers`, { headers }),
        fetch(`${apiUrl}/api/verification-requests`, { headers }),
      ]);
      if (vRes.ok) {
        const verifiers = await vRes.json();
        if (Array.isArray(verifiers)) {
          for (const v of verifiers) {
            if (!v.id || !v.verifierEmail) continue;
            await db.runAsync(
              `INSERT INTO verifiers (id, user_id, verifier_email, verifier_name, relationship, status, created_at, sync_status)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'synced')
               ON CONFLICT(id) DO UPDATE SET
                 user_id = COALESCE(excluded.user_id, verifiers.user_id),
                 verifier_name = excluded.verifier_name,
                 status = excluded.status,
                 sync_status = 'synced'`,
              [
                v.id,
                v.verifierId || null,
                String(v.verifierEmail).toLowerCase(),
                v.verifierName || v.verifierEmail,
                v.relationship || 'friend',
                v.status || 'pending',
                v.createdAt || new Date().toISOString(),
              ]
            );
          }
        }
      }
      if (vrRes.ok) {
        const requests = await vrRes.json();
        if (Array.isArray(requests)) {
          for (const r of requests) {
            if (!r.id) continue;
            const reqType = r.taskId ? 'task' : 'habit';
            await db.runAsync(
              `INSERT INTO verification_requests (
                id, task_id, habit_id, date, user_id, verifier_id, verifier_email,
                type, status, notes, proof_url, verifier_notes, created_at, responded_at, sync_status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
              ON CONFLICT(id) DO UPDATE SET
                status = excluded.status,
                verifier_notes = excluded.verifier_notes,
                responded_at = excluded.responded_at,
                proof_url = COALESCE(excluded.proof_url, verification_requests.proof_url),
                sync_status = 'synced'
              WHERE verification_requests.sync_status != 'pending'`,
              [
                r.id,
                r.taskId || null,
                r.habitId || null,
                r.date || (r.requestedAt ? String(r.requestedAt).slice(0, 10) : null),
                r.userId || 'local_user',
                r.verifierId || '',
                r.verifierEmail || r.verifier?.email || null,
                reqType,
                r.status || 'pending',
                r.notes || null,
                r.proofUrl || null,
                r.verifierNotes || null,
                r.requestedAt || r.createdAt || new Date().toISOString(),
                r.respondedAt || null,
              ]
            );
            if (r.taskId && (r.status === 'verified' || r.status === 'rejected')) {
              await db.runAsync(
                'UPDATE tasks SET verification_status = ?, verified_at = ? WHERE task_id = ?',
                r.status,
                r.respondedAt || new Date().toISOString(),
                r.taskId
              );
            }
            if (r.habitId && r.status === 'verified') {
              const targetDate = r.date || (r.requestedAt ? String(r.requestedAt).slice(0, 10) : null);
              if (targetDate) {
                await db.runAsync(
                  'UPDATE habit_checkins SET verified_at = ? WHERE habit_id = ? AND date = ?',
                  r.respondedAt || new Date().toISOString(),
                  r.habitId,
                  targetDate
                );
              }
            }
          }
        }
      }
    } catch (err) {
      console.warn('[SyncEngine] Pull verifiers/requests failed:', err);
    }

    try {
      const { realmSyncService } = await import('../shinobi-realm/realm-sync-service');
      await realmSyncService.flushPendingActions();
    } catch {
      // Non-fatal
    }
  }

  /**
   * Bidirectional sync of Digital Wellbeing daily stats & app timers with neuro_ninja_web.
   */
  public async syncWellbeingData(appTimers?: Record<string, unknown>): Promise<boolean> {
    try {
      const [token, apiUrl] = await Promise.all([this.getAuthToken(), this.getApiUrl()]);
      if (!token || !apiUrl) return false;

      const unsynced = await getUnsyncedWellbeingDays();
      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      if (unsynced.length > 0 || appTimers) {
        const pushRes = await fetch(`${apiUrl}/api/wellbeing/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            days: unsynced,
            ...(appTimers ? { appTimers } : {}),
          }),
        });
        if (pushRes.ok) {
          await markWellbeingDaysSynced(unsynced.map((d) => d.dateKey));
        }
      }

      const pullRes = await fetch(`${apiUrl}/api/wellbeing/sync`, { headers });
      if (pullRes.ok) {
        const json = await pullRes.json();
        const remoteDays = (json?.data?.days ?? []) as WellbeingDayRecord[];
        if (remoteDays.length > 0) {
          await upsertWellbeingDays(remoteDays);
        }
      }
      return true;
    } catch (err) {
      console.warn('[SyncEngine] syncWellbeingData failed:', err);
      return false;
    }
  }
}

export const syncEngine = new SyncEngine();

export async function enqueueSyncItem(
  entityType: string,
  entityId: string,
  action: string,
  payload: unknown
): Promise<void> {
  try {
    const db = await getDatabase();
    const outboxId = 'out_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [outboxId, entityType, entityId, action, JSON.stringify(payload), now]
    );
  } catch (err) {
    console.warn('[SyncEngine] Failed to enqueue sync item:', err);
  }
}
