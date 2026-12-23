export type FocusJarVariant = 'morning' | 'rainy' | 'night';

export interface JarPalette {
  id: FocusJarVariant;
  label: string;
  liquidTop: string;
  liquidBottom: string;
  glowColor: string;
  edgeTint: string;
  backdropTint: string;
  hasRain: boolean;
  hasFireflies: boolean;
}

export const FOCUS_JAR_VARIANTS: Record<FocusJarVariant, JarPalette> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    liquidTop: '#FFD75E',
    liquidBottom: '#E8A020',
    glowColor: 'rgba(255, 215, 94, 0.5)',
    edgeTint: 'rgba(255, 250, 235, 0.9)',
    backdropTint: 'rgba(254, 243, 199, 0.16)',
    hasRain: false,
    hasFireflies: false,
  },
  rainy: {
    id: 'rainy',
    label: 'Rainy',
    liquidTop: '#FCD34D',
    liquidBottom: '#D97706',
    glowColor: 'rgba(251, 191, 36, 0.55)',
    edgeTint: 'rgba(224, 242, 254, 0.88)',
    backdropTint: 'rgba(51, 65, 85, 0.18)',
    hasRain: true,
    hasFireflies: false,
  },
  night: {
    id: 'night',
    label: 'Night',
    liquidTop: '#FFE082',
    liquidBottom: '#C87D10',
    glowColor: 'rgba(255, 200, 70, 0.68)',
    edgeTint: 'rgba(254, 240, 138, 0.78)',
    backdropTint: 'rgba(15, 23, 42, 0.28)',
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

export function singleBounceY(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return -15 * Math.sin(c * Math.PI);
}

export function getJarFillForMinutes(focusMinutes: number): number {
  if (focusMinutes >= 50) return 1.0;
  if (focusMinutes >= 25) return 0.6;
  if (focusMinutes >= 15) return 0.3;
  return Math.min(1, (focusMinutes / 5) * 0.1);
}

export function getTimeOfDayJarVariant(): FocusJarVariant {
  const h = new Date().getHours();
  if (h >= 20 || h < 5) return 'night';
  if (h >= 12 && h < 20) return 'rainy';
  return 'morning';
}

function pseudo(seed: number): number {
  const x = Math.sin(seed * 73.1 + 211.7) * 43758.5453123;
  return x - Math.floor(x);
}

// 15 outer jar condensation micro-droplets
export const JAR_CONDENSATION = Array.from({ length: 15 }, (_, i) => ({
  id: i,
  xRatio: 0.12 + pseudo(i + 1) * 0.76,
  yRatio: 0.2 + pseudo(i + 20) * 0.62,
  radius: 1.1 + pseudo(i + 40) * 1.4,
}));

// 3 rising bubbles per coin
export const JAR_BUBBLES = Array.from({ length: 3 }, (_, i) => ({
  id: i,
  xOffset: (i - 1) * 10 + (pseudo(i + 60) - 0.5) * 4,
  phase: i * 0.2,
  maxRadius: 3.5 + pseudo(i + 80) * 1.5,
}));

// 12 gold confetti burst particles on 100% completion
export const JAR_CONFETTI = Array.from({ length: 12 }, (_, i) => ({
  id: i,
  angle: (i / 12) * Math.PI * 2 + pseudo(i + 100) * 0.2,
  dist: 24 + pseudo(i + 120) * 32,
  radius: 1.8 + pseudo(i + 140) * 1.8,
  color: i % 2 === 0 ? '#FFD75E' : '#F59E0B',
}));

// 8 window rain drops for Rainy variation
export const JAR_RAIN = Array.from({ length: 8 }, (_, i) => ({
  id: i,
  xRatio: 0.06 + pseudo(i + 160) * 0.88,
  phase: pseudo(i + 180),
  speed: 0.55 + pseudo(i + 200) * 0.45,
}));

// 6 soft night fireflies
export const JAR_FIREFLIES = Array.from({ length: 6 }, (_, i) => ({
  id: i,
  xRatio: 0.12 + pseudo(i + 220) * 0.76,
  yRatio: 0.18 + pseudo(i + 240) * 0.56,
  phase: pseudo(i + 260),
}));
