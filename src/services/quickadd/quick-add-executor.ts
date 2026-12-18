import AsyncStorage from '@react-native-async-storage/async-storage';
import { createTask, deleteTask } from '../tasks/task-engine';
import { saveTransactionV2, deleteTransactionV2 } from '../finance/finance-service';
import { neuroBodyEngine } from '../body/neurobody-engine';
import { completeHabitToday, createHabit, toggleHabitToday } from '../habits/habit-service';
import { walletService } from '../wallet/wallet-service';
import { unlockGlassMedal } from '../gamification/medal-catalog';
import type { QuickAddParsedItem } from './quick-add-parser';

const LAST_XP_KEY = '@nn_quickadd_last_xp_at_v1';
const MASCOT_ADD_COUNT_KEY = '@nn_kage_quickadd_count_v1';

export interface QuickAddUndoEntry {
  kind: 'task' | 'expense' | 'water' | 'habit';
  id?: string;
  waterMl?: number;
}

export interface QuickAddExecutionResult {
  savedCount: number;
  primaryModuleName: string;
  xpAwarded: number;
  undoEntries: QuickAddUndoEntry[];
}

type DojoRefreshListener = () => void;
const dojoRefreshListeners = new Set<DojoRefreshListener>();

export function subscribeDojoQuickAddRefresh(listener: DojoRefreshListener): () => void {
  dojoRefreshListeners.add(listener);
  return () => {
    dojoRefreshListeners.delete(listener);
  };
}

export function emitDojoQuickAddRefresh(): void {
  dojoRefreshListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export async function getKageQuickAddCount(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(MASCOT_ADD_COUNT_KEY);
    return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
  } catch {
    return 0;
  }
}

export async function incrementKageQuickAddCount(): Promise<number> {
  const next = (await getKageQuickAddCount()) + 1;
  await AsyncStorage.setItem(MASCOT_ADD_COUNT_KEY, String(next)).catch(() => {});
  return next;
}

export async function executeQuickAddBatch(
  items: QuickAddParsedItem[],
  viaMascot = false
): Promise<QuickAddExecutionResult> {
  const undoEntries: QuickAddUndoEntry[] = [];
  const todayStr = new Date().toISOString().split('T')[0];

  for (const item of items) {
    if (item.type === 'task' || item.type === 'reminder') {
      const created = await createTask({
        title: item.title,
        dueLocal: item.dueLocal,
        priority: item.type === 'reminder' ? 'high' : 'normal',
      });
      undoEntries.push({ kind: 'task', id: created.taskId });
    } else if (item.type === 'expense') {
      const amount = item.amount && item.amount > 0 ? item.amount : 50;
      const tx = await saveTransactionV2({
        type: 'expense',
        amount,
        description: item.title,
        merchantName: item.title,
        date: todayStr,
        source: 'manual',
      });
      undoEntries.push({ kind: 'expense', id: tx.id });
    } else if (item.type === 'water') {
      const ml = item.waterMl && item.waterMl > 0 ? item.waterMl : 250;
      await neuroBodyEngine.addWater(ml, 'water');
      await unlockGlassMedal('medal_water_common');
      undoEntries.push({ kind: 'water', waterMl: ml });
    } else if (item.type === 'habit') {
      let habitId = item.habitId;
      if (!habitId) {
        const createdList = await createHabit({
          title: item.habitTitle || item.title,
          category: 'body',
        });
        habitId = createdList[createdList.length - 1]?.id;
      }
      if (habitId) {
        await completeHabitToday(habitId);
        undoEntries.push({ kind: 'habit', id: habitId });
      }
    }
  }

  let xpAwarded = 0;
  if (undoEntries.length > 0) {
    try {
      const now = Date.now();
      const lastRaw = await AsyncStorage.getItem(LAST_XP_KEY);
      const lastMs = lastRaw ? parseInt(lastRaw, 10) || 0 : 0;
      if (now - lastMs >= 3600_000) {
        const hourBucket = Math.floor(now / 3600_000);
        await walletService.creditCoins(
          0,
          5,
          'task',
          'Quick Add habit reward',
          `quickadd_xp_${hourBucket}`
        );
        await AsyncStorage.setItem(LAST_XP_KEY, String(now));
        xpAwarded = 5;
      }
    } catch {
      // non-fatal
    }
  }

  if (viaMascot && undoEntries.length > 0) {
    await incrementKageQuickAddCount();
  }

  emitDojoQuickAddRefresh();

  const firstType = items[0]?.type ?? 'task';
  const moduleLabelMap = {
    task: 'Tasks',
    reminder: 'Reminders',
    expense: 'Wallet',
    water: 'Water',
    habit: 'Habits',
  } as const;

  return {
    savedCount: undoEntries.length,
    primaryModuleName: moduleLabelMap[firstType],
    xpAwarded,
    undoEntries,
  };
}

export async function undoQuickAddBatch(entries: QuickAddUndoEntry[]): Promise<void> {
  for (const entry of entries) {
    try {
      if (entry.kind === 'task' && entry.id) {
        await deleteTask(entry.id);
      } else if (entry.kind === 'expense' && entry.id) {
        await deleteTransactionV2(entry.id);
      } else if (entry.kind === 'habit' && entry.id) {
        await toggleHabitToday(entry.id);
      } else if (entry.kind === 'water' && entry.waterMl) {
        await neuroBodyEngine.addWater(-entry.waterMl, 'water');
      }
    } catch {
      // best effort revert
    }
  }
  emitDojoQuickAddRefresh();
}
