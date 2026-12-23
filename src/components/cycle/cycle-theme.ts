import type { NinjaThemeTokens } from '../../constants/theme';

export type CozyCyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';

export interface PhaseVisualMeta {
  id: CozyCyclePhase;
  label: string;
  modeTitle: string;
  bgLight: string;
  bgDark: string;
  accent: string;
  ringColor: string;
  borderLight: string;
  mood: 'sad' | 'cheering' | 'proud' | 'waving';
  icon: 'water-outline' | 'leaf-outline' | 'flower-outline' | 'cafe-outline';
}

export const COZY_CYCLE_PHASES: Record<CozyCyclePhase, PhaseVisualMeta> = {
  menstrual: {
    id: 'menstrual',
    label: 'Menstrual',
    modeTitle: 'Rest Mode',
    bgLight: '#FFE3E6',
    bgDark: 'rgba(255, 107, 129, 0.16)',
    accent: '#E06478',
    ringColor: '#FF8599',
    borderLight: '#FFC9D1',
    mood: 'sad',
    icon: 'water-outline',
  },
  follicular: {
    id: 'follicular',
    label: 'Follicular',
    modeTitle: 'New Energy',
    bgLight: '#E2F5E9',
    bgDark: 'rgba(16, 185, 129, 0.16)',
    accent: '#2B9B64',
    ringColor: '#4ADE80',
    borderLight: '#BFE8CD',
    mood: 'cheering',
    icon: 'leaf-outline',
  },
  ovulation: {
    id: 'ovulation',
    label: 'Ovulation',
    modeTitle: 'Glow Mode',
    bgLight: '#FFF3C4',
    bgDark: 'rgba(245, 158, 11, 0.18)',
    accent: '#C98A12',
    ringColor: '#FACC15',
    borderLight: '#FFE499',
    mood: 'proud',
    icon: 'flower-outline',
  },
  luteal: {
    id: 'luteal',
    label: 'Luteal',
    modeTitle: 'Slow Down',
    bgLight: '#FFE8D1',
    bgDark: 'rgba(249, 115, 22, 0.16)',
    accent: '#D46E2A',
    ringColor: '#FB923C',
    borderLight: '#FFD3AA',
    mood: 'waving',
    icon: 'cafe-outline',
  },
};

export function getCyclePalette(theme: NinjaThemeTokens) {
  if (theme.isDark) {
    return {
      canvas: theme.bg,
      card: theme.glassSurface ?? theme.card,
      ink: theme.textPrimary,
      muted: theme.textSecondary,
      border: theme.cardBorder,
      ctaStart: '#FF9A8B',
      ctaEnd: '#FF6B81',
      ctaText: '#FFFFFF',
    };
  }
  return {
    canvas: '#FFF8F0',
    card: '#FFFFFF',
    ink: '#4A3B52',
    muted: '#7B6985',
    border: '#FFE8D1',
    ctaStart: '#FF9A8B',
    ctaEnd: '#FF6B81',
    ctaText: '#FFFFFF',
  };
}

export function resolveCozyPhase(raw?: string): CozyCyclePhase {
  const key = (raw || '').toLowerCase();
  if (key.includes('menst')) return 'menstrual';
  if (key.includes('foll')) return 'follicular';
  if (key.includes('ovul')) return 'ovulation';
  return 'luteal';
}
