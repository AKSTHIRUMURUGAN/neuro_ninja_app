export type GameActionSource =
  | 'habit'
  | 'task'
  | 'pomodoro'
  | 'brain_game'
  | 'vitality_log'
  | 'mindful_gate'
  | 'finance'
  | 'verification'
  | 'daily_training'
  | 'weekly_training'
  | 'pve_battle'
  | 'pvp_match'
  | 'raid_contribution'
  | 'clan_mission';

export type RealmDomain =
  | 'finance'
  | 'health'
  | 'mind'
  | 'focus'
  | 'discipline'
  | 'combat';

export type FightingStyle = 'shadow' | 'lightning' | 'flame' | 'wind';

export interface RealmAttributes {
  focus: number;
  discipline: number;
  vitality: number;
  intelligence: number;
  wisdom: number;
  financialMastery: number;
}

export interface GameActionEvent {
  eventId: string;
  userId: string;
  source: GameActionSource;
  sourceEntityId?: string;
  actionKey: string;
  occurredAt: string;
  timezone: string;
  domain?: RealmDomain;
  baseValue?: number;
  verification: 'system' | 'self' | 'peer' | 'server';
  metadata?: Record<string, string | number | boolean>;
  schemaVersion: 1;
}

export interface RealmFeatureFlags {
  social_realm_enabled: boolean;
  realm_home_enabled: boolean;
  realm_training_enabled: boolean;
  realm_land_editor_enabled: boolean;
  realm_inventory_v2_enabled: boolean;
  realm_battle_v2_enabled: boolean;
  realm_ranked_pvp_enabled: boolean;
  realm_raids_enabled: boolean;
  realm_clan_capital_enabled: boolean;
}

export const DEFAULT_REALM_FLAGS: RealmFeatureFlags = {
  social_realm_enabled: true,
  realm_home_enabled: true,
  realm_training_enabled: true,
  realm_land_editor_enabled: false,
  realm_inventory_v2_enabled: false,
  realm_battle_v2_enabled: false,
  realm_ranked_pvp_enabled: false,
  realm_raids_enabled: false,
  realm_clan_capital_enabled: false,
};
