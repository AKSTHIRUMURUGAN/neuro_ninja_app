import type { ImageSourcePropType } from 'react-native';

export type WeaponCategoryKey = 'starter' | 'blades' | 'heavy' | 'spirit' | 'mythic';

export interface CozyWeaponMeta {
  id: string;
  name: string;
  category: WeaponCategoryKey;
  rarity: 1 | 2 | 3 | 4 | 5;
  atkBonus: string;
  passive: string;
  color: string;
  sprite: ImageSourcePropType;
}

export const WEAPON_CATEGORY_TABS: { id: 'all' | WeaponCategoryKey; label: string; color: string }[] = [
  { id: 'all', label: 'All (40)', color: '#10B981' },
  { id: 'starter', label: 'Starter', color: '#94A3B8' },
  { id: 'blades', label: 'Blades', color: '#38BDF8' },
  { id: 'heavy', label: 'Heavy', color: '#F59E0B' },
  { id: 'spirit', label: 'Spirit', color: '#A78BFA' },
  { id: 'mythic', label: 'Mythic', color: '#F43F5E' },
];

export const COZY_WEAPON_COLLECTION: CozyWeaponMeta[] = [
  // W1: Starter & Dojo (Common / Uncommon)
  { id: 'w01_wooden_bokken', name: 'Wooden Bokken', category: 'starter', rarity: 1, atkBonus: '+5 ATK', passive: 'Calm Focus', color: '#94A3B8', sprite: require('../../../assets/game/cozy-weapons/w01_wooden_bokken.webp') },
  { id: 'w02_bamboo_staff', name: 'Bamboo Bo Staff', category: 'starter', rarity: 1, atkBonus: '+7 ATK', passive: 'Steady Balance', color: '#10B981', sprite: require('../../../assets/game/cozy-weapons/w02_bamboo_staff.webp') },
  { id: 'w03_paper_fan', name: 'Uchiwa Paper Fan', category: 'starter', rarity: 1, atkBonus: '+6 ATK', passive: 'Gentle Breeze', color: '#FB7185', sprite: require('../../../assets/game/cozy-weapons/w03_paper_fan.webp') },
  { id: 'w04_practice_kunai', name: 'Practice Kunai', category: 'starter', rarity: 1, atkBonus: '+8 ATK', passive: '+2% Crit', color: '#64748B', sprite: require('../../../assets/game/cozy-weapons/w04_practice_kunai.webp') },
  { id: 'w05_iron_tanto', name: 'Iron Tanto', category: 'starter', rarity: 1, atkBonus: '+10 ATK', passive: 'Quick Draw', color: '#94A3B8', sprite: require('../../../assets/game/cozy-weapons/w05_iron_tanto.webp') },
  { id: 'w06_rope_shuriken', name: 'Rope Shuriken', category: 'starter', rarity: 1, atkBonus: '+9 ATK', passive: '+3% Speed', color: '#38BDF8', sprite: require('../../../assets/game/cozy-weapons/w06_rope_shuriken.webp') },
  { id: 'w07_wooden_nunchaku', name: 'Cherry Nunchaku', category: 'starter', rarity: 1, atkBonus: '+11 ATK', passive: 'Combo Flow', color: '#F59E0B', sprite: require('../../../assets/game/cozy-weapons/w07_wooden_nunchaku.webp') },
  { id: 'w08_bamboo_blowdart', name: 'Bamboo Blowdart', category: 'starter', rarity: 1, atkBonus: '+10 ATK', passive: 'Silent Strike', color: '#14B8A6', sprite: require('../../../assets/game/cozy-weapons/w08_bamboo_blowdart.webp') },

  // W2: Blades & Katanas (Rare)
  { id: 'w09_steel_katana', name: 'Steel Katana', category: 'blades', rarity: 2, atkBonus: '+18 ATK', passive: '+5% Coins', color: '#38BDF8', sprite: require('../../../assets/game/cozy-weapons/w09_steel_katana.webp') },
  { id: 'w10_sakura_wakizashi', name: 'Sakura Wakizashi', category: 'blades', rarity: 2, atkBonus: '+20 ATK', passive: 'Petal Crit', color: '#F472B6', sprite: require('../../../assets/game/cozy-weapons/w10_sakura_wakizashi.webp') },
  { id: 'w11_jade_twin_daggers', name: 'Jade Twin Daggers', category: 'blades', rarity: 2, atkBonus: '+22 ATK', passive: 'Dual Strike', color: '#10B981', sprite: require('../../../assets/game/cozy-weapons/w11_jade_twin_daggers.webp') },
  { id: 'w12_azure_odachi', name: 'Azure Odachi', category: 'blades', rarity: 2, atkBonus: '+25 ATK', passive: 'Wave Cleave', color: '#0EA5E9', sprite: require('../../../assets/game/cozy-weapons/w12_azure_odachi.webp') },
  { id: 'w13_amber_naginata', name: 'Amber Naginata', category: 'blades', rarity: 2, atkBonus: '+24 ATK', passive: 'Long Reach', color: '#F59E0B', sprite: require('../../../assets/game/cozy-weapons/w13_amber_naginata.webp') },
  { id: 'w14_frost_kunai_set', name: 'Frost Kunai Set', category: 'blades', rarity: 2, atkBonus: '+21 ATK', passive: 'Chill Focus', color: '#67E8F9', sprite: require('../../../assets/game/cozy-weapons/w14_frost_kunai_set.webp') },
  { id: 'w15_copper_kusarigama', name: 'Copper Kusarigama', category: 'blades', rarity: 2, atkBonus: '+23 ATK', passive: 'Snare Crit', color: '#D97706', sprite: require('../../../assets/game/cozy-weapons/w15_copper_kusarigama.webp') },
  { id: 'w16_velvet_scimitar', name: 'Velvet Scimitar', category: 'blades', rarity: 2, atkBonus: '+26 ATK', passive: 'Moon Arc', color: '#A78BFA', sprite: require('../../../assets/game/cozy-weapons/w16_velvet_scimitar.webp') },

  // W3: Heavy Hammers, Axes & Shields (Rare / Epic)
  { id: 'w17_stoneforge_hammer', name: 'Stoneforge Hammer', category: 'heavy', rarity: 3, atkBonus: '+30 ATK', passive: 'Ember Bash', color: '#F59E0B', sprite: require('../../../assets/game/cozy-weapons/w17_stoneforge_hammer.webp') },
  { id: 'w18_jade_guardian_axe', name: 'Jade Guardian Axe', category: 'heavy', rarity: 3, atkBonus: '+32 ATK', passive: 'Shield Break', color: '#10B981', sprite: require('../../../assets/game/cozy-weapons/w18_jade_guardian_axe.webp') },
  { id: 'w19_golden_kanabo', name: 'Golden Kanabo', category: 'heavy', rarity: 3, atkBonus: '+34 ATK', passive: 'Titan Guard', color: '#FBBF24', sprite: require('../../../assets/game/cozy-weapons/w19_golden_kanabo.webp') },
  { id: 'w20_iron_mengu_buckler', name: 'Iron Mengu Buckler', category: 'heavy', rarity: 3, atkBonus: '+26 DEF', passive: '+35 Max HP', color: '#64748B', sprite: require('../../../assets/game/cozy-weapons/w20_iron_mengu_buckler.webp') },
  { id: 'w21_mossy_oak_shield', name: 'Mossy Oak Shield', category: 'heavy', rarity: 3, atkBonus: '+30 DEF', passive: 'Life Regen', color: '#22C55E', sprite: require('../../../assets/game/cozy-weapons/w21_mossy_oak_shield.webp') },
  { id: 'w22_ember_pickaxe', name: 'Ember Pickaxe', category: 'heavy', rarity: 3, atkBonus: '+28 ATK', passive: '+15% Stone', color: '#FB7185', sprite: require('../../../assets/game/cozy-weapons/w22_ember_pickaxe.webp') },
  { id: 'w23_cloud_steel_halberd', name: 'Cloud Steel Halberd', category: 'heavy', rarity: 3, atkBonus: '+35 ATK', passive: 'Sky Sweep', color: '#38BDF8', sprite: require('../../../assets/game/cozy-weapons/w23_cloud_steel_halberd.webp') },
  { id: 'w24_lotus_bell_mace', name: 'Lotus Bell Mace', category: 'heavy', rarity: 3, atkBonus: '+33 ATK', passive: 'Zen Chime', color: '#F2B84B', sprite: require('../../../assets/game/cozy-weapons/w24_lotus_bell_mace.webp') },

  // W4: Spirit Staffs, Fans & Ranged (Epic / Legendary)
  { id: 'w25_matcha_spirit_staff', name: 'Matcha Spirit Staff', category: 'spirit', rarity: 4, atkBonus: '+40 ATK', passive: 'Deep Focus', color: '#10B981', sprite: require('../../../assets/game/cozy-weapons/w25_matcha_spirit_staff.webp') },
  { id: 'w26_wind_war_fan', name: 'Wind War Fan', category: 'spirit', rarity: 4, atkBonus: '+38 ATK', passive: 'Gale Crit', color: '#14B8A6', sprite: require('../../../assets/game/cozy-weapons/w26_wind_war_fan.webp') },
  { id: 'w27_lantern_bow', name: 'Lantern Bow', category: 'spirit', rarity: 4, atkBonus: '+42 ATK', passive: 'Morning Shot', color: '#F59E0B', sprite: require('../../../assets/game/cozy-weapons/w27_lantern_bow.webp') },
  { id: 'w28_moonbeam_crossbow', name: 'Moonbeam Crossbow', category: 'spirit', rarity: 4, atkBonus: '+44 ATK', passive: 'Night Pierce', color: '#818CF8', sprite: require('../../../assets/game/cozy-weapons/w28_moonbeam_crossbow.webp') },
  { id: 'w29_starlight_flute_blade', name: 'Starlight Flute Blade', category: 'spirit', rarity: 4, atkBonus: '+41 ATK', passive: 'Calm Aura', color: '#C084FC', sprite: require('../../../assets/game/cozy-weapons/w29_starlight_flute_blade.webp') },
  { id: 'w30_koi_banner_spear', name: 'Koi Banner Spear', category: 'spirit', rarity: 4, atkBonus: '+45 ATK', passive: 'Streak Surge', color: '#EF4444', sprite: require('../../../assets/game/cozy-weapons/w30_koi_banner_spear.webp') },
  { id: 'w31_foxfire_talisman', name: 'Foxfire Talisman', category: 'spirit', rarity: 4, atkBonus: '+39 ATK', passive: '+12% XP', color: '#FB7185', sprite: require('../../../assets/game/cozy-weapons/w31_foxfire_talisman.webp') },
  { id: 'w32_aurora_chakram', name: 'Aurora Chakram', category: 'spirit', rarity: 4, atkBonus: '+46 ATK', passive: 'Prism Spin', color: '#38BDF8', sprite: require('../../../assets/game/cozy-weapons/w32_aurora_chakram.webp') },

  // W5: Mythic Akuma & Celestial Relics (Legendary / Mythic)
  { id: 'w33_sunfire_katana', name: 'Sunfire Emperor Katana', category: 'mythic', rarity: 5, atkBonus: '+58 ATK', passive: 'Solar Crit', color: '#F59E0B', sprite: require('../../../assets/game/cozy-weapons/w33_sunfire_katana.webp') },
  { id: 'w34_shadow_eclipse_scythe', name: 'Shadow Eclipse Scythe', category: 'mythic', rarity: 5, atkBonus: '+62 ATK', passive: 'Soul Harvest', color: '#A855F7', sprite: require('../../../assets/game/cozy-weapons/w34_shadow_eclipse_scythe.webp') },
  { id: 'w35_dragon_sovereign_glaive', name: 'Dragon Sovereign Glaive', category: 'mythic', rarity: 5, atkBonus: '+64 ATK', passive: 'Jade Fury', color: '#10B981', sprite: require('../../../assets/game/cozy-weapons/w35_dragon_sovereign_glaive.webp') },
  { id: 'w36_void_shuriken_halo', name: 'Void Shuriken Halo', category: 'mythic', rarity: 5, atkBonus: '+60 ATK', passive: 'Star Orbit', color: '#818CF8', sprite: require('../../../assets/game/cozy-weapons/w36_void_shuriken_halo.webp') },
  { id: 'w37_phoenix_feather_fan', name: 'Phoenix Feather Fan', category: 'mythic', rarity: 5, atkBonus: '+59 ATK', passive: 'Rebirth Heal', color: '#F97316', sprite: require('../../../assets/game/cozy-weapons/w37_phoenix_feather_fan.webp') },
  { id: 'w38_thunderbolt_twin_blades', name: 'Thunderbolt Twin Blades', category: 'mythic', rarity: 5, atkBonus: '+66 ATK', passive: 'Storm Barrage', color: '#38BDF8', sprite: require('../../../assets/game/cozy-weapons/w38_thunderbolt_twin_blades.webp') },
  { id: 'w39_celestial_lotus_hammer', name: 'Celestial Lotus Hammer', category: 'mythic', rarity: 5, atkBonus: '+68 ATK', passive: 'Radiant Slam', color: '#F472B6', sprite: require('../../../assets/game/cozy-weapons/w39_celestial_lotus_hammer.webp') },
  { id: 'w40_akuma_crown_blade', name: 'Akuma Crown Blade', category: 'mythic', rarity: 5, atkBonus: '+75 ATK', passive: 'Raid Slayer 2×', color: '#F43F5E', sprite: require('../../../assets/game/cozy-weapons/w40_akuma_crown_blade.webp') },
];
