import { neuroBodyEngine } from '../body/neurobody-engine';
import { createTask, deleteTask, getAllTasks } from '../tasks/task-engine';
import { getTransactionsV2 } from '../finance/finance-service';
import { activateRoughDayMode, revertRoughDayMode } from '../lifeos/rough-day-service';
import { unlockGlassMedal } from '../gamification/medal-catalog';

export type MicroCoachDomain = 'water' | 'sleep' | 'finance' | 'tasks';

export interface MicroCoachSuggestion {
  id: string;
  domain: MicroCoachDomain;
  message: string;
  actionLabel: string;
  apply: () => Promise<{ undoLabel?: string; undo?: () => Promise<void> }>;
}

export async function getMicroCoachSuggestion(
  domain: MicroCoachDomain
): Promise<MicroCoachSuggestion | null> {
  const now = new Date();
  const hour = now.getHours();
  const todayStr = now.toISOString().split('T')[0];

  if (domain === 'water') {
    const summary = await neuroBodyEngine.getDaySummary(todayStr).catch(() => null);
    const waterMl = Number((summary as { waterTotalMl?: number } | null)?.waterTotalMl ?? 0);
    if (waterMl < 1500) {
      return {
        id: `coach_water_${todayStr}`,
        domain: 'water',
        message:
          waterMl === 0
            ? 'No water logged yet today. Want to add a 250ml glass now?'
            : `${waterMl}ml today so far. Add a quick 250ml glass?`,
        actionLabel: '+250ml',
        apply: async () => {
          await neuroBodyEngine.addWater(250, 'water');
          await unlockGlassMedal('medal_water_common');
          return {
            undoLabel: 'Removed 250ml water',
            undo: async () => {
              await neuroBodyEngine.addWater(-250, 'water');
            },
          };
        },
      };
    }
    return null;
  }

  if (domain === 'sleep') {
    if (hour >= 19 || hour < 6) {
      const tomorrowOrTonight = `${todayStr} 22:30`;
      return {
        id: `coach_sleep_${todayStr}`,
        domain: 'sleep',
        message: 'Wind down gently tonight. Add a 10m stretch reminder at 10:30 PM?',
        actionLabel: 'Add 10:30 PM',
        apply: async () => {
          const created = await createTask({
            title: '10m evening stretch & wind-down',
            dueLocal: tomorrowOrTonight,
            priority: 'normal',
          });
          await unlockGlassMedal('medal_sleep_common');
          return {
            undo: async () => {
              await deleteTask(created.taskId);
            },
          };
        },
      };
    }
    return null;
  }

  if (domain === 'finance') {
    const txs = await getTransactionsV2({ limit: 40 }).catch(() => []);
    const spentToday = txs
      .filter((t) => t.type === 'expense' && t.date === todayStr)
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    if (spentToday > 0) {
      return {
        id: `coach_finance_${todayStr}`,
        domain: 'finance',
        message: `Rs ${Math.round(spentToday)} spent today. Lock a 24h mindful spend check tomorrow?`,
        actionLabel: 'Set Check',
        apply: async () => {
          const tomorrow = new Date(Date.now() + 86_400_000).toISOString().split('T')[0];
          const created = await createTask({
            title: 'Review yesterday expenses & no-spend check',
            dueLocal: `${tomorrow} 09:00`,
            priority: 'normal',
          });
          await unlockGlassMedal('medal_finance_common');
          return {
            undo: async () => {
              await deleteTask(created.taskId);
            },
          };
        },
      };
    }
    return null;
  }

  if (domain === 'tasks') {
    const tasks = await getAllTasks().catch(() => []);
    const pending = tasks.filter(
      (t) => t.status !== 'completed' && t.status !== 'cancelled'
    );
    if (pending.length > 3 && hour >= 16) {
      return {
        id: `coach_tasks_${todayStr}`,
        domain: 'tasks',
        message: `${pending.length} tasks open. Keep top 3 and move the rest to tomorrow?`,
        actionLabel: 'Lighten Day',
        apply: async () => {
          const res = await activateRoughDayMode('cloudy');
          return {
            undo: async () => {
              await revertRoughDayMode(res.undoEntries);
            },
          };
        },
      };
    }
    return null;
  }

  return null;
}
