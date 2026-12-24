import type { ImageSourcePropType } from 'react-native';
import { CASTLE_ASSETS } from '../../assets/game-asset-registry';

export type ShopCategory = 'resources' | 'army' | 'defense' | 'decor';

export interface VillageBuildingMeta {
  definitionId: string;
  name: string;
  category: ShopCategory;
  width: number;
  height: number;
  maxLevel: number;
  maxCount: number;
  baseStoneCost: number;
  baseCoinCost: number;
  description: string;
  statLabel: string;
  producesCoinsPerHr?: number;
  producesStonePerHr?: number;
  producesShardsPer4Hr?: number;
  serenityPoints?: number;
  requiredKeepLevel?: number;
  defenseDps?: number;
  baseHp: number;
}

export const VILLAGE_SHOP_CATALOG: VillageBuildingMeta[] = [
  {
    definitionId: 'tenshu',
    name: 'Tenshu Keep',
    category: 'army',
    width: 2,
    height: 2,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 80,
    baseCoinCost: 150,
    description: 'Heart of your Shinobi village; unlocks higher building caps.',
    statLabel: 'Keep Tier',
    baseHp: 1200,
  },
  {
    definitionId: 'vault',
    name: 'Treasure Pavilion',
    category: 'resources',
    width: 1,
    height: 1,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 50,
    baseCoinCost: 110,
    description: 'Generates passive Focus Coins and stores Mystery Chests.',
    statLabel: 'Coin Vault',
    producesCoinsPerHr: 15,
    baseHp: 500,
  },
  {
    definitionId: 'springs',
    name: 'Zen Hot Springs',
    category: 'resources',
    width: 2,
    height: 1,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 45,
    baseCoinCost: 100,
    description: 'Restores Focus Shield HP and harvests calming Coins.',
    statLabel: 'Vitality & Coins',
    producesCoinsPerHr: 10,
    baseHp: 550,
  },
  {
    definitionId: 'garden',
    name: 'Vitality Garden',
    category: 'resources',
    width: 2,
    height: 1,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 55,
    baseCoinCost: 120,
    description: 'Cultivates botanical herbs for crafting & steady Coin yield.',
    statLabel: 'Herb Yield',
    producesCoinsPerHr: 12,
    baseHp: 480,
  },
  {
    definitionId: 'shrine',
    name: 'Spirit Shrine',
    category: 'resources',
    width: 1,
    height: 1,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 90,
    baseCoinCost: 200,
    description: 'Channels Soul Shards into rare crafting catalysts.',
    statLabel: 'Shard Conduit',
    producesCoinsPerHr: 10,
    producesShardsPer4Hr: 1,
    requiredKeepLevel: 2,
    baseHp: 600,
  },
  {
    definitionId: 'forge',
    name: 'Dojo Forge',
    category: 'army',
    width: 2,
    height: 1,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 50,
    baseCoinCost: 120,
    description: 'Refines weapons and grants a capped crit bonus.',
    statLabel: 'Crit Forge',
    baseHp: 650,
  },
  {
    definitionId: 'barracks',
    name: 'Ninja Barracks',
    category: 'army',
    width: 2,
    height: 2,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 65,
    baseCoinCost: 150,
    description: 'Trains village Shinobi squads for raids & defense.',
    statLabel: 'Squad Cap',
    requiredKeepLevel: 2,
    baseHp: 700,
  },
  {
    definitionId: 'academy',
    name: 'Dojo Academy',
    category: 'army',
    width: 2,
    height: 2,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 70,
    baseCoinCost: 160,
    description: 'Unlocks additional active combat skill loadout slots.',
    statLabel: 'Skill Slots',
    requiredKeepLevel: 2,
    baseHp: 720,
  },
  {
    definitionId: 'library',
    name: 'Knowledge Library',
    category: 'army',
    width: 2,
    height: 1,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 60,
    baseCoinCost: 140,
    description: 'Archives Shinobi lore and boosts Intelligence training.',
    statLabel: 'Intellect Boost',
    baseHp: 580,
  },
  {
    definitionId: 'gates',
    name: 'Sentry Gates',
    category: 'defense',
    width: 1,
    height: 1,
    maxLevel: 10,
    maxCount: 1,
    baseStoneCost: 40,
    baseCoinCost: 90,
    description: 'Reinforces village frontlines against distraction breaches.',
    statLabel: 'Gate Armor',
    defenseDps: 12,
    baseHp: 900,
  },
  {
    definitionId: 'watchtower',
    name: 'Sentry Watchtower',
    category: 'defense',
    width: 1,
    height: 1,
    maxLevel: 10,
    maxCount: 2,
    baseStoneCost: 45,
    baseCoinCost: 100,
    description: 'Spots incoming raids early and fires long-range darts.',
    statLabel: 'Tower DPS',
    defenseDps: 24,
    baseHp: 620,
  },
  {
    definitionId: 'archer_tower',
    name: 'Archer Tower',
    category: 'defense',
    width: 1,
    height: 1,
    maxLevel: 10,
    maxCount: 2,
    baseStoneCost: 55,
    baseCoinCost: 130,
    description: 'Fires rapid kunai volleys at invading Shinobi.',
    statLabel: 'Volley DPS',
    defenseDps: 32,
    requiredKeepLevel: 2,
    baseHp: 680,
  },
  {
    definitionId: 'wall',
    name: 'Shinobi Wall',
    category: 'defense',
    width: 1,
    height: 1,
    maxLevel: 5,
    maxCount: 24,
    baseStoneCost: 10,
    baseCoinCost: 25,
    description: 'Fortifies perimeter corridors and slows enemy advances.',
    statLabel: 'Wall HP',
    baseHp: 450,
  },
  {
    definitionId: 'bonsai',
    name: 'Sacred Bonsai',
    category: 'decor',
    width: 1,
    height: 1,
    maxLevel: 1,
    maxCount: 8,
    baseStoneCost: 10,
    baseCoinCost: 40,
    description: 'Ancient pine bringing serenity and +12 Serenity harvest boost.',
    statLabel: '+12 Serenity',
    serenityPoints: 12,
    baseHp: 200,
  },
  {
    definitionId: 'lantern',
    name: 'Stone Lantern',
    category: 'decor',
    width: 1,
    height: 1,
    maxLevel: 1,
    maxCount: 8,
    baseStoneCost: 8,
    baseCoinCost: 30,
    description: 'Illuminates stone paths with warm dojo light (+8 Serenity).',
    statLabel: '+8 Serenity',
    serenityPoints: 8,
    baseHp: 200,
  },
  {
    definitionId: 'gold_mine',
    name: 'Gold Mine',
    category: 'resources',
    width: 2,
    height: 1,
    maxLevel: 10,
    maxCount: 2,
    baseStoneCost: 40,
    baseCoinCost: 85,
    description: 'Extracts Focus Coins continuously from underground veins.',
    statLabel: 'Coin Mine',
    producesCoinsPerHr: 24,
    baseHp: 560,
  },
  {
    definitionId: 'stone_quarry',
    name: 'Stone Quarry',
    category: 'resources',
    width: 2,
    height: 1,
    maxLevel: 10,
    maxCount: 2,
    baseStoneCost: 25,
    baseCoinCost: 95,
    description: 'Excavates Castle Stone blocks for village upgrades.',
    statLabel: 'Stone Quarry',
    producesCoinsPerHr: 8,
    producesStonePerHr: 6,
    baseHp: 580,
  },
  {
    definitionId: 'builder_hut',
    name: 'Shinobi Builder Hut',
    category: 'army',
    width: 1,
    height: 1,
    maxLevel: 5,
    maxCount: 3,
    baseStoneCost: 60,
    baseCoinCost: 150,
    description: 'Adds a master builder to accelerate village construction.',
    statLabel: 'Builder Slot',
    requiredKeepLevel: 2,
    baseHp: 420,
  },
  {
    definitionId: 'sakura_tree',
    name: 'Sakura Tree',
    category: 'decor',
    width: 1,
    height: 1,
    maxLevel: 1,
    maxCount: 8,
    baseStoneCost: 12,
    baseCoinCost: 45,
    description: 'Blossoming cherry tree bringing +15 Serenity harvest boost.',
    statLabel: '+15 Serenity',
    serenityPoints: 15,
    baseHp: 220,
  },
  {
    definitionId: 'bamboo_grove',
    name: 'Bamboo Grove',
    category: 'decor',
    width: 1,
    height: 1,
    maxLevel: 1,
    maxCount: 8,
    baseStoneCost: 10,
    baseCoinCost: 35,
    description: 'Tall emerald bamboo cluster for +10 Serenity borders.',
    statLabel: '+10 Serenity',
    serenityPoints: 10,
    baseHp: 220,
  },
];

export const VILLAGE_BUILDING_MAP: Record<string, VillageBuildingMeta> = Object.fromEntries(
  VILLAGE_SHOP_CATALOG.map((b) => [b.definitionId, b])
);

export function getUpgradeCost(definitionId: string, currentLevel: number) {
  const meta = VILLAGE_BUILDING_MAP[definitionId];
  const baseStone = meta?.baseStoneCost ?? 40;
  const baseCoins = meta?.baseCoinCost ?? 90;
  const mult = Math.pow(1.4, Math.max(0, currentLevel - 1));
  return {
    stone: Math.round(baseStone * mult),
    coins: Math.round(baseCoins * mult),
  };
}

export function getBuildingStatsAtLevel(meta: VillageBuildingMeta, level: number) {
  const lv = Math.max(1, level);
  return {
    hp: meta.baseHp + (lv - 1) * 120,
    coinsPerHr: meta.producesCoinsPerHr ? meta.producesCoinsPerHr * lv : 0,
    stonePerHr: meta.producesStonePerHr ? meta.producesStonePerHr * lv : 0,
    shardsPerDay: meta.producesShardsPer4Hr ? meta.producesShardsPer4Hr * lv * 6 : 0,
    defenseDps: meta.defenseDps ? meta.defenseDps * lv : 0,
    serenity: meta.serenityPoints ?? 0,
  };
}

export function getBuildingSprite(
  definitionId: string,
  level: number,
  options?: { isWallCorner?: boolean; damaged?: boolean }
): ImageSourcePropType {
  switch (definitionId) {
    case 'tenshu':
      if (level >= 7) return CASTLE_ASSETS.keep_lv3;
      if (level >= 3) return CASTLE_ASSETS.keep_lv2;
      return CASTLE_ASSETS.keep_lv1;
    case 'forge':
      return CASTLE_ASSETS.task_forge;
    case 'springs':
      return CASTLE_ASSETS.zen_hot_springs;
    case 'gates':
      return options?.damaged ? CASTLE_ASSETS.castle_gate_damaged : CASTLE_ASSETS.castle_gate;
    case 'vault':
      return CASTLE_ASSETS.resource_store;
    case 'barracks':
      return CASTLE_ASSETS.training_yard;
    case 'academy':
      return level >= 4 ? CASTLE_ASSETS.dojo_lv2 : CASTLE_ASSETS.dojo_lv1;
    case 'library':
      return CASTLE_ASSETS.knowledge_library;
    case 'garden':
      return CASTLE_ASSETS.vitality_garden;
    case 'shrine':
      return CASTLE_ASSETS.spirit_shrine;
    case 'watchtower':
      return CASTLE_ASSETS.watchtower;
    case 'archer_tower':
      return CASTLE_ASSETS.archer_tower;
    case 'wall':
      if (options?.isWallCorner) return CASTLE_ASSETS.wall_corner_tower;
      return level >= 2 ? CASTLE_ASSETS.wall_stone_lv2 : CASTLE_ASSETS.wall_straight;
    case 'bonsai':
      return CASTLE_ASSETS.decor_bonsai;
    case 'lantern':
      return CASTLE_ASSETS.decor_lantern;
    case 'gold_mine':
      return CASTLE_ASSETS.gold_mine;
    case 'stone_quarry':
      return CASTLE_ASSETS.stone_quarry;
    case 'builder_hut':
      return CASTLE_ASSETS.builder_hut;
    case 'sakura_tree':
      return CASTLE_ASSETS.tree_sakura;
    case 'bamboo_grove':
      return CASTLE_ASSETS.tree_bamboo;
    default:
      return CASTLE_ASSETS.dojo_lv1;
  }
}
