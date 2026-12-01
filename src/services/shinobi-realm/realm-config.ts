import type { FightingStyle, RealmAttributes } from './realm-types';

export interface AttributeMeta {
  key: keyof RealmAttributes;
  label: string;
  sourceLabel: string;
  color: string;
  icon: string;
}

export const REALM_ATTRIBUTE_META: AttributeMeta[] = [
  { key: 'focus', label: 'Focus', sourceLabel: 'Pomodoro & Mindful Gates', color: '#3B82F6', icon: 'target' },
  { key: 'discipline', label: 'Discipline', sourceLabel: 'Habits, Tasks & Routines', color: '#10B981', icon: 'shield-check' },
  { key: 'vitality', label: 'Vitality', sourceLabel: 'Hydration, Fasting & Body', color: '#EF4444', icon: 'heart-pulse' },
  { key: 'intelligence', label: 'Intelligence', sourceLabel: 'Brain Games & Learning', color: '#8B5CF6', icon: 'brain' },
  { key: 'wisdom', label: 'Wisdom', sourceLabel: 'Breathwork & Check-ins', color: '#06B6D4', icon: 'meditation' },
  { key: 'financialMastery', label: 'Financial Mastery', sourceLabel: 'Budget & Savings Discipline', color: '#F59E0B', icon: 'cash-check' },
];

export const FIGHTING_STYLES: { id: FightingStyle; name: string; focus: string; color: string }[] = [
  { id: 'shadow', name: 'Shadow Style', focus: 'Evasion, counter & precision', color: '#6366F1' },
  { id: 'lightning', name: 'Lightning Style', focus: 'Speed, combo & initiative', color: '#F59E0B' },
  { id: 'flame', name: 'Flame Style', focus: 'Burst damage & boss pressure', color: '#EF4444' },
  { id: 'wind', name: 'Wind Style', focus: 'Stamina efficiency & defense', color: '#10B981' },
];

export function attributeXpRequired(level: number): number {
  return Math.round(150 * Math.pow(Math.max(1, level), 1.35));
}

export function computeAttributeLevel(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
} {
  let level = 1;
  let remaining = Math.max(0, xp);
  while (remaining >= attributeXpRequired(level)) {
    remaining -= attributeXpRequired(level);
    level += 1;
  }
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: attributeXpRequired(level),
  };
}
