import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  scheduleSmartReminderNotification,
  cancelSmartReminderNotification,
} from './smart-reminder-engine';

export type ReminderCategory =
  | 'water'
  | 'break'
  | 'sleep'
  | 'movement'
  | 'study'
  | 'medicine'
  | 'bill'
  | 'habit'
  | 'custom';

export type ReminderDelivery = 'notification' | 'mascot' | 'both';
export type NagInterval = 0 | 5 | 10 | 15;

export interface QuietHoursConfig {
  enabled: boolean;
  startTime: string; // "22:30"
  endTime: string; // "07:00"
}

export interface SmartReminder {
  id: string;
  title: string;
  category: ReminderCategory;
  intervalMinutes?: number;
  time?: string; // "HH:MM"
  days?: number[]; // 0..6 (empty = every day / interval)
  isEnabled: boolean;
  icon: string;
  description: string;
  delivery?: ReminderDelivery;
  nagMinutes?: NagInterval;
  quietHoursRespect?: boolean;
  streakCount?: number;
  lastCompletedDate?: string;
  isCustom?: boolean;
}

const REMINDERS_STORAGE_KEY = '@neuroninja_smart_reminders_v1';
const QUIET_HOURS_KEY = '@neuroninja_reminder_quiet_hours_v1';

export const DEFAULT_QUIET_HOURS: QuietHoursConfig = {
  enabled: true,
  startTime: '22:30',
  endTime: '07:00',
};

export const DEFAULT_REMINDERS: SmartReminder[] = [
  {
    id: 'rem_water',
    title: 'Hydration Sentinel',
    category: 'water',
    intervalMinutes: 90,
    isEnabled: true,
    icon: 'water-outline',
    description: 'Prompts you to drink 250ml water every 90 minutes.',
    delivery: 'both',
    nagMinutes: 0,
    quietHoursRespect: true,
    streakCount: 0,
    isCustom: false,
  },
  {
    id: 'rem_break',
    title: 'Prolonged Screen Break',
    category: 'break',
    intervalMinutes: 45,
    isEnabled: true,
    icon: 'eye-outline',
    description: 'Suggests a 2-minute 20-20-20 eye reset after 45m screen time.',
    delivery: 'mascot',
    nagMinutes: 0,
    quietHoursRespect: true,
    streakCount: 0,
    isCustom: false,
  },
  {
    id: 'rem_sleep',
    title: 'Digital Curfew Wind-Down',
    category: 'sleep',
    time: '21:30',
    isEnabled: true,
    icon: 'moon-outline',
    description: 'Alerts you 30 minutes before 10 PM to disconnect screens.',
    delivery: 'both',
    nagMinutes: 10,
    quietHoursRespect: false,
    streakCount: 0,
    isCustom: false,
  },
  {
    id: 'rem_movement',
    title: 'Physical Stretch & Posture',
    category: 'movement',
    intervalMinutes: 120,
    isEnabled: false,
    icon: 'walk-outline',
    description: 'Prompts 10 bodyweight squats or shoulder rolls.',
    delivery: 'mascot',
    nagMinutes: 0,
    quietHoursRespect: true,
    streakCount: 0,
    isCustom: false,
  },
];

function normalizeReminder(r: Partial<SmartReminder>): SmartReminder {
  return {
    id: r.id || `rem_${Date.now()}`,
    title: r.title || 'Custom Reminder',
    category: r.category || 'custom',
    intervalMinutes: r.intervalMinutes,
    time: r.time,
    days: r.days,
    isEnabled: r.isEnabled ?? true,
    icon: r.icon || 'notifications-outline',
    description: r.description || 'Proactive Ninja reminder.',
    delivery: r.delivery ?? 'both',
    nagMinutes: r.nagMinutes ?? 0,
    quietHoursRespect: r.quietHoursRespect ?? true,
    streakCount: r.streakCount ?? 0,
    lastCompletedDate: r.lastCompletedDate,
    isCustom: r.isCustom ?? !String(r.id || '').startsWith('rem_'),
  };
}

export async function getQuietHoursConfig(): Promise<QuietHoursConfig> {
  try {
    const raw = await AsyncStorage.getItem(QUIET_HOURS_KEY);
    if (!raw) return DEFAULT_QUIET_HOURS;
    return { ...DEFAULT_QUIET_HOURS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_QUIET_HOURS;
  }
}

export async function saveQuietHoursConfig(config: QuietHoursConfig): Promise<void> {
  await AsyncStorage.setItem(QUIET_HOURS_KEY, JSON.stringify(config));
}

export async function getReminders(): Promise<SmartReminder[]> {
  try {
    const raw = await AsyncStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) {
      await saveReminders(DEFAULT_REMINDERS);
      return DEFAULT_REMINDERS;
    }
    const parsed = JSON.parse(raw) as Partial<SmartReminder>[];
    return parsed.map(normalizeReminder);
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export async function saveReminders(reminders: SmartReminder[]): Promise<void> {
  try {
    await AsyncStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(reminders));
  } catch (e) {
    console.error('Failed to save reminders:', e);
  }
}

export async function toggleReminder(id: string): Promise<SmartReminder[]> {
  const current = await getReminders();
  const target = current.find((r) => r.id === id);
  const updated = current.map((r) => (r.id === id ? { ...r, isEnabled: !r.isEnabled } : r));
  await saveReminders(updated);

  if (target) {
    if (!target.isEnabled) {
      // It was disabled, now enabled -> schedule
      await scheduleSmartReminderNotification({ ...target, isEnabled: true });
    } else {
      // It was enabled, now disabled -> cancel
      await cancelSmartReminderNotification(target.id);
    }
  }

  return updated;
}

export async function syncAllActiveReminders(): Promise<void> {
  const list = await getReminders();
  for (const r of list) {
    if (r.isEnabled) {
      await scheduleSmartReminderNotification(r);
    } else {
      await cancelSmartReminderNotification(r.id);
    }
  }
}

export async function createCustomReminder(
  input: Omit<SmartReminder, 'id' | 'isCustom' | 'streakCount'>
): Promise<SmartReminder[]> {
  const current = await getReminders();
  const created: SmartReminder = normalizeReminder({
    ...input,
    id: `custom_rem_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    isCustom: true,
    streakCount: 0,
  });
  const updated = [created, ...current];
  await saveReminders(updated);
  if (created.isEnabled) {
    await scheduleSmartReminderNotification(created);
  }
  return updated;
}

export async function updateReminder(
  id: string,
  patch: Partial<SmartReminder>
): Promise<SmartReminder[]> {
  const current = await getReminders();
  let targetUpdated: SmartReminder | undefined;
  const updated = current.map((r) => {
    if (r.id !== id) return r;
    targetUpdated = normalizeReminder({ ...r, ...patch, id: r.id });
    return targetUpdated;
  });
  await saveReminders(updated);
  if (targetUpdated) {
    if (targetUpdated.isEnabled) {
      await scheduleSmartReminderNotification(targetUpdated);
    } else {
      await cancelSmartReminderNotification(targetUpdated.id);
    }
  }
  return updated;
}

export async function deleteCustomReminder(id: string): Promise<SmartReminder[]> {
  await cancelSmartReminderNotification(id);
  const current = await getReminders();
  const updated = current.filter((r) => r.id !== id);
  await saveReminders(updated);
  return updated;
}

export async function restoreDefaultReminders(): Promise<SmartReminder[]> {
  const current = await getReminders();
  const existingIds = new Set(current.map((r) => r.id));
  const missing = DEFAULT_REMINDERS.filter((d) => !existingIds.has(d.id));
  const merged = [...current, ...missing];
  await saveReminders(merged);
  for (const r of missing) {
    if (r.isEnabled) {
      await scheduleSmartReminderNotification(r);
    }
  }
  return merged;
}

export async function completeReminderNow(id: string): Promise<{
  reminders: SmartReminder[];
  streak: number;
}> {
  const todayStr = new Date().toISOString().split('T')[0];
  const current = await getReminders();
  let newStreak = 1;
  const updated = current.map((r) => {
    if (r.id !== id) return r;
    const alreadyToday = r.lastCompletedDate === todayStr;
    newStreak = alreadyToday ? Math.max(1, r.streakCount ?? 1) : (r.streakCount ?? 0) + 1;
    return {
      ...r,
      streakCount: newStreak,
      lastCompletedDate: todayStr,
    };
  });
  await saveReminders(updated);
  return { reminders: updated, streak: newStreak };
}

export function parseQuickReminderInput(raw: string): {
  title: string;
  time?: string;
  intervalMinutes?: number;
  category: ReminderCategory;
  icon: string;
} {
  const trimmed = raw.trim();
  let title = trimmed;
  let time: string | undefined;
  let intervalMinutes: number | undefined;

  // Match "every 2h", "every 30m", "every 45 mins"
  const intervalMatch = /\bevery\s+(\d+)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/i.exec(trimmed);
  if (intervalMatch) {
    const val = parseInt(intervalMatch[1], 10);
    const unit = intervalMatch[2].toLowerCase();
    intervalMinutes = unit.startsWith('h') ? val * 60 : val;
    title = title.replace(intervalMatch[0], '').trim();
  }

  // Match "at 9pm", "at 8:30am", "at 18:45"
  const timeMatch = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(title);
  if (timeMatch && !intervalMinutes) {
    let hh = parseInt(timeMatch[1], 10);
    const mm = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const mer = timeMatch[3]?.toLowerCase();
    if (mer === 'pm' && hh < 12) hh += 12;
    if (mer === 'am' && hh === 12) hh = 0;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && (mer || timeMatch[2] || /\bat\b/i.test(timeMatch[0]))) {
      time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      title = title.replace(timeMatch[0], '').trim();
    }
  }

  title = title.replace(/\b(daily|every day)\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  if (!title) title = trimmed;
  if (!time && !intervalMinutes) {
    const soon = new Date(Date.now() + 60 * 60_000);
    time = `${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}`;
  }

  const lower = trimmed.toLowerCase();
  let category: ReminderCategory = 'custom';
  let icon = 'notifications-outline';
  if (/water|hydrate|drink/.test(lower)) {
    category = 'water';
    icon = 'water-outline';
  } else if (/med|pill|vitamin|tablet/.test(lower)) {
    category = 'medicine';
    icon = 'medkit-outline';
  } else if (/study|read|revise|exam/.test(lower)) {
    category = 'study';
    icon = 'book-outline';
  } else if (/rent|bill|pay|emi|recharge/.test(lower)) {
    category = 'bill';
    icon = 'card-outline';
  } else if (/walk|stretch|gym|workout|run/.test(lower)) {
    category = 'movement';
    icon = 'walk-outline';
  } else if (/sleep|bed|curfew/.test(lower)) {
    category = 'sleep';
    icon = 'moon-outline';
  }

  return { title, time, intervalMinutes, category, icon };
}


