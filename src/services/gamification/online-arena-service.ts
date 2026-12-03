import { syncEngine } from '../sync/sync-engine';
import { unifiedGamificationEngine } from './unified-gamification-engine';
import { walletService } from '../wallet/wallet-service';
import type { DomainMastery, NinjaBadge } from './gamification-types';

export interface OnlineLeaderboardEntry {
  rank: number;
  userId: string;
  ninjaTag: string;
  customName: string;
  customAvatar: string;
  playerLevel: number;
  ninjaBelt: string;
  trophies: number;
  league: string;
  dailyBossesSlain: number;
  weeklyBossesSlain: number;
  tenshuLevel: number;
  isOnline: boolean;
  isSelf?: boolean;
}

export interface OnlinePlayerProfile {
  userId: string;
  ninjaTag: string;
  customName: string;
  customAvatar: string;
  playerLevel: number;
  ninjaBelt: string;
  equippedWeapon: { name: string; multiplier: number };
  trophies: number;
  league: string;
  dailyBossesSlain: number;
  weeklyBossesSlain: number;
  focusMinutesToday: number;
  domains: DomainMastery[];
  badges: NinjaBadge[];
  citadel: { tenshuLevel: number; gateDurability: number; defenseLevel: number };
  clan?: { clanId: string; name: string; tag: string; isLeader: boolean } | null;
  battlesWon?: number;
  battlesPlayed?: number;
  isFriend?: boolean;
  isSelf?: boolean;
  isOnline: boolean;
  isShielded: boolean;
  updatedAt?: string;
}

export interface ClanMemberSummary {
  userId: string;
  customName: string;
  ninjaTag: string;
  ninjaBelt: string;
  playerLevel: number;
  trophies: number;
  league: string;
  isLeader: boolean;
  isOnline: boolean;
  isSelf: boolean;
}

export interface OnlineClan {
  clanId: string;
  name: string;
  tag: string;
  description: string;
  memberCount: number;
  totalTrophies: number;
  weeklyRaidDamage: number;
}

export interface OnlineBattleLog {
  id: string;
  attackerId: string;
  attackerName: string;
  defenderId: string;
  defenderName: string;
  stars: number;
  destructionPct: number;
  trophiesDelta: number;
  coinsLooted: number;
  stoneLooted: number;
  won: boolean;
  isDefense: boolean;
  createdAt: string;
}

class OnlineArenaService {
  private async getAuthHeaders(): Promise<{ apiUrl: string; headers: Record<string, string> } | null> {
    const [token, apiUrl] = await Promise.all([syncEngine.getAuthToken(), syncEngine.getApiUrl()]);
    if (!token || !apiUrl) return null;
    return {
      apiUrl,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    };
  }

  public async syncMyRpgProfile(): Promise<void> {
    try {
      const auth = await this.getAuthHeaders();
      if (!auth) return;

      const [rpg, domains, badges] = await Promise.all([
        unifiedGamificationEngine.getPlayerRpgState(),
        unifiedGamificationEngine.getDomainMasteries(),
        unifiedGamificationEngine.getNinjaBadges(),
      ]);

      await fetch(`${auth.apiUrl}/api/rpg/sync`, {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({
          customName: rpg.customName,
          customAvatar: rpg.customAvatar,
          playerLevel: rpg.playerLevel,
          ninjaBelt: rpg.ninjaBelt,
          equippedWeapon: {
            name: rpg.equippedWeapon.name,
            multiplier: rpg.equippedWeapon.multiplier,
          },
          dailyBossesSlain: rpg.dailyDefeatedCount,
          weeklyBossesSlain: rpg.weeklyDefeatedCount,
          domains,
          badges,
          citadel: {
            tenshuLevel: rpg.tenshuLevel,
            gateDurability: rpg.sentryGateDurability,
            defenseLevel: Math.max(1, Math.round((rpg.citadelBuffs?.defenseReductionPct ?? 0) / 8) + 1),
          },
        }),
      });
    } catch {
      // ignore offline sync errors
    }
  }

  public async fetchLeaderboard(
    scope: 'global' | 'clan' | 'friends' = 'global',
    clanId?: string
  ): Promise<{
    entries: OnlineLeaderboardEntry[];
    myRank: number | null;
    myTrophies: number;
    myLeague: string;
    isOnlineMode: boolean;
  }> {
    try {
      const auth = await this.getAuthHeaders();
      if (auth) {
        const qs = new URLSearchParams({ scope });
        if (clanId) qs.set('clanId', clanId);
        const res = await fetch(`${auth.apiUrl}/api/rpg/leaderboard?${qs.toString()}`, {
          headers: auth.headers,
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.data) {
            return { ...json.data, isOnlineMode: true };
          }
        }
      }
    } catch {
      // fallback below
    }

    // Offline / unauthenticated: return only the real local player without fabricated friend/leaderboard stats
    const rpg = await unifiedGamificationEngine.getPlayerRpgState();
    const selfEntry: OnlineLeaderboardEntry = {
      rank: 1,
      userId: 'current_player',
      ninjaTag: '#NINJA-YOU',
      customName: rpg.customName,
      customAvatar: rpg.customAvatar,
      playerLevel: rpg.playerLevel,
      ninjaBelt: rpg.ninjaBelt,
      trophies: 0,
      league: 'Unranked',
      dailyBossesSlain: rpg.dailyDefeatedCount,
      weeklyBossesSlain: rpg.weeklyDefeatedCount,
      tenshuLevel: rpg.tenshuLevel,
      isOnline: false,
      isSelf: true,
    };

    return {
      entries: [selfEntry],
      myRank: 1,
      myTrophies: 0,
      myLeague: 'Unranked',
      isOnlineMode: false,
    };
  }

  public async fetchPlayerProfile(userId: string): Promise<OnlinePlayerProfile | null> {
    try {
      const auth = await this.getAuthHeaders();
      if (auth && userId !== 'current_player') {
        const res = await fetch(`${auth.apiUrl}/api/rpg/profile/${encodeURIComponent(userId)}`, {
          headers: auth.headers,
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.data) return json.data as OnlinePlayerProfile;
        }
      }
    } catch {
      // network unavailable
    }

    return null;
  }

  public async executeOnlineBaseRaid(defenderId: string): Promise<{
    ok: boolean;
    error?: string;
    result?: {
      won: boolean;
      stars: number;
      destructionPct: number;
      trophiesDelta: number;
      coinsLooted: number;
      stoneLooted: number;
    };
  }> {
    const stam = await unifiedGamificationEngine.consumeStaminaForStrike(20);
    if (!stam.ok) {
      return { ok: false, error: stam.message || 'Need 20 Stamina ⚡ to raid a Citadel!' };
    }

    try {
      const auth = await this.getAuthHeaders();
      if (!auth) {
        return { ok: false, error: 'Sign in via Cloud Sync to raid another player Citadel.' };
      }
      const res = await fetch(`${auth.apiUrl}/api/rpg/raid`, {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({ defenderId }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json?.error || 'Raid blocked by Peace Shield' };
      }
      const data = json.data;
      if (data?.coinsLooted > 0) {
        await walletService.creditCoins(
          data.coinsLooted,
          data.won ? 40 : 10,
          'goal',
          `Citadel Raid (${data.stars}★, ${data.destructionPct}%) ⚔️`,
          defenderId
        );
      }
      return { ok: true, result: data };
    } catch {
      return { ok: false, error: 'Network unavailable. Online connection required for Citadel raids.' };
    }
  }

  public async fetchClans(): Promise<{
    myClanId: string | null;
    myClanMembers: ClanMemberSummary[];
    clans: OnlineClan[];
  }> {
    try {
      const auth = await this.getAuthHeaders();
      if (auth) {
        const res = await fetch(`${auth.apiUrl}/api/rpg/clans`, { headers: auth.headers });
        if (res.ok) {
          const json = await res.json();
          if (json?.data) {
            return {
              myClanId: json.data.myClanId ?? null,
              myClanMembers: json.data.myClanMembers ?? [],
              clans: json.data.clans ?? [],
            };
          }
        }
      }
    } catch {
      // ignore
    }
    return { myClanId: null, myClanMembers: [], clans: [] };
  }

  public async createClan(name: string, description: string): Promise<boolean> {
    try {
      const auth = await this.getAuthHeaders();
      if (!auth) return false;
      const res = await fetch(`${auth.apiUrl}/api/rpg/clans`, {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({ action: 'create', name, description }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public async joinClan(clanId: string): Promise<boolean> {
    try {
      const auth = await this.getAuthHeaders();
      if (!auth) return false;
      const res = await fetch(`${auth.apiUrl}/api/rpg/clans`, {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({ action: 'join', clanId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public async leaveClan(): Promise<boolean> {
    try {
      const auth = await this.getAuthHeaders();
      if (!auth) return false;
      const res = await fetch(`${auth.apiUrl}/api/rpg/clans`, {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({ action: 'leave' }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public async fetchBattleLogs(): Promise<OnlineBattleLog[]> {
    try {
      const auth = await this.getAuthHeaders();
      if (!auth) return [];
      const res = await fetch(`${auth.apiUrl}/api/rpg/raid`, { headers: auth.headers });
      if (res.ok) {
        const json = await res.json();
        return (json?.data ?? []) as OnlineBattleLog[];
      }
    } catch {
      // ignore
    }
    return [];
  }

  public async addFriendOnline(identifier: string): Promise<{ ok: boolean; message: string }> {
    try {
      const auth = await this.getAuthHeaders();
      if (!auth) {
        return { ok: false, message: 'Sign in to Cloud Sync in Settings to add online friends.' };
      }
      const res = await fetch(`${auth.apiUrl}/api/friends`, {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({
          email: identifier.includes('@') ? identifier.trim() : undefined,
          friendCode: !identifier.includes('@') ? identifier.trim() : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        return { ok: true, message: `Friend request sent to ${identifier.trim()}!` };
      }
      return { ok: false, message: json?.error || 'Could not find player with that tag/email.' };
    } catch {
      return { ok: false, message: 'Network error sending friend request.' };
    }
  }

  public async createBrainDuelRoom(gameSlug: string = 'memory_matrix'): Promise<string | null> {
    try {
      const auth = await this.getAuthHeaders();
      if (!auth) return null;
      const res = await fetch(`${auth.apiUrl}/api/brain-games/rooms`, {
        method: 'POST',
        headers: auth.headers,
        body: JSON.stringify({ gameSlug, mode: 'duel' }),
      });
      if (res.ok) {
        const json = await res.json();
        return json?.data?.code || json?.room?.code || json?.code || null;
      }
    } catch {
      // ignore
    }
    return null;
  }
}

export const onlineArenaService = new OnlineArenaService();
