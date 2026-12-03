import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDatabase } from '../database/database';
import { unifiedGamificationEngine } from '../gamification/unified-gamification-engine';
import { walletService } from '../wallet/wallet-service';
import { realmApiClient } from './realm-api-client';
import { computeAttributeLevel, REALM_ATTRIBUTE_META } from './realm-config';

const LOCAL_LAND_STORAGE_KEY = '@neuroninja_realm_land_v1';

export interface LandBuildingPlacement {
  buildingInstanceId: string;
  definitionId: string;
  name: string;
  width: number;
  height: number;
  level: number;
  gridX: number;
  gridY: number;
  rotation: 0 | 90 | 180 | 270;
  state: string;
}

export interface LandResponse {
  land: {
    landId: string;
    ownerId: string;
    biome: string;
    gridCols: number;
    gridRows: number;
    layoutVersion: number;
    isOwner: boolean;
  };
  buildings: LandBuildingPlacement[];
}

export interface TrainingResponse {
  playerLevel: number;
  coins: number;
  fightingStyle: string;
  attributes: {
    key: string;
    xp: number;
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
  }[];
  unlockedSkillIds: string[];
  equippedSkillIds: string[];
  skillsCatalog: {
    skillId: string;
    name: string;
    style: string;
    tier: number;
    description: string;
    requiredLevel: number;
    coinCost: number;
    staminaCost: number;
    cooldownTurns: number;
  }[];
}

export interface InventoryResponse {
  version: number;
  materials: number;
  items: {
    instanceId: string;
    itemId: string;
    level: number;
    isEquipped: boolean;
    locked: boolean;
    definition?: {
      name: string;
      slot: string;
      rarity: string;
      attackBonus: number;
      defenseBonus: number;
      critPct: number;
      salvageMaterials: number;
    } | null;
  }[];
  chests: {
    chestId: string;
    tier: string;
    status: string;
    loot?: Record<string, unknown>;
  }[];
}

export interface BattleMatchData {
  matchId: string;
  mode: string;
  status: string;
  turn: number;
  winnerId: string | null;
  attacker: { userId: string; name: string; level: number; hp: number; maxHp: number; attack: number; defense: number };
  defender: { userId: string; name: string; level: number; hp: number; maxHp: number; attack: number; defense: number };
  events?: Record<string, unknown>[];
  reward?: { coins: number; xp: number } | null;
}

export interface RaidData {
  raidId: string;
  bossId: string;
  bossName: string;
  status: string;
  scope: string;
  hp: number;
  maxHp: number;
  phase: number;
  phaseNames?: string[];
  endsAt: string;
}

class RealmEngine {
  async getTrainingState(): Promise<TrainingResponse> {
    const res = await realmApiClient.request<TrainingResponse>('GET', '/api/realm/training');
    if (res.ok && res.data) return res.data;

    // Offline local fallback derived from existing domain_mastery + player_rpg_state
    const [player, domains, wallet] = await Promise.all([
      unifiedGamificationEngine.getPlayerRpgState(),
      unifiedGamificationEngine.getDomainMasteries(),
      walletService.getBalance(),
    ]);
    const domainMap = new Map(domains.map((d) => [d.domain, d.xp]));
    const attributes = REALM_ATTRIBUTE_META.map((meta) => {
      const xp =
        meta.key === 'focus'
          ? domainMap.get('focus') ?? 0
          : meta.key === 'vitality'
          ? domainMap.get('health') ?? 0
          : meta.key === 'intelligence'
          ? domainMap.get('mind') ?? 0
          : meta.key === 'financialMastery'
          ? domainMap.get('finance') ?? 0
          : Math.round(((domainMap.get('focus') ?? 0) + (domainMap.get('health') ?? 0)) * 0.4);
      const lvl = computeAttributeLevel(xp);
      return { key: meta.key, xp, ...lvl };
    });

    return {
      playerLevel: player.playerLevel,
      coins: wallet.coins,
      fightingStyle: 'shadow',
      attributes,
      unlockedSkillIds: [],
      equippedSkillIds: [],
      skillsCatalog: [],
    };
  }

  async unlockSkill(skillId: string, equip: boolean = true) {
    return realmApiClient.request<{ unlockedSkillIds: string[]; coinsRemaining: number }>(
      'POST',
      '/api/realm/skills/unlock',
      { skillId, equip, idempotencyKey: `skill_${skillId}_${Date.now()}` }
    );
  }

  async setFightingStyle(fightingStyle: string) {
    return realmApiClient.request('POST', '/api/realm/training/style', { fightingStyle });
  }

  async toggleEquipSkill(skillId: string) {
    return realmApiClient.request('POST', '/api/realm/training/style', {
      toggleEquipSkillId: skillId,
    });
  }

  async placeBuilding(landId: string, definitionId: string) {
    return realmApiClient.request('POST', '/api/realm/buildings/place', {
      landId,
      definitionId,
      idempotencyKey: `place_${definitionId}_${Date.now()}`,
    });
  }

  async upgradeClanBuilding(clanId: string, buildingId: string) {
    return realmApiClient.request<{ buildingId: string; newLevel: number }>(
      'POST',
      `/api/realm/clans/${encodeURIComponent(clanId)}/buildings/upgrade`,
      { buildingId }
    );
  }

  async getLand(landId: string = 'land_me'): Promise<LandResponse> {
    const res = await realmApiClient.request<LandResponse>(
      'GET',
      `/api/realm/land/${encodeURIComponent(landId)}`
    );
    if (res.ok && res.data) {
      const db = await getDatabase();
      const now = new Date().toISOString();
      await db.runAsync(
        `INSERT INTO realm_land_cache (land_id, owner_id, biome, layout_version, grid_cols, grid_rows, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(land_id) DO UPDATE SET
           layout_version = excluded.layout_version,
           updated_at = excluded.updated_at`,
        [
          res.data.land.landId,
          res.data.land.ownerId,
          res.data.land.biome,
          res.data.land.layoutVersion,
          res.data.land.gridCols,
          res.data.land.gridRows,
          now,
        ]
      );
      return res.data;
    }

    // Offline fallback: check persisted local village layout first, then seed from castle_buildings
    try {
      const savedRaw = await AsyncStorage.getItem(LOCAL_LAND_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as LandResponse;
        if (Array.isArray(parsed?.buildings) && parsed.buildings.length > 0) {
          return parsed;
        }
      }
    } catch {}

    const buildings = await unifiedGamificationEngine.getCastleBuildings();
    const defaultCoords: Record<string, [number, number]> = {
      tenshu: [5, 5],
      forge: [2, 5],
      springs: [8, 5],
      gates: [5, 9],
      vault: [8, 8],
    };
    const localLand: LandResponse = {
      land: {
        landId,
        ownerId: 'local_user',
        biome: 'bamboo_valley',
        gridCols: 12,
        gridRows: 12,
        layoutVersion: 1,
        isOwner: true,
      },
      buildings: buildings.map((b) => ({
        buildingInstanceId: `bld_local_${b.buildingId}`,
        definitionId: b.buildingId,
        name: b.name,
        width: b.buildingId === 'tenshu' ? 2 : 1,
        height: b.buildingId === 'tenshu' ? 2 : 1,
        level: b.level,
        gridX: defaultCoords[b.buildingId]?.[0] ?? 1,
        gridY: defaultCoords[b.buildingId]?.[1] ?? 1,
        rotation: 0,
        state: 'ready',
      })),
    };
    await AsyncStorage.setItem(LOCAL_LAND_STORAGE_KEY, JSON.stringify(localLand)).catch(() => {});
    return localLand;
  }

  async saveOfflineLand(land: LandResponse) {
    await AsyncStorage.setItem(LOCAL_LAND_STORAGE_KEY, JSON.stringify(land)).catch(() => {});
  }

  async saveLandLayout(
    landId: string,
    expectedVersion: number,
    buildings: { buildingInstanceId: string; definitionId: string; gridX: number; gridY: number; rotation: 0 | 90 | 180 | 270 }[]
  ) {
    const res = await realmApiClient.request<{ layoutVersion: number }>(
      'PUT',
      `/api/realm/land/${encodeURIComponent(landId)}/layout`,
      { expectedVersion, buildings }
    );
    if (res.ok) return res;

    // Persist locally when offline
    const current = await this.getLand(landId);
    const updatedBuildings = current.buildings.map((b) => {
      const next = buildings.find((x) => x.buildingInstanceId === b.buildingInstanceId);
      return next ? { ...b, gridX: next.gridX, gridY: next.gridY, rotation: next.rotation } : b;
    });
    await this.saveOfflineLand({
      ...current,
      land: { ...current.land, layoutVersion: current.land.layoutVersion + 1 },
      buildings: updatedBuildings,
    });
    return { ok: true, data: { layoutVersion: current.land.layoutVersion + 1 } };
  }

  async upgradeBuilding(buildingInstanceId: string) {
    return realmApiClient.request<{ newLevel: number; coinsRemaining: number; stoneRemaining: number }>(
      'POST',
      '/api/realm/buildings/upgrade',
      { buildingInstanceId, idempotencyKey: `bld_upg_${buildingInstanceId}_${Date.now()}` }
    );
  }

  async getInventory() {
    return realmApiClient.request<InventoryResponse>('GET', '/api/realm/inventory');
  }

  async equipItem(instanceId: string) {
    return realmApiClient.request('POST', '/api/realm/inventory/equip', { instanceId });
  }

  async openChest(chestId: string) {
    return realmApiClient.request<{ loot: Record<string, number | string> }>(
      'POST',
      '/api/realm/chests/open',
      { chestId, idempotencyKey: `chest_${chestId}` }
    );
  }

  async craftItem(itemId: string) {
    return realmApiClient.request('POST', '/api/realm/craft', {
      action: 'craft',
      itemId,
      idempotencyKey: `craft_${itemId}_${Date.now()}`,
    });
  }

  async salvageItem(instanceId: string) {
    return realmApiClient.request('POST', '/api/realm/craft', {
      action: 'salvage',
      instanceId,
      idempotencyKey: `salvage_${instanceId}`,
    });
  }

  async startMatch(mode: 'pve' | 'ranked_pvp' | 'friend_duel', bossId?: string, defenderId?: string) {
    return realmApiClient.request<BattleMatchData>('POST', '/api/realm/battles/matchmaking', {
      mode,
      bossId,
      defenderId,
    });
  }

  async submitBattleAction(
    matchId: string,
    type: 'basic_attack' | 'skill' | 'defend',
    skillId?: string
  ) {
    return realmApiClient.request<BattleMatchData>(
      'POST',
      `/api/realm/battles/${encodeURIComponent(matchId)}/action`,
      { type, skillId, idempotencyKey: `act_${matchId}_${Date.now()}` }
    );
  }

  async getMatchReplay(matchId: string) {
    return realmApiClient.request<Record<string, unknown>[]>(
      'GET',
      `/api/realm/battles/${encodeURIComponent(matchId)}/replay`
    );
  }

  async getRaids() {
    return realmApiClient.request<RaidData[]>('GET', '/api/realm/raids');
  }

  async getRaidDetail(raidId: string) {
    return realmApiClient.request<{
      raid: RaidData;
      leaderboard: { userId: string; userName: string; totalDamage: number; attacks: number }[];
    }>('GET', `/api/realm/raids/${encodeURIComponent(raidId)}`);
  }

  async attackRaid(raidId: string) {
    return realmApiClient.request<{
      raidHp: number;
      raidMaxHp: number;
      phase: number;
      status: string;
      contribution: { damage: number; coinsEarned: number };
    }>('POST', `/api/realm/raids/${encodeURIComponent(raidId)}/attack`, {
      idempotencyKey: `raid_atk_${raidId}_${Date.now()}`,
    });
  }

  async getClanCapital(clanId: string) {
    return realmApiClient.request<{
      clan: { clanId: string; name: string; tag: string; memberCount: number };
      capital: {
        treasuryStone: number;
        buildings: { buildingId: string; name: string; level: number; stoneRequired: number; stoneContributed: number }[];
        missions: { missionId: string; title: string; target: number; progress: number }[];
      };
    }>('GET', `/api/realm/clans/${encodeURIComponent(clanId)}/capital`);
  }

  async contributeClanStone(clanId: string, buildingId: string, stoneAmount: number = 25) {
    return realmApiClient.request(
      'POST',
      `/api/realm/clans/${encodeURIComponent(clanId)}/contributions`,
      { buildingId, stoneAmount, idempotencyKey: `cc_${clanId}_${Date.now()}` }
    );
  }
}

export const realmEngine = new RealmEngine();
