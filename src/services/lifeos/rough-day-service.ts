import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAllTasks, updateTask, type LifeOSTask } from '../tasks/task-engine';
import { emitDojoQuickAddRefresh } from '../quickadd/quick-add-executor';

export type MoodWeather = 'sunny' | 'breezy' | 'cloudy' | 'stormy';

const STORAGE_MOOD_KEY = '@nn_today_mood_weather_v1';
const STORAGE_UNDO_KEY = '@nn_rough_day_undo_v1';
const STORAGE_GENTLE_DATE_KEY = '@nn_rough_day_date_v1';

interface StoredMoodState {
  date: string;
  mood: MoodWeather;
}

export interface RoughDayUndoEntry {
  taskId: string;
  prevDueLocal: string | null;
}

export interface RoughDayResult {
  mood: MoodWeather;
  keptCount: number;
  movedCount: number;
  undoEntries: RoughDayUndoEntry[];
}

function getTodayDateStr(d: Date = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getTomorrowDueLocal(prevDueLocal: string | null | undefined): string {
  const tomorrow = new Date(Date.now() + 86_400_000);
  const datePart = getTodayDateStr(tomorrow);
  const timePart =
    prevDueLocal && prevDueLocal.includes(' ')
      ? prevDueLocal.split(' ')[1]
      : '09:00';
  return `${datePart} ${timePart}`;
}

function priorityScore(p: LifeOSTask['priority']): number {
  switch (p) {
    case 'urgent':
      return 4;
    case 'high':
      return 3;
    case 'normal':
      return 2;
    default:
      return 1;
  }
}

export async function getTodayMoodWeather(): Promise<MoodWeather> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_MOOD_KEY);
    if (!raw) return 'sunny';
    const parsed = JSON.parse(raw) as StoredMoodState;
    if (parsed.date === getTodayDateStr()) {
      return parsed.mood;
    }
  } catch {
    // ignore
  }
  return 'sunny';
}

export async function isGentleProtectedDay(): Promise<boolean> {
  try {
    const d = await AsyncStorage.getItem(STORAGE_GENTLE_DATE_KEY);
    return d === getTodayDateStr();
  } catch {
    return false;
  }
}

export async function setMoodWeather(mood: MoodWeather): Promise<RoughDayResult> {
  const today = getTodayDateStr();
  await AsyncStorage.setItem(
    STORAGE_MOOD_KEY,
    JSON.stringify({ date: today, mood } satisfies StoredMoodState)
  ).catch(() => {});

  if (mood === 'sunny' || mood === 'breezy') {
    await AsyncStorage.removeItem(STORAGE_GENTLE_DATE_KEY).catch(() => {});
    return { mood, keptCount: 0, movedCount: 0, undoEntries: [] };
  }

  return activateRoughDayMode(mood);
}

export async function activateRoughDayMode(mood: MoodWeather = 'stormy'): Promise<RoughDayResult> {
  const today = getTodayDateStr();
  await AsyncStorage.setItem(STORAGE_GENTLE_DATE_KEY, today).catch(() => {});

  const allTasks = await getAllTasks();
  const pendingToday = allTasks.filter((t) => {
    if (t.status === 'completed' || t.status === 'cancelled') return false;
    if (!t.dueLocal) return true;
    return t.dueLocal.slice(0, 10) <= today;
  });

  // Sort by priority desc, then earliest dueLocal
  const sorted = [...pendingToday].sort((a, b) => {
    const diff = priorityScore(b.priority) - priorityScore(a.priority);
    if (diff !== 0) return diff;
    return (a.dueLocal || '9999').localeCompare(b.dueLocal || '9999');
  });

  const keep = sorted.slice(0, 3);
  const toMove = sorted.slice(3);
  const undoEntries: RoughDayUndoEntry[] = [];

  for (const task of toMove) {
    const nextDue = getTomorrowDueLocal(task.dueLocal);
    undoEntries.push({ taskId: task.taskId, prevDueLocal: task.dueLocal ?? null });
    await updateTask(task.taskId, { dueLocal: nextDue });
  }

  if (undoEntries.length > 0) {
    await AsyncStorage.setItem(STORAGE_UNDO_KEY, JSON.stringify(undoEntries)).catch(() => {});
  }
  emitDojoQuickAddRefresh();

  return {
    mood,
    keptCount: keep.length,
    movedCount: undoEntries.length,
    undoEntries,
  };
}

export async function revertRoughDayMode(entries?: RoughDayUndoEntry[]): Promise<void> {
  let target = entries;
  if (!target) {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_UNDO_KEY);
      if (raw) target = JSON.parse(raw) as RoughDayUndoEntry[];
    } catch {
      target = [];
    }
  }

  if (target && target.length > 0) {
    for (const item of target) {
      await updateTask(item.taskId, { dueLocal: item.prevDueLocal });
    }
  }
  await AsyncStorage.multiRemove([STORAGE_UNDO_KEY, STORAGE_GENTLE_DATE_KEY]).catch(() => {});
  await AsyncStorage.setItem(
    STORAGE_MOOD_KEY,
    JSON.stringify({ date: getTodayDateStr(), mood: 'sunny' } satisfies StoredMoodState)
  ).catch(() => {});
  emitDojoQuickAddRefresh();
}
