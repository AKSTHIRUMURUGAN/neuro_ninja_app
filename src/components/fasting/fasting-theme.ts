import type { NinjaThemeTokens } from '../../constants/theme';

export type FastingModeId = '16:8' | '18:6' | '24h';

export interface FastingModeMeta {
  id: FastingModeId;
  label: string;
  tag: string;
  hours: number;
  accent: string;
  bgLight: string;
  bgDark: string;
}

export const FASTING_MODES: FastingModeMeta[] = [
  {
    id: '16:8',
    label: '16:8',
    tag: 'Beginner',
    hours: 16,
    accent: '#14B8A6',
    bgLight: '#E5F7F2',
    bgDark: 'rgba(20, 184, 166, 0.16)',
  },
  {
    id: '18:6',
    label: '18:6',
    tag: 'Fat Burn',
    hours: 18,
    accent: '#F97316',
    bgLight: '#FFF0E2',
    bgDark: 'rgba(249, 115, 22, 0.16)',
  },
  {
    id: '24h',
    label: '24h',
    tag: 'Autophagy',
    hours: 24,
    accent: '#8B5CF6',
    bgLight: '#EFE9FE',
    bgDark: 'rgba(139, 92, 246, 0.18)',
  },
];

export interface AutophagyStageDef {
  id: string;
  minHours: number;
  maxHours: number;
  rangeLabel: string;
  title: string;
  subtitle: string;
  accent: string;
  icon: 'restaurant-outline' | 'trending-down-outline' | 'flame-outline' | 'flash-outline' | 'sparkles-outline';
  kageMood: 'waving' | 'curious' | 'cheering' | 'focused' | 'proud';
  kageNote: string;
}

export const AUTOPHAGY_STAGES: AutophagyStageDef[] = [
  {
    id: 'digestion',
    minHours: 0,
    maxHours: 4,
    rangeLabel: '0–4h',
    title: 'Digestion & Anabolic',
    subtitle: 'Insulin elevated, breaking down nutrients gently',
    accent: '#14B8A6',
    icon: 'restaurant-outline',
    kageMood: 'waving',
    kageNote: 'Cozy full belly — slow calm breathing.',
  },
  {
    id: 'insulin_fall',
    minHours: 4,
    maxHours: 8,
    rangeLabel: '4–8h',
    title: 'Insulin Fall',
    subtitle: 'Blood sugar normalizes, glucagon rises smoothly',
    accent: '#0EA5E9',
    icon: 'trending-down-outline',
    kageMood: 'curious',
    kageNote: 'Quick yawn, then fresh energy arrives!',
  },
  {
    id: 'fat_burn',
    minHours: 8,
    maxHours: 12,
    rangeLabel: '8–12h',
    title: 'Fat Oxidation',
    subtitle: 'Glycogen tapped out, burning stored fat for fuel',
    accent: '#F97316',
    icon: 'flame-outline',
    kageMood: 'cheering',
    kageNote: 'Fat burn engine lit — sip water & stay light!',
  },
  {
    id: 'ketosis',
    minHours: 12,
    maxHours: 16,
    rangeLabel: '12–16h',
    title: 'Ketosis Zone',
    subtitle: 'Clean ketones rising for crisp mental focus',
    accent: '#EAB308',
    icon: 'flash-outline',
    kageMood: 'focused',
    kageNote: 'Sharp mind mode — golden focus glow!',
  },
  {
    id: 'autophagy',
    minHours: 16,
    maxHours: 24,
    rangeLabel: '16–24h',
    title: 'Cellular Autophagy',
    subtitle: 'Damaged cells recycled into fresh cellular energy',
    accent: '#8B5CF6',
    icon: 'sparkles-outline',
    kageMood: 'proud',
    kageNote: 'Deep clean mode — luminous calm aura.',
  },
];

export function getActiveAutophagyStage(elapsedHours: number): AutophagyStageDef {
  for (let i = AUTOPHAGY_STAGES.length - 1; i >= 0; i -= 1) {
    if (elapsedHours >= AUTOPHAGY_STAGES[i].minHours) return AUTOPHAGY_STAGES[i];
  }
  return AUTOPHAGY_STAGES[0];
}

export function getFastingPalette(theme: NinjaThemeTokens) {
  if (theme.isDark) {
    return {
      canvas: theme.bg,
      card: theme.glassSurface ?? theme.card,
      ink: theme.textPrimary,
      muted: theme.textSecondary,
      border: theme.cardBorder,
    };
  }
  return {
    canvas: '#FFF8F0',
    card: '#FFFFFF',
    ink: '#4A3B52',
    muted: '#6B5B73',
    border: '#DDF2EB',
  };
}
