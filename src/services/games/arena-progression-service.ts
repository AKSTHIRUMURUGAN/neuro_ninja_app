import AsyncStorage from '@react-native-async-storage/async-storage';

export interface LevelProgressRecord {
  level: number;
  stars: number; // 0..3
  bestScore: number;
  bestTimeSec: number;
  completedAt: string;
}

export interface GameProgressionState {
  slug: string;
  elo: number; // starts at 1000
  unlockedLevel: number; // starts at 1, max 50
  levels: Record<number, LevelProgressRecord>;
  lastDailyDate?: string;
  dailyStreak: number;
}

export type EloTier = 'Bronze' | 'Silver' | 'Gold' | 'Sensei';

export interface FairScoreBreakdown {
  baseScore: number;
  speedBonus: number;
  flawlessBonus: number;
  hintPenalty: number;
  finalScore: number;
  stars: 0 | 1 | 2 | 3;
  eloDelta: number;
}

const PROGRESSION_KEY = '@neuroninja_arena_progression_v1';

export function getEloTier(elo: number): EloTier {
  if (elo >= 1600) return 'Sensei';
  if (elo >= 1300) return 'Gold';
  if (elo >= 1100) return 'Silver';
  return 'Bronze';
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

/** Deterministic seed for a specific game + level (1..50). */
export function getLevelSeed(slug: string, level: number): number {
  return stableHash(`${slug}:lv:${Math.max(1, Math.min(50, level))}`);
}

/** Deterministic Daily Challenge seed shared across all players on the same date. */
export function getDailySeed(slug: string, date: Date = new Date()): number {
  const isoDay = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return stableHash(`${slug}:daily:${isoDay}`);
}

/**
 * Unified, transparent scoring formula for every Neuro Arena game.
 */
export function computeFairScore(input: {
  rawScore: number;
  accuracyPct: number; // 0..100
  elapsedSec: number;
  parTimeSec: number;
  mistakes: number;
  hintsUsed: number;
  completed: boolean;
}): FairScoreBreakdown {
  if (!input.completed) {
    return {
      baseScore: Math.round(input.rawScore),
      speedBonus: 0,
      flawlessBonus: 0,
      hintPenalty: 0,
      finalScore: Math.max(0, Math.round(input.rawScore * 0.4)),
      stars: 0,
      eloDelta: -8,
    };
  }

  const baseScore = Math.max(10, Math.round(input.rawScore));
  const speedRatio =
    input.parTimeSec > 0 ? Math.max(0, 1 - input.elapsedSec / input.parTimeSec) : 0;
  const speedBonus = Math.round(baseScore * Math.min(0.4, speedRatio * 0.4));
  const flawlessBonus =
    input.mistakes === 0 && input.hintsUsed === 0 ? Math.round(baseScore * 0.25) : 0;
  const hintPenalty = Math.min(
    Math.round(baseScore * 0.8),
    Math.round(baseScore * 0.1 * Math.max(0, input.hintsUsed))
  );
  const finalScore = Math.max(10, baseScore + speedBonus + flawlessBonus - hintPenalty);

  let stars: 0 | 1 | 2 | 3 = 1;
  if (input.accuracyPct >= 75 || (input.parTimeSec > 0 && input.elapsedSec <= input.parTimeSec * 1.5)) {
    stars = 2;
  }
  if (
    input.accuracyPct >= 95 &&
    input.hintsUsed === 0 &&
    (input.parTimeSec <= 0 || input.elapsedSec <= input.parTimeSec)
  ) {
    stars = 3;
  }

  const eloDelta = stars === 3 ? 22 : stars === 2 ? 14 : 8;
  return { baseScore, speedBonus, flawlessBonus, hintPenalty, finalScore, stars, eloDelta };
}

async function readAllStates(): Promise<Record<string, GameProgressionState>> {
  try {
    const raw = await AsyncStorage.getItem(PROGRESSION_KEY);
    return raw ? (JSON.parse(raw) as Record<string, GameProgressionState>) : {};
  } catch {
    return {};
  }
}

export async function getGameProgression(slug: string): Promise<GameProgressionState> {
  const all = await readAllStates();
  return (
    all[slug] ?? {
      slug,
      elo: 1000,
      unlockedLevel: 1,
      levels: {},
      dailyStreak: 0,
    }
  );
}

export async function recordLevelResult(
  slug: string,
  level: number,
  breakdown: FairScoreBreakdown,
  elapsedSec: number,
  isDaily = false
): Promise<GameProgressionState> {
  const all = await readAllStates();
  const cur = await getGameProgression(slug);
  const prev = cur.levels[level];

  const nextLevels = { ...cur.levels };
  if (breakdown.stars > 0) {
    nextLevels[level] = {
      level,
      stars: Math.max(prev?.stars ?? 0, breakdown.stars),
      bestScore: Math.max(prev?.bestScore ?? 0, breakdown.finalScore),
      bestTimeSec: prev ? Math.min(prev.bestTimeSec, elapsedSec) : elapsedSec,
      completedAt: new Date().toISOString(),
    };
  }

  const todayKey = new Date().toISOString().slice(0, 10);
  let dailyStreak = cur.dailyStreak;
  let lastDailyDate = cur.lastDailyDate;
  if (isDaily && breakdown.stars > 0 && cur.lastDailyDate !== todayKey) {
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    dailyStreak = cur.lastDailyDate === yest.toISOString().slice(0, 10) ? cur.dailyStreak + 1 : 1;
    lastDailyDate = todayKey;
  }

  const next: GameProgressionState = {
    ...cur,
    elo: Math.max(600, Math.min(2400, cur.elo + breakdown.eloDelta)),
    unlockedLevel:
      breakdown.stars > 0
        ? Math.min(50, Math.max(cur.unlockedLevel, level + 1))
        : cur.unlockedLevel,
    levels: nextLevels,
    dailyStreak,
    lastDailyDate,
  };

  all[slug] = next;
  await AsyncStorage.setItem(PROGRESSION_KEY, JSON.stringify(all));
  return next;
}
