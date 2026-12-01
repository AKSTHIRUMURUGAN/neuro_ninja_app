import { getDatabase } from '../database/database';
import { syncEngine } from '../sync/sync-engine';
import { realmEventEngine } from './realm-event-engine';
import { DEFAULT_REALM_FLAGS, type RealmFeatureFlags } from './realm-types';

export interface RealmBootstrapResponse {
  rewardConfigVersion: string;
  rulesetVersion: string;
  featureFlags: RealmFeatureFlags;
  profile: {
    userId: string;
    profileVersion: number;
    ninjaTag: string;
    customName: string;
    customAvatar: string;
    playerLevel: number;
    ninjaBelt: string;
    xp: number;
    coins: number;
    castleStone: number;
    soulShards: number;
    stamina: number;
    maxStamina: number;
    attributes: Record<string, number>;
    unlockedSkillIds: string[];
    equippedSkillIds: string[];
    landId: string;
    clanId: string | null;
  };
  activeRaidsCount: number;
  serverTime: string;
}

class RealmSyncService {
  private async getAuthContext(): Promise<{
    apiUrl: string;
    headers: Record<string, string>;
  } | null> {
    const [token, apiUrl] = await Promise.all([
      syncEngine.getAuthToken(),
      syncEngine.getApiUrl(),
    ]);
    if (!token || !apiUrl) return null;
    return {
      apiUrl,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    };
  }

  async fetchBootstrap(): Promise<RealmBootstrapResponse | null> {
    const auth = await this.getAuthContext();
    if (!auth) return null;

    const res = await fetch(`${auth.apiUrl}/api/realm/bootstrap`, {
      method: 'GET',
      headers: auth.headers,
    });
    if (!res.ok) return null;

    const json = (await res.json()) as { success?: boolean; data?: RealmBootstrapResponse };
    if (!json.success || !json.data) return null;

    const db = await getDatabase();
    const p = json.data.profile;
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO realm_player_cache (
         user_id, profile_version, fighting_style, attributes_json,
         unlocked_skills_json, equipped_skills_json, feature_flags_json,
         server_synced_at, updated_at
       ) VALUES (?, ?, 'shadow', ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         profile_version = excluded.profile_version,
         attributes_json = excluded.attributes_json,
         unlocked_skills_json = excluded.unlocked_skills_json,
         equipped_skills_json = excluded.equipped_skills_json,
         feature_flags_json = excluded.feature_flags_json,
         server_synced_at = excluded.server_synced_at,
         updated_at = excluded.updated_at`,
      [
        p.userId,
        p.profileVersion,
        JSON.stringify(p.attributes ?? {}),
        JSON.stringify(p.unlockedSkillIds ?? []),
        JSON.stringify(p.equippedSkillIds ?? []),
        JSON.stringify(json.data.featureFlags ?? DEFAULT_REALM_FLAGS),
        now,
        now,
      ]
    );

    return json.data;
  }

  async flushPendingActions(): Promise<{ synced: number; rejected: number }> {
    const auth = await this.getAuthContext();
    if (!auth) return { synced: 0, rejected: 0 };

    const pending = await realmEventEngine.getPendingEvents(50);
    if (pending.length === 0) return { synced: 0, rejected: 0 };

    const results: { eventId: string; status: 'synced' | 'rejected'; receipt?: unknown }[] = [];
    let synced = 0;
    let rejected = 0;

    for (const evt of pending) {
      try {
        const res = await fetch(`${auth.apiUrl}/api/realm/actions`, {
          method: 'POST',
          headers: auth.headers,
          body: JSON.stringify(evt),
        });

        if (res.ok) {
          const json = (await res.json()) as { data?: unknown };
          results.push({ eventId: evt.eventId, status: 'synced', receipt: json.data });
          synced += 1;
        } else if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          results.push({ eventId: evt.eventId, status: 'rejected' });
          rejected += 1;
        }
      } catch {
        // Network error — leave pending for retry
        break;
      }
    }

    await realmEventEngine.markEventsSynced(results);

    try {
      const { socialService } = await import('../social/social-service');
      await socialService.flushSocialEvents();
    } catch {
      // Non-fatal social sync
    }

    return { synced, rejected };
  }
}

export const realmSyncService = new RealmSyncService();
