import * as Clipboard from 'expo-clipboard';
import * as Notifications from 'expo-notifications';
import { addOrUpdateAlarm, deleteAlarm, getAlarms, toggleAlarm } from '../alarms/alarm-engine';
import { neuroBodyEngine } from '../body/neurobody-engine';
import {
  createCalendarBlock,
  detectConflicts,
  getBlocksForDay,
} from '../calendar/calendar-engine';
import {
  deleteTransactionV2,
  getBurnRateSummary,
  getTransactionsV2,
  saveTransactionV2,
} from '../finance/finance-service';
import { deepWorkEngine } from '../focus/deep-work-engine';
import { goalService } from '../goals/goal-service';
import {
  createHabit,
  deleteHabit,
  getHabits,
  incrementHabitProgress,
  toggleHabitToday,
  updateHabit,
} from '../habits/habit-service';
import type { HabitCategory } from '../habits/habit-types';
import { neuroHealthEngine } from '../health/neurohealth-engine';
import { saveJournalEntry } from '../journal/journal-service';
import { getNotes, saveNote } from '../notes/notes-service';
import { getReminders, saveReminders } from '../reminders/reminder-service';
import {
  cancelSmartReminderNotification,
  scheduleSmartReminderNotification,
} from '../reminders/smart-reminder-engine';
import { shoppingService } from '../shopping/shopping-service';
import { parseTaskNaturalLanguage } from '../tasks/nlp-parser';
import {
  createTask,
  deleteTask,
  getAllTasks,
  getTaskStatsSummary,
  toggleTaskComplete,
  updateTask,
  type TaskPriority,
} from '../tasks/task-engine';

export type NinjaIntentType =
  | 'OPEN_APP'
  | 'NAVIGATE'
  | 'DAILY_BRIEFING'
  // Habits
  | 'ADD_HABIT'
  | 'LIST_HABITS'
  | 'COMPLETE_HABIT'
  | 'UPDATE_HABIT'
  | 'DELETE_HABIT'
  // Tasks
  | 'ADD_TASK'
  | 'LIST_TASKS'
  | 'UPDATE_TASK'
  | 'COMPLETE_TASK'
  | 'DELETE_TASK'
  // Finance
  | 'LOG_EXPENSE'
  | 'LOG_INCOME'
  | 'QUERY_FINANCE'
  | 'DELETE_EXPENSE'
  // Health & Body
  | 'LOG_WATER'
  | 'LOG_MEAL'
  | 'LOG_HEALTH'
  | 'LOG_BODY_METRIC'
  | 'START_FAST'
  | 'END_FAST'
  | 'QUERY_HEALTH'
  // Focus / Pomodoro
  | 'START_FOCUS'
  | 'QUERY_FOCUS'
  // Reminders, Alarms & Calendar
  | 'CREATE_REMINDER'
  | 'LIST_REMINDERS'
  | 'DELETE_REMINDER'
  | 'CREATE_ALARM'
  | 'TOGGLE_ALARM'
  | 'DELETE_ALARM'
  | 'CREATE_CALENDAR_BLOCK'
  | 'LIST_SCHEDULE'
  // Notes, Journal, Shopping & Goals
  | 'QUICK_NOTE'
  | 'LIST_NOTES'
  | 'LOG_JOURNAL'
  | 'ADD_SHOPPING'
  | 'LIST_SHOPPING'
  | 'CREATE_GOAL'
  | 'QUERY_GOALS'
  // Control
  | 'UNDO_LAST'
  | 'CONFIRM_ACTION'
  | 'CANCEL_ACTION'
  | 'CHAT';

export interface NinjaVoiceIntent {
  intent: NinjaIntentType;
  reply: string;
  appName?: string;
  amount?: number;
  category?: string;
  merchant?: string;
  minutes?: number;
  title?: string;
  route?: string;
  priority?: TaskPriority;
  timeText?: string;
  filter?: string;
  unit?: string;
  score?: number;
  tokensPerSec?: number;
  modelId?: string;
  error?: string;
}

export interface VoiceResultItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  completed?: boolean;
  kind: 'task' | 'habit' | 'expense' | 'reminder' | 'alarm' | 'calendar' | 'note' | 'shopping' | 'goal';
}

export interface VoiceToolResult {
  ok: boolean;
  spokenReply: string;
  displayTitle?: string;
  items?: VoiceResultItem[];
  pendingConfirm?: boolean;
  confirmLabel?: string;
  undoAvailable?: boolean;
  navigateTo?: string;
  launchAppName?: string;
}

interface PendingAction {
  label: string;
  execute: () => Promise<VoiceToolResult>;
  expiresAt: number;
}

interface UndoRecord {
  label: string;
  undo: () => Promise<string>;
  expiresAt: number;
}

let pendingAction: PendingAction | null = null;
let lastUndo: UndoRecord | null = null;

function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseNaturalTime(raw?: string): { date: Date; hhmm: string } | null {
  if (!raw) return null;
  const text = raw.trim().toLowerCase();
  const now = new Date();

  const relMatch = text.match(/in\s+(\d+)\s*(min|minute|minutes|hr|hour|hours)/i);
  if (relMatch) {
    const qty = Math.max(1, Number(relMatch[1]) || 1);
    const isHours = /^hr|hour/i.test(relMatch[2]);
    const target = new Date(now.getTime() + qty * (isHours ? 3600_000 : 60_000));
    const hh = String(target.getHours()).padStart(2, '0');
    const mm = String(target.getMinutes()).padStart(2, '0');
    return { date: target, hhmm: `${hh}:${mm}` };
  }

  const timeMatch = text.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!timeMatch) return null;

  let hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2] || '0');
  const ampm = timeMatch[3]?.toLowerCase();
  if (ampm === 'pm' && hour < 12) hour += 12;
  if (ampm === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;

  const target = new Date(now);
  if (text.includes('tomorrow')) {
    target.setDate(target.getDate() + 1);
  }
  target.setHours(hour, minute, 0, 0);
  if (!text.includes('tomorrow') && target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return { date: target, hhmm: `${hh}:${mm}` };
}

function inferHabitCategory(title: string): HabitCategory {
  const lower = title.toLowerCase();
  if (/\b(run|gym|walk|workout|exercise|pushup|water|stretch|yoga)\b/.test(lower)) return 'body';
  if (/\b(read|study|book|learn|code|practice)\b/.test(lower)) return 'study';
  if (/\b(sleep|bed|wake)\b/.test(lower)) return 'sleep';
  if (/\b(focus|deep work|pomodoro)\b/.test(lower)) return 'focus';
  return 'mind';
}

function matchByTitle<T extends { title: string }>(items: T[], query: string): T | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return (
    items.find((item) => item.title.toLowerCase() === q) ||
    items.find((item) => item.title.toLowerCase().includes(q)) ||
    items.find((item) => q.includes(item.title.toLowerCase()))
  );
}

export async function getVoiceAgentContextSnapshot(): Promise<string> {
  try {
    const [tasks, habits, alarms] = await Promise.all([
      getAllTasks(),
      getHabits(),
      getAlarms(),
    ]);
    const topTasks = tasks
      .filter((t) => t.status !== 'completed')
      .slice(0, 5)
      .map((t) => `${t.title}(${t.priority})`)
      .join(', ');
    const today = todayKey();
    const pendingHabits = habits
      .filter((h) => !h.completedDays.includes(today))
      .slice(0, 5)
      .map((h) => h.title)
      .join(', ');
    const enabledAlarms = alarms.filter((a) => a.isEnabled).length;
    return `Live context -> Pending tasks: [${topTasks || 'none'}]; Pending habits today: [${pendingHabits || 'none'}]; Active alarms: ${enabledAlarms}.`;
  } catch {
    return '';
  }
}

export async function confirmPendingVoiceAction(): Promise<VoiceToolResult> {
  if (!pendingAction || Date.now() > pendingAction.expiresAt) {
    pendingAction = null;
    return { ok: false, spokenReply: 'There is no pending action to confirm.' };
  }
  const action = pendingAction;
  pendingAction = null;
  return action.execute();
}

export function cancelPendingVoiceAction(): VoiceToolResult {
  if (!pendingAction) {
    return { ok: true, spokenReply: 'Cancelled.' };
  }
  const label = pendingAction.label;
  pendingAction = null;
  return { ok: true, spokenReply: `Cancelled ${label}.` };
}

export async function undoLastVoiceAction(): Promise<VoiceToolResult> {
  if (!lastUndo || Date.now() > lastUndo.expiresAt) {
    lastUndo = null;
    return { ok: false, spokenReply: 'Nothing recent to undo.' };
  }
  const record = lastUndo;
  lastUndo = null;
  const msg = await record.undo();
  return { ok: true, spokenReply: msg };
}

export async function executeVoiceAgentTool(intent: NinjaVoiceIntent): Promise<VoiceToolResult> {
  switch (intent.intent) {
    case 'CONFIRM_ACTION':
      return confirmPendingVoiceAction();
    case 'CANCEL_ACTION':
      return cancelPendingVoiceAction();
    case 'UNDO_LAST':
      return undoLastVoiceAction();

    case 'OPEN_APP':
      return {
        ok: Boolean(intent.appName),
        spokenReply: intent.reply || `Opening ${intent.appName || 'app'}.`,
        launchAppName: intent.appName,
      };

    case 'NAVIGATE':
      return {
        ok: Boolean(intent.route),
        spokenReply: intent.reply || 'Opening screen.',
        navigateTo: intent.route,
      };

    case 'START_FOCUS': {
      const mins = Math.max(1, Math.min(180, intent.minutes || 25));
      const labelParam = intent.title ? `&label=${encodeURIComponent(intent.title)}` : '';
      return {
        ok: true,
        spokenReply: intent.reply || `Starting a ${mins} minute Pomodoro timer.`,
        navigateTo: `/focus/pomodoro?minutes=${mins}&autostart=1${labelParam}`,
      };
    }

    case 'QUERY_FOCUS': {
      const [sessions, profile] = await Promise.all([
        deepWorkEngine.getRecentSessions(10),
        deepWorkEngine.getUpperCircuitProfile(),
      ]);
      const today = todayKey();
      const todayMins = sessions
        .filter((s) => s.createdAt.startsWith(today))
        .reduce((acc, s) => acc + Math.round((s.actualSeconds || 0) / 60), 0);
      const sweet = deepWorkEngine.calculateSweetSpot(profile.ceilingMinutes).recommended;
      return {
        ok: true,
        displayTitle: 'Focus Summary',
        spokenReply: `You focused for ${todayMins} minutes today. Your recommended deep work block is ${sweet} minutes.`,
      };
    }

    case 'ADD_HABIT': {
      const title = (intent.title || '').trim();
      if (!title) return { ok: false, spokenReply: 'What habit should I create?' };
      const cleanTitle = title.charAt(0).toUpperCase() + title.slice(1);
      await createHabit({
        title: cleanTitle,
        category: inferHabitCategory(cleanTitle),
        schedule: {
          recurrenceType: 'daily',
          specificDays: [0, 1, 2, 3, 4, 5, 6],
          timeOfDay: intent.filter === 'morning' || intent.filter === 'evening' ? intent.filter : 'anytime',
          targetType: 'boolean',
          targetValue: 1,
        },
      });
      const habits = await getHabits();
      const created = matchByTitle(habits, cleanTitle);
      if (created) {
        lastUndo = {
          label: `habit "${created.title}"`,
          expiresAt: Date.now() + 60_000,
          undo: async () => {
            await deleteHabit(created.id);
            return `Removed habit ${created.title}.`;
          },
        };
      }
      return {
        ok: true,
        displayTitle: 'Habit Created',
        spokenReply: `Created daily habit: ${cleanTitle}.`,
        undoAvailable: Boolean(lastUndo),
      };
    }

    case 'LIST_HABITS': {
      const habits = await getHabits();
      const today = todayKey();
      const pendingOnly = intent.filter === 'pending';
      const filtered = pendingOnly
        ? habits.filter((h) => !h.completedDays.includes(today))
        : habits;
      const items: VoiceResultItem[] = filtered.slice(0, 8).map((h) => {
        const done = h.completedDays.includes(today);
        return {
          id: h.id,
          title: h.title,
          subtitle: `${h.streak}d streak · ${h.category}`,
          badge: done ? 'Done' : 'Pending',
          completed: done,
          kind: 'habit',
        };
      });
      const pendingCount = habits.filter((h) => !h.completedDays.includes(today)).length;
      const doneCount = habits.length - pendingCount;
      const spoken =
        habits.length === 0
          ? 'You have no habits yet.'
          : pendingOnly
            ? pendingCount === 0
              ? 'All habits are completed for today!'
              : `You have ${pendingCount} pending habits: ${filtered.slice(0, 3).map((h) => h.title).join(', ')}.`
            : `You completed ${doneCount} of ${habits.length} habits today. ${pendingCount > 0 ? `Remaining: ${habits.filter((h) => !h.completedDays.includes(today)).slice(0, 3).map((h) => h.title).join(', ')}.` : ''}`;
      return {
        ok: true,
        displayTitle: pendingOnly ? 'Pending Habits' : 'Today Habits',
        spokenReply: spoken.trim(),
        items,
      };
    }

    case 'COMPLETE_HABIT': {
      const habits = await getHabits();
      const target = matchByTitle(habits, intent.title || '');
      if (!target) {
        return { ok: false, spokenReply: `I could not find a habit named ${intent.title || ''}.` };
      }
      if (intent.amount && intent.amount > 0 && target.schedule?.targetType && target.schedule.targetType !== 'boolean') {
        await incrementHabitProgress(target.id, todayKey(), intent.amount);
        return {
          ok: true,
          spokenReply: `Added ${intent.amount} to ${target.title}.`,
        };
      }
      await toggleHabitToday(target.id);
      lastUndo = {
        label: `habit toggle "${target.title}"`,
        expiresAt: Date.now() + 60_000,
        undo: async () => {
          await toggleHabitToday(target.id);
          return `Reverted check-in for ${target.title}.`;
        },
      };
      return {
        ok: true,
        spokenReply: `Checked in ${target.title} for today.`,
        undoAvailable: true,
      };
    }

    case 'UPDATE_HABIT': {
      const habits = await getHabits();
      const target = matchByTitle(habits, intent.title || '');
      if (!target) {
        return { ok: false, spokenReply: `I could not find a habit named ${intent.title || ''}.` };
      }
      const nextTod =
        intent.filter === 'morning' || intent.filter === 'afternoon' || intent.filter === 'evening'
          ? intent.filter
          : undefined;
      await updateHabit(target.id, {
        schedule: nextTod
          ? {
              recurrenceType: target.schedule?.recurrenceType || 'daily',
              specificDays: target.schedule?.specificDays || [0, 1, 2, 3, 4, 5, 6],
              timeOfDay: nextTod,
              targetType: target.schedule?.targetType || 'boolean',
              targetValue: target.schedule?.targetValue || 1,
            }
          : undefined,
      });
      return {
        ok: true,
        spokenReply: nextTod
          ? `Moved ${target.title} to ${nextTod}.`
          : `Updated habit ${target.title}.`,
      };
    }

    case 'DELETE_HABIT': {
      const habits = await getHabits();
      const target = matchByTitle(habits, intent.title || '');
      if (!target) {
        return { ok: false, spokenReply: `No habit matched ${intent.title || ''}.` };
      }
      pendingAction = {
        label: `delete habit ${target.title}`,
        expiresAt: Date.now() + 30_000,
        execute: async () => {
          await deleteHabit(target.id);
          return { ok: true, spokenReply: `Deleted habit ${target.title}.` };
        },
      };
      return {
        ok: true,
        pendingConfirm: true,
        confirmLabel: `Delete habit "${target.title}"`,
        spokenReply: `Say confirm or tap Delete to remove habit ${target.title}.`,
      };
    }

    case 'ADD_TASK': {
      const raw = (intent.title || '').trim();
      if (!raw) return { ok: false, spokenReply: 'What task should I add?' };
      const nlp = parseTaskNaturalLanguage(raw);
      const priority: TaskPriority = intent.priority || nlp.priority || 'normal';
      const created = await createTask({
        title: nlp.hasInterpretation ? nlp.cleanTitle : raw,
        priority,
        dueAtUtc: nlp.dueAtUtc ?? null,
        dueLocal: nlp.dueLocal ?? null,
        estimatedMinutes: nlp.estimatedMinutes ?? null,
        tags: nlp.tags,
        source: 'voice',
      });
      lastUndo = {
        label: `task "${created.title}"`,
        expiresAt: Date.now() + 60_000,
        undo: async () => {
          await deleteTask(created.taskId);
          return `Deleted task ${created.title}.`;
        },
      };
      return {
        ok: true,
        displayTitle: 'Task Added',
        spokenReply: `Added ${priority !== 'normal' ? `${priority} priority ` : ''}task: ${created.title}.`,
        undoAvailable: true,
      };
    }

    case 'LIST_TASKS': {
      const tasks = (await getAllTasks()).filter((t) => t.status !== 'completed');
      const filter = (intent.filter || '').toLowerCase();
      const today = todayKey();
      const filtered = tasks.filter((t) => {
        if (filter === 'urgent' || filter === 'high' || filter === 'priority') {
          return filter === 'urgent'
            ? t.priority === 'urgent'
            : t.priority === 'urgent' || t.priority === 'high';
        }
        if (filter === 'today') {
          return Boolean(t.dueLocal?.startsWith(today));
        }
        return true;
      });
      const items: VoiceResultItem[] = filtered.slice(0, 8).map((t) => ({
        id: t.taskId,
        title: t.title,
        subtitle: t.dueLocal ? `Due ${t.dueLocal}` : t.tags.join(' '),
        badge: t.priority.toUpperCase(),
        completed: t.status === 'completed',
        kind: 'task',
      }));
      const label =
        filter === 'urgent'
          ? 'urgent tasks'
          : filter === 'high' || filter === 'priority'
            ? 'high priority tasks'
            : filter === 'today'
              ? 'tasks for today'
              : 'active tasks';
      return {
        ok: true,
        displayTitle: 'Tasks',
        spokenReply:
          filtered.length === 0
            ? `You have no ${label}.`
            : `You have ${filtered.length} ${label}: ${filtered.slice(0, 3).map((t) => t.title).join(', ')}.`,
        items,
      };
    }

    case 'UPDATE_TASK': {
      const tasks = (await getAllTasks()).filter((t) => t.status !== 'completed');
      const target = matchByTitle(tasks, intent.title || '');
      if (!target) {
        return { ok: false, spokenReply: `I could not find task ${intent.title || ''}.` };
      }
      const patch: Parameters<typeof updateTask>[1] = {};
      if (intent.priority) patch.priority = intent.priority;
      if (intent.timeText) {
        const parsedTime = parseNaturalTime(intent.timeText);
        if (parsedTime) {
          patch.dueAtUtc = parsedTime.date.toISOString();
          patch.dueLocal = `${todayKey()} ${parsedTime.hhmm}`;
        }
      }
      await updateTask(target.taskId, patch);
      return {
        ok: true,
        spokenReply: `Updated ${target.title}${intent.priority ? ` to ${intent.priority} priority` : ''}${intent.timeText ? ` for ${intent.timeText}` : ''}.`,
      };
    }

    case 'COMPLETE_TASK': {
      const tasks = (await getAllTasks()).filter((t) => t.status !== 'completed');
      const target = matchByTitle(tasks, intent.title || '');
      if (!target) {
        return { ok: false, spokenReply: `No active task matched ${intent.title || ''}.` };
      }
      await toggleTaskComplete(target.taskId);
      lastUndo = {
        label: `completed "${target.title}"`,
        expiresAt: Date.now() + 60_000,
        undo: async () => {
          await toggleTaskComplete(target.taskId);
          return `Reopened task ${target.title}.`;
        },
      };
      return {
        ok: true,
        spokenReply: `Completed task: ${target.title}.`,
        undoAvailable: true,
      };
    }

    case 'DELETE_TASK': {
      const tasks = await getAllTasks();
      const target = matchByTitle(tasks, intent.title || '');
      if (!target) {
        return { ok: false, spokenReply: `No task matched ${intent.title || ''}.` };
      }
      pendingAction = {
        label: `delete task ${target.title}`,
        expiresAt: Date.now() + 30_000,
        execute: async () => {
          await deleteTask(target.taskId);
          return { ok: true, spokenReply: `Deleted task ${target.title}.` };
        },
      };
      return {
        ok: true,
        pendingConfirm: true,
        confirmLabel: `Delete task "${target.title}"`,
        spokenReply: `Say confirm or tap Delete to remove task ${target.title}.`,
      };
    }

    case 'LOG_EXPENSE':
    case 'LOG_INCOME': {
      const amount = intent.amount || 0;
      if (amount <= 0) {
        return { ok: false, spokenReply: 'Please include an amount to log.' };
      }
      const isIncome = intent.intent === 'LOG_INCOME';
      const saved = await saveTransactionV2({
        amount,
        type: isIncome ? 'income' : 'expense',
        category: intent.category || (isIncome ? 'Income' : 'General'),
        merchantName: intent.merchant,
        description: intent.merchant || (isIncome ? 'Voice income' : 'Voice expense'),
        source: 'voice',
      });
      lastUndo = {
        label: `${isIncome ? 'income' : 'expense'} ${amount}`,
        expiresAt: Date.now() + 60_000,
        undo: async () => {
          await deleteTransactionV2(saved.id);
          return `Deleted ${isIncome ? 'income' : 'expense'} of ${amount} rupees.`;
        },
      };
      return {
        ok: true,
        spokenReply: `Logged ${isIncome ? 'income' : 'expense'} of ${amount} rupees${intent.merchant ? ` for ${intent.merchant}` : ''}.`,
        undoAvailable: true,
      };
    }

    case 'QUERY_FINANCE': {
      const [txns, burn] = await Promise.all([
        getTransactionsV2({ limit: 50 }),
        getBurnRateSummary(),
      ]);
      const today = todayKey();
      const todaySpend = txns
        .filter((t) => t.type === 'expense' && t.date.startsWith(today))
        .reduce((sum, t) => sum + t.amount, 0);
      const items: VoiceResultItem[] = txns.slice(0, 6).map((t) => ({
        id: t.id,
        title: t.merchantName || t.description || t.category,
        subtitle: `${t.date} · ${t.category}`,
        badge: `${t.type === 'income' ? '+' : '-'}₹${t.amount}`,
        kind: 'expense',
      }));
      return {
        ok: true,
        displayTitle: 'Finance Summary',
        spokenReply: `You spent ${Math.round(todaySpend)} rupees today. Projected monthly expenses are ${Math.round(burn.projectedMonthlyExpense)} rupees.`,
        items,
      };
    }

    case 'DELETE_EXPENSE': {
      const txns = await getTransactionsV2({ type: 'expense', limit: 1 });
      const latest = txns[0];
      if (!latest) {
        return { ok: false, spokenReply: 'No recent expense found to delete.' };
      }
      pendingAction = {
        label: `delete expense ₹${latest.amount}`,
        expiresAt: Date.now() + 30_000,
        execute: async () => {
          await deleteTransactionV2(latest.id);
          return { ok: true, spokenReply: `Deleted expense of ${latest.amount} rupees.` };
        },
      };
      return {
        ok: true,
        pendingConfirm: true,
        confirmLabel: `Delete ₹${latest.amount} (${latest.merchantName || latest.category})`,
        spokenReply: `Say confirm or tap Delete to remove your last expense of ${latest.amount} rupees.`,
      };
    }

    case 'LOG_WATER': {
      const rawAmt = intent.amount || 250;
      const ml = intent.unit === 'glasses' ? rawAmt * 250 : intent.unit === 'liters' ? rawAmt * 1000 : rawAmt;
      const log = await neuroBodyEngine.addWater(ml, 'water');
      return {
        ok: true,
        spokenReply: `Logged ${ml} ml of water. Today's total is ${log.totalMl} of ${log.targetMl} ml.`,
      };
    }

    case 'LOG_MEAL': {
      const name = (intent.title || 'Meal').trim();
      const calories = intent.amount || 400;
      await neuroBodyEngine.addMeal({
        date: todayKey(),
        mealType: 'snack',
        name,
        calories,
        protein: 15,
        carbs: 45,
        fats: 12,
      });
      return {
        ok: true,
        spokenReply: `Logged ${name} (${calories} kcal).`,
      };
    }

    case 'LOG_HEALTH': {
      const score = Math.max(1, Math.min(10, intent.score || intent.amount || 7));
      const mood = score >= 8 ? 'great' : score >= 6 ? 'good' : score >= 4 ? 'okay' : score >= 2 ? 'bad' : 'terrible';
      await neuroHealthEngine.saveLog(mood, score, {
        stress: Math.max(1, 10 - score),
        anxiety: Math.max(1, 10 - score),
        energy: score,
        motivation: score,
        focus: score,
        happiness: score,
      });
      return {
        ok: true,
        spokenReply: `Logged your wellness check-in with mood ${mood} (${score} out of 10).`,
      };
    }

    case 'LOG_BODY_METRIC': {
      const weightKg = intent.amount || 0;
      if (weightKg <= 0) return { ok: false, spokenReply: 'Please specify your weight in kg.' };
      await neuroBodyEngine.logMetric({ date: todayKey(), weightKg });
      return {
        ok: true,
        spokenReply: `Logged weight ${weightKg} kilograms.`,
      };
    }

    case 'START_FAST': {
      const hours = Math.max(8, Math.min(48, intent.amount || 16));
      await neuroBodyEngine.startFast('custom', hours);
      return { ok: true, spokenReply: `Started a ${hours} hour intermittent fast.` };
    }

    case 'END_FAST': {
      const activeFast = await neuroBodyEngine.getActiveFastingSession();
      const ended = activeFast ? await neuroBodyEngine.endFast(activeFast.sessionId) : null;
      return {
        ok: Boolean(ended),
        spokenReply: ended ? 'Ended your active fast.' : 'No active fasting session found.',
      };
    }

    case 'QUERY_HEALTH': {
      const [mental, body] = await Promise.all([
        neuroHealthEngine.getTodayLog(),
        neuroBodyEngine.getDaySummary(),
      ]);
      const water = `${body.waterTotalMl}/${body.waterTargetMl} ml water`;
      const cals = `${Math.round(body.totalCalories)} kcal logged`;
      const mood = mental ? `mood ${mental.mood} (${mental.moodScore}/10)` : 'no mood check-in yet';
      return {
        ok: true,
        displayTitle: 'Health Summary',
        spokenReply: `Today: ${water}, ${cals}, and ${mood}.`,
      };
    }

    case 'CREATE_REMINDER': {
      const title = (intent.title || 'Reminder').trim();
      const parsed = parseNaturalTime(intent.timeText);
      if (parsed) {
        const id = `rem_voice_${Date.now()}`;
        const existing = await getReminders();
        const nextItem = {
          id,
          title,
          category: 'study' as const,
          time: parsed.hhmm,
          isEnabled: true,
          icon: 'alarm-outline',
          description: `Voice reminder scheduled for ${parsed.hhmm}`,
        };
        await saveReminders([nextItem, ...existing]);
        await scheduleSmartReminderNotification(nextItem).catch(async () => {
          const triggerSeconds = Math.max(5, Math.round((parsed.date.getTime() - Date.now()) / 1000));
          await Notifications.scheduleNotificationAsync({
            content: { title: 'NeuroNinja Reminder', body: title },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: triggerSeconds,
            },
          });
        });
        return {
          ok: true,
          displayTitle: 'Reminder Scheduled',
          spokenReply: `Reminder set for ${parsed.hhmm}: ${title}.`,
        };
      }
      return {
        ok: false,
        spokenReply: 'Please specify a time, for example "Remind me at 6:30 PM to call Mom".',
      };
    }

    case 'LIST_REMINDERS': {
      const reminders = await getReminders();
      const active = reminders.filter((r) => r.isEnabled);
      const items: VoiceResultItem[] = active.slice(0, 8).map((r) => ({
        id: r.id,
        title: r.title,
        subtitle: r.time ? `At ${r.time}` : r.intervalMinutes ? `Every ${r.intervalMinutes}m` : r.category,
        badge: 'Active',
        kind: 'reminder',
      }));
      return {
        ok: true,
        displayTitle: 'Active Reminders',
        spokenReply:
          active.length === 0
            ? 'You have no active reminders.'
            : `You have ${active.length} active reminders: ${active.slice(0, 3).map((r) => r.title).join(', ')}.`,
        items,
      };
    }

    case 'DELETE_REMINDER': {
      const reminders = await getReminders();
      const target = matchByTitle(reminders, intent.title || '');
      if (!target) {
        return { ok: false, spokenReply: `No reminder matched ${intent.title || ''}.` };
      }
      pendingAction = {
        label: `delete reminder ${target.title}`,
        expiresAt: Date.now() + 30_000,
        execute: async () => {
          await cancelSmartReminderNotification(target.id);
          await saveReminders(reminders.filter((r) => r.id !== target.id));
          return { ok: true, spokenReply: `Deleted reminder ${target.title}.` };
        },
      };
      return {
        ok: true,
        pendingConfirm: true,
        confirmLabel: `Delete reminder "${target.title}"`,
        spokenReply: `Say confirm or tap Delete to remove reminder ${target.title}.`,
      };
    }

    case 'CREATE_ALARM': {
      const parsed = parseNaturalTime(intent.timeText || intent.title);
      if (!parsed) {
        return { ok: false, spokenReply: 'Please say a time, like "Set an alarm for 6:30 AM".' };
      }
      const label = (intent.title || 'Voice Alarm').trim();
      await addOrUpdateAlarm({
        label,
        time: parsed.hhmm,
        days: [0, 1, 2, 3, 4, 5, 6],
        isEnabled: true,
        mission: 'math',
        missionConfig: { difficulty: 'easy', questionCount: 2 },
        difficulty: 'easy',
        soundId: 'zen_bell',
        vibrate: true,
        snoozeLimit: 2,
        snoozeIntervalMinutes: 5,
        wakeCheckEnabled: false,
        wakeCheckDelayMinutes: 5,
      });
      return {
        ok: true,
        displayTitle: 'Alarm Set',
        spokenReply: `Alarm set for ${parsed.hhmm}: ${label}.`,
      };
    }

    case 'TOGGLE_ALARM': {
      const alarms = await getAlarms();
      const match = alarms.find(
        (a) =>
          (intent.title && a.label.toLowerCase().includes(intent.title.toLowerCase())) ||
          (intent.timeText && a.time.includes(intent.timeText))
      ) || alarms[0];
      if (!match) return { ok: false, spokenReply: 'No alarms found.' };
      await toggleAlarm(match.id);
      return {
        ok: true,
        spokenReply: `${match.isEnabled ? 'Turned off' : 'Turned on'} ${match.time} alarm (${match.label}).`,
      };
    }

    case 'DELETE_ALARM': {
      const alarms = await getAlarms();
      const match = alarms.find(
        (a) =>
          (intent.title && a.label.toLowerCase().includes(intent.title.toLowerCase())) ||
          (intent.timeText && a.time.includes(intent.timeText))
      ) || alarms[0];
      if (!match) return { ok: false, spokenReply: 'No matching alarm found.' };
      pendingAction = {
        label: `delete alarm ${match.time}`,
        expiresAt: Date.now() + 30_000,
        execute: async () => {
          await deleteAlarm(match.id);
          return { ok: true, spokenReply: `Deleted ${match.time} alarm.` };
        },
      };
      return {
        ok: true,
        pendingConfirm: true,
        confirmLabel: `Delete ${match.time} alarm (${match.label})`,
        spokenReply: `Say confirm or tap Delete to remove the ${match.time} alarm.`,
      };
    }

    case 'CREATE_CALENDAR_BLOCK': {
      const title = (intent.title || 'Focus Block').trim();
      const parsed = parseNaturalTime(intent.timeText);
      const startDate = parsed ? parsed.date : new Date(Date.now() + 15 * 60_000);
      const mins = Math.max(15, Math.min(240, intent.minutes || 45));
      const endDate = new Date(startDate.getTime() + mins * 60_000);
      const conflicts = await detectConflicts(startDate.toISOString(), endDate.toISOString());
      await createCalendarBlock({ title, startDate, endDate, source: 'manual' });
      const hh = String(startDate.getHours()).padStart(2, '0');
      const mm = String(startDate.getMinutes()).padStart(2, '0');
      return {
        ok: true,
        displayTitle: 'Scheduled Block',
        spokenReply: `Scheduled ${title} at ${hh}:${mm} for ${mins} minutes${conflicts.length > 0 ? ' (overlaps another block)' : ''}.`,
      };
    }

    case 'LIST_SCHEDULE': {
      const blocks = await getBlocksForDay(new Date());
      const items: VoiceResultItem[] = blocks.slice(0, 8).map((b) => ({
        id: b.blockId,
        title: b.title,
        subtitle: `${new Date(b.startAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        badge: b.status,
        kind: 'calendar',
      }));
      return {
        ok: true,
        displayTitle: 'Today Schedule',
        spokenReply:
          blocks.length === 0
            ? 'Your calendar is open today.'
            : `You have ${blocks.length} scheduled blocks today, starting with ${blocks[0].title}.`,
        items,
      };
    }

    case 'QUICK_NOTE': {
      const content = (intent.title || '').trim();
      if (!content) return { ok: false, spokenReply: 'What note should I save?' };
      await Clipboard.setStringAsync(content).catch(() => {});
      await saveNote({ title: content.slice(0, 48), content, category: 'Voice' });
      return {
        ok: true,
        spokenReply: `Saved note and copied to clipboard: ${content}.`,
      };
    }

    case 'LIST_NOTES': {
      const notes = await getNotes();
      const items: VoiceResultItem[] = notes.slice(0, 6).map((n) => ({
        id: n.id,
        title: n.title || 'Untitled Note',
        subtitle: n.content.slice(0, 60),
        badge: n.category,
        kind: 'note',
      }));
      return {
        ok: true,
        displayTitle: 'Recent Notes',
        spokenReply:
          notes.length === 0
            ? 'You have no saved notes yet.'
            : `You have ${notes.length} notes. Latest: ${notes[0].title}.`,
        items,
      };
    }

    case 'LOG_JOURNAL': {
      const text = (intent.title || '').trim();
      if (!text) return { ok: false, spokenReply: 'What would you like to journal?' };
      await saveJournalEntry({
        id: `jrn_${Date.now()}`,
        type: 'morning',
        date: todayKey(),
        content: text,
        moodRating: 7,
      });
      return { ok: true, spokenReply: 'Saved your journal entry.' };
    }

    case 'ADD_SHOPPING': {
      const name = (intent.title || '').trim();
      if (!name) return { ok: false, spokenReply: 'What item should I add to shopping?' };
      const lists = await shoppingService.getLists();
      const listId = lists[0]?.listId || (await shoppingService.createList('Groceries')).listId;
      await shoppingService.addItem(listId, name, 'pantry', 1, 'pcs');
      return { ok: true, spokenReply: `Added ${name} to your shopping list.` };
    }

    case 'LIST_SHOPPING': {
      const lists = await shoppingService.getLists();
      const listId = lists[0]?.listId;
      const listItems = listId ? await shoppingService.getItems(listId) : [];
      const pending = listItems.filter((i) => !i.isChecked);
      const items: VoiceResultItem[] = pending.slice(0, 8).map((i) => ({
        id: i.itemId,
        title: i.name,
        subtitle: `${i.quantity} ${i.unit}`,
        badge: i.category,
        kind: 'shopping',
      }));
      return {
        ok: true,
        displayTitle: 'Shopping List',
        spokenReply:
          pending.length === 0
            ? 'Your shopping list is empty.'
            : `You have ${pending.length} items: ${pending.slice(0, 4).map((i) => i.name).join(', ')}.`,
        items,
      };
    }

    case 'CREATE_GOAL': {
      const title = (intent.title || '').trim();
      if (!title) return { ok: false, spokenReply: 'What goal should I create?' };
      await goalService.createGoal({ title, category: 'personal', type: 'short-term' });
      return { ok: true, spokenReply: `Created goal: ${title}.` };
    }

    case 'QUERY_GOALS': {
      const goals = await goalService.getGoals();
      const active = goals.filter((g) => g.status !== 'completed');
      const items: VoiceResultItem[] = active.slice(0, 6).map((g) => ({
        id: g.id,
        title: g.title,
        subtitle: `${g.progress}% · ${g.category}`,
        badge: g.type,
        kind: 'goal',
      }));
      return {
        ok: true,
        displayTitle: 'Active Goals',
        spokenReply:
          active.length === 0
            ? 'You have no active goals yet.'
            : `You have ${active.length} active goals, top one: ${active[0].title} at ${active[0].progress} percent.`,
        items,
      };
    }

    case 'DAILY_BRIEFING': {
      const [taskStats, allTasks, habits, blocks, body, txns] = await Promise.all([
        getTaskStatsSummary(),
        getAllTasks(),
        getHabits(),
        getBlocksForDay(new Date()),
        neuroBodyEngine.getDaySummary(),
        getTransactionsV2({ limit: 30 }),
      ]);
      const tasks = allTasks.filter((t) => t.status !== 'completed');
      const today = todayKey();
      const pendingHabits = habits.filter((h) => !h.completedDays.includes(today));
      const urgentTasks = tasks.filter((t) => t.priority === 'urgent' || t.priority === 'high');
      const todaySpend = txns
        .filter((t) => t.type === 'expense' && t.date.startsWith(today))
        .reduce((s, t) => s + t.amount, 0);
      const items: VoiceResultItem[] = [
        ...urgentTasks.slice(0, 3).map((t) => ({
          id: t.taskId,
          title: t.title,
          badge: t.priority.toUpperCase(),
          kind: 'task' as const,
        })),
        ...pendingHabits.slice(0, 3).map((h) => ({
          id: h.id,
          title: h.title,
          badge: `${h.streak}d`,
          kind: 'habit' as const,
        })),
      ];
      return {
        ok: true,
        displayTitle: 'Daily Briefing',
        spokenReply:
          `Today you have ${taskStats.totalActive} active tasks (${urgentTasks.length} high priority), ` +
          `${pendingHabits.length} habits remaining, ${blocks.length} calendar blocks, ` +
          `${body.waterTotalMl} ml water logged, and ${Math.round(todaySpend)} rupees spent.`,
        items,
      };
    }

    default:
      return {
        ok: true,
        spokenReply: intent.reply,
      };
  }
}
