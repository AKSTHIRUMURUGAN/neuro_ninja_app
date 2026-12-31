import '../global.css';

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
  | 'ink_night_teal'
  | 'cozy_clay_ninja'
  | 'calm_mind_lavender'
  | 'energy_streak_orange'
  | 'fresh_health_mint'
  | 'money_gold_trust'
  | 'focus_deep_violet_dark'
  | 'cute_pink_self_care'
  | 'ocean_study_blue'
  | 'nature_forest_growth'
  | 'premium_black_gold'
  | 'electric_violet_glass'
  | 'pastel_planner'
  | 'sage_glass'
  | 'charcoal_ember'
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
  secondary?: string;
  reward?: string;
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
  bgGradient?: readonly [string, string, string];
  chartColors?: readonly string[];
  cardRadius?: number;
  cardBorderWidth?: number;
  buttonRadius?: number;
  buttonShadowColor?: string;
  bestFor?: string;
  psychology?: string;
  dailyUse?: string;
  feeling?: string;
  inspiration?: string;
  typographyHint?: string;
  recommendedBadge?: string;
  isDark?: boolean;
  glassSurface?: string;
  glassSheetSurface?: string;
  glassChipBg?: string;
  cardGlossStart?: string;
  cardGlossEnd?: string;
  cardHighlightBorder?: string;
  cardTopRim?: string;
  ambientGlow?: string;
  buttonShadowDark?: string;
  blobColors?: readonly [string, string, string];
  moduleColors?: {
    tasks: string;
    habits: string;
    water: string;
    sleep: string;
    focus: string;
    wallet: string;
    health: string;
  };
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
  ink_night_teal: {
    id: 'ink_night_teal',
    name: 'Ink Night Teal',
    tagline: 'Eye-safe warm paper text & calm teal',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#0D1117',
    bgAlt: '#161D27',
    surface: '#161D27',
    surfaceElevated: '#1E2836',
    card: '#161D27',
    cardBorder: 'rgba(244, 239, 230, 0.09)',
    primary: '#2DD4A8',
    primaryDark: '#1FA37F',
    primaryText: '#0D1117',
    primarySoft: 'rgba(45, 212, 168, 0.14)',
    primaryGlow: 'rgba(45, 212, 168, 0.32)',
    accent: '#8B7CF6',
    secondary: '#8B7CF6',
    reward: '#F5B544',
    textPrimary: '#F4EFE6',
    textSecondary: '#C2C9D2',
    textMuted: '#9AA7B4',
    danger: '#FF6B5E',
    warning: '#F5B544',
    success: '#2DD4A8',
    info: '#8B7CF6',
    tabBarBg: '#0D1117',
    tabBorder: 'rgba(244, 239, 230, 0.09)',
    tabActive: '#2DD4A8',
    tabInactive: '#9AA7B4',
    chartColors: ['#2DD4A8', '#8B7CF6', '#F5B544', '#FF6B5E'],
    cardRadius: 24,
    bestFor: 'Night focus, low eye-strain reading, calm control',
    psychology: 'Zero harsh white glare, warm paper contrast',
    dailyUse: 'Night study, AI companion, shield & streak tracking',
    feeling: 'Calm control without eye strain',
    recommendedBadge: 'EYE-SAFE NIGHT',
  },
  cozy_clay_ninja: {
    id: 'cozy_clay_ninja',
    name: 'Cozy Clay Ninja',
    tagline: 'Warm cream, 3D clay & friendly teal',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#FFF8EE',
    bgAlt: '#F1E8D8',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFDF9',
    card: '#FFFFFF',
    cardBorder: '#F1E8D8',
    primary: '#2DD4A8',
    primaryDark: '#1FA37F',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(45, 212, 168, 0.16)',
    primaryGlow: 'rgba(45, 212, 168, 0.35)',
    accent: '#FF7A45',
    secondary: '#8B7CF6',
    reward: '#F5B544',
    textPrimary: '#2B2440',
    textSecondary: '#5B5373',
    textMuted: '#7A748E',
    danger: '#FF6B5E',
    warning: '#F5B544',
    success: '#2DD4A8',
    info: '#8B7CF6',
    tabBarBg: '#FFFFFF',
    tabBorder: '#F1E8D8',
    tabActive: '#2DD4A8',
    tabInactive: '#7A748E',
    chartColors: ['#2DD4A8', '#8B7CF6', '#FF7A45', '#F5B544'],
    cardRadius: 28,
    cardBorderWidth: 2,
    buttonRadius: 999,
    buttonShadowColor: '#1FA37F',
    bestFor: 'Kids, teens, habit building, daily streaks',
    psychology: 'Warmth, safety, playfulness, low pressure',
    dailyUse: 'Morning routine, water, sleep, tasks, streak flame',
    feeling: 'Friendly coach, not strict teacher',
    inspiration: 'Finch, Duolingo, Pok Pok',
    typographyHint: 'Baloo 2 Bold · Nunito SemiBold',
    recommendedBadge: 'RECOMMENDED DEFAULT',
  },
  calm_mind_lavender: {
    id: 'calm_mind_lavender',
    name: 'Calm Mind Lavender',
    tagline: 'Soft lavender, moonlit calm & safety',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#F3F0FF',
    bgAlt: '#E4DEFF',
    surface: '#FFFFFF',
    surfaceElevated: '#FAF8FF',
    card: '#FFFFFF',
    cardBorder: '#E4DEFF',
    primary: '#8B7CF6',
    primaryDark: '#6D5BD0',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(139, 124, 246, 0.16)',
    primaryGlow: 'rgba(139, 124, 246, 0.40)',
    accent: '#FFB3C7',
    secondary: '#B8A7FF',
    reward: '#FFD166',
    textPrimary: '#332B52',
    textSecondary: '#5F5780',
    textMuted: '#857DA3',
    danger: '#FF6B8A',
    warning: '#FFD166',
    success: '#2DD4A8',
    info: '#8B7CF6',
    tabBarBg: '#FFFFFF',
    tabBorder: '#E4DEFF',
    tabActive: '#8B7CF6',
    tabInactive: '#857DA3',
    chartColors: ['#8B7CF6', '#B8A7FF', '#FFB3C7', '#FFD166'],
    cardRadius: 32,
    cardBorderWidth: 1.5,
    buttonRadius: 999,
    buttonShadowColor: '#6D5BD0',
    bestFor: 'Sleep, journal, anxiety relief, focus',
    psychology: 'Calm, trust, emotional safety, night comfort',
    dailyUse: 'Night journal, breathing, sleep timer, mood check',
    feeling: 'Safe hug before sleep',
    inspiration: 'Headspace, Calm, Finch',
    typographyHint: 'Quicksand Bold · Nunito',
    recommendedBadge: 'NIGHT / SLEEP',
  },
  energy_streak_orange: {
    id: 'energy_streak_orange',
    name: 'Energy Streak Orange',
    tagline: 'High-energy flame, urgency & streaks',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#FFF4EC',
    bgAlt: '#FFE1D1',
    surface: '#FFFFFF',
    surfaceElevated: '#FFF9F5',
    card: '#FFFFFF',
    cardBorder: '#FFE1D1',
    primary: '#FF7A45',
    primaryDark: '#D9551E',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(255, 122, 69, 0.16)',
    primaryGlow: 'rgba(255, 122, 69, 0.45)',
    accent: '#2DD4A8',
    secondary: '#FFB347',
    reward: '#FFD166',
    textPrimary: '#3A2418',
    textSecondary: '#6E4C39',
    textMuted: '#96705A',
    danger: '#E85D2A',
    warning: '#FFD166',
    success: '#2DD4A8',
    info: '#FFB347',
    tabBarBg: '#FFFFFF',
    tabBorder: '#FFE1D1',
    tabActive: '#FF7A45',
    tabInactive: '#96705A',
    chartColors: ['#FF7A45', '#FFB347', '#2DD4A8', '#FFD166'],
    cardRadius: 24,
    cardBorderWidth: 2,
    buttonRadius: 999,
    buttonShadowColor: '#D9551E',
    bestFor: 'Habits, workout, challenges, gamification',
    psychology: 'Energy, urgency, action, reward hunger',
    dailyUse: 'Streak save, challenge, boss battle, XP claim',
    feeling: 'Do it now, do not break the chain',
    inspiration: 'Duolingo, Strava, Habitica',
    typographyHint: 'Baloo 2 ExtraBold · Archivo Black',
    recommendedBadge: 'STREAK / REWARD',
  },
  fresh_health_mint: {
    id: 'fresh_health_mint',
    name: 'Fresh Health Mint',
    tagline: 'Clean vitality mint, sky & crisp gloss',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#EEFBF5',
    bgAlt: '#D6F2E6',
    surface: '#FFFFFF',
    surfaceElevated: '#F7FEFB',
    card: '#FFFFFF',
    cardBorder: '#D6F2E6',
    primary: '#18B98A',
    primaryDark: '#0E8F68',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(24, 185, 138, 0.15)',
    primaryGlow: 'rgba(24, 185, 138, 0.35)',
    accent: '#FF6B8A',
    secondary: '#38BDF8',
    reward: '#FFD166',
    textPrimary: '#17352B',
    textSecondary: '#3E6356',
    textMuted: '#6B8A7F',
    danger: '#FF6B8A',
    warning: '#FFD166',
    success: '#18B98A',
    info: '#38BDF8',
    tabBarBg: '#FFFFFF',
    tabBorder: '#D6F2E6',
    tabActive: '#18B98A',
    tabInactive: '#6B8A7F',
    chartColors: ['#18B98A', '#38BDF8', '#FF6B8A', '#FFD166'],
    cardRadius: 28,
    cardBorderWidth: 1.5,
    buttonRadius: 999,
    buttonShadowColor: '#0E8F68',
    bestFor: 'Water, health, body, medicine, vitals',
    psychology: 'Freshness, cleanliness, health, trust',
    dailyUse: 'Water intake, steps, weight, heart rate, medicine',
    feeling: 'Clean body, clear mind',
    inspiration: 'Waterllama, Apple Health, Flo',
    typographyHint: 'Nunito ExtraBold',
  },
  money_gold_trust: {
    id: 'money_gold_trust',
    name: 'Money Gold Trust',
    tagline: 'Wealth gold, deep forest & smart control',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#FFF9EB',
    bgAlt: '#F7E7BE',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFDF7',
    card: '#FFFFFF',
    cardBorder: '#F7E7BE',
    primary: '#F5B544',
    primaryDark: '#C98A1B',
    primaryText: '#33270E',
    primarySoft: 'rgba(245, 181, 68, 0.18)',
    primaryGlow: 'rgba(245, 181, 68, 0.45)',
    accent: '#2DD4A8',
    secondary: '#17352B',
    reward: '#F5B544',
    textPrimary: '#33270E',
    textSecondary: '#635331',
    textMuted: '#8A7A55',
    danger: '#FF6B5E',
    warning: '#F5B544',
    success: '#2DD4A8',
    info: '#17352B',
    tabBarBg: '#FFFFFF',
    tabBorder: '#F7E7BE',
    tabActive: '#F5B544',
    tabInactive: '#8A7A55',
    chartColors: ['#F5B544', '#17352B', '#2DD4A8', '#FF6B5E'],
    cardRadius: 24,
    cardBorderWidth: 1.5,
    buttonRadius: 999,
    buttonShadowColor: '#C98A1B',
    bestFor: 'Finance, wallet, savings, shopping',
    psychology: 'Wealth, trust, control, achievement',
    dailyUse: 'Expense add, savings goal, budget alert, reward coins',
    feeling: 'Rich, smart, in control',
    inspiration: 'CRED, Jupiter, YNAB',
    typographyHint: 'Sora Bold · Inter SemiBold',
  },
  focus_deep_violet_dark: {
    id: 'focus_deep_violet_dark',
    name: 'Focus Deep Violet Dark',
    tagline: 'Pro obsidian violet & neon concentration',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#17132B',
    bgAlt: '#241E42',
    surface: '#241E42',
    surfaceElevated: '#2F2754',
    card: '#241E42',
    cardBorder: 'rgba(255, 255, 255, 0.08)',
    primary: '#8B7CF6',
    primaryDark: '#6D5BD0',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(139, 124, 246, 0.2)',
    primaryGlow: 'rgba(139, 124, 246, 0.55)',
    accent: '#FFD166',
    secondary: '#2DD4A8',
    reward: '#FFD166',
    textPrimary: '#F5F2FF',
    textSecondary: '#C8C0E6',
    textMuted: '#A79EC7',
    danger: '#FF6B5E',
    warning: '#FFD166',
    success: '#2DD4A8',
    info: '#8B7CF6',
    tabBarBg: '#17132B',
    tabBorder: 'rgba(255, 255, 255, 0.08)',
    tabActive: '#8B7CF6',
    tabInactive: '#A79EC7',
    chartColors: ['#8B7CF6', '#2DD4A8', '#FFD166'],
    cardRadius: 24,
    buttonRadius: 20,
    bestFor: 'Deep focus, study, night mode, pro users',
    psychology: 'Depth, intelligence, premium, concentration',
    dailyUse: 'Pomodoro, study room, night focus, AI chat',
    feeling: 'Pro ninja mode ON',
    inspiration: 'Forest, Notion, Arc, Discord',
    typographyHint: 'Sora Bold · Space Grotesk',
    recommendedBadge: 'FOCUS MODE',
  },
  cute_pink_self_care: {
    id: 'cute_pink_self_care',
    name: 'Cute Pink Self-Care',
    tagline: 'Blossom pink, lavender & gentle love',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#FFF0F5',
    bgAlt: '#FFDCE7',
    surface: '#FFFFFF',
    surfaceElevated: '#FFF8FA',
    card: '#FFFFFF',
    cardBorder: '#FFDCE7',
    primary: '#FF6B8A',
    primaryDark: '#E04A6E',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(255, 107, 138, 0.16)',
    primaryGlow: 'rgba(255, 107, 138, 0.40)',
    accent: '#B8A7FF',
    secondary: '#FFB3C7',
    reward: '#FFD166',
    textPrimary: '#4A2436',
    textSecondary: '#784A60',
    textMuted: '#A17388',
    danger: '#E04A6E',
    warning: '#FFD166',
    success: '#2DD4A8',
    info: '#B8A7FF',
    tabBarBg: '#FFFFFF',
    tabBorder: '#FFDCE7',
    tabActive: '#FF6B8A',
    tabInactive: '#A17388',
    chartColors: ['#FF6B8A', '#FFB3C7', '#B8A7FF', '#FFD166'],
    cardRadius: 32,
    cardBorderWidth: 1.5,
    buttonRadius: 999,
    buttonShadowColor: '#E04A6E',
    bestFor: 'Girls, journal, mood, skincare, self-love',
    psychology: 'Softness, love, comfort, emotional bonding',
    dailyUse: 'Mood, gratitude, period, skincare, journal',
    feeling: 'Best friend, not app',
    inspiration: 'Finch, Flo, Daylio, Pinterest',
    typographyHint: 'Baloo 2 · Quicksand SemiBold',
  },
  ocean_study_blue: {
    id: 'ocean_study_blue',
    name: 'Ocean Study Blue',
    tagline: 'Crisp sky blue, clarity & calm study',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#EEF6FF',
    bgAlt: '#D8EBFF',
    surface: '#FFFFFF',
    surfaceElevated: '#F7FBFF',
    card: '#FFFFFF',
    cardBorder: '#D8EBFF',
    primary: '#38BDF8',
    primaryDark: '#1D7FB8',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(56, 189, 248, 0.16)',
    primaryGlow: 'rgba(56, 189, 248, 0.40)',
    accent: '#FFB347',
    secondary: '#2563EB',
    reward: '#2DD4A8',
    textPrimary: '#172B4A',
    textSecondary: '#41597D',
    textMuted: '#6B7F9E',
    danger: '#FF6B5E',
    warning: '#FFB347',
    success: '#2DD4A8',
    info: '#2563EB',
    tabBarBg: '#FFFFFF',
    tabBorder: '#D8EBFF',
    tabActive: '#38BDF8',
    tabInactive: '#6B7F9E',
    chartColors: ['#38BDF8', '#2563EB', '#FFB347', '#2DD4A8'],
    cardRadius: 22,
    cardBorderWidth: 1.5,
    buttonRadius: 999,
    buttonShadowColor: '#1D7FB8',
    bestFor: 'Students, tasks, calendar, productivity',
    psychology: 'Focus, clarity, trust, discipline without fear',
    dailyUse: 'Homework, timetable, exam countdown, tasks',
    feeling: 'Clear plan, zero confusion',
    inspiration: 'Todoist, TickTick, Khan Academy',
    typographyHint: 'Plus Jakarta Sans ExtraBold',
  },
  nature_forest_growth: {
    id: 'nature_forest_growth',
    name: 'Nature Forest Growth',
    tagline: 'Organic sage meadow & steady growth',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#F2F8EC',
    bgAlt: '#DDEBCF',
    surface: '#FFFFFF',
    surfaceElevated: '#F9FCF6',
    card: '#FFFFFF',
    cardBorder: '#DDEBCF',
    primary: '#4C9A4C',
    primaryDark: '#357035',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(76, 154, 76, 0.15)',
    primaryGlow: 'rgba(76, 154, 76, 0.35)',
    accent: '#F5B544',
    secondary: '#8BCB7A',
    reward: '#FF7A45',
    textPrimary: '#24351F',
    textSecondary: '#495E43',
    textMuted: '#71856A',
    danger: '#E85D2A',
    warning: '#F5B544',
    success: '#4C9A4C',
    info: '#8BCB7A',
    tabBarBg: '#FFFFFF',
    tabBorder: '#DDEBCF',
    tabActive: '#4C9A4C',
    tabInactive: '#71856A',
    chartColors: ['#4C9A4C', '#8BCB7A', '#F5B544', '#FF7A45'],
    cardRadius: 28,
    cardBorderWidth: 1.5,
    buttonRadius: 999,
    buttonShadowColor: '#357035',
    bestFor: 'Long-term goals, routines, family, eco habits',
    psychology: 'Growth, patience, stability, natural reward',
    dailyUse: '21-day challenge, family goals, routine tree',
    feeling: 'Small daily growth, big life change',
    inspiration: 'Forest app, HabitNow, Plant Nanny',
    typographyHint: 'Fraunces Bold · Nunito',
  },
  premium_black_gold: {
    id: 'premium_black_gold',
    name: 'Premium Black Gold',
    tagline: 'VIP obsidian & royal gold sheen',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#121212',
    bgAlt: '#1A1A1A',
    surface: '#1E1E1E',
    surfaceElevated: '#282828',
    card: '#1E1E1E',
    cardBorder: 'rgba(245, 181, 68, 0.25)',
    primary: '#F5B544',
    primaryDark: '#C98A1B',
    primaryText: '#121212',
    primarySoft: 'rgba(245, 181, 68, 0.16)',
    primaryGlow: 'rgba(245, 181, 68, 0.50)',
    accent: '#2DD4A8',
    secondary: '#FFFFFF',
    reward: '#F5B544',
    textPrimary: '#FFFFFF',
    textSecondary: '#D4D4D4',
    textMuted: '#A8A8A8',
    danger: '#FF6B5E',
    warning: '#F5B544',
    success: '#2DD4A8',
    info: '#FFFFFF',
    tabBarBg: '#121212',
    tabBorder: 'rgba(245, 181, 68, 0.25)',
    tabActive: '#F5B544',
    tabInactive: '#A8A8A8',
    chartColors: ['#F5B544', '#FFFFFF', '#2DD4A8'],
    cardRadius: 24,
    buttonRadius: 999,
    bestFor: 'Membership, guardian, pro plan, parents',
    psychology: 'Premium, power, safety, status',
    dailyUse: 'Upgrade, guardian dashboard, family safety, pro unlock',
    feeling: 'VIP, protected, worth paying',
    inspiration: 'CRED, Apple, Netflix, Spotify Premium',
    typographyHint: 'Sora Bold · Inter',
    recommendedBadge: 'PREMIUM / GUARDIAN',
  },
  electric_violet_glass: {
    id: 'electric_violet_glass',
    name: 'Electric Violet Glass',
    tagline: 'Blue-violet glass & neon pink',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#120A4A',
    bgAlt: '#1B2CC1',
    surface: '#24178A',
    surfaceElevated: '#3B1FD6',
    card: 'rgba(120, 140, 255, 0.18)',
    cardBorder: 'rgba(180, 190, 255, 0.35)',
    primary: '#FF5DA2',
    primaryDark: '#D93B81',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(255, 93, 162, 0.2)',
    primaryGlow: 'rgba(255, 93, 162, 0.4)',
    accent: '#4DE3FF',
    textPrimary: '#FFFFFF',
    textSecondary: '#B9C2FF',
    textMuted: '#8B97F2',
    danger: '#FF5DA2',
    warning: '#FFE45E',
    success: '#3DFFC0',
    info: '#4DE3FF',
    tabBarBg: '#120A4A',
    tabBorder: 'rgba(180, 190, 255, 0.35)',
    tabActive: '#FF5DA2',
    tabInactive: '#B9C2FF',
    bgGradient: ['#1B2CC1', '#3B1FD6', '#120A4A'],
    chartColors: ['#FF5DA2', '#4DE3FF', '#3DFFC0', '#FFE45E', '#B9C2FF'],
  },
  pastel_planner: {
    id: 'pastel_planner',
    name: 'Pastel Planner',
    tagline: 'Warm cream paper & soft pastels',
    category: 'light',
    statusBarStyle: 'dark',
    bg: '#FFF9F0',
    bgAlt: '#FFDFC9',
    surface: '#FFFFFF',
    surfaceElevated: '#FFF0BE',
    card: '#FFFFFF',
    cardBorder: '#F3E9DA',
    primary: '#FF9E7A',
    primaryDark: '#E57E58',
    primaryText: '#FFFFFF',
    primarySoft: '#FFDFC9',
    primaryGlow: 'rgba(255, 158, 122, 0.28)',
    accent: '#7BC47F',
    textPrimary: '#33302B',
    textSecondary: '#6E665C',
    textMuted: '#9A9186',
    danger: '#E06D6D',
    warning: '#E6B84D',
    success: '#7BC47F',
    info: '#6BA7D6',
    tabBarBg: '#FFFFFF',
    tabBorder: '#F3E9DA',
    tabActive: '#FF9E7A',
    tabInactive: '#9A9186',
    chartColors: ['#FFDFC9', '#D9F2DF', '#D6EBFF', '#E6DEFF', '#FFE0EB', '#FFF0BE'],
  },
  sage_glass: {
    id: 'sage_glass',
    name: 'Sage Glass',
    tagline: 'Dark slate glass & sage-lime',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#141A22',
    bgAlt: '#1A222C',
    surface: '#1D2530',
    surfaceElevated: '#263140',
    card: 'rgba(255, 255, 255, 0.08)',
    cardBorder: 'rgba(255, 255, 255, 0.14)',
    primary: '#D8E6A3',
    primaryDark: '#B8C97A',
    primaryText: '#141A22',
    primarySoft: 'rgba(216, 230, 163, 0.16)',
    primaryGlow: 'rgba(216, 230, 163, 0.34)',
    accent: '#A8C3E8',
    textPrimary: '#F5F1E8',
    textSecondary: '#C8CFD8',
    textMuted: '#A8B0BA',
    danger: '#FF8A7A',
    warning: '#F2C6A0',
    success: '#D8E6A3',
    info: '#8FB8DE',
    tabBarBg: '#11161D',
    tabBorder: 'rgba(255, 255, 255, 0.14)',
    tabActive: '#D8E6A3',
    tabInactive: '#A8B0BA',
    chartColors: ['#D8E6A3', '#8FB8DE', '#F2C6A0', '#E8A7BF', '#B8A7FF'],
  },
  charcoal_ember: {
    id: 'charcoal_ember',
    name: 'Charcoal Ember',
    tagline: 'Matte charcoal & burnt orange',
    category: 'focus',
    statusBarStyle: 'light',
    bg: '#141414',
    bgAlt: '#191919',
    surface: '#1E1E1E',
    surfaceElevated: '#262626',
    card: '#1E1E1E',
    cardBorder: 'rgba(255, 255, 255, 0.08)',
    primary: '#FF7A45',
    primaryDark: '#E85D2A',
    primaryText: '#FFFFFF',
    primarySoft: 'rgba(255, 122, 69, 0.16)',
    primaryGlow: 'rgba(255, 122, 69, 0.36)',
    accent: '#6EC6FF',
    textPrimary: '#F5F1E8',
    textSecondary: '#C7C7C7',
    textMuted: '#A3A3A3',
    danger: '#E85D2A',
    warning: '#FFD166',
    success: '#7BC47F',
    info: '#6EC6FF',
    tabBarBg: '#141414',
    tabBorder: 'rgba(255, 255, 255, 0.08)',
    tabActive: '#FF7A45',
    tabInactive: '#A3A3A3',
    chartColors: ['#FF7A45', '#7BC47F', '#FFD166', '#6EC6FF', '#FF8FB5'],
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

export const DEFAULT_THEME_ID: ThemePresetId = 'cozy_clay_ninja';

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

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function hexToRgba(color: string, alpha: number): string {
  const rgb = parseHexRgb(color);
  const a = Math.max(0, Math.min(1, alpha));
  if (!rgb) return color;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`;
}

export function mixColors(hexA: string, hexB: string, weightB: number): string {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) return hexA;
  const w = Math.max(0, Math.min(1, weightB));
  const r = Math.round(a[0] * (1 - w) + b[0] * w);
  const g = Math.round(a[1] * (1 - w) + b[1] * w);
  const bl = Math.round(a[2] * (1 - w) + b[2] * w);
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

export function getRelativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.5;
  const linear = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function ensureReadableText(
  preferredHex: string,
  surfaceHex: string,
  targetHex: string,
  minRatio = 4.5
): string {
  if (getContrastRatio(preferredHex, surfaceHex) >= minRatio) {
    return preferredHex;
  }
  // Gradually blend preferredHex toward high-contrast targetHex until ratio >= minRatio
  for (let w = 0.2; w <= 1.0; w += 0.2) {
    const candidate = mixColors(preferredHex, targetHex, w);
    if (getContrastRatio(candidate, surfaceHex) >= minRatio) {
      return candidate;
    }
  }
  return targetHex;
}

export function getReadableButtonTextColor(primaryHex: string): string {
  return getContrastRatio('#FFFFFF', primaryHex) >= 4.5 ? '#FFFFFF' : '#141A22';
}

export function getVisibleGlowColor(primaryHex: string, isDark: boolean): string {
  if (isDark && getRelativeLuminance(primaryHex) < 0.18) {
    return mixColors(primaryHex, '#FFFFFF', 0.25);
  }
  return primaryHex;
}

export function buildThemeTokens(
  presetId: ThemePresetId = DEFAULT_THEME_ID,
  customPrimary?: string | null
): NinjaThemeTokens {
  const base = THEME_PRESETS[presetId] ?? THEME_PRESETS.cozy_clay_ninja;
  const hasCustom = Boolean(customPrimary && /^#[0-9A-Fa-f]{6}$/.test(customPrimary));
  const primary = hasCustom && customPrimary ? customPrimary : base.primary;
  const isDark = base.statusBarStyle === 'light';
  const secondary = base.secondary ?? base.accent;
  const glowBase = getVisibleGlowColor(primary, isDark);
  const tintedGlassHex = mixColors(base.surface, primary, 0.07);

  const highContrastFallback = isDark ? '#F8FAFC' : '#141A22';
  const safeTextPrimary = ensureReadableText(base.textPrimary, base.surface, highContrastFallback, 7.0);
  const safeTextSecondary = ensureReadableText(base.textSecondary, base.surface, safeTextPrimary, 4.5);
  const safeTextMuted = ensureReadableText(base.textMuted, base.surface, safeTextPrimary, 3.8);
  const safePrimaryText =
    getContrastRatio(base.primaryText, primary) >= 4.5
      ? base.primaryText
      : getReadableButtonTextColor(primary);

  return {
    ...base,
    isDark,
    primary,
    tabActive: primary,
    textPrimary: safeTextPrimary,
    textSecondary: safeTextSecondary,
    textMuted: safeTextMuted,
    primaryText: safePrimaryText,
    primarySoft: hexToRgba(primary, isDark ? 0.18 : 0.15),
    primaryGlow: hexToRgba(glowBase, isDark ? 0.52 : 0.32),
    ambientGlow: hexToRgba(glowBase, isDark ? 0.22 : 0.14),
    glassSurface: hexToRgba(tintedGlassHex, isDark ? 0.54 : 0.68),
    glassSheetSurface: hexToRgba(tintedGlassHex, isDark ? 0.80 : 0.84),
    glassChipBg: hexToRgba(tintedGlassHex, isDark ? 0.68 : 0.76),
    cardGlossStart: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.56)',
    cardGlossEnd: isDark ? 'rgba(255, 255, 255, 0.02)' : 'rgba(255, 255, 255, 0.06)',
    cardHighlightBorder: isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.78)',
    cardTopRim: isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.85)',
    buttonShadowDark: hasCustom ? mixColors(primary, '#000000', 0.28) : base.buttonShadowColor ?? base.primaryDark,
    blobColors: [
      hexToRgba(primary, isDark ? 0.10 : 0.16),
      hexToRgba(secondary, isDark ? 0.09 : 0.14),
      hexToRgba(base.accent, isDark ? 0.08 : 0.12),
    ],
    moduleColors: {
      tasks: primary,
      habits: base.warning,
      water: base.info,
      sleep: secondary,
      focus: primary,
      wallet: base.reward ?? base.warning,
      health: base.success,
    },
  };
}
