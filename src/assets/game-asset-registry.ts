import type { ImageSourcePropType } from 'react-native';
import { resolveCozyBoss } from './cozy-boss-registry';
import { COZY_WEAPON_COLLECTION } from '../services/gamification/cozy-weapon-catalog';

export const NINJA_ANIMATIONS = {
  master: require('../../assets/game/v2/characters/ninja/ninja_master.png'),
  idle: [
    require('../../assets/game/v2/characters/ninja/idle/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/idle/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/idle/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/idle/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/idle/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/idle/frame_05.png'),
  ] as ImageSourcePropType[],
  walk: [
    require('../../assets/game/v2/characters/ninja/walk/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/walk/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/walk/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/walk/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/walk/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/walk/frame_05.png'),
    require('../../assets/game/v2/characters/ninja/walk/frame_06.png'),
    require('../../assets/game/v2/characters/ninja/walk/frame_07.png'),
  ] as ImageSourcePropType[],
  attack: [
    require('../../assets/game/v2/characters/ninja/attack/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/attack/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/attack/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/attack/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/attack/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/attack/frame_05.png'),
    require('../../assets/game/v2/characters/ninja/attack/frame_06.png'),
    require('../../assets/game/v2/characters/ninja/attack/frame_07.png'),
  ] as ImageSourcePropType[],
  hit: [
    require('../../assets/game/v2/characters/ninja/hit/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/hit/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/hit/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/hit/frame_03.png'),
  ] as ImageSourcePropType[],
  victory: [
    require('../../assets/game/v2/characters/ninja/victory/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/victory/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/victory/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/victory/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/victory/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/victory/frame_05.png'),
  ] as ImageSourcePropType[],
  energyAttack: [
    require('../../assets/game/v2/characters/ninja/energy_attack/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/energy_attack/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/energy_attack/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/energy_attack/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/energy_attack/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/energy_attack/frame_05.png'),
    require('../../assets/game/v2/characters/ninja/energy_attack/frame_06.png'),
    require('../../assets/game/v2/characters/ninja/energy_attack/frame_07.png'),
  ] as ImageSourcePropType[],
  jumpAttack: [
    require('../../assets/game/v2/characters/ninja/jump_attack/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/jump_attack/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/jump_attack/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/jump_attack/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/jump_attack/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/jump_attack/frame_05.png'),
    require('../../assets/game/v2/characters/ninja/jump_attack/frame_06.png'),
    require('../../assets/game/v2/characters/ninja/jump_attack/frame_07.png'),
  ] as ImageSourcePropType[],
  knockback: [
    require('../../assets/game/v2/characters/ninja/knockback/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/knockback/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/knockback/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/knockback/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/knockback/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/knockback/frame_05.png'),
    require('../../assets/game/v2/characters/ninja/knockback/frame_06.png'),
    require('../../assets/game/v2/characters/ninja/knockback/frame_07.png'),
  ] as ImageSourcePropType[],
  shadowDash: [
    require('../../assets/game/v2/characters/ninja/shadow_dash/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/shadow_dash/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/shadow_dash/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/shadow_dash/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/shadow_dash/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/shadow_dash/frame_05.png'),
    require('../../assets/game/v2/characters/ninja/shadow_dash/frame_06.png'),
    require('../../assets/game/v2/characters/ninja/shadow_dash/frame_07.png'),
  ] as ImageSourcePropType[],
};

export const SCROLL_HYDRA_GIFS = {
  roar: require('../../assets/game/NEW/28/Three-Headed Hydra Roar Animation.gif'),
  reaction: require('../../assets/game/NEW/28/Four-Frame Hydra Reaction Animation.gif'),
  defeat: require('../../assets/game/NEW/28/Three-Headed Hydra Defeat Animation.gif'),
};

export const NINJA_EMOJIS: ImageSourcePropType[] = [
  require('../../assets/game/v2/emojis/frame_00.png'),
  require('../../assets/game/v2/emojis/frame_01.png'),
  require('../../assets/game/v2/emojis/frame_02.png'),
  require('../../assets/game/v2/emojis/frame_03.png'),
  require('../../assets/game/v2/emojis/frame_04.png'),
  require('../../assets/game/v2/emojis/frame_05.png'),
  require('../../assets/game/v2/emojis/frame_06.png'),
  require('../../assets/game/v2/emojis/frame_07.png'),
];

export const SCROLL_HYDRA_ANIMATIONS = {
  master: require('../../assets/game/v2/enemies/scroll_hydra/scroll_hydra_master.png'),
  idle: [
    require('../../assets/game/v2/enemies/scroll_hydra/idle/frame_00.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/idle/frame_01.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/idle/frame_02.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/idle/frame_03.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/idle/frame_04.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/idle/frame_05.png'),
  ] as ImageSourcePropType[],
  attack: [
    require('../../assets/game/v2/enemies/scroll_hydra/attack/frame_00.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/attack/frame_01.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/attack/frame_02.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/attack/frame_03.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/attack/frame_04.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/attack/frame_05.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/attack/frame_06.png'),
    require('../../assets/game/v2/enemies/scroll_hydra/attack/frame_07.png'),
  ] as ImageSourcePropType[],
};

export const WEAPON_ICONS = {
  wooden_katana: require('../../assets/game/v2/weapons/wpn_wooden_katana.png'),
  silver_katana: require('../../assets/game/v2/weapons/wpn_silver_katana.png'),
  golden_katana: require('../../assets/game/v2/weapons/wpn_golden_katana.png'),
  golden_katana_sparkle: require('../../assets/game/v2/weapons/wpn_golden_katana_sparkle.png'),
  shadow_katana: require('../../assets/game/v2/weapons/wpn_shadow_katana.png'),
  dragon_katana: require('../../assets/game/v2/weapons/wpn_dragon_katana.png'),
  icy_katana: require('../../assets/game/v2/weapons/wpn_icy_katana.png'),
  wind_kunai: require('../../assets/game/v2/weapons/wpn_wind_kunai.png'),
  stone_hammer: require('../../assets/game/v2/weapons/wpn_stone_hammer.png'),
  shadow_bow: require('../../assets/game/v2/weapons/wpn_shadow_bow.png'),
  light_staff: require('../../assets/game/v2/weapons/wpn_light_staff.png'),
};

export const WEAPON_EQUIP_GLOW_FRAMES: ImageSourcePropType[] = [
  require('../../assets/game/v2/weapons/equip_glow/frame_00.png'),
  require('../../assets/game/v2/weapons/equip_glow/frame_01.png'),
  require('../../assets/game/v2/weapons/equip_glow/frame_02.png'),
  require('../../assets/game/v2/weapons/equip_glow/frame_03.png'),
  require('../../assets/game/v2/weapons/equip_glow/frame_04.png'),
  require('../../assets/game/v2/weapons/equip_glow/frame_05.png'),
  require('../../assets/game/v2/weapons/equip_glow/frame_06.png'),
  require('../../assets/game/v2/weapons/equip_glow/frame_07.png'),
];

export const GEAR_ICONS = {
  starter_gi: require('../../assets/game/v2/gear/gear_starter_gi.png'),
  focus_robe: require('../../assets/game/v2/gear/gear_focus_robe.png'),
  guardian_armour: require('../../assets/game/v2/gear/gear_guardian_armour.png'),
  stoneplate_armour: require('../../assets/game/v2/gear/gear_stoneplate_armour.png'),
  wind_cloak: require('../../assets/game/v2/gear/gear_wind_cloak.png'),
  ninja_headband: require('../../assets/game/v2/gear/gear_ninja_headband.png'),
};

export const CHEST_ASSETS = {
  wooden_closed: require('../../assets/game/v2/chests/chest_wooden_closed.png'),
  wooden_open: require('../../assets/game/v2/chests/chest_wooden_open.png'),
  silver_closed: require('../../assets/game/v2/chests/chest_silver_closed.png'),
  gold_closed: require('../../assets/game/v2/chests/chest_gold_closed.png'),
  magic_closed: require('../../assets/game/v2/chests/chest_magic_closed.png'),
  legendary_closed: require('../../assets/game/v2/chests/chest_legendary_closed.png'),
  openingFrames: [
    require('../../assets/game/v2/chests/opening/frame_00.png'),
    require('../../assets/game/v2/chests/opening/frame_01.png'),
    require('../../assets/game/v2/chests/opening/frame_02.png'),
    require('../../assets/game/v2/chests/opening/frame_03.png'),
    require('../../assets/game/v2/chests/opening/frame_04.png'),
    require('../../assets/game/v2/chests/opening/frame_05.png'),
    require('../../assets/game/v2/chests/opening/frame_06.png'),
    require('../../assets/game/v2/chests/opening/frame_07.png'),
  ] as ImageSourcePropType[],
  burstFrames: [
    require('../../assets/game/v2/chests/burst/frame_00.png'),
    require('../../assets/game/v2/chests/burst/frame_01.png'),
    require('../../assets/game/v2/chests/burst/frame_02.png'),
    require('../../assets/game/v2/chests/burst/frame_03.png'),
    require('../../assets/game/v2/chests/burst/frame_04.png'),
    require('../../assets/game/v2/chests/burst/frame_05.png'),
    require('../../assets/game/v2/chests/burst/frame_06.png'),
    require('../../assets/game/v2/chests/burst/frame_07.png'),
  ] as ImageSourcePropType[],
};

export const CITADEL_SHEETS = {
  wall_autotile: require('../../assets/game/citadel-sheets/wall_autotile_sheet.webp'),
  keep_4dir: require('../../assets/game/citadel-sheets/keep_4dir_sheet.webp'),
};

export const CASTLE_ASSETS = {
  tile_grass: require('../../assets/game/v2/castle/tile_grass.png'),
  tile_stone_path: require('../../assets/game/v2/castle/tile_stone_path.png'),
  keep_lv1: require('../../assets/game/v2/castle/keep_lv1.png'),
  keep_lv2: require('../../assets/game/v2/castle/keep_lv2.png'),
  keep_lv3: require('../../assets/game/v2/castle/keep_lv3.png'),
  dojo_lv1: require('../../assets/game/v2/castle/dojo_lv1.png'),
  dojo_lv2: require('../../assets/game/v2/castle/dojo_lv2.png'),
  habit_shrine: require('../../assets/game/v2/castle/habit_shrine.png'),
  task_forge: require('../../assets/game/v2/castle/task_forge.png'),
  watchtower: require('../../assets/game/v2/castle/watchtower.png'),
  archer_tower: require('../../assets/game/v2/castle/archer_tower.png'),
  training_yard: require('../../assets/game/v2/castle/training_yard.png'),
  resource_store: require('../../assets/game/v2/castle/resource_store.png'),
  wall_straight: require('../../assets/game/v2/castle/wall_straight.png'),
  wall_corner_tower: require('../../assets/game/v2/castle/wall_corner_tower.png'),
  castle_gate: require('../../assets/game/v2/castle/castle_gate.png'),
  castle_gate_damaged: require('../../assets/game/castle/gates_damaged.png'),
  decor_bonsai: require('../../assets/game/v2/castle/decor_bonsai.png'),
  decor_lantern: require('../../assets/game/v2/castle/decor_lantern.png'),
  vitality_garden: require('../../assets/game/v2/castle/vitality_garden.png'),
  knowledge_library: require('../../assets/game/v2/castle/knowledge_library.png'),
  spirit_shrine: require('../../assets/game/v2/castle/spirit_shrine.png'),
  zen_hot_springs: require('../../assets/game/v2/castle/zen_hot_springs.png'),
  gold_mine: require('../../assets/game/v2/castle/gold_mine.png'),
  stone_quarry: require('../../assets/game/v2/castle/stone_quarry.png'),
  builder_hut: require('../../assets/game/v2/castle/builder_hut.png'),
  wall_stone_lv2: require('../../assets/game/v2/castle/wall_stone_lv2.png'),
  tree_sakura: require('../../assets/game/v2/castle/tree_sakura.png'),
  tree_bamboo: require('../../assets/game/v2/castle/tree_bamboo.png'),
  wall_straight_ne: require('../../assets/game/v2/castle/wall_straight_ne.png'),
  wall_stone_lv2_ne: require('../../assets/game/v2/castle/wall_stone_lv2_ne.png'),
  castle_gate_se: require('../../assets/game/v2/castle/castle_gate_se.png'),
  castle_gate_back: require('../../assets/game/v2/castle/castle_gate_back.png'),
  castle_gate_back_nw: require('../../assets/game/v2/castle/castle_gate_back_nw.png'),
  building_rubble: require('../../assets/game/v2/castle/building_rubble.png'),
};

export const UI_GAME_ICONS = {
  res_gold: require('../../assets/game/v2/ui/res_gold.png'),
  res_wood: require('../../assets/game/v2/ui/res_wood.png'),
  res_stone: require('../../assets/game/v2/ui/res_stone.png'),
  res_energy: require('../../assets/game/v2/ui/res_energy.png'),
  icon_mission_scroll: require('../../assets/game/v2/ui/icon_mission_scroll.png'),
  icon_focus_hourglass: require('../../assets/game/v2/ui/icon_focus_hourglass.png'),
  icon_habit_leaf: require('../../assets/game/v2/ui/icon_habit_leaf.png'),
  icon_task_board: require('../../assets/game/v2/ui/icon_task_board.png'),
  frame_common: require('../../assets/game/v2/ui/frame_common.png'),
  frame_rare: require('../../assets/game/v2/ui/frame_rare.png'),
  frame_legendary: require('../../assets/game/v2/ui/frame_legendary.png'),
  badge_mission: require('../../assets/game/v2/ui/badge_mission.png'),
  badge_boss: require('../../assets/game/v2/ui/badge_boss.png'),
  icon_soul_shard: require('../../assets/game/v2/ui/icon_soul_shard.png'),
  icon_shield_aura: require('../../assets/game/v2/ui/icon_shield_aura.png'),
  icon_crit_slash: require('../../assets/game/v2/ui/icon_crit_slash.png'),
  icon_elem_focus: require('../../assets/game/v2/ui/icon_elem_focus.png'),
  icon_elem_vitality: require('../../assets/game/v2/ui/icon_elem_vitality.png'),
  icon_elem_discipline: require('../../assets/game/v2/ui/icon_elem_discipline.png'),
};

export const BOSS_MASTER_SPRITES = {
  chronos_eater: require('../../assets/game/v2/enemies/chronos_eater/chronos_master.png'),
  slothmor: require('../../assets/game/v2/enemies/slothmor/slothmor_master.png'),
  algo_siren: require('../../assets/game/v2/enemies/algo_siren/siren_master.png'),
  stone_gorgon: require('../../assets/game/v2/enemies/stone_gorgon/gorgon_master.png'),
  akuma_titan: require('../../assets/game/v2/enemies/akuma_titan/akuma_master.png'),
  dopamine_imp: require('../../assets/game/v2/enemies/dopamine_imp/imp_master.png'),
  scroll_hydra: require('../../assets/game/v2/enemies/scroll_hydra/scroll_hydra_master.png'),
};

export function getBossMasterSprite(bossName: string, isWeekly = false): ImageSourcePropType {
  return resolveCozyBoss(bossName, isWeekly).portrait;
}

export function getWeaponSpriteForId(weaponIdOrName: string): ImageSourcePropType {
  const k = weaponIdOrName.toLowerCase();
  const byId = COZY_WEAPON_COLLECTION.find(
    (w) => w.id.toLowerCase() === k || w.name.toLowerCase() === k
  );
  if (byId) return byId.sprite;
  const match = (needle: string) =>
    COZY_WEAPON_COLLECTION.find((w) => w.id === needle)?.sprite ?? COZY_WEAPON_COLLECTION[0].sprite;

  if (k.includes('akuma') || k.includes('crown')) return match('w40_akuma_crown_blade');
  if (k.includes('sunfire') || k.includes('emperor')) return match('w33_sunfire_katana');
  if (k.includes('dragon') || k.includes('kusanagi')) return match('w35_dragon_sovereign_glaive');
  if (k.includes('frost') || k.includes('icy') || k.includes('flowblade')) return match('w14_frost_kunai_set');
  if (k.includes('thunder')) return match('w38_thunderbolt_twin_blades');
  if (k.includes('phoenix')) return match('w37_phoenix_feather_fan');
  if (k.includes('spear') || k.includes('koi')) return match('w30_koi_banner_spear');
  if (k.includes('celestial') || k.includes('lotus')) return match('w39_celestial_lotus_hammer');
  if (k.includes('scythe') || k.includes('void')) return match('w34_shadow_eclipse_scythe');
  if (k.includes('shadow') || k.includes('muramasa')) return match('w34_shadow_eclipse_scythe');
  if (k.includes('staff')) return match('w25_matcha_spirit_staff');
  if (k.includes('shuriken') || k.includes('halo')) return match('w36_void_shuriken_halo');
  if (k.includes('dual')) return match('w11_jade_twin_daggers');
  if (k.includes('chain') || k.includes('kusarigama')) return match('w15_copper_kusarigama');
  if (k.includes('scroll') || k.includes('talisman')) return match('w31_foxfire_talisman');
  if (k.includes('bow')) return match('w27_lantern_bow');
  if (k.includes('crossbow')) return match('w28_moonbeam_crossbow');
  if (k.includes('kunai')) return match('w04_practice_kunai');
  if (k.includes('hammer') || k.includes('forge')) return match('w17_stoneforge_hammer');
  if (k.includes('axe')) return match('w18_jade_guardian_axe');
  if (k.includes('shield') || k.includes('buckler')) return match('w21_mossy_oak_shield');
  if (k.includes('fan')) return match('w26_wind_war_fan');
  if (k.includes('sakura')) return match('w10_sakura_wakizashi');
  if (k.includes('gold')) return match('w19_golden_kanabo');
  if (k.includes('silver') || k.includes('steel')) return match('w09_steel_katana');
  if (k.includes('katana')) return match('w09_steel_katana');
  return match('w01_wooden_bokken');
}

export function getChestSpriteForTier(tier: string): ImageSourcePropType {
  switch (tier.toLowerCase()) {
    case 'mythic':
    case 'mythical':
      return CHEST_COLLECTION_V2.tiers.mythical;
    case 'legendary':
      return CHEST_COLLECTION_V2.tiers.legendary;
    case 'epic':
    case 'shadow':
    case 'magic':
      return CHEST_COLLECTION_V2.tiers.epic;
    case 'rare':
    case 'jade':
    case 'gold':
      return CHEST_COLLECTION_V2.tiers.rare;
    case 'silver':
      return CHEST_ASSETS.silver_closed;
    default:
      return CHEST_COLLECTION_V2.tiers.common;
  }
}

export function getStoryChapterForLevel(level: number): {
  chapter: string;
  title: string;
  lore: string;
} {
  if (level >= 10) {
    return {
      chapter: 'CHAPTER IV',
      title: 'Siege of the Chaos Titan',
      lore: 'Your Shadow Dojo Clan unites to shatter the ancient Chaos Titan and claim the Dragon Katana.',
    };
  }
  if (level >= 5) {
    return {
      chapter: 'CHAPTER III',
      title: 'The Wisp & The Snooze',
      lore: 'Conquer morning routines and app limits to awaken the Mystical Habit Shrine.',
    };
  }
  if (level >= 3) {
    return {
      chapter: 'CHAPTER II',
      title: 'The Mire of Someday',
      lore: 'Every completed task forges stone for your Watchtower and pierces Procrastination.',
    };
  }
  return {
    chapter: 'CHAPTER I',
    title: "The Scroll Hydra's Coil",
    lore: 'Break endless scrolling loops with deep focus to push back the three-headed Scroll Hydra.',
  };
}

// ─── NEW/01 Sliced Bosses, Weapons & Chests ───────────────────────────────────

export const DEMON_KING_ANIMATIONS = {
  master: require('../../assets/game/v2/enemies/demon_king/demon_king_master.png'),
  faces: {
    angry: require('../../assets/game/v2/enemies/demon_king/faces/face_00.png'),
    laugh: require('../../assets/game/v2/enemies/demon_king/faces/face_01.png'),
    rage: require('../../assets/game/v2/enemies/demon_king/faces/face_02.png'),
    smirk: require('../../assets/game/v2/enemies/demon_king/faces/face_03.png'),
  },
  idle: [
    require('../../assets/game/v2/enemies/demon_king/idle/frame_00.png'),
    require('../../assets/game/v2/enemies/demon_king/idle/frame_01.png'),
    require('../../assets/game/v2/enemies/demon_king/idle/frame_02.png'),
    require('../../assets/game/v2/enemies/demon_king/idle/frame_03.png'),
  ] as ImageSourcePropType[],
  walk: [
    require('../../assets/game/v2/enemies/demon_king/walk/frame_00.png'),
    require('../../assets/game/v2/enemies/demon_king/walk/frame_01.png'),
    require('../../assets/game/v2/enemies/demon_king/walk/frame_02.png'),
    require('../../assets/game/v2/enemies/demon_king/walk/frame_03.png'),
    require('../../assets/game/v2/enemies/demon_king/walk/frame_04.png'),
    require('../../assets/game/v2/enemies/demon_king/walk/frame_05.png'),
  ] as ImageSourcePropType[],
  attack: [
    require('../../assets/game/v2/enemies/demon_king/attack/frame_00.png'),
    require('../../assets/game/v2/enemies/demon_king/attack/frame_01.png'),
    require('../../assets/game/v2/enemies/demon_king/attack/frame_02.png'),
    require('../../assets/game/v2/enemies/demon_king/attack/frame_03.png'),
    require('../../assets/game/v2/enemies/demon_king/attack/frame_04.png'),
    require('../../assets/game/v2/enemies/demon_king/attack/frame_05.png'),
  ] as ImageSourcePropType[],
  special: [
    require('../../assets/game/v2/enemies/demon_king/special/frame_00.png'),
    require('../../assets/game/v2/enemies/demon_king/special/frame_01.png'),
    require('../../assets/game/v2/enemies/demon_king/special/frame_02.png'),
    require('../../assets/game/v2/enemies/demon_king/special/frame_03.png'),
    require('../../assets/game/v2/enemies/demon_king/special/frame_04.png'),
    require('../../assets/game/v2/enemies/demon_king/special/frame_05.png'),
    require('../../assets/game/v2/enemies/demon_king/special/frame_06.png'),
    require('../../assets/game/v2/enemies/demon_king/special/frame_07.png'),
  ] as ImageSourcePropType[],
  hit: [
    require('../../assets/game/v2/enemies/demon_king/hit/frame_00.png'),
    require('../../assets/game/v2/enemies/demon_king/hit/frame_01.png'),
    require('../../assets/game/v2/enemies/demon_king/hit/frame_02.png'),
    require('../../assets/game/v2/enemies/demon_king/hit/frame_03.png'),
    require('../../assets/game/v2/enemies/demon_king/hit/frame_04.png'),
    require('../../assets/game/v2/enemies/demon_king/hit/frame_05.png'),
  ] as ImageSourcePropType[],
  defeat: [
    require('../../assets/game/v2/enemies/demon_king/defeat/frame_00.png'),
    require('../../assets/game/v2/enemies/demon_king/defeat/frame_01.png'),
    require('../../assets/game/v2/enemies/demon_king/defeat/frame_02.png'),
    require('../../assets/game/v2/enemies/demon_king/defeat/frame_03.png'),
    require('../../assets/game/v2/enemies/demon_king/defeat/frame_04.png'),
    require('../../assets/game/v2/enemies/demon_king/defeat/frame_05.png'),
    require('../../assets/game/v2/enemies/demon_king/defeat/frame_06.png'),
    require('../../assets/game/v2/enemies/demon_king/defeat/frame_07.png'),
  ] as ImageSourcePropType[],
};

export const SHADOW_BEAST_ANIMATIONS = {
  master: require('../../assets/game/v2/enemies/shadow_beast/shadow_beast_master.png'),
  faces: {
    angry: require('../../assets/game/v2/enemies/shadow_beast/faces/face_00.png'),
    roar: require('../../assets/game/v2/enemies/shadow_beast/faces/face_01.png'),
    evilSmile: require('../../assets/game/v2/enemies/shadow_beast/faces/face_02.png'),
    hurt: require('../../assets/game/v2/enemies/shadow_beast/faces/face_03.png'),
  },
  idle: [
    require('../../assets/game/v2/enemies/shadow_beast/idle/frame_00.png'),
    require('../../assets/game/v2/enemies/shadow_beast/idle/frame_01.png'),
    require('../../assets/game/v2/enemies/shadow_beast/idle/frame_02.png'),
    require('../../assets/game/v2/enemies/shadow_beast/idle/frame_03.png'),
  ] as ImageSourcePropType[],
  attack: [
    require('../../assets/game/v2/enemies/shadow_beast/attack/frame_00.png'),
    require('../../assets/game/v2/enemies/shadow_beast/attack/frame_01.png'),
    require('../../assets/game/v2/enemies/shadow_beast/attack/frame_02.png'),
    require('../../assets/game/v2/enemies/shadow_beast/attack/frame_03.png'),
    require('../../assets/game/v2/enemies/shadow_beast/attack/frame_04.png'),
    require('../../assets/game/v2/enemies/shadow_beast/attack/frame_05.png'),
  ] as ImageSourcePropType[],
  hit: [
    require('../../assets/game/v2/enemies/shadow_beast/hit/frame_00.png'),
    require('../../assets/game/v2/enemies/shadow_beast/hit/frame_01.png'),
    require('../../assets/game/v2/enemies/shadow_beast/hit/frame_02.png'),
    require('../../assets/game/v2/enemies/shadow_beast/hit/frame_03.png'),
  ] as ImageSourcePropType[],
  special: [
    require('../../assets/game/v2/enemies/shadow_beast/special/frame_00.png'),
    require('../../assets/game/v2/enemies/shadow_beast/special/frame_01.png'),
    require('../../assets/game/v2/enemies/shadow_beast/special/frame_02.png'),
    require('../../assets/game/v2/enemies/shadow_beast/special/frame_03.png'),
    require('../../assets/game/v2/enemies/shadow_beast/special/frame_04.png'),
  ] as ImageSourcePropType[],
  defeat: [
    require('../../assets/game/v2/enemies/shadow_beast/defeat/frame_00.png'),
    require('../../assets/game/v2/enemies/shadow_beast/defeat/frame_01.png'),
    require('../../assets/game/v2/enemies/shadow_beast/defeat/frame_02.png'),
    require('../../assets/game/v2/enemies/shadow_beast/defeat/frame_03.png'),
    require('../../assets/game/v2/enemies/shadow_beast/defeat/frame_04.png'),
    require('../../assets/game/v2/enemies/shadow_beast/defeat/frame_05.png'),
  ] as ImageSourcePropType[],
};

export const CORE_WEAPON_PACK = {
  katana: require('../../assets/game/v2/weapons/core/wpn_katana.png'),
  kunai: require('../../assets/game/v2/weapons/core/wpn_kunai.png'),
  shuriken: require('../../assets/game/v2/weapons/core/wpn_shuriken.png'),
  dual_blades: require('../../assets/game/v2/weapons/core/wpn_dual_blades.png'),
  bow_arrow: require('../../assets/game/v2/weapons/core/wpn_bow_arrow.png'),
  ninja_chain: require('../../assets/game/v2/weapons/core/wpn_ninja_chain.png'),
  magic_scroll: require('../../assets/game/v2/weapons/core/wpn_magic_scroll.png'),
  smoke_bomb: require('../../assets/game/v2/weapons/core/wpn_smoke_bomb.png'),
};

export const LEGENDARY_WEAPON_PACK = {
  dragon_katana: require('../../assets/game/v2/weapons/legendary/wpn_dragon_katana.png'),
  frost_blade: require('../../assets/game/v2/weapons/legendary/wpn_frost_blade.png'),
  thunder_blade: require('../../assets/game/v2/weapons/legendary/wpn_thunder_blade.png'),
  shadow_blade: require('../../assets/game/v2/weapons/legendary/wpn_shadow_blade.png'),
  phoenix_blade: require('../../assets/game/v2/weapons/legendary/wpn_phoenix_blade.png'),
  spirit_staff: require('../../assets/game/v2/weapons/legendary/wpn_spirit_staff.png'),
  celestial_spear: require('../../assets/game/v2/weapons/legendary/wpn_celestial_spear.png'),
  void_scythe: require('../../assets/game/v2/weapons/legendary/wpn_void_scythe.png'),
  evolution: [
    require('../../assets/game/v2/weapons/legendary/evolution/lv_00.png'),
    require('../../assets/game/v2/weapons/legendary/evolution/lv_01.png'),
    require('../../assets/game/v2/weapons/legendary/evolution/lv_02.png'),
    require('../../assets/game/v2/weapons/legendary/evolution/lv_03.png'),
  ] as ImageSourcePropType[],
};

export const WEAPON_ATTACK_ANIMATIONS = {
  katanaAttack: [
    require('../../assets/game/v2/characters/ninja/katana_attack/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/katana_attack/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/katana_attack/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/katana_attack/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/katana_attack/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/katana_attack/frame_05.png'),
  ] as ImageSourcePropType[],
  kunaiThrow: [
    require('../../assets/game/v2/characters/ninja/kunai_throw/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/kunai_throw/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/kunai_throw/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/kunai_throw/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/kunai_throw/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/kunai_throw/frame_05.png'),
  ] as ImageSourcePropType[],
  shurikenThrow: [
    require('../../assets/game/v2/characters/ninja/shuriken_throw/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/shuriken_throw/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/shuriken_throw/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/shuriken_throw/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/shuriken_throw/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/shuriken_throw/frame_05.png'),
  ] as ImageSourcePropType[],
  dualBladeCombo: [
    require('../../assets/game/v2/characters/ninja/dual_blade_combo/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/dual_blade_combo/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/dual_blade_combo/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/dual_blade_combo/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/dual_blade_combo/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/dual_blade_combo/frame_05.png'),
    require('../../assets/game/v2/characters/ninja/dual_blade_combo/frame_06.png'),
    require('../../assets/game/v2/characters/ninja/dual_blade_combo/frame_07.png'),
  ] as ImageSourcePropType[],
  legendaryAttack: [
    require('../../assets/game/v2/characters/ninja/legendary_attack/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/legendary_attack/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/legendary_attack/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/legendary_attack/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/legendary_attack/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/legendary_attack/frame_05.png'),
  ] as ImageSourcePropType[],
  ultimateSlash: [
    require('../../assets/game/v2/characters/ninja/ultimate_slash/frame_00.png'),
    require('../../assets/game/v2/characters/ninja/ultimate_slash/frame_01.png'),
    require('../../assets/game/v2/characters/ninja/ultimate_slash/frame_02.png'),
    require('../../assets/game/v2/characters/ninja/ultimate_slash/frame_03.png'),
    require('../../assets/game/v2/characters/ninja/ultimate_slash/frame_04.png'),
    require('../../assets/game/v2/characters/ninja/ultimate_slash/frame_05.png'),
    require('../../assets/game/v2/characters/ninja/ultimate_slash/frame_06.png'),
    require('../../assets/game/v2/characters/ninja/ultimate_slash/frame_07.png'),
  ] as ImageSourcePropType[],
  auras: [
    require('../../assets/game/v2/characters/ninja/auras/aura_00.png'),
    require('../../assets/game/v2/characters/ninja/auras/aura_01.png'),
    require('../../assets/game/v2/characters/ninja/auras/aura_02.png'),
    require('../../assets/game/v2/characters/ninja/auras/aura_03.png'),
    require('../../assets/game/v2/characters/ninja/auras/aura_04.png'),
    require('../../assets/game/v2/characters/ninja/auras/aura_05.png'),
  ] as ImageSourcePropType[],
};

export const COZY_FORGE_ICONS = {
  chest_bamboo: require('../../assets/game/cozy-chests/chest_bamboo.webp'),
  chest_jade: require('../../assets/game/cozy-chests/chest_jade.webp'),
  chest_shadow: require('../../assets/game/cozy-chests/chest_shadow.webp'),
  chest_mythic: require('../../assets/game/cozy-chests/chest_mythic.webp'),
  forge_anvil: require('../../assets/game/cozy-chests/forge_anvil.webp'),
  forge_hammer: require('../../assets/game/cozy-chests/forge_hammer.webp'),
  forge_stone: require('../../assets/game/cozy-chests/forge_stone.webp'),
  soul_shard: require('../../assets/game/cozy-chests/soul_shard.webp'),
};

export const COZY_CHEST_TIERS_6 = {
  bamboo: {
    closed: require('../../assets/game/cozy-chests/tiers/bamboo/open_01.webp'),
    opened: require('../../assets/game/cozy-chests/tiers/bamboo/open_08.webp'),
    frames: [
      require('../../assets/game/cozy-chests/tiers/bamboo/open_01.webp'),
      require('../../assets/game/cozy-chests/tiers/bamboo/open_02.webp'),
      require('../../assets/game/cozy-chests/tiers/bamboo/open_03.webp'),
      require('../../assets/game/cozy-chests/tiers/bamboo/open_04.webp'),
      require('../../assets/game/cozy-chests/tiers/bamboo/open_05.webp'),
      require('../../assets/game/cozy-chests/tiers/bamboo/open_06.webp'),
      require('../../assets/game/cozy-chests/tiers/bamboo/open_07.webp'),
      require('../../assets/game/cozy-chests/tiers/bamboo/open_08.webp'),
    ] as ImageSourcePropType[],
  },
  sakura: {
    closed: require('../../assets/game/cozy-chests/tiers/sakura/open_01.webp'),
    opened: require('../../assets/game/cozy-chests/tiers/sakura/open_08.webp'),
    frames: [
      require('../../assets/game/cozy-chests/tiers/sakura/open_01.webp'),
      require('../../assets/game/cozy-chests/tiers/sakura/open_02.webp'),
      require('../../assets/game/cozy-chests/tiers/sakura/open_03.webp'),
      require('../../assets/game/cozy-chests/tiers/sakura/open_04.webp'),
      require('../../assets/game/cozy-chests/tiers/sakura/open_05.webp'),
      require('../../assets/game/cozy-chests/tiers/sakura/open_06.webp'),
      require('../../assets/game/cozy-chests/tiers/sakura/open_07.webp'),
      require('../../assets/game/cozy-chests/tiers/sakura/open_08.webp'),
    ] as ImageSourcePropType[],
  },
  jade: {
    closed: require('../../assets/game/cozy-chests/tiers/jade/open_01.webp'),
    opened: require('../../assets/game/cozy-chests/tiers/jade/open_08.webp'),
    frames: [
      require('../../assets/game/cozy-chests/tiers/jade/open_01.webp'),
      require('../../assets/game/cozy-chests/tiers/jade/open_02.webp'),
      require('../../assets/game/cozy-chests/tiers/jade/open_03.webp'),
      require('../../assets/game/cozy-chests/tiers/jade/open_04.webp'),
      require('../../assets/game/cozy-chests/tiers/jade/open_05.webp'),
      require('../../assets/game/cozy-chests/tiers/jade/open_06.webp'),
      require('../../assets/game/cozy-chests/tiers/jade/open_07.webp'),
      require('../../assets/game/cozy-chests/tiers/jade/open_08.webp'),
    ] as ImageSourcePropType[],
  },
  shadow: {
    closed: require('../../assets/game/cozy-chests/tiers/shadow/open_01.webp'),
    opened: require('../../assets/game/cozy-chests/tiers/shadow/open_08.webp'),
    frames: [
      require('../../assets/game/cozy-chests/tiers/shadow/open_01.webp'),
      require('../../assets/game/cozy-chests/tiers/shadow/open_02.webp'),
      require('../../assets/game/cozy-chests/tiers/shadow/open_03.webp'),
      require('../../assets/game/cozy-chests/tiers/shadow/open_04.webp'),
      require('../../assets/game/cozy-chests/tiers/shadow/open_05.webp'),
      require('../../assets/game/cozy-chests/tiers/shadow/open_06.webp'),
      require('../../assets/game/cozy-chests/tiers/shadow/open_07.webp'),
      require('../../assets/game/cozy-chests/tiers/shadow/open_08.webp'),
    ] as ImageSourcePropType[],
  },
  sun: {
    closed: require('../../assets/game/cozy-chests/tiers/sun/open_01.webp'),
    opened: require('../../assets/game/cozy-chests/tiers/sun/open_08.webp'),
    frames: [
      require('../../assets/game/cozy-chests/tiers/sun/open_01.webp'),
      require('../../assets/game/cozy-chests/tiers/sun/open_02.webp'),
      require('../../assets/game/cozy-chests/tiers/sun/open_03.webp'),
      require('../../assets/game/cozy-chests/tiers/sun/open_04.webp'),
      require('../../assets/game/cozy-chests/tiers/sun/open_05.webp'),
      require('../../assets/game/cozy-chests/tiers/sun/open_06.webp'),
      require('../../assets/game/cozy-chests/tiers/sun/open_07.webp'),
      require('../../assets/game/cozy-chests/tiers/sun/open_08.webp'),
    ] as ImageSourcePropType[],
  },
  mythic: {
    closed: require('../../assets/game/cozy-chests/tiers/mythic/open_01.webp'),
    opened: require('../../assets/game/cozy-chests/tiers/mythic/open_08.webp'),
    frames: [
      require('../../assets/game/cozy-chests/tiers/mythic/open_01.webp'),
      require('../../assets/game/cozy-chests/tiers/mythic/open_02.webp'),
      require('../../assets/game/cozy-chests/tiers/mythic/open_03.webp'),
      require('../../assets/game/cozy-chests/tiers/mythic/open_04.webp'),
      require('../../assets/game/cozy-chests/tiers/mythic/open_05.webp'),
      require('../../assets/game/cozy-chests/tiers/mythic/open_06.webp'),
      require('../../assets/game/cozy-chests/tiers/mythic/open_07.webp'),
      require('../../assets/game/cozy-chests/tiers/mythic/open_08.webp'),
    ] as ImageSourcePropType[],
  },
};

export function getChestFramesForTier(tier?: string): ImageSourcePropType[] {
  switch (tier) {
    case 'sakura':
      return COZY_CHEST_TIERS_6.sakura.frames;
    case 'jade':
      return COZY_CHEST_TIERS_6.jade.frames;
    case 'shadow':
      return COZY_CHEST_TIERS_6.shadow.frames;
    case 'sun':
    case 'legendary':
      return COZY_CHEST_TIERS_6.sun.frames;
    case 'mythic':
    case 'mythical':
      return COZY_CHEST_TIERS_6.mythic.frames;
    default:
      return COZY_CHEST_TIERS_6.bamboo.frames;
  }
}

export const CHEST_COLLECTION_V2 = {
  tiers: {
    common: COZY_CHEST_TIERS_6.bamboo.closed,
    normal: COZY_CHEST_TIERS_6.sakura.closed,
    rare: COZY_CHEST_TIERS_6.jade.closed,
    epic: COZY_CHEST_TIERS_6.shadow.closed,
    legendary: COZY_CHEST_TIERS_6.sun.closed,
    mythical: COZY_CHEST_TIERS_6.mythic.closed,
  },
  openingFrames: COZY_CHEST_TIERS_6.jade.frames,
  rewardIcons: {
    coins: require('../../assets/game/v2/ui/rewards/reward_coins.png'),
    gems: require('../../assets/game/v2/ui/rewards/reward_gems.png'),
    exp: require('../../assets/game/v2/ui/rewards/reward_exp.png'),
    skillScroll: require('../../assets/game/v2/ui/rewards/reward_skill_scroll.png'),
    hpPotion: require('../../assets/game/v2/ui/rewards/reward_hp_potion.png'),
    energy: require('../../assets/game/v2/ui/rewards/reward_energy.png'),
    key: require('../../assets/game/v2/ui/rewards/reward_key.png'),
    starShard: require('../../assets/game/v2/ui/rewards/reward_star_shard.png'),
    crown: require('../../assets/game/v2/ui/rewards/reward_crown.png'),
    randomCard: require('../../assets/game/v2/ui/rewards/reward_random_card.png'),
  },
};
