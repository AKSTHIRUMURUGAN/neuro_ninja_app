import { getDatabase } from '../database/database';
import { walletService } from '../wallet/wallet-service';
import type {
  DailyVillain,
  WeeklyVillain,
  CombatLog,
  ActionSource,
  DamageResult,
  PlayerRpgProfile,
} from './villain-types';

const DAILY_BOSS_ROSTER = [
  {
    name: 'Chronos the Time-Eater',
    title: 'Archon of Infinite Reels',
    description: 'Feeds on fragmented attention, short clips, and mindless doomscrolling.',
    avatarSymbol: 'timer-sand-full',
    themeColor: '#EF4444',
    element: 'focus' as const,
    maxHp: 500,
    coinsBounty: 180,
    xpBounty: 400,
  },
  {
    name: 'Slothmor the Bed-Lurker',
    title: 'Spectre of Low Energy',
    description: 'Entraps willpower under heavy blankets and whispers "do it tomorrow".',
    avatarSymbol: 'bed',
    themeColor: '#8B5CF6',
    element: 'vitality' as const,
    maxHp: 450,
    coinsBounty: 150,
    xpBounty: 350,
  },
  {
    name: 'Vortex the Distraction Hydra',
    title: 'Multi-Tabbed Chimera',
    description: 'Sprouts two new impulse heads every time you open a quick social notification.',
    avatarSymbol: 'creation',
    themeColor: '#EC4899',
    element: 'discipline' as const,
    maxHp: 600,
    coinsBounty: 200,
    xpBounty: 450,
  },
  {
    name: 'Siren of the Algorithmic Feed',
    title: 'Enchantress of Dopamine Traps',
    description: 'Calculates seductive notifications and micro-rewards to break your flow state.',
    avatarSymbol: 'fire',
    themeColor: '#F59E0B',
    element: 'mind' as const,
    maxHp: 520,
    coinsBounty: 170,
    xpBounty: 380,
  },
  {
    name: 'Gorgon of Procrastination',
    title: 'Titan of the Unstarted Task',
    description: 'Turns urgent, meaningful projects into stone through fear and delay.',
    avatarSymbol: 'shield-alert',
    themeColor: '#3B82F6',
    element: 'discipline' as const,
    maxHp: 580,
    coinsBounty: 190,
    xpBounty: 420,
  },
  {
    name: 'Shadow Beast of Impulse',
    title: 'Stalker of Midnight Feeds',
    description: 'Strikes when willpower is tired, lunging with dark-rush dopamine cravings.',
    avatarSymbol: 'wolf',
    themeColor: '#9333EA',
    element: 'focus' as const,
    maxHp: 540,
    coinsBounty: 185,
    xpBounty: 410,
  },
];

class VillainEngine {
  /**
   * Retrieves player RPG loadout, shield durability, and equippable weapon
   */
  async getPlayerRpgProfile(): Promise<PlayerRpgProfile> {
    const db = await getDatabase();

    // 1. Shield HP
    const shieldRow = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM lifeos_state WHERE key = 'player_shield_hp'"
    );
    const shieldHp = shieldRow ? parseInt(shieldRow.value_json, 10) : 100;

    // 2. Soul shards
    const shardRow = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM lifeos_state WHERE key = 'player_soul_shards'"
    );
    const soulShards = shardRow ? parseInt(shardRow.value_json, 10) : 0;

    // 3. Vanquished counts
    const dailyCountRow = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) as count FROM daily_villains WHERE status = 'defeated'"
    );
    const weeklyCountRow = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) as count FROM weekly_villains WHERE status = 'defeated'"
    );

    // 4. Equipped weapon and health from unified RPG state
    const rpgRow = await db.getFirstAsync<{
      current_hp: number;
      max_hp: number;
      equipped_weapon_id: string;
      sentry_gate_durability: number;
      sentry_gate_max: number;
    }>('SELECT current_hp, max_hp, equipped_weapon_id, sentry_gate_durability, sentry_gate_max FROM player_rpg_state WHERE id = ?', ['current_player']);

    let weapon = {
      name: 'Bamboo Shinai',
      multiplier: 1.2,
      icon: 'sword',
    };

    if (rpgRow) {
      const weaponRow = await db.getFirstAsync<{ name: string; multiplier: number; icon: string }>(
        'SELECT name, multiplier, icon FROM weapons_catalog WHERE weapon_id = ?',
        [rpgRow.equipped_weapon_id]
      );
      if (weaponRow) {
        weapon = {
          name: weaponRow.name,
          multiplier: weaponRow.multiplier,
          icon: weaponRow.icon,
        };
      }
    }

    return {
      shieldHp,
      maxShieldHp: 100,
      isShieldBroken: shieldHp <= 0,
      equippedWeapon: weapon,
      soulShards,
      vanquishedDailyCount: dailyCountRow?.count || 0,
      vanquishedWeeklyCount: weeklyCountRow?.count || 0,
    };
  }

  /**
   * Get active Daily Villain, auto-rotating if date changed
   */
  async getActiveDailyVillain(): Promise<DailyVillain | null> {
    const db = await getDatabase();
    const today = new Date().toISOString().split('T')[0];

    let row = await db.getFirstAsync<{
      id: string;
      name: string;
      title: string;
      description: string;
      avatar_symbol: string;
      theme_color: string;
      element: string;
      max_hp: number;
      current_hp: number;
      attack_power: number;
      status: string;
      day_date: string;
      coins_bounty: number;
      xp_bounty: number;
      loot_item_id: string | null;
      created_at: string;
    }>('SELECT * FROM daily_villains WHERE day_date = ? ORDER BY created_at DESC LIMIT 1', [today]);

    if (!row) {
      // Rotate boss for today
      const template = DAILY_BOSS_ROSTER[Math.floor(Math.random() * DAILY_BOSS_ROSTER.length)];
      const id = 'villain_daily_' + today;
      const now = new Date().toISOString();

      await db.runAsync(
        `INSERT INTO daily_villains (
          id, name, title, description, avatar_symbol, theme_color, element,
          max_hp, current_hp, attack_power, status, day_date, coins_bounty, xp_bounty, loot_item_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
        [
          id,
          template.name,
          template.title,
          template.description,
          template.avatarSymbol,
          template.themeColor,
          template.element,
          template.maxHp,
          template.maxHp,
          35,
          today,
          template.coinsBounty,
          template.xpBounty,
          'item_soul_shard',
          now,
        ]
      );

      row = await db.getFirstAsync('SELECT * FROM daily_villains WHERE id = ?', [id]);
    }

    if (!row) return null;

    // Boss Enrage check: If local time >= 20:00 (8 PM) and boss is active
    const currentHour = new Date().getHours();
    const isEnraged = currentHour >= 20 && row.status === 'active';

    return {
      id: row.id,
      name: row.name,
      title: row.title,
      description: row.description,
      avatarSymbol: row.avatar_symbol,
      themeColor: isEnraged ? '#EF4444' : row.theme_color,
      element: row.element as any,
      maxHp: row.max_hp,
      currentHp: row.current_hp,
      attackPower: isEnraged ? row.attack_power * 2 : row.attack_power,
      status: row.status as any,
      dayDate: row.day_date,
      coinsBounty: isEnraged ? row.coins_bounty * 2 : row.coins_bounty,
      xpBounty: isEnraged ? row.xp_bounty * 2 : row.xp_bounty,
      lootItemId: row.loot_item_id ?? undefined,
      isEnraged,
      createdAt: row.created_at,
    };
  }

  /**
   * Get active Weekly Raid Titan
   */
  async getActiveWeeklyVillain(): Promise<WeeklyVillain | null> {
    const db = await getDatabase();
    let row = await db.getFirstAsync<{
      id: string;
      name: string;
      title: string;
      description: string;
      avatar_symbol: string;
      theme_color: string;
      element: string;
      max_hp: number;
      current_hp: number;
      phase: number;
      week_id: string;
      status: string;
      coins_bounty: number;
      xp_bounty: number;
      trophy_title: string;
      created_at: string;
    }>('SELECT * FROM weekly_villains ORDER BY created_at DESC LIMIT 1');

    if (!row) {
      const now = new Date();
      const weekId = `${now.getFullYear()}-W${Math.ceil(now.getDate() / 7)}`;
      const id = 'raid_' + weekId;

      await db.runAsync(
        `INSERT INTO weekly_villains (
          id, name, title, description, avatar_symbol, theme_color, element,
          max_hp, current_hp, phase, week_id, status, coins_bounty, xp_bounty, trophy_title, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'active', ?, ?, ?, ?)`,
        [
          id,
          'Akuma the Flow Devourer',
          'Colossus of Procrastination',
          'Ancient multi-phase world boss feeding on abandoned resolutions.',
          'skull',
          '#DC2626',
          'discipline',
          2500,
          2500,
          weekId,
          1000,
          2500,
          'Slayer of Akuma Trophy',
          now.toISOString(),
        ]
      );
      row = await db.getFirstAsync('SELECT * FROM weekly_villains WHERE id = ?', [id]);
    }

    if (!row) return null;

    const livePhase = getWeeklyTitanPhase(row.current_hp, row.max_hp);

    return {
      id: row.id,
      name: row.name,
      title: row.title,
      description: row.description,
      avatarSymbol: row.avatar_symbol,
      themeColor: row.theme_color,
      element: row.element as any,
      maxHp: row.max_hp,
      currentHp: row.current_hp,
      phase: livePhase,
      weekId: row.week_id,
      status: row.status as any,
      coinsBounty: row.coins_bounty,
      xpBounty: row.xp_bounty,
      trophyTitle: row.trophy_title,
      createdAt: row.created_at,
    };
  }

  /**
   * Deal real focus damage to active villains scaled by equipped weapon multiplier.
   * Delegates to unifiedGamificationEngine for unified RPG progression, castle stone, and clan raid impact.
   */
  async dealDamage(source: ActionSource, baseAmount: number, actionName: string): Promise<DamageResult> {
    const { unifiedGamificationEngine } = await import('../gamification/unified-gamification-engine');
    const res = await unifiedGamificationEngine.dealActionDamage(source, baseAmount, actionName);

    const [daily, weekly] = await Promise.all([
      this.getActiveDailyVillain(),
      this.getActiveWeeklyVillain(),
    ]);

    return {
      damageDealt: res.damageDealt,
      weaponMultiplier: res.weaponMultiplier,
      isElementalCrit: res.isElementalCrit,
      dailyDefeated: res.dailyDefeated,
      weeklyDefeated: res.weeklyDefeated,
      dailyRemainingHp: daily?.currentHp ?? 0,
      weeklyRemainingHp: weekly?.currentHp ?? 0,
      coinsEarned: res.coinsEarned,
      xpEarned: res.xpEarned,
      lootItem: res.dailyDefeated ? 'item_soul_shard' : undefined,
    };
  }

  /**
   * Inflict damage on player HP and Castle Sentry Gates when giving up or breaching app
   */
  async takeCounterDamage(amount: number, appName: string): Promise<{ damage: number; logText: string }> {
    const { unifiedGamificationEngine } = await import('../gamification/unified-gamification-engine');
    const penalty = await unifiedGamificationEngine.applyDistractionBreach(appName, `App breach penalty (${amount} dmg)`);
    return {
      damage: penalty.counterDamage,
      logText: penalty.logText,
    };
  }

  /**
   * Repair player shield up to 100 HP
   */
  async repairPlayerShield(amount: number): Promise<number> {
    const db = await getDatabase();
    const player = await this.getPlayerRpgProfile();
    const nextShield = Math.min(100, player.shieldHp + amount);
    const now = new Date().toISOString();

    await db.runAsync(
      "INSERT OR REPLACE INTO lifeos_state (key, value_json, updated_at) VALUES ('player_shield_hp', ?, ?)",
      [nextShield.toString(), now]
    );

    return nextShield;
  }

  /**
   * Repair Focus Shield using Soul Shards (2 shards -> +50 HP).
   */
  async repairShieldWithShards(
    shardCost: number = 2,
    restoreAmount: number = 50
  ): Promise<{ success: boolean; shieldHp: number; soulShards: number }> {
    const db = await getDatabase();
    const player = await this.getPlayerRpgProfile();
    if (player.soulShards < shardCost || player.shieldHp >= player.maxShieldHp) {
      return {
        success: false,
        shieldHp: player.shieldHp,
        soulShards: player.soulShards,
      };
    }

    const nextShards = Math.max(0, player.soulShards - shardCost);
    const nextShield = Math.min(player.maxShieldHp, player.shieldHp + restoreAmount);
    const now = new Date().toISOString();

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        "INSERT OR REPLACE INTO lifeos_state (key, value_json, updated_at) VALUES ('player_soul_shards', ?, ?)",
        [nextShards.toString(), now]
      );
      await db.runAsync(
        "INSERT OR REPLACE INTO lifeos_state (key, value_json, updated_at) VALUES ('player_shield_hp', ?, ?)",
        [nextShield.toString(), now]
      );
    });

    return {
      success: true,
      shieldHp: nextShield,
      soulShards: nextShards,
    };
  }

  /**
   * Fetch vanquished bosses & raid titans grouped for the Bestiary & Trophy Hall.
   */
  async getVanquishedBestiary(): Promise<
    {
      name: string;
      title: string;
      element: 'focus' | 'discipline' | 'mind' | 'vitality';
      themeColor: string;
      defeatsCount: number;
      lastDefeatedAt: string;
      trophyTitle?: string;
      isWeekly: boolean;
    }[]
  > {
    const db = await getDatabase();
    const [dailyRows, weeklyRows] = await Promise.all([
      db.getAllAsync<{
        name: string;
        title: string;
        element: string;
        theme_color: string;
        created_at: string;
      }>("SELECT name, title, element, theme_color, created_at FROM daily_villains WHERE status = 'defeated' ORDER BY created_at DESC"),
      db.getAllAsync<{
        name: string;
        title: string;
        element: string;
        theme_color: string;
        trophy_title: string;
        created_at: string;
      }>("SELECT name, title, element, theme_color, trophy_title, created_at FROM weekly_villains WHERE status = 'defeated' ORDER BY created_at DESC"),
    ]);

    const map = new Map<
      string,
      {
        name: string;
        title: string;
        element: 'focus' | 'discipline' | 'mind' | 'vitality';
        themeColor: string;
        defeatsCount: number;
        lastDefeatedAt: string;
        trophyTitle?: string;
        isWeekly: boolean;
      }
    >();

    for (const r of weeklyRows) {
      const existing = map.get(r.name);
      if (existing) {
        existing.defeatsCount += 1;
      } else {
        map.set(r.name, {
          name: r.name,
          title: r.title,
          element: (r.element as any) || 'discipline',
          themeColor: r.theme_color || '#DC2626',
          defeatsCount: 1,
          lastDefeatedAt: r.created_at,
          trophyTitle: r.trophy_title,
          isWeekly: true,
        });
      }
    }

    for (const r of dailyRows) {
      const existing = map.get(r.name);
      if (existing) {
        existing.defeatsCount += 1;
      } else {
        map.set(r.name, {
          name: r.name,
          title: r.title,
          element: (r.element as any) || 'focus',
          themeColor: r.theme_color || '#EF4444',
          defeatsCount: 1,
          lastDefeatedAt: r.created_at,
          isWeekly: false,
        });
      }
    }

    return Array.from(map.values());
  }

  /**
   * Fetch combat history logs
   */
  async getCombatLogs(limit: number = 30): Promise<CombatLog[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      villain_id: string;
      villain_type: string;
      action_source: string;
      damage_dealt: number;
      counter_damage: number;
      log_text: string;
      created_at: string;
    }>('SELECT * FROM villain_combat_logs ORDER BY created_at DESC LIMIT ?', [limit]);

    return rows.map((r) => ({
      id: r.id,
      villainId: r.villain_id,
      villainType: r.villain_type as any,
      actionSource: r.action_source as any,
      damageDealt: r.damage_dealt,
      counterDamage: r.counter_damage,
      logText: r.log_text,
      createdAt: r.created_at,
    }));
  }
}

export function getWeeklyTitanPhase(currentHp: number, maxHp: number): 1 | 2 | 3 {
  const percent = maxHp > 0 ? (currentHp / maxHp) * 100 : 0;
  if (percent > 66) return 1;
  if (percent > 33) return 2;
  return 3;
}

export function getPhaseModifier(
  phase: 1 | 2 | 3,
  source?: ActionSource
): { multiplier: number; title: string; hint: string; color: string } {
  switch (phase) {
    case 1:
      return {
        multiplier: source === 'habit' || source === 'task' ? 1.5 : 1.0,
        title: '🛡️ PHASE 1: OBSIDIAN ARMOR',
        hint: 'Habits & tasks deal 1.5x Armor-Piercing DMG!',
        color: '#38BDF8',
      };
    case 2:
      return {
        multiplier: source === 'pomodoro' ? 2.0 : 1.0,
        title: '⚡ PHASE 2: VOID STORM',
        hint: 'Pomodoro Deep Work deals 2.0x Critical DMG!',
        color: '#A855F7',
      };
    case 3:
      return {
        multiplier: 2.5,
        title: '🔥 PHASE 3: ENRAGED COLOSSUS',
        hint: 'Frenzy active! All clan attacks deal 2.5x DMG!',
        color: '#EF4444',
      };
  }
}

export const villainEngine = new VillainEngine();
