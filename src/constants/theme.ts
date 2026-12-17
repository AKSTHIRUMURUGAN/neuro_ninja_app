import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0F172A',
    textSecondary: '#64748B',
    textMuted: '#94A3B8',
    background: '#F8FAFC',
    backgroundElement: '#EDF2F7',
    backgroundSelected: '#E2E8F0',
    card: '#FFFFFF',
    cardBorder: '#E2E8F0',
    primary: '#10B981',
    primaryDark: '#059669',
    primaryLight: '#D1FAE5',
    accent: '#6366F1',
    danger: '#EF4444',
    warning: '#F59E0B',
  },
  dark: {
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    background: '#070A11',
    backgroundElement: '#0F172A',
    backgroundSelected: '#1E293B',
    card: '#0D1526',
    cardBorder: 'rgba(255, 255, 255, 0.08)',
    primary: '#10B981',
    primaryDark: '#047857',
    primaryLight: 'rgba(16, 185, 129, 0.15)',
    accent: '#818CF8',
    danger: '#F87171',
    warning: '#FBBF24',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const NinjaPalette = {
  emerald: '#10B981',
  emeraldGlow: 'rgba(16, 185, 129, 0.35)',
  emeraldDark: '#064E3B',
  slateDark: '#070A11',
  bg: '#090D16',
  surface: '#0E1523',
  surfaceElevated: '#162033',
  cardBg: '#0E1523',
  cardBorder: 'rgba(255, 255, 255, 0.07)',
  accentText: '#06120E',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  danger: '#EF4444',
  amber: '#F59E0B',
  cyan: '#06B6D4',
};

export const NinjaRadius = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 16,
  pill: 999,
} as const;

export const NinjaType = {
  tabular: { fontVariant: ['tabular-nums'] as ['tabular-nums'] },
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 48,
  seven: 64,
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const BottomTabInset = Platform.select({ ios: 65, android: 85 }) ?? 75;
export const MaxContentWidth = 800;

export type ThemePresetId =
  | 'shinobi_emerald'
  | 'regain_forest'
  | 'obsidian_crimson'
  | 'cyber_cyan'
  | 'sakura_celebration'
  | 'diwali_ember'
  | 'daylight_clean';

export interface NinjaThemeTokens {
  id: ThemePresetId;
  name: string;
  tagline: string;
  category: 'default' | 'focus' | 'celebration' | 'light';
  statusBarStyle: 'light' | 'dark';
  bg: string;
  bgAlt: string;
  surface: string;
  surfaceElevated: string;
  card: string;
  cardBorder: string;
  primary: string;
  primaryDark: string;
  primaryText: string;
  primarySoft: string;
  primaryGlow: string;
  accent: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  danger: string;
  warning: string;
  success: string;
  info: string;
  tabBarBg: string;
  tabBorder: string;
  tabActive: string;
  tabInactive: string;
}

export const THEME_PRESETS: Record<ThemePresetId, NinjaThemeTokens> = {
  shinobi_emerald: {
    id: 'shinobi_emerald',
    name: 'Shinobi Emerald',
    tagline: 'Signature void & neon emerald',
    category: 'default',
    statusBarStyle: 'light',
    bg: '#070A11',
    bgAlt: '#090D16',
    surface: '#0F1829',
    surfaceElevated: '#162238',
    card: '#0E1523',
    cardBorder: 'rgba(255, 255, 255, 0.08)',
    primary: '#00E699',
    primaryDark: '#059669',
    primaryText: '#070A11',
    primarySoft: 'rgba(0, 230, 153, 0.14)',
    primaryGlow: 'rgba(0, 230, 153, 0.35)',
    accent: '#38BDF8',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    danger: '#EF4444',
    warning: '#F59E0B',
    success: '#10B981',
    info: '#38BDF8',
    tabBarBg: '#0B1220',
    tabBorder: '#1E293B',
    tabActive: '#00E699',
    tabInactive: '#64748B',
  },
  regain_forest: {
    id: 'regain_forest',
    name: 'Regain Forest',
    tagline: 'Calm deep forest & sage green',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#07110B',
    bgAlt: '#0B1911',
    surface: '#112218',
    surfaceElevated: '#183022',
    card: '#101F16',
    cardBorder: 'rgba(134, 239, 172, 0.12)',
    primary: '#22C55E',
    primaryDark: '#15803D',
    primaryText: '#05140A',
    primarySoft: 'rgba(34, 197, 94, 0.15)',
    primaryGlow: 'rgba(34, 197, 94, 0.32)',
    accent: '#86EFAC',
    textPrimary: '#F0FDF4',
    textSecondary: '#A7F3D0',
    textMuted: '#6EE7B7',
    danger: '#EF4444',
    warning: '#FBBF24',
    success: '#22C55E',
    info: '#38BDF8',
    tabBarBg: '#09150E',
    tabBorder: '#1A3323',
    tabActive: '#22C55E',
    tabInactive: '#6B8F78',
  },
  obsidian_crimson: {
    id: 'obsidian_crimson',
    name: 'Obsidian Crimson',
    tagline: 'OLED pure black & crimson edge',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#000000',
    bgAlt: '#09090B',
    surface: '#121216',
    surfaceElevated: '#1C1C22',
    card: '#111115',
    cardBorder: 'rgba(255, 255, 255, 0.09)',
    primary: '#EF4444',
    primaryDark: '#B91C1C',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(239, 68, 68, 0.16)',
    primaryGlow: 'rgba(239, 68, 68, 0.35)',
    accent: '#F59E0B',
    textPrimary: '#FAFAFA',
    textSecondary: '#A1A1AA',
    textMuted: '#71717A',
    danger: '#EF4444',
    warning: '#F59E0B',
    success: '#22C55E',
    info: '#38BDF8',
    tabBarBg: '#050507',
    tabBorder: '#1F1F26',
    tabActive: '#EF4444',
    tabInactive: '#71717A',
  },
  cyber_cyan: {
    id: 'cyber_cyan',
    name: 'Cyber Cyan',
    tagline: 'Midnight grid & electric cyan',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#040B14',
    bgAlt: '#081221',
    surface: '#0D1B2E',
    surfaceElevated: '#152842',
    card: '#0B1728',
    cardBorder: 'rgba(56, 189, 248, 0.16)',
    primary: '#38BDF8',
    primaryDark: '#0284C7',
    primaryText: '#04121E',
    primarySoft: 'rgba(56, 189, 248, 0.15)',
    primaryGlow: 'rgba(56, 189, 248, 0.36)',
    accent: '#A78BFA',
    textPrimary: '#F0F9FF',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    danger: '#F43F5E',
    warning: '#FBBF24',
    success: '#10B981',
    info: '#38BDF8',
    tabBarBg: '#06101E',
    tabBorder: '#162A45',
    tabActive: '#38BDF8',
    tabInactive: '#64748B',
  },
  sakura_celebration: {
    id: 'sakura_celebration',
    name: 'Sakura Festival',
    tagline: 'Celebration plum, blossom & gold',
    category: 'celebration',
    statusBarStyle: 'light',
    bg: '#130A18',
    bgAlt: '#1B0F22',
    surface: '#24142E',
    surfaceElevated: '#311B3E',
    card: '#1F1128',
    cardBorder: 'rgba(244, 114, 182, 0.18)',
    primary: '#F472B6',
    primaryDark: '#DB2777',
    primaryText: '#1A0714',
    primarySoft: 'rgba(244, 114, 182, 0.16)',
    primaryGlow: 'rgba(244, 114, 182, 0.36)',
    accent: '#FBBF24',
    textPrimary: '#FDF2F8',
    textSecondary: '#E9D5FF',
    textMuted: '#A78BFA',
    danger: '#FB7185',
    warning: '#FBBF24',
    success: '#34D399',
    info: '#38BDF8',
    tabBarBg: '#160B1D',
    tabBorder: '#351D44',
    tabActive: '#F472B6',
    tabInactive: '#9D7BB8',
  },
  diwali_ember: {
    id: 'diwali_ember',
    name: 'Diwali Ember',
    tagline: 'Festive warm gold & lantern glow',
    category: 'celebration',
    statusBarStyle: 'light',
    bg: '#120C07',
    bgAlt: '#1A110A',
    surface: '#24180E',
    surfaceElevated: '#312113',
    card: '#1E140B',
    cardBorder: 'rgba(245, 158, 11, 0.2)',
    primary: '#F59E0B',
    primaryDark: '#D97706',
    primaryText: '#1A0F04',
    primarySoft: 'rgba(245, 158, 11, 0.16)',
    primaryGlow: 'rgba(245, 158, 11, 0.36)',
    accent: '#FB7185',
    textPrimary: '#FFFBEB',
    textSecondary: '#FDE68A',
    textMuted: '#B48C56',
    danger: '#EF4444',
    warning: '#FBBF24',
    success: '#10B981',
    info: '#38BDF8',
    tabBarBg: '#160E08',
    tabBorder: '#382515',
    tabActive: '#F59E0B',
    tabInactive: '#9C7B54',
  },
  daylight_clean: {
    id: 'daylight_clean',
    name: 'Daylight Clean',
    tagline: 'Crisp light mode for bright study',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#F8FAFC',
    bgAlt: '#F1F5F9',
    surface: '#FFFFFF',
    surfaceElevated: '#E2E8F0',
    card: '#FFFFFF',
    cardBorder: '#E2E8F0',
    primary: '#059669',
    primaryDark: '#047857',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(5, 150, 105, 0.12)',
    primaryGlow: 'rgba(5, 150, 105, 0.25)',
    accent: '#4F46E5',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    danger: '#DC2626',
    warning: '#D97706',
    success: '#059669',
    info: '#0284C7',
    tabBarBg: '#FFFFFF',
    tabBorder: '#E2E8F0',
    tabActive: '#059669',
    tabInactive: '#64748B',
  },
};

export const DEFAULT_THEME_ID: ThemePresetId = 'shinobi_emerald';

export const NinjaTypography = {
  hero: { fontSize: 44, fontWeight: '900' as const, letterSpacing: -1, fontFamily: Fonts?.sans },
  h1: { fontSize: 26, fontWeight: '900' as const, letterSpacing: -0.4, fontFamily: Fonts?.sans },
  h2: { fontSize: 20, fontWeight: '800' as const, letterSpacing: -0.2, fontFamily: Fonts?.sans },
  h3: { fontSize: 16, fontWeight: '800' as const, fontFamily: Fonts?.sans },
  title: { fontSize: 15, fontWeight: '700' as const, fontFamily: Fonts?.sans },
  body: { fontSize: 14, fontWeight: '500' as const, lineHeight: 20, fontFamily: Fonts?.sans },
  bodyBold: { fontSize: 14, fontWeight: '700' as const, lineHeight: 20, fontFamily: Fonts?.sans },
  caption: { fontSize: 12, fontWeight: '600' as const, lineHeight: 16, fontFamily: Fonts?.sans },
  badge: { fontSize: 10, fontWeight: '800' as const, letterSpacing: 0.9, fontFamily: Fonts?.sans },
  monoTimer: {
    fontSize: 48,
    fontWeight: '900' as const,
    fontVariant: ['tabular-nums'] as ['tabular-nums'],
    fontFamily: Fonts?.mono,
  },
} as const;

export function buildThemeTokens(
  presetId: ThemePresetId = DEFAULT_THEME_ID,
  customPrimary?: string | null
): NinjaThemeTokens {
  const base = THEME_PRESETS[presetId] ?? THEME_PRESETS.shinobi_emerald;
  if (!customPrimary || !/^#[0-9A-Fa-f]{6}$/.test(customPrimary)) {
    return base;
  }
  return {
    ...base,
    primary: customPrimary,
    tabActive: customPrimary,
    primarySoft: `${customPrimary}26`,
    primaryGlow: `${customPrimary}59`,
  };
}
