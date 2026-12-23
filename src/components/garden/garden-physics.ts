export type GardenVariant = 'sunflower' | 'rose' | 'lavender';
export type GardenStage = 'show_seed' | 'seed' | 'sprout' | 'leaves' | 'bloom';

export interface DustSeed {
  id: number;
  angle: number;
  dist: number;
  radius: number;
}

export interface PollenSeed {
  id: number;
  xOffset: number;
  speed: number;
  phase: number;
  radius: number;
}

export interface GardenPalette {
  id: GardenVariant;
  label: string;
  petalInner: string;
  petalOuter: string;
  centerColor: string;
  glowColor: string;
  pollenColor: string;
  backdropTint: string;
  hasRain: boolean;
  hasFireflies: boolean;
}

export const GARDEN_VARIANTS: Record<GardenVariant, GardenPalette> = {
  sunflower: {
    id: 'sunflower',
    label: 'Sunflower',
    petalInner: '#FACC15',
    petalOuter: '#FEF08A',
    centerColor: '#451A03',
    glowColor: 'rgba(250, 204, 21, 0.48)',
    pollenColor: 'rgba(254, 240, 138, 0.92)',
    backdropTint: 'rgba(254, 243, 199, 0.16)',
    hasRain: false,
    hasFireflies: false,
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    petalInner: '#FF9EBB',
    petalOuter: '#FFD1DC',
    centerColor: '#FFD700',
    glowColor: 'rgba(255, 182, 193, 0.48)',
    pollenColor: 'rgba(255, 224, 232, 0.9)',
    backdropTint: 'rgba(255, 158, 187, 0.12)',
    hasRain: true,
    hasFireflies: false,
  },
  lavender: {
    id: 'lavender',
    label: 'Lavender',
    petalInner: '#A78BFA',
    petalOuter: '#DDD6FE',
    centerColor: '#F8FAFC',
    glowColor: 'rgba(167, 139, 250, 0.55)',
    pollenColor: 'rgba(221, 214, 254, 0.95)',
    backdropTint: 'rgba(49, 46, 129, 0.2)',
    hasRain: false,
    hasFireflies: true,
  },
};

export function easeInQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c;
}

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

export function easeOutBounce(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.5) return -6 * Math.sin(c * Math.PI * 2);
  return 0;
}

export function lerpHex(hexA: string, hexB: string, t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * c);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * c);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * c);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function getStageForMinutes(focusMinutes: number): GardenStage {
  if (focusMinutes >= 50) return 'bloom';
  if (focusMinutes >= 25) return 'leaves';
  if (focusMinutes >= 15) return 'sprout';
  if (focusMinutes >= 5) return 'seed';
  return 'show_seed';
}

export function getTimeOfDayGardenVariant(): GardenVariant {
  const h = new Date().getHours();
  if (h >= 20 || h < 5) return 'lavender';
  if (h >= 12 && h < 20) return 'rose';
  return 'sunflower';
}

function pseudo(seed: number): number {
  const x = Math.sin(seed * 91.7 + 157.3) * 43758.5453123;
  return x - Math.floor(x);
}

// 15 soil dust burst particles
export const DUST_SEEDS: DustSeed[] = Array.from({ length: 15 }, (_, i) => ({
  id: i,
  angle: Math.PI + pseudo(i + 1) * Math.PI,
  dist: 8 + pseudo(i + 20) * 18,
  radius: 1.3 + pseudo(i + 40) * 1.6,
}));

// 12 upward pollen / firefly particles
export const POLLEN_SEEDS: PollenSeed[] = Array.from({ length: 12 }, (_, i) => ({
  id: i,
  xOffset: (pseudo(i + 60) - 0.5) * 62,
  speed: 0.25 + pseudo(i + 80) * 0.35,
  phase: pseudo(i + 100),
  radius: 1.4 + pseudo(i + 120) * 1.8,
}));

// 8 subtle rain streaks for Rainy Day Rose
export const RAIN_SEEDS = Array.from({ length: 8 }, (_, i) => ({
  id: i,
  xRatio: 0.08 + pseudo(i + 140) * 0.84,
  phase: pseudo(i + 160),
  speed: 0.9 + pseudo(i + 180) * 0.6,
}));
