import { getDatabase } from '../database/database';

export type MedalRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type MedalLadder = 'water' | 'sleep' | 'focus' | 'finance';

export interface GlassMedalDefinition {
  id: string;
  ladder: MedalLadder;
  rarity: MedalRarity;
  title: string;
  description: string;
  thresholdDays: number;
  icon: string;
}

export interface UnlockedGlassMedal extends GlassMedalDefinition {
  unlockedAt: string;
}

export const GLASS_MEDAL_CATALOG: GlassMedalDefinition[] = [
  // Water Ladder
  { id: 'medal_water_common', ladder: 'water', rarity: 'common', title: 'First Sip', description: 'Log your first glass of water', thresholdDays: 1, icon: 'water' },
  { id: 'medal_water_rare', ladder: 'water', rarity: 'rare', title: 'Dewy Glow', description: 'Hit water goal 3 days in a row', thresholdDays: 3, icon: 'cup-water' },
  { id: 'medal_water_epic', ladder: 'water', rarity: 'epic', title: 'Hydration Shinobi', description: '7-day hydration streak', thresholdDays: 7, icon: 'waves' },
  { id: 'medal_water_legendary', ladder: 'water', rarity: 'legendary', title: 'Ocean Soul', description: '30 days of steady hydration', thresholdDays: 30, icon: 'dolphin' },
  { id: 'medal_water_mythic', ladder: 'water', rarity: 'mythic', title: 'Mythic Tide', description: '200 hydrated days', thresholdDays: 200, icon: 'crown' },

  // Sleep Ladder
  { id: 'medal_sleep_common', ladder: 'sleep', rarity: 'common', title: 'Rested Cub', description: 'Log 1 restful night', thresholdDays: 1, icon: 'weather-night' },
  { id: 'medal_sleep_rare', ladder: 'sleep', rarity: 'rare', title: 'Moonlight', description: '3 consistent sleep nights', thresholdDays: 3, icon: 'moon-waning-crescent' },
  { id: 'medal_sleep_epic', ladder: 'sleep', rarity: 'epic', title: 'Dream Keeper', description: '7 nights on schedule', thresholdDays: 7, icon: 'sleep' },
  { id: 'medal_sleep_legendary', ladder: 'sleep', rarity: 'legendary', title: 'Night Owl Tamed', description: '30 nights of wind-down', thresholdDays: 30, icon: 'star-crescent' },
  { id: 'medal_sleep_mythic', ladder: 'sleep', rarity: 'mythic', title: 'Zen Sleeper', description: '100 nights of deep rest', thresholdDays: 100, icon: 'shimmer' },

  // Focus / Shield Ladder
  { id: 'medal_focus_common', ladder: 'focus', rarity: 'common', title: 'First Gate', description: 'Complete 1 focus session', thresholdDays: 1, icon: 'shield-check' },
  { id: 'medal_focus_rare', ladder: 'focus', rarity: 'rare', title: 'Steady Blade', description: '3-day focus streak', thresholdDays: 3, icon: 'sword' },
  { id: 'medal_focus_epic', ladder: 'focus', rarity: 'epic', title: 'Iron Will', description: '7-day focus streak', thresholdDays: 7, icon: 'shield-lock' },
  { id: 'medal_focus_legendary', ladder: 'focus', rarity: 'legendary', title: 'Shadow Master', description: '30 days of guarded focus', thresholdDays: 30, icon: 'ninja' },
  { id: 'medal_focus_mythic', ladder: 'focus', rarity: 'mythic', title: 'Mythic Ronin', description: '100 days of mastery', thresholdDays: 100, icon: 'trophy-award' },

  // Finance / No-Spend Ladder
  { id: 'medal_finance_common', ladder: 'finance', rarity: 'common', title: 'Mindful Rupee', description: 'Log or review 1 day', thresholdDays: 1, icon: 'wallet' },
  { id: 'medal_finance_rare', ladder: 'finance', rarity: 'rare', title: 'Wallet Guard', description: '3 mindful spend days', thresholdDays: 3, icon: 'piggy-bank' },
  { id: 'medal_finance_epic', ladder: 'finance', rarity: 'epic', title: 'Vault Keeper', description: '7 days under budget', thresholdDays: 7, icon: 'safe' },
  { id: 'medal_finance_legendary', ladder: 'finance', rarity: 'legendary', title: 'Gold Sensei', description: '30 mindful finance days', thresholdDays: 30, icon: 'gold' },
  { id: 'medal_finance_mythic', ladder: 'finance', rarity: 'mythic', title: 'Mythic Steward', description: '100 days of financial calm', thresholdDays: 100, icon: 'diamond-stone' },
];

export async function getUnlockedGlassMedals(): Promise<UnlockedGlassMedal[]> {
  try {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      badge_id: string;
      unlocked_at: string;
    }>("SELECT badge_id, unlocked_at FROM ninja_badges WHERE badge_id LIKE 'medal_%' ORDER BY unlocked_at DESC");

    const map = new Map(rows.map((r) => [r.badge_id, r.unlocked_at]));
    return GLASS_MEDAL_CATALOG.filter((m) => map.has(m.id)).map((m) => ({
      ...m,
      unlockedAt: map.get(m.id)!,
    }));
  } catch {
    return [];
  }
}

export async function unlockGlassMedal(medalId: string): Promise<GlassMedalDefinition | null> {
  const def = GLASS_MEDAL_CATALOG.find((m) => m.id === medalId);
  if (!def) return null;

  try {
    const db = await getDatabase();
    const existing = await db.getFirstAsync<{ badge_id: string }>(
      'SELECT badge_id FROM ninja_badges WHERE badge_id = ?',
      medalId
    );
    if (existing) return null;

    await db.runAsync(
      `INSERT OR IGNORE INTO ninja_badges (badge_id, domain, title, description, icon, unlocked_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [def.id, def.ladder, def.title, def.description, def.icon, new Date().toISOString()]
    );
    return def;
  } catch {
    return null;
  }
}
