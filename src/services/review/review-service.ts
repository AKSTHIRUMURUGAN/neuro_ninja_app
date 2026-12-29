import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAllTasks, toggleTaskComplete, updateTask } from '../tasks/task-engine';
import { getHabits } from '../habits/habit-service';
import { getJournalEntries } from '../journal/journal-service';
import { lifeLogService } from '../life-log/life-log-service';
import { loadBooks } from '../../features/library/bookService';
import { realmApiClient } from '../shinobi-realm/realm-api-client';
import {
  addDays,
  formatShortDayMonth,
  getMondayOfWeek,
  normalizeMoodValue,
  parseDateIso,
  toDateIso,
  type LifeBalanceRing,
  type LooseEndTask,
  type MobileReviewData,
  type ReviewDayPoint,
  type ReviewHabitBreakdown,
  type ReviewMode,
  type ReviewMonthBar,
  type ReviewMood,
  type ReviewPrompts,
  type ReviewStatus,
  type ReviewWeekdayBar,
  type SavedReview,
} from '../../types/review';

const REVIEWS_STORAGE_KEY = '@nn_reviews_v1';
const BIRTH_DATE_STORAGE_KEY = '@nn_user_birth_date_v1';
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

function dominantMood(moods: ReviewMood[]): ReviewMood | null {
  if (moods.length === 0) return null;
  const counts = new Map<ReviewMood, number>();
  for (const m of moods) counts.set(m, (counts.get(m) ?? 0) + 1);
  let best = moods[0];
  let bestCount = 0;
  for (const [m, c] of counts.entries()) {
    if (c > bestCount) {
      best = m;
      bestCount = c;
    }
  }
  return best;
}

function extractDateKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : toDateIso(d);
}

class ReviewService {
  async loadLocalReviews(): Promise<SavedReview[]> {
    try {
      const raw = await AsyncStorage.getItem(REVIEWS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as SavedReview[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async saveLocalReviews(list: SavedReview[]): Promise<void> {
    try {
      await AsyncStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(list));
    } catch {}
  }

  async loadBirthDate(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(BIRTH_DATE_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async saveBirthDate(birthDate: string): Promise<void> {
    await AsyncStorage.setItem(BIRTH_DATE_STORAGE_KEY, birthDate);
    try {
      await realmApiClient.request('POST', '/api/reviews', {
        action: 'updateBirthDate',
        birthDate,
      });
    } catch {}
  }

  async saveReview(payload: {
    type: ReviewMode;
    periodKey: string;
    status?: ReviewStatus;
    mood?: ReviewMood;
    dayRating?: number;
    energyRating?: number;
    prompts: ReviewPrompts;
    intentions: string[];
    tagline?: string;
    savedToLifeLog?: boolean;
    hideLifeInWeeks?: boolean;
    close?: boolean;
  }): Promise<SavedReview> {
    const existingList = await this.loadLocalReviews();
    const id = `rev_${payload.type}_${payload.periodKey}`;
    const existing = existingList.find((r) => r.id === id);
    const now = new Date().toISOString();
    const nextStatus: ReviewStatus = payload.close
      ? 'completed'
      : payload.status ?? existing?.status ?? 'draft';

    const record: SavedReview = {
      id,
      type: payload.type,
      periodKey: payload.periodKey,
      periodStart: payload.periodKey,
      periodEnd: payload.periodKey,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      status: nextStatus,
      mood: payload.mood ?? existing?.mood,
      dayRating: payload.dayRating ?? existing?.dayRating,
      energyRating: payload.energyRating ?? existing?.energyRating,
      prompts: payload.prompts,
      intentions: payload.intentions,
      tagline: payload.tagline ?? existing?.tagline,
      savedToLifeLog: payload.savedToLifeLog ?? existing?.savedToLifeLog,
      hideLifeInWeeks: payload.hideLifeInWeeks ?? existing?.hideLifeInWeeks,
      closedAt:
        nextStatus === 'completed'
          ? (existing?.closedAt ?? now)
          : nextStatus === 'reopened'
            ? undefined
            : existing?.closedAt,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const nextList = [record, ...existingList.filter((r) => r.id !== id)].sort((a, b) =>
      b.periodKey.localeCompare(a.periodKey)
    );
    await this.saveLocalReviews(nextList);

    try {
      await realmApiClient.request('POST', '/api/reviews', payload);
    } catch {}

    return record;
  }

  async handleLooseEnd(
    taskId: string,
    op: 'move_tomorrow' | 'move_next_week' | 'done' | 'drop'
  ): Promise<void> {
    if (op === 'done') {
      await toggleTaskComplete(taskId);
    } else if (op === 'drop') {
      await updateTask(taskId, { status: 'cancelled' });
    } else if (op === 'move_tomorrow') {
      const tomorrow = toDateIso(addDays(new Date(), 1));
      await updateTask(taskId, { dueLocal: `${tomorrow}T09:00:00` });
    } else {
      const nextMon = toDateIso(addDays(getMondayOfWeek(new Date()), 7));
      await updateTask(taskId, { dueLocal: `${nextMon}T09:00:00` });
    }
  }

  async loadReviewData(
    mode: ReviewMode,
    dayKeyIso: string,
    weekStartIso: string,
    monthKey: string,
    yearNum: number
  ): Promise<MobileReviewData> {
    const [localReviews, birthDate, habits, tasks, journals, memories, books] = await Promise.all([
      this.loadLocalReviews(),
      this.loadBirthDate(),
      getHabits().catch(() => []),
      getAllTasks().catch(() => []),
      getJournalEntries().catch(() => []),
      lifeLogService.loadLocalMemories().catch(() => []),
      loadBooks().catch(() => []),
    ]);

    const today = new Date();
    const totalHabits = habits.length;
    const habitSetByDate = new Map<string, Set<string>>();

    for (const h of habits) {
      const doneDates = [...(h.completedDays ?? []), ...(h.recoveredDays ?? [])];
      for (const dateKey of doneDates) {
        if (!habitSetByDate.has(dateKey)) habitSetByDate.set(dateKey, new Set());
        habitSetByDate.get(dateKey)!.add(h.id);
      }
    }

    const tasksDoneByDate = new Map<string, number>();
    for (const t of tasks) {
      if (t.status === 'completed') {
        const dk = extractDateKey(t.completedAt ?? t.updatedAt ?? t.createdAt);
        if (dk) tasksDoneByDate.set(dk, (tasksDoneByDate.get(dk) ?? 0) + 1);
      }
    }

    const moodByDate = new Map<string, ReviewMood>();
    const journalCountByDate = new Map<string, number>();
    const wordsByDate = new Map<string, number>();
    const winsByDate: { date: string; text: string }[] = [];

    for (const j of journals) {
      const dk = extractDateKey(j.date ?? j.createdAt);
      if (!dk) continue;
      journalCountByDate.set(dk, (journalCountByDate.get(dk) ?? 0) + 1);
      const mood = normalizeMoodValue(j.moodRating);
      if (mood) moodByDate.set(dk, mood);
      wordsByDate.set(dk, (wordsByDate.get(dk) ?? 0) + countWords(j.content) + countWords(j.title ?? ''));
      for (const w of j.eveningData?.wins ?? []) {
        if (w.trim()) winsByDate.push({ date: dk, text: w.trim() });
      }
      if (j.title?.trim()) winsByDate.push({ date: dk, text: j.title.trim() });
    }

    const memoryPhotosByDate = new Set<string>();
    for (const m of memories) {
      const dk = m.date;
      wordsByDate.set(dk, (wordsByDate.get(dk) ?? 0) + countWords(m.text));
      const mood = normalizeMoodValue(m.mood);
      if (mood && !moodByDate.has(dk)) moodByDate.set(dk, mood);
      if (m.photoUri) memoryPhotosByDate.add(dk);
      if (m.favorite && m.text.trim()) winsByDate.push({ date: dk, text: m.text.trim().slice(0, 120) });
    }

    const completedDaily = new Set(
      localReviews
        .filter((r) => r.type === 'daily' && (Boolean(r.closedAt) || r.status === 'completed'))
        .map((r) => r.periodKey)
    );

    const buildDay = (d: Date): ReviewDayPoint => {
      const iso = toDateIso(d);
      const done = habitSetByDate.get(iso)?.size ?? 0;
      return {
        date: iso,
        label: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 3),
        dayNum: d.getDate(),
        habitPct: totalHabits > 0 ? Math.min(100, Math.round((done / totalHabits) * 100)) : 0,
        habitsDone: done,
        habitsTotal: totalHabits,
        tasksDone: tasksDoneByDate.get(iso) ?? 0,
        mood: moodByDate.get(iso),
        hasJournal: (journalCountByDate.get(iso) ?? 0) > 0,
        hasMemoryPhoto: memoryPhotosByDate.has(iso),
        dailyReviewCompleted: completedDaily.has(iso),
      };
    };

    const avg = (arr: number[]) => (arr.length === 0 ? 0 : Math.round(arr.reduce((a, b) => a + b, 0) / arr.length));

    const getLooseEnds = (endIso: string): LooseEndTask[] =>
      tasks
        .filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
        .filter((t) => {
          const dk = extractDateKey(t.dueLocal ?? t.dueAtUtc);
          return !dk || dk <= endIso;
        })
        .slice(0, 15)
        .map((t) => ({
          id: t.taskId,
          title: t.title,
          dueDate: extractDateKey(t.dueLocal ?? t.dueAtUtc) ?? undefined,
        }));

    // Daily
    const dailyPt = buildDay(parseDateIso(dayKeyIso));

    // Week
    const wStart = parseDateIso(weekStartIso);
    const weekDates = Array.from({ length: 7 }, (_, i) => addDays(wStart, i));
    const prevWeekDates = Array.from({ length: 7 }, (_, i) => addDays(wStart, i - 7));
    const wPoints = weekDates.map(buildDay);
    const pwPoints = prevWeekDates.map(buildDay);
    const wSet = new Set(weekDates.map(toDateIso));
    const wEndIso = toDateIso(weekDates[6]);

    // Month (equivalent-elapsed-days comparison)
    const [mY, mM] = monthKey.split('-').map(Number);
    const mDaysCount = new Date(mY, mM, 0).getDate();
    const mDates = Array.from({ length: mDaysCount }, (_, i) => new Date(mY, mM - 1, i + 1));
    const isCurrentMonth = mY === today.getFullYear() && mM - 1 === today.getMonth();
    const elapsedDays = isCurrentMonth ? Math.max(1, today.getDate()) : mDaysCount;
    const curSlice = mDates.slice(0, elapsedDays);

    const pmDate = new Date(mY, mM - 2, 1);
    const pmDaysCount = new Date(pmDate.getFullYear(), pmDate.getMonth() + 1, 0).getDate();
    const pmDates = Array.from({ length: Math.min(elapsedDays, pmDaysCount) }, (_, i) =>
      new Date(pmDate.getFullYear(), pmDate.getMonth(), i + 1)
    );
    const mPoints = mDates.map(buildDay);
    const curPts = curSlice.map(buildDay);
    const pmPoints = pmDates.map(buildDay);

    const monthHabits: ReviewHabitBreakdown[] = habits
      .map((h) => {
        let doneDays = 0;
        for (const d of curSlice) {
          if (habitSetByDate.get(toDateIso(d))?.has(h.id)) doneDays += 1;
        }
        return {
          id: h.id,
          title: h.title,
          doneDays,
          totalDays: elapsedDays,
          percent: Math.min(100, Math.round((doneDays / elapsedDays) * 100)),
        };
      })
      .sort((a, b) => b.percent - a.percent);

    // Year
    const monthlyBars: ReviewMonthBar[] = [];
    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
    let daysActive = 0;
    let habitsCompleted = 0;
    let tasksFinished = 0;
    let daysJournaled = 0;
    let longestRun = 0;
    let longestRunStart = '';
    let longestRunEnd = '';
    let curRun = 0;
    let curRunStart = '';
    let mostDoneDay = 0;
    let mostDoneDate = '';
    const weekCounts = new Map<string, number>();

    for (let m = 0; m < 12; m++) {
      const cnt = new Date(yearNum, m + 1, 0).getDate();
      const dates = Array.from({ length: cnt }, (_, i) => new Date(yearNum, m, i + 1));
      const pts = dates.map(buildDay);
      let mActive = 0;
      let mTasks = 0;
      for (const p of pts) {
        const active = p.habitsDone > 0 || p.tasksDone > 0 || p.hasJournal || p.hasMemoryPhoto;
        if (active) {
          daysActive += 1;
          mActive += 1;
          if (curRun === 0) curRunStart = p.date;
          curRun += 1;
          if (curRun > longestRun) {
            longestRun = curRun;
            longestRunStart = curRunStart;
            longestRunEnd = p.date;
          }
        } else {
          curRun = 0;
        }
        habitsCompleted += p.habitsDone;
        tasksFinished += p.tasksDone;
        mTasks += p.tasksDone;
        if (p.hasJournal) daysJournaled += 1;
        if (p.tasksDone > mostDoneDay) {
          mostDoneDay = p.tasksDone;
          mostDoneDate = p.date;
        }
        const dObj = parseDateIso(p.date);
        weekdayCounts[(dObj.getDay() + 6) % 7] += p.tasksDone;
        const wk = toDateIso(getMondayOfWeek(dObj));
        weekCounts.set(wk, (weekCounts.get(wk) ?? 0) + p.tasksDone);
      }
      monthlyBars.push({
        monthIndex: m,
        label: MONTH_SHORT[m],
        habitPct: totalHabits > 0 ? avg(pts.map((p) => p.habitPct)) : 0,
        tasksDone: mTasks,
        daysActive: mActive,
      });
    }

    const weekdayBars: ReviewWeekdayBar[] = WEEKDAY_SHORT.map((label, idx) => ({
      weekdayIndex: idx,
      label,
      tasksDone: weekdayCounts[idx],
    }));

    let fullestWeekCount = 0;
    let fullestWeekKey = '';
    for (const [wk, c] of weekCounts.entries()) {
      if (c > fullestWeekCount) {
        fullestWeekCount = c;
        fullestWeekKey = wk;
      }
    }

    let steadiest = { pct: 0, idx: 0 };
    for (const b of monthlyBars) {
      if (b.habitPct > steadiest.pct) steadiest = { pct: b.habitPct, idx: b.monthIndex };
    }

    const yearPrefix = `${yearNum}-`;
    const booksCompleted = books.filter(
      (b) => b.status === 'finished' && (!b.finishBy || b.finishBy.startsWith(yearPrefix))
    ).length;

    // Life Balance (last 14 days)
    const last14 = Array.from({ length: 14 }, (_, i) => toDateIso(addDays(today, -i)));
    let health = 0;
    let work = 0;
    let money = 0;
    let people = 0;
    let home = 0;
    let adventure = 0;
    for (const dk of last14) {
      health += habitSetByDate.get(dk)?.size ?? 0;
      work += tasksDoneByDate.get(dk) ?? 0;
      if ((journalCountByDate.get(dk) ?? 0) > 0) home += 1;
      if (memoryPhotosByDate.has(dk)) adventure += 1;
    }
    for (const h of habits) {
      if (h.category === 'body' || h.category === 'sleep') health += 1;
      if (h.category === 'focus' || h.category === 'study') work += 1;
      if (h.category === 'mind') home += 1;
    }

    const score = (val: number, max: number) => (val <= 0 ? 0 : Math.min(100, Math.round((val / max) * 100)));
    const lifeBalance: LifeBalanceRing[] = [
      { key: 'health', label: 'Health', percent: score(health, 16), color: '#10b981' },
      { key: 'work', label: 'Work', percent: score(work, 12), color: '#6366f1' },
      { key: 'money', label: 'Money', percent: score(money, 4), color: '#f59e0b' },
      { key: 'people', label: 'People', percent: score(people, 4), color: '#ec4899' },
      { key: 'home', label: 'Home', percent: score(home, 8), color: '#14b8a6' },
      { key: 'adventure', label: 'Adventure', percent: score(adventure, 6), color: '#8b5cf6' },
    ];

    const periodKey =
      mode === 'daily' ? dayKeyIso : mode === 'week' ? weekStartIso : mode === 'month' ? monthKey : String(yearNum);
    const closedReviews = localReviews.filter((r) => Boolean(r.closedAt) || r.status === 'completed');
    const currentReview = localReviews.find((r) => r.type === mode && r.periodKey === periodKey) ?? null;

    const quotes = [
      ...closedReviews
        .filter((r) => r.periodKey.startsWith(yearPrefix) && r.prompts.proudOf?.trim())
        .map((r) => ({ text: r.prompts.proudOf.trim(), date: r.periodKey, source: r.type === 'daily' ? 'Daily Review' : 'Weekly Reset' })),
      ...winsByDate
        .filter((w) => w.date.startsWith(yearPrefix))
        .slice(0, 8)
        .map((w) => ({ text: w.text, date: w.date, source: 'Journal' })),
    ].slice(0, 10);

    return {
      closedReviews,
      currentReview,
      userBirthDate: birthDate,
      lifeBalance,
      daily: {
        date: dayKeyIso,
        tasksDone: dailyPt.tasksDone,
        habitsDone: dailyPt.habitsDone,
        habitsTotal: dailyPt.habitsTotal,
        habitPct: dailyPt.habitPct,
        mood: dailyPt.mood,
        journalCount: journalCountByDate.get(dayKeyIso) ?? 0,
        looseEnds: getLooseEnds(dayKeyIso),
      },
      week: {
        days: wPoints,
        habitPct: totalHabits > 0 ? avg(wPoints.map((p) => p.habitPct)) : 0,
        prevHabitPct: totalHabits > 0 ? avg(pwPoints.map((p) => p.habitPct)) : 0,
        tasksDone: wPoints.reduce((s, p) => s + p.tasksDone, 0),
        prevTasksDone: pwPoints.reduce((s, p) => s + p.tasksDone, 0),
        wins: winsByDate.filter((w) => wSet.has(w.date)).map((w) => w.text).slice(0, 6),
        looseEnds: getLooseEnds(wEndIso),
      },
      month: {
        days: mPoints,
        habitPct: totalHabits > 0 ? avg(curPts.map((p) => p.habitPct)) : 0,
        prevHabitPct: totalHabits > 0 ? avg(pmPoints.map((p) => p.habitPct)) : 0,
        elapsedDays,
        dominantMood: dominantMood(curPts.map((p) => p.mood).filter((x): x is ReviewMood => Boolean(x))),
        tasksDone: curPts.reduce((s, p) => s + p.tasksDone, 0),
        prevTasksDone: pmPoints.reduce((s, p) => s + p.tasksDone, 0),
        wordsWritten: curSlice.reduce((s, d) => s + (wordsByDate.get(toDateIso(d)) ?? 0), 0),
        prevWordsWritten: pmDates.reduce((s, d) => s + (wordsByDate.get(toDateIso(d)) ?? 0), 0),
        habits: monthHabits,
        strongestHabit: monthHabits.length > 0 ? monthHabits[0] : null,
        needsAttentionHabit: monthHabits.length > 1 ? monthHabits[monthHabits.length - 1] : null,
      },
      year: {
        year: yearNum,
        isCurrentYear: yearNum === today.getFullYear(),
        daysActive,
        habitsCompleted,
        tasksFinished,
        daysJournaled,
        booksCompleted,
        monthlyBars,
        weekdayBars,
        wins: winsByDate.filter((w) => w.date.startsWith(yearPrefix)).map((w) => w.text).slice(0, 10),
        records: {
          longestRunDays: longestRun,
          longestRunRange: longestRunStart && longestRunEnd
            ? `${formatShortDayMonth(longestRunStart)} – ${formatShortDayMonth(longestRunEnd)}`
            : 'Keep showing up',
          mostDoneInDayCount: mostDoneDay,
          mostDoneInDayDate: mostDoneDate ? formatShortDayMonth(mostDoneDate) : 'No tasks yet',
          fullestWeekCount,
          fullestWeekLabel: fullestWeekKey ? `Week of ${formatShortDayMonth(fullestWeekKey)}` : 'No tasks yet',
          steadiestMonthPct: steadiest.pct,
          steadiestMonthName: steadiest.pct > 0 ? MONTH_FULL[steadiest.idx] : 'In progress',
          booksCompleted,
        },
        memories: memories
          .filter((m) => m.date.startsWith(yearPrefix) && Boolean(m.photoUri))
          .slice(0, 10)
          .map((m) => ({ id: m.id, date: m.date, text: m.text, photoUri: m.photoUri })),
        quotes,
      },
    };
  }
}

export const reviewService = new ReviewService();
