import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getDatabase } from '../database/database';
import { getTodayKey } from '../storage';
import { blockerEngine } from '../blocker/blocker-engine';

export type ScrollRange = 'day' | 'week' | 'month';

export interface ScrollDailyRow {
  date: string;
  igReels: number;
  ytShorts: number;
  total: number;
  blockedAttempts: number;
  budget: number;
  brainScore: number;
}

export interface ScrollRangeStats {
  range: ScrollRange;
  totalReels: number;
  igTotal: number;
  ytTotal: number;
  blockedTotal: number;
  avgPerDay: number;
  avgBudget: number;
  underBudgetDays: number;
  daysCount: number;
  bestDayLabel: string;
  timeReclaimedMinutes: number;
  calmStreakDays: number;
  avgBrainScore: number;
  series: { label: string; value: number; budget: number; date: string }[];
  insightText: string;
}

export interface ScrollGuardExtraRules {
  mindfulPauseSec: 0 | 5 | 15 | 30;
  recallCheckEvery: 0 | 10 | 20 | 30;
  hudAutoDim: boolean;
}

const RULES_KEY = '@nn_scroll_guard_rules_v1';

export const DEFAULT_SCROLL_EXTRA_RULES: ScrollGuardExtraRules = {
  mindfulPauseSec: 5,
  recallCheckEvery: 20,
  hudAutoDim: true,
};

export async function getScrollExtraRules(): Promise<ScrollGuardExtraRules> {
  try {
    const raw = await AsyncStorage.getItem(RULES_KEY);
    if (!raw) return DEFAULT_SCROLL_EXTRA_RULES;
    return { ...DEFAULT_SCROLL_EXTRA_RULES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SCROLL_EXTRA_RULES;
  }
}

export async function saveScrollExtraRules(
  patch: Partial<ScrollGuardExtraRules>
): Promise<ScrollGuardExtraRules> {
  const cur = await getScrollExtraRules();
  const next = { ...cur, ...patch };
  await AsyncStorage.setItem(RULES_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export async function syncTodayScrollSnapshot(): Promise<ScrollDailyRow> {
  const date = getTodayKey();
  let ig = 0;
  let yt = 0;
  let total = 0;
  let budget = 30;
  let brainScore = 100;

  if (Platform.OS === 'android') {
    try {
      total = blockerEngine.getTodayReelsCount();
      budget = Math.max(1, blockerEngine.getReelDailyBudget() || 30);
      brainScore = blockerEngine.getBrainStateScore();
      // Derive IG/YT split gracefully when native split getters exist
      const eng = blockerEngine as unknown as {
        getTodayInstagramCount?: () => number;
        getTodayYoutubeCount?: () => number;
      };
      if (typeof eng.getTodayInstagramCount === 'function') {
        ig = eng.getTodayInstagramCount();
      }
      if (typeof eng.getTodayYoutubeCount === 'function') {
        yt = eng.getTodayYoutubeCount();
      }
      if (ig === 0 && yt === 0 && total > 0) {
        ig = total;
      }
    } catch {
      // safe fallback
    }
  }

  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO scroll_stats_daily (
      date, ig_reels, yt_shorts, blocked_attempts, budget, brain_score, updated_at
    ) VALUES (?, ?, ?, 0, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      ig_reels = MAX(scroll_stats_daily.ig_reels, excluded.ig_reels),
      yt_shorts = MAX(scroll_stats_daily.yt_shorts, excluded.yt_shorts),
      budget = excluded.budget,
      brain_score = excluded.brain_score,
      updated_at = excluded.updated_at`,
    [date, ig, yt, budget, brainScore, now]
  );

  return {
    date,
    igReels: ig,
    ytShorts: yt,
    total: Math.max(total, ig + yt),
    blockedAttempts: 0,
    budget,
    brainScore,
  };
}

export async function getScrollRangeStats(range: ScrollRange): Promise<ScrollRangeStats> {
  const daysCount = range === 'day' ? 1 : range === 'week' ? 7 : 30;
  const db = await getDatabase();

  const rows = await db.getAllAsync<{
    date: string;
    ig_reels: number;
    yt_shorts: number;
    blocked_attempts: number;
    budget: number;
    brain_score: number;
  }>('SELECT * FROM scroll_stats_daily ORDER BY date DESC LIMIT 60');

  const rowMap = new Map(rows.map((r) => [r.date, r]));
  const today = new Date();
  const series: ScrollRangeStats['series'] = [];

  let igTotal = 0;
  let ytTotal = 0;
  let blockedTotal = 0;
  let budgetSum = 0;
  let brainSum = 0;
  let underBudgetDays = 0;
  let bestVal = Number.POSITIVE_INFINITY;
  let bestDayLabel = 'Today';

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400_000);
    const key = d.toISOString().split('T')[0];
    const rec = rowMap.get(key);
    const ig = rec?.ig_reels ?? 0;
    const yt = rec?.yt_shorts ?? 0;
    const total = ig + yt;
    const budget = rec?.budget ?? 30;
    const brain = rec?.brain_score ?? 100;

    igTotal += ig;
    ytTotal += yt;
    blockedTotal += rec?.blocked_attempts ?? 0;
    budgetSum += budget;
    brainSum += brain;
    if (total <= budget) underBudgetDays += 1;

    const shortLabel =
      range === 'day'
        ? 'Today'
        : range === 'week'
          ? d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2)
          : String(d.getDate());

    if (total < bestVal) {
      bestVal = total;
      bestDayLabel = shortLabel;
    }

    series.push({ label: shortLabel, value: total, budget, date: key });
  }

  const totalReels = igTotal + ytTotal;
  const avgPerDay = Number((totalReels / Math.max(1, daysCount)).toFixed(1));
  const avgBudget = Math.round(budgetSum / Math.max(1, daysCount));
  const avgBrainScore = Math.round(brainSum / Math.max(1, daysCount));
  const savedReels = Math.max(0, budgetSum - totalReels);
  const timeReclaimedMinutes = Math.round((savedReels * 40) / 60);

  let calmStreakDays = 0;
  for (let i = 0; i < 30; i++) {
    const d = new Date(today.getTime() - i * 86400_000);
    const key = d.toISOString().split('T')[0];
    const rec = rowMap.get(key);
    const total = rec ? rec.ig_reels + rec.yt_shorts : 0;
    const budget = rec?.budget ?? 30;
    if (total <= budget) calmStreakDays += 1;
    else break;
  }

  const insightText =
    totalReels === 0
      ? 'Zero Reels/Shorts logged in this window. Your focus is crystal clear!'
      : avgPerDay <= avgBudget
        ? `Great calm rhythm! You stayed under budget on ${underBudgetDays}/${daysCount} days and reclaimed ~${timeReclaimedMinutes}m.`
        : `Average ${avgPerDay}/day is slightly above your ${avgBudget} goal. Try turning on a 15s Mindful Pause in Rules.`;

  return {
    range,
    totalReels,
    igTotal,
    ytTotal,
    blockedTotal,
    avgPerDay,
    avgBudget,
    underBudgetDays,
    daysCount,
    bestDayLabel,
    timeReclaimedMinutes,
    calmStreakDays,
    avgBrainScore,
    series,
    insightText,
  };
}

export function buildScrollShareCaption(stats: ScrollRangeStats): string {
  const period =
    stats.range === 'day'
      ? 'today'
      : stats.range === 'week'
        ? 'this week'
        : 'this month';
  return `My Scroll Guard report (${period}): ${stats.totalReels} Reels/Shorts · ~${stats.timeReclaimedMinutes}m reclaimed · ${stats.calmStreakDays}d calm streak · ${stats.avgBrainScore}% Focus.\nGuarded locally with NeuroNinja.`;
}
