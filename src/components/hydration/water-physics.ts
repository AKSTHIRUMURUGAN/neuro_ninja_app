export type HydrationVariant = 'morning' | 'workout' | 'night';

export interface BubbleSeed {
  id: number;
  xRatio: number; // 0.14..0.86 of inner glass width
  radius: number; // 1..3 px
  speed: number; // cycles per sec
  phase: number; // 0..1
  wobbleAmp: number;
}

export interface CondensationSeed {
  id: number;
  xRatio: number; // 0.08..0.92
  yRatio: number; // 0.15..0.88
  radius: number;
  slides: boolean;
  speed: number;
  phase: number;
}

export interface SparkleSeed {
  id: number;
  angle: number;
  dist: number;
  radius: number;
}

export interface VariantTheme {
  id: HydrationVariant;
  label: string;
  waterTop: string;
  waterMid: string;
  waterDeep: string;
  edgeTint: string;
  causticColor: string;
  glowColor: string;
  rimHighlight: string;
  backdropTint: string;
  showLemonIce: boolean;
  isSportsBottle: boolean;
}

export const HYDRATION_VARIANTS: Record<HydrationVariant, VariantTheme> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    waterTop: 'rgba(186, 238, 255, 0.72)',
    waterMid: 'rgba(92, 198, 245, 0.62)',
    waterDeep: 'rgba(34, 139, 204, 0.78)',
    edgeTint: 'rgba(200, 244, 255, 0.92)',
    causticColor: 'rgba(255, 241, 196, 0.55)',
    glowColor: 'rgba(56, 189, 248, 0.45)',
    rimHighlight: 'rgba(255, 255, 255, 0.86)',
    backdropTint: 'rgba(254, 243, 199, 0.16)',
    showLemonIce: true,
    isSportsBottle: false,
  },
  workout: {
    id: 'workout',
    label: 'Workout',
    waterTop: 'rgba(125, 232, 255, 0.82)',
    waterMid: 'rgba(14, 165, 233, 0.75)',
    waterDeep: 'rgba(3, 105, 161, 0.88)',
    edgeTint: 'rgba(186, 230, 253, 0.95)',
    causticColor: 'rgba(125, 211, 252, 0.5)',
    glowColor: 'rgba(14, 165, 233, 0.55)',
    rimHighlight: 'rgba(255, 255, 255, 0.92)',
    backdropTint: 'rgba(14, 165, 233, 0.14)',
    showLemonIce: false,
    isSportsBottle: true,
  },
  night: {
    id: 'night',
    label: 'Night',
    waterTop: 'rgba(147, 197, 253, 0.68)',
    waterMid: 'rgba(59, 130, 246, 0.64)',
    waterDeep: 'rgba(30, 58, 138, 0.84)',
    edgeTint: 'rgba(191, 219, 254, 0.85)',
    causticColor: 'rgba(147, 197, 253, 0.42)',
    glowColor: 'rgba(96, 165, 250, 0.6)',
    rimHighlight: 'rgba(224, 242, 254, 0.82)',
    backdropTint: 'rgba(30, 58, 138, 0.22)',
    showLemonIce: false,
    isSportsBottle: false,
  },
};

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export function sloshOffset(timeSec: number, damping: number): number {
  return Math.sin(timeSec * 6) * damping;
}

export function waterCounterTiltDeg(glassVelocity: number): number {
  return -glassVelocity * 0.15;
}

export function getTimeOfDayVariant(): HydrationVariant {
  const h = new Date().getHours();
  if (h >= 20 || h < 5) return 'night';
  if (h >= 12 && h < 18) return 'workout';
  return 'morning';
}

function pseudo(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Precomputed deterministic pools (zero Math.random during render)
export const BUBBLE_SEEDS: BubbleSeed[] = Array.from({ length: 20 }, (_, i) => ({
  id: i,
  xRatio: 0.14 + pseudo(i + 1) * 0.72,
  radius: 1 + pseudo(i + 21) * 2,
  speed: 0.22 + pseudo(i + 41) * 0.34,
  phase: pseudo(i + 61),
  wobbleAmp: 1.5 + pseudo(i + 81) * 2.5,
}));

export const CONDENSATION_SEEDS: CondensationSeed[] = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  xRatio: 0.1 + pseudo(i + 101) * 0.8,
  yRatio: 0.18 + pseudo(i + 131) * 0.68,
  radius: i < 8 ? 2.1 + pseudo(i + 161) * 1.4 : 1.0 + pseudo(i + 161) * 1.2,
  slides: i < 8,
  speed: 0.06 + pseudo(i + 191) * 0.09,
  phase: pseudo(i + 221),
}));

export const SPARKLE_SEEDS: SparkleSeed[] = Array.from({ length: 12 }, (_, i) => ({
  id: i,
  angle: (i / 12) * Math.PI * 2 + pseudo(i + 251) * 0.25,
  dist: 26 + pseudo(i + 271) * 28,
  radius: 1.6 + pseudo(i + 291) * 2.2,
}));
