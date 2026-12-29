export type ReviewMode = 'daily' | 'week' | 'month' | 'year';

export type ReviewStatus = 'draft' | 'in_progress' | 'completed' | 'reopened';

export type ReviewMood = 'rough' | 'low' | 'okay' | 'good' | 'great';

export type HeatmapMode = 'mood' | 'habits' | 'activity' | 'focus';

export const REVIEW_MOOD_META: Record<
  ReviewMood,
  { label: string; score: number; emoji: string; tint: string; border: string }
> = {
  rough: { label: 'Rough', score: 1, emoji: '😣', tint: 'rgba(220, 38, 38, 0.16)', border: '#dc2626' },
  low: { label: 'Low', score: 2, emoji: '😔', tint: 'rgba(217, 119, 6, 0.16)', border: '#d97706' },
  okay: { label: 'Okay', score: 3, emoji: '😐', tint: 'rgba(100, 116, 139, 0.16)', border: '#64748b' },
  good: { label: 'Good', score: 4, emoji: '🙂', tint: 'rgba(16, 185, 129, 0.18)', border: '#10b981' },
  great: { label: 'Great', score: 5, emoji: '😄', tint: 'rgba(14, 165, 233, 0.20)', border: '#0ea5e9' },
};

export const REVIEW_MOOD_ORDER: ReviewMood[] = ['rough', 'low', 'okay', 'good', 'great'];

export interface ReviewPrompts {
  proudOf: string;
  wentWell?: string;
  feltHeavy: string;
  surprised?: string;
  learned?: string;
  remember?: string;
  doDifferently: string;
  threeWords?: string[];
  nextYearWord?: string;
}

export interface SavedReview {
  id: string;
  type: ReviewMode;
  periodKey: string;
  periodStart?: string;
  periodEnd?: string;
  timezone?: string;
  status?: ReviewStatus;
  mood?: ReviewMood;
  dayRating?: number;
  energyRating?: number;
  prompts: ReviewPrompts;
  intentions: string[];
  tagline?: string;
  savedToLifeLog?: boolean;
  hideLifeInWeeks?: boolean;
  closedAt?: string;
  updatedAt: string;
  createdAt: string;
}

export interface ReviewDayPoint {
  date: string;
  label: string;
  dayNum: number;
  habitPct: number;
  habitsDone: number;
  habitsTotal: number;
  tasksDone: number;
  mood?: ReviewMood;
  hasJournal: boolean;
  hasMemoryPhoto: boolean;
  dailyReviewCompleted?: boolean;
}

export interface LifeBalanceRing {
  key: 'health' | 'work' | 'money' | 'people' | 'home' | 'adventure';
  label: string;
  percent: number;
  color: string;
}

export interface LooseEndTask {
  id: string;
  title: string;
  dueDate?: string;
}

export interface ReviewHabitBreakdown {
  id: string;
  title: string;
  doneDays: number;
  totalDays: number;
  percent: number;
}

export interface ReviewMonthBar {
  monthIndex: number;
  label: string;
  habitPct: number;
  tasksDone: number;
  daysActive: number;
}

export interface ReviewWeekdayBar {
  weekdayIndex: number;
  label: string;
  tasksDone: number;
}

export interface ReviewRecords {
  longestRunDays: number;
  longestRunRange: string;
  mostDoneInDayCount: number;
  mostDoneInDayDate: string;
  fullestWeekCount: number;
  fullestWeekLabel: string;
  steadiestMonthPct: number;
  steadiestMonthName: string;
  booksCompleted: number;
}

export interface ReviewMemoryItem {
  id: string;
  date: string;
  text: string;
  photoUri?: string;
}

export interface MobileReviewData {
  closedReviews: SavedReview[];
  currentReview: SavedReview | null;
  userBirthDate: string | null;
  lifeBalance: LifeBalanceRing[];
  daily: {
    date: string;
    tasksDone: number;
    habitsDone: number;
    habitsTotal: number;
    habitPct: number;
    mood?: ReviewMood;
    journalCount: number;
    looseEnds: LooseEndTask[];
  };
  week: {
    days: ReviewDayPoint[];
    habitPct: number;
    prevHabitPct: number;
    tasksDone: number;
    prevTasksDone: number;
    wins: string[];
    looseEnds: LooseEndTask[];
  };
  month: {
    days: ReviewDayPoint[];
    habitPct: number;
    prevHabitPct: number;
    elapsedDays: number;
    dominantMood: ReviewMood | null;
    tasksDone: number;
    prevTasksDone: number;
    wordsWritten: number;
    prevWordsWritten: number;
    habits: ReviewHabitBreakdown[];
    strongestHabit: ReviewHabitBreakdown | null;
    needsAttentionHabit: ReviewHabitBreakdown | null;
  };
  year: {
    year: number;
    isCurrentYear: boolean;
    daysActive: number;
    habitsCompleted: number;
    tasksFinished: number;
    daysJournaled: number;
    booksCompleted: number;
    monthlyBars: ReviewMonthBar[];
    weekdayBars: ReviewWeekdayBar[];
    wins: string[];
    records: ReviewRecords;
    memories: ReviewMemoryItem[];
    quotes: { text: string; date: string; source: string }[];
  };
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateIso(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDateIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getMondayOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export function addDays(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
}

export function getWeekNumber(d: Date): number {
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayNum = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNum + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayNum = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNum + 3);
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
}

export function formatShortDayMonth(iso: string): string {
  return parseDateIso(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function formatFullDate(iso: string): string {
  return parseDateIso(iso).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function normalizeMoodValue(raw: unknown): ReviewMood | undefined {
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (['rough', 'terrible', 'awful', 'bad', 'angry', 'stressed'].includes(lower)) return 'rough';
    if (['low', 'sad', 'tired', 'anxious'].includes(lower)) return 'low';
    if (['okay', 'ok', 'neutral', 'calm', 'fine'].includes(lower)) return 'okay';
    if (['good', 'happy', 'grateful', 'peaceful'].includes(lower)) return 'good';
    if (['great', 'amazing', 'excited', 'joyful', 'energized'].includes(lower)) return 'great';
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw <= 2) return 'rough';
    if (raw <= 4) return 'low';
    if (raw <= 6) return 'okay';
    if (raw <= 8) return 'good';
    return 'great';
  }
  return undefined;
}
