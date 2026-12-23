import { getDatabase, generateUuid } from '../database/database';
import { getTodayKey } from '../storage';
import type { PixelMood } from '../../components/cozy-widgets/YearInPixelsCard';
import { neuroHealthEngine } from './neurohealth-engine';
import {
  ALL_FACTOR_LABELS,
  MOOD_QUADRANTS,
  type MoodQuadrant,
} from './mind-catalog';
import type { MentalWellnessScores } from './health-types';

export interface MindCheckIn {
  id: string;
  date: string;
  quadrant: MoodQuadrant;
  emotions: string[];
  factors: string[];
  energy: number;
  pleasantness: number;
  moodScore: number;
  note?: string;
  recommendedTool?: string;
  createdAt: string;
}

export type MindSessionKind = 'breath' | 'ground' | 'meditate' | 'nsdr' | 'sound';
export type PostSessionFeel = 'lighter' | 'same' | 'heavier';

export interface MindSession {
  id: string;
  date: string;
  kind: MindSessionKind;
  patternOrTrack: string;
  durationSec: number;
  cycles: number;
  preMood?: string;
  postFeel?: PostSessionFeel;
  createdAt: string;
}

export interface CbtReflection {
  id: string;
  date: string;
  situationText: string;
  distortions: string[];
  reframeText: string;
  preStress: number;
  postStress: number;
  createdAt: string;
}

export interface FactorCorrelation {
  factorId: string;
  label: string;
  count: number;
  avgMoodWith: number;
  delta: number;
}

export interface MindInsightsSummary {
  totalCheckIns: number;
  calmMinutes7d: number;
  totalSessions7d: number;
  totalReframes: number;
  gentleStreakDays: number;
  quadrantCounts: Record<MoodQuadrant, number>;
  correlations: FactorCorrelation[];
  pixelMoods: { date: string; mood: PixelMood; score: number | null }[];
}

function moodScoreToPixel(score: number | null): PixelMood {
  if (score === null) return 'empty';
  if (score >= 4.5) return 'great';
  if (score >= 3.5) return 'good';
  if (score >= 2.5) return 'neutral';
  return 'low';
}

export async function saveMindCheckIn(input: {
  quadrant: MoodQuadrant;
  emotions: string[];
  factors: string[];
  energy?: number;
  pleasantness?: number;
  moodScore?: number;
  note?: string;
  wellnessScores?: Partial<MentalWellnessScores>;
}): Promise<MindCheckIn> {
  const db = await getDatabase();
  const meta = MOOD_QUADRANTS[input.quadrant];
  const date = getTodayKey();
  const now = new Date().toISOString();
  const id = `mchk_${generateUuid()}`;
  const energy = input.energy ?? meta.energyBase;
  const pleasantness = input.pleasantness ?? meta.pleasantnessBase;
  const moodScore = input.moodScore ?? meta.defaultMoodScore;
  const recommendedTool = meta.primaryAction.label;

  await db.runAsync(
    `INSERT INTO mind_checkins (
      id, date, quadrant, emotions_json, factors_json, energy, pleasantness,
      mood_score, note, recommended_tool, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      date,
      input.quadrant,
      JSON.stringify(input.emotions),
      JSON.stringify(input.factors),
      energy,
      pleasantness,
      moodScore,
      input.note?.trim() || null,
      recommendedTool,
      now,
    ]
  );

  // Sync latest daily baseline to legacy mental_health_logs (also awards daily deduped XP)
  const mergedWellness: MentalWellnessScores = {
    stress: input.wellnessScores?.stress ?? (input.quadrant === 'charged' ? 7 : 3),
    anxiety: input.wellnessScores?.anxiety ?? (input.quadrant === 'charged' ? 6 : 2),
    energy: input.wellnessScores?.energy ?? energy,
    motivation: input.wellnessScores?.motivation ?? (input.quadrant === 'heavy' ? 4 : 7),
    focus: input.wellnessScores?.focus ?? (input.quadrant === 'bright' ? 8 : 6),
    happiness: input.wellnessScores?.happiness ?? pleasantness,
  };

  await neuroHealthEngine.saveLog(
    meta.moodRating,
    moodScore,
    mergedWellness,
    input.emotions.length > 0 ? input.emotions : [meta.title],
    input.note?.trim() || undefined,
    [],
    date
  );

  return {
    id,
    date,
    quadrant: input.quadrant,
    emotions: input.emotions,
    factors: input.factors,
    energy,
    pleasantness,
    moodScore,
    note: input.note?.trim() || undefined,
    recommendedTool,
    createdAt: now,
  };
}

export async function getMindCheckIns(limit = 60): Promise<MindCheckIn[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string;
    date: string;
    quadrant: string;
    emotions_json: string;
    factors_json: string;
    energy: number;
    pleasantness: number;
    mood_score: number;
    note: string | null;
    recommended_tool: string | null;
    created_at: string;
  }>('SELECT * FROM mind_checkins ORDER BY created_at DESC LIMIT ?', [limit]);

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    quadrant: (r.quadrant as MoodQuadrant) || 'serene',
    emotions: safeParseArray(r.emotions_json),
    factors: safeParseArray(r.factors_json),
    energy: r.energy,
    pleasantness: r.pleasantness,
    moodScore: r.mood_score,
    note: r.note ?? undefined,
    recommendedTool: r.recommended_tool ?? undefined,
    createdAt: r.created_at,
  }));
}

export async function getTodayMindCheckIns(): Promise<MindCheckIn[]> {
  const db = await getDatabase();
  const date = getTodayKey();
  const rows = await db.getAllAsync<{
    id: string;
    date: string;
    quadrant: string;
    emotions_json: string;
    factors_json: string;
    energy: number;
    pleasantness: number;
    mood_score: number;
    note: string | null;
    recommended_tool: string | null;
    created_at: string;
  }>('SELECT * FROM mind_checkins WHERE date = ? ORDER BY created_at DESC', [date]);

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    quadrant: (r.quadrant as MoodQuadrant) || 'serene',
    emotions: safeParseArray(r.emotions_json),
    factors: safeParseArray(r.factors_json),
    energy: r.energy,
    pleasantness: r.pleasantness,
    moodScore: r.mood_score,
    note: r.note ?? undefined,
    recommendedTool: r.recommended_tool ?? undefined,
    createdAt: r.created_at,
  }));
}

export async function recordMindSession(input: {
  kind: MindSessionKind;
  patternOrTrack: string;
  durationSec: number;
  cycles?: number;
  preMood?: string;
  postFeel?: PostSessionFeel;
}): Promise<MindSession> {
  const db = await getDatabase();
  const date = getTodayKey();
  const now = new Date().toISOString();
  const id = `mses_${generateUuid()}`;
  const cycles = input.cycles ?? 0;

  await db.runAsync(
    `INSERT INTO mind_sessions (
      id, date, kind, pattern_or_track, duration_sec, cycles, pre_mood, post_feel, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      date,
      input.kind,
      input.patternOrTrack,
      input.durationSec,
      cycles,
      input.preMood ?? null,
      input.postFeel ?? null,
      now,
    ]
  );

  try {
    const { realmEventEngine } = await import('../shinobi-realm/realm-event-engine');
    const xpMap: Record<MindSessionKind, number> = {
      breath: 60,
      ground: 50,
      meditate: 65,
      nsdr: 70,
      sound: 35,
    };
    await realmEventEngine.emitAction({
      source: 'vitality_log',
      sourceEntityId: id,
      actionKey: `mind_${input.kind}`,
      actionLabel: `${input.patternOrTrack} Complete`,
      baseAmount: xpMap[input.kind],
      domain: 'health',
      verification: 'system',
      metadata: {
        durationSec: input.durationSec,
        cycles,
        ...(input.postFeel ? { postFeel: input.postFeel } : {}),
      },
    });
  } catch {
    // non-fatal reward emit
  }

  return {
    id,
    date,
    kind: input.kind,
    patternOrTrack: input.patternOrTrack,
    durationSec: input.durationSec,
    cycles,
    preMood: input.preMood,
    postFeel: input.postFeel,
    createdAt: now,
  };
}

export async function getRecentMindSessions(days = 7): Promise<MindSession[]> {
  const db = await getDatabase();
  const cutoff = new Date(Date.now() - days * 86400_000).toISOString().split('T')[0];
  const rows = await db.getAllAsync<{
    id: string;
    date: string;
    kind: string;
    pattern_or_track: string;
    duration_sec: number;
    cycles: number;
    pre_mood: string | null;
    post_feel: string | null;
    created_at: string;
  }>('SELECT * FROM mind_sessions WHERE date >= ? ORDER BY created_at DESC', [cutoff]);

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    kind: r.kind as MindSessionKind,
    patternOrTrack: r.pattern_or_track,
    durationSec: r.duration_sec,
    cycles: r.cycles,
    preMood: r.pre_mood ?? undefined,
    postFeel: (r.post_feel as PostSessionFeel) ?? undefined,
    createdAt: r.created_at,
  }));
}

export async function saveCbtReflection(input: {
  situationText: string;
  distortions: string[];
  reframeText: string;
  preStress: number;
  postStress: number;
}): Promise<CbtReflection> {
  const db = await getDatabase();
  const date = getTodayKey();
  const now = new Date().toISOString();
  const id = `cbt_${generateUuid()}`;

  await db.runAsync(
    `INSERT INTO cbt_reflections (
      id, date, situation_text, distortions_json, reframe_text, pre_stress, post_stress, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      date,
      input.situationText.trim(),
      JSON.stringify(input.distortions),
      input.reframeText.trim(),
      input.preStress,
      input.postStress,
      now,
    ]
  );

  try {
    const { realmEventEngine } = await import('../shinobi-realm/realm-event-engine');
    await realmEventEngine.emitAction({
      source: 'vitality_log',
      sourceEntityId: id,
      actionKey: 'mind_cbt_reframe',
      actionLabel: 'Gentle CBT Reframe Sealed',
      baseAmount: 55,
      domain: 'health',
      verification: 'self',
    });
  } catch {
    // non-fatal
  }

  return {
    id,
    date,
    situationText: input.situationText.trim(),
    distortions: input.distortions,
    reframeText: input.reframeText.trim(),
    preStress: input.preStress,
    postStress: input.postStress,
    createdAt: now,
  };
}

export async function getRecentCbtReflections(limit = 20): Promise<CbtReflection[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string;
    date: string;
    situation_text: string;
    distortions_json: string;
    reframe_text: string;
    pre_stress: number;
    post_stress: number;
    created_at: string;
  }>('SELECT * FROM cbt_reflections ORDER BY created_at DESC LIMIT ?', [limit]);

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    situationText: r.situation_text,
    distortions: safeParseArray(r.distortions_json),
    reframeText: r.reframe_text,
    preStress: r.pre_stress,
    postStress: r.post_stress,
    createdAt: r.created_at,
  }));
}

export async function completeCourseDay(courseId: string, dayNumber: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO mind_course_progress (course_id, day_number, completed_at)
     VALUES (?, ?, ?)
     ON CONFLICT(course_id, day_number) DO UPDATE SET completed_at = excluded.completed_at`,
    [courseId, dayNumber, new Date().toISOString()]
  );
}

export async function getCompletedCourseDays(): Promise<Record<string, number[]>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ course_id: string; day_number: number }>(
    'SELECT course_id, day_number FROM mind_course_progress ORDER BY day_number ASC'
  );
  const map: Record<string, number[]> = {};
  for (const r of rows) {
    if (!map[r.course_id]) map[r.course_id] = [];
    map[r.course_id].push(r.day_number);
  }
  return map;
}

export async function getMindInsightsSummary(pixelDays = 84): Promise<MindInsightsSummary> {
  const [checkIns, legacyLogs, sessions7d, reflections] = await Promise.all([
    getMindCheckIns(400),
    neuroHealthEngine.getRecentLogs(pixelDays),
    getRecentMindSessions(7),
    getRecentCbtReflections(200),
  ]);

  const quadrantCounts: Record<MoodQuadrant, number> = {
    charged: 0,
    bright: 0,
    heavy: 0,
    serene: 0,
  };
  for (const c of checkIns) {
    quadrantCounts[c.quadrant] = (quadrantCounts[c.quadrant] ?? 0) + 1;
  }

  // Build daily score map from both mind_checkins and legacy mental_health_logs
  const dailyScores = new Map<string, number[]>();
  for (const log of legacyLogs) {
    const arr = dailyScores.get(log.date) ?? [];
    arr.push(log.moodScore);
    dailyScores.set(log.date, arr);
  }
  for (const c of checkIns) {
    const arr = dailyScores.get(c.date) ?? [];
    arr.push(c.moodScore);
    dailyScores.set(c.date, arr);
  }

  const pixelMoods: { date: string; mood: PixelMood; score: number | null }[] = [];
  const today = new Date();
  for (let i = pixelDays - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400_000);
    const key = d.toISOString().split('T')[0];
    const scores = dailyScores.get(key);
    const avg = scores && scores.length > 0
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : null;
    pixelMoods.push({ date: key, mood: moodScoreToPixel(avg), score: avg });
  }

  // Gentle streak (allows 1 rest day per 7 days without breaking!)
  let gentleStreakDays = 0;
  let restUsed = 0;
  for (let i = pixelMoods.length - 1; i >= 0; i--) {
    if (pixelMoods[i].score !== null) {
      gentleStreakDays += 1;
    } else if (i === pixelMoods.length - 1) {
      // Today hasn't been logged yet — don't penalize!
      continue;
    } else if (restUsed < 1) {
      restUsed += 1;
      continue;
    } else {
      break;
    }
  }

  // Compute local factor -> mood correlations
  const correlations: FactorCorrelation[] = [];
  if (checkIns.length >= 2) {
    const globalAvg =
      checkIns.reduce((sum, c) => sum + c.moodScore, 0) / checkIns.length;
    const byFactor = new Map<string, number[]>();
    for (const c of checkIns) {
      for (const f of c.factors) {
        const list = byFactor.get(f) ?? [];
        list.push(c.moodScore);
        byFactor.set(f, list);
      }
    }
    for (const [factorId, scores] of byFactor.entries()) {
      if (scores.length < 1) continue;
      const avgWith = scores.reduce((a, b) => a + b, 0) / scores.length;
      correlations.push({
        factorId,
        label: ALL_FACTOR_LABELS[factorId] ?? factorId,
        count: scores.length,
        avgMoodWith: Number(avgWith.toFixed(1)),
        delta: Number((avgWith - globalAvg).toFixed(1)),
      });
    }
    correlations.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  }

  const calmSeconds7d = sessions7d.reduce((sum, s) => sum + s.durationSec, 0);

  return {
    totalCheckIns: checkIns.length,
    calmMinutes7d: Math.round(calmSeconds7d / 60),
    totalSessions7d: sessions7d.length,
    totalReframes: reflections.length,
    gentleStreakDays,
    quadrantCounts,
    correlations: correlations.slice(0, 6),
    pixelMoods,
  };
}

export async function resetAllMindData(): Promise<void> {
  const db = await getDatabase();
  await db.execAsync(`
    DELETE FROM mind_checkins;
    DELETE FROM mind_sessions;
    DELETE FROM cbt_reflections;
    DELETE FROM mind_course_progress;
  `);
}

function safeParseArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
