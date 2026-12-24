import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';
import { VILLAGE_BUILDING_MAP, type VillageBuildingMeta } from './village-catalog';

export const MIN_COLLECT_MS = 15 * 60 * 1000; // 15 minutes minimum

export interface VillagePendingHarvest {
  readyIds: Set<string>;
  totalCoins: number;
  totalStone: number;
  totalShards: number;
  byBuilding: Record<string, { coins: number; stone: number; shards: number }>;
}

export interface VillageStatsSummary {
  keepLevel: number;
  defenseRating: number;
  serenityPoints: number;
  serenityBonusPct: number;
  coinsPerHr: number;
  stonePerHr: number;
  shardsPerDay: number;
  decorCount: number;
  totalBuildings: number;
  barracksLevel: number;
  forgeLevel: number;
  academyLevel: number;
  libraryLevel: number;
  springsLevel: number;
  hasQuarry: boolean;
  maxSquadCap: number;
}

export interface VillageMilestone {
  id: string;
  title: string;
  description: string;
  coinReward: number;
  stoneReward: number;
  isComplete: (stats: VillageStatsSummary, totalHarvestCount: number) => boolean;
}

export const VILLAGE_MILESTONES: VillageMilestone[] = [
  {
    id: 'first_harvest',
    title: 'First Harvest',
    description: 'Collect resources from any village building.',
    coinReward: 50,
    stoneReward: 20,
    isComplete: (_, harvests) => harvests >= 1,
  },
  {
    id: 'cozy_sanctuary',
    title: 'Cozy Sanctuary',
    description: 'Place 3 decor items (Bonsai, Sakura, Bamboo, or Lantern).',
    coinReward: 80,
    stoneReward: 30,
    isComplete: (s) => s.decorCount >= 3,
  },
  {
    id: 'stone_mason',
    title: 'Stone Mason',
    description: 'Build a Stone Quarry to harvest Castle Stone hourly.',
    coinReward: 90,
    stoneReward: 40,
    isComplete: (s) => s.hasQuarry,
  },
  {
    id: 'fortified_valley',
    title: 'Fortified Valley',
    description: 'Reach 150 Defense Rating or upgrade Keep to Lv.3.',
    coinReward: 150,
    stoneReward: 60,
    isComplete: (s) => s.defenseRating >= 150 || s.keepLevel >= 3,
  },
  {
    id: 'master_architect',
    title: 'Master Architect',
    description: 'Grow your village to 10 or more buildings.',
    coinReward: 220,
    stoneReward: 80,
    isComplete: (s) => s.totalBuildings >= 10,
  },
];

export function isProducingMeta(meta: VillageBuildingMeta | undefined): boolean {
  return Boolean(
    meta && (meta.producesCoinsPerHr || meta.producesStonePerHr || meta.producesShardsPer4Hr)
  );
}

export function getBuildingMaxLevelForKeep(
  meta: VillageBuildingMeta,
  keepLevel: number
): number {
  if (meta.definitionId === 'tenshu') return meta.maxLevel;
  return Math.min(meta.maxLevel, Math.max(1, keepLevel + 1));
}

export function computeVillageStats(buildings: LandBuildingPlacement[]): VillageStatsSummary {
  let keepLevel = 1;
  let totalHp = 0;
  let totalDps = 0;
  let serenityPoints = 0;
  let coinsPerHr = 0;
  let stonePerHr = 0;
  let shardsPerDay = 0;
  let decorCount = 0;
  let barracksLevel = 0;
  let forgeLevel = 0;
  let academyLevel = 0;
  let libraryLevel = 0;
  let springsLevel = 0;
  let hasQuarry = false;

  for (const b of buildings) {
    const meta = VILLAGE_BUILDING_MAP[b.definitionId];
    if (!meta) continue;
    const lv = Math.max(1, b.level);
    totalHp += meta.baseHp + (lv - 1) * 120;
    if (meta.defenseDps) totalDps += meta.defenseDps * lv;
    if (meta.serenityPoints) serenityPoints += meta.serenityPoints;
    if (meta.category === 'decor') decorCount += 1;
    if (meta.producesCoinsPerHr) coinsPerHr += meta.producesCoinsPerHr * lv;
    if (meta.producesStonePerHr) stonePerHr += meta.producesStonePerHr * lv;
    if (meta.producesShardsPer4Hr) shardsPerDay += meta.producesShardsPer4Hr * lv * 6;

    if (b.definitionId === 'tenshu') keepLevel = Math.max(keepLevel, lv);
    if (b.definitionId === 'barracks') barracksLevel = Math.max(barracksLevel, lv);
    if (b.definitionId === 'forge') forgeLevel = Math.max(forgeLevel, lv);
    if (b.definitionId === 'academy') academyLevel = Math.max(academyLevel, lv);
    if (b.definitionId === 'library') libraryLevel = Math.max(libraryLevel, lv);
    if (b.definitionId === 'springs') springsLevel = Math.max(springsLevel, lv);
    if (b.definitionId === 'stone_quarry') hasQuarry = true;
  }

  // Every 25 Serenity adds +5% harvest bonus, capped at +50%
  const serenityBonusPct = Math.min(50, Math.floor(serenityPoints / 25) * 5);
  const defenseRating = Math.round(totalHp / 100 + totalDps);
  const maxSquadCap = Math.min(24, 12 + barracksLevel * 2);

  return {
    keepLevel,
    defenseRating,
    serenityPoints,
    serenityBonusPct,
    coinsPerHr,
    stonePerHr,
    shardsPerDay,
    decorCount,
    totalBuildings: buildings.length,
    barracksLevel,
    forgeLevel,
    academyLevel,
    libraryLevel,
    springsLevel,
    hasQuarry,
    maxSquadCap,
  };
}

export function computePendingHarvests(
  buildings: LandBuildingPlacement[],
  lastCollectedMap: Record<string, number>,
  nowMs: number,
  serenityBonusPct: number
): VillagePendingHarvest {
  const readyIds = new Set<string>();
  const byBuilding: Record<string, { coins: number; stone: number; shards: number }> = {};
  const bonusMult = 1 + serenityBonusPct / 100;

  let totalCoins = 0;
  let totalStone = 0;
  let totalShards = 0;

  for (const b of buildings) {
    const meta = VILLAGE_BUILDING_MAP[b.definitionId];
    if (!isProducingMeta(meta) || !meta) continue;
    const last = lastCollectedMap[b.buildingInstanceId] ?? 0;
    const elapsedMs = last === 0 ? 60 * 60 * 1000 : nowMs - last;
    if (elapsedMs < MIN_COLLECT_MS) continue;

    const elapsedHours = Math.min(12, Math.max(0.25, elapsedMs / 3600000));
    const lv = Math.max(1, b.level);

    const coins = meta.producesCoinsPerHr
      ? Math.max(3, Math.round(elapsedHours * meta.producesCoinsPerHr * lv * bonusMult))
      : 0;
    const stone = meta.producesStonePerHr
      ? Math.max(1, Math.round(elapsedHours * meta.producesStonePerHr * lv * bonusMult))
      : 0;
    const shards = meta.producesShardsPer4Hr
      ? Math.min(3 * lv, Math.floor((elapsedHours / 4) * meta.producesShardsPer4Hr * lv))
      : 0;

    if (coins > 0 || stone > 0 || shards > 0) {
      readyIds.add(b.buildingInstanceId);
      byBuilding[b.buildingInstanceId] = { coins, stone, shards };
      totalCoins += coins;
      totalStone += stone;
      totalShards += shards;
    }
  }

  return { readyIds, totalCoins, totalStone, totalShards, byBuilding };
}
