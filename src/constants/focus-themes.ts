export type FocusThemeCategory = 'Nature' | 'Cozy' | 'Dojo' | 'Minimal';

export type FocusThemeId =
  | 'aurora'
  | 'obsidian'
  | 'ember'
  | 'rainy_cafe'
  | 'sakura_dawn'
  | 'midnight_ocean'
  | 'midnight_study'
  | 'dojo_courtyard';

export interface FocusVisualTheme {
  id: FocusThemeId;
  label: string;
  tagline: string;
  category: FocusThemeCategory;
  bgColor: string;
  overlayColor: string;
  accent: string;
  surfaceTint: string;
  borderTint: string;
  textPrimary: string;
  textMuted: string;
  image?: number;
}

const AURORA_BG = require('../../assets/focus/aurora_bg.png');
const SKY_NIGHT = require('../../assets/sky/sky_night.webp');
const SKY_EVENING = require('../../assets/sky/sky_evening.webp');
const SKY_MORNING = require('../../assets/sky/sky_morning.webp');
const DESK_NIGHT = require('../../assets/schedule-alarms/alarm_desk_night.png');
const DOJO_SPRINT = require('../../assets/schedule-alarms/alarm_dojo_sprint.png');

export const FOCUS_VISUAL_THEMES: FocusVisualTheme[] = [
  {
    id: 'aurora',
    label: 'Aurora',
    tagline: 'Emerald polar glow',
    category: 'Nature',
    bgColor: '#051A16',
    overlayColor: 'rgba(5, 22, 18, 0.34)',
    accent: '#22C55E',
    surfaceTint: 'rgba(6, 30, 24, 0.62)',
    borderTint: 'rgba(74, 222, 128, 0.28)',
    textPrimary: '#F8FAFC',
    textMuted: 'rgba(226, 232, 240, 0.72)',
    image: AURORA_BG,
  },
  {
    id: 'obsidian',
    label: 'Obsidian Void',
    tagline: 'Pure OLED calm',
    category: 'Minimal',
    bgColor: '#07090F',
    overlayColor: 'rgba(7, 9, 15, 0.5)',
    accent: '#818CF8',
    surfaceTint: 'rgba(17, 24, 39, 0.72)',
    borderTint: 'rgba(129, 140, 248, 0.28)',
    textPrimary: '#F8FAFC',
    textMuted: 'rgba(203, 213, 225, 0.7)',
  },
  {
    id: 'ember',
    label: 'Dojo Ember',
    tagline: 'Warm lantern dusk',
    category: 'Dojo',
    bgColor: '#1E110C',
    overlayColor: 'rgba(30, 14, 10, 0.38)',
    accent: '#F59E0B',
    surfaceTint: 'rgba(42, 22, 16, 0.62)',
    borderTint: 'rgba(245, 158, 11, 0.32)',
    textPrimary: '#FFFBEB',
    textMuted: 'rgba(254, 243, 199, 0.72)',
    image: SKY_EVENING,
  },
  {
    id: 'rainy_cafe',
    label: 'Rainy Café',
    tagline: 'Cozy slate drizzle',
    category: 'Cozy',
    bgColor: '#101820',
    overlayColor: 'rgba(14, 22, 30, 0.42)',
    accent: '#38BDF8',
    surfaceTint: 'rgba(20, 32, 44, 0.66)',
    borderTint: 'rgba(56, 189, 248, 0.28)',
    textPrimary: '#F0F9FF',
    textMuted: 'rgba(186, 230, 253, 0.72)',
    image: SKY_NIGHT,
  },
  {
    id: 'sakura_dawn',
    label: 'Sakura Dawn',
    tagline: 'Soft morning blossom',
    category: 'Nature',
    bgColor: '#2A1822',
    overlayColor: 'rgba(38, 18, 28, 0.34)',
    accent: '#F472B6',
    surfaceTint: 'rgba(48, 24, 38, 0.58)',
    borderTint: 'rgba(244, 114, 182, 0.32)',
    textPrimary: '#FFF1F2',
    textMuted: 'rgba(254, 226, 226, 0.76)',
    image: SKY_MORNING,
  },
  {
    id: 'midnight_ocean',
    label: 'Midnight Ocean',
    tagline: 'Deep sapphire tide',
    category: 'Nature',
    bgColor: '#061529',
    overlayColor: 'rgba(6, 21, 41, 0.46)',
    accent: '#2DD4BF',
    surfaceTint: 'rgba(10, 30, 54, 0.65)',
    borderTint: 'rgba(45, 212, 191, 0.3)',
    textPrimary: '#F0FDFA',
    textMuted: 'rgba(204, 251, 241, 0.72)',
    image: SKY_NIGHT,
  },
  {
    id: 'midnight_study',
    label: 'Midnight Study',
    tagline: 'Warm desk lamp & rain',
    category: 'Cozy',
    bgColor: '#14111A',
    overlayColor: 'rgba(14, 11, 20, 0.45)',
    accent: '#FBBF24',
    surfaceTint: 'rgba(28, 22, 36, 0.68)',
    borderTint: 'rgba(251, 191, 36, 0.32)',
    textPrimary: '#FEFCE8',
    textMuted: 'rgba(254, 243, 199, 0.72)',
    image: DESK_NIGHT,
  },
  {
    id: 'dojo_courtyard',
    label: 'Dojo Courtyard',
    tagline: 'Focused temple training',
    category: 'Dojo',
    bgColor: '#121915',
    overlayColor: 'rgba(12, 18, 15, 0.42)',
    accent: '#34D399',
    surfaceTint: 'rgba(18, 28, 22, 0.66)',
    borderTint: 'rgba(52, 211, 153, 0.3)',
    textPrimary: '#ECFDF5',
    textMuted: 'rgba(209, 250, 229, 0.72)',
    image: DOJO_SPRINT,
  },
];

export function resolveFocusTheme(id?: string): FocusVisualTheme {
  return (
    FOCUS_VISUAL_THEMES.find((t) => t.id === id) ?? FOCUS_VISUAL_THEMES[0]
  );
}
