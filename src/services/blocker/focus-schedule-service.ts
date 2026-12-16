import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { blockerEngine } from './blocker-engine';

const FOCUS_SCHEDULES_KEY = '@neuroninja_focus_schedules_v1';

export interface FocusScheduleRule {
  id: string;
  name: string;
  tag?: string;
  days: number[]; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  packages: string[];
  strictMode: boolean;
  ultraFocus?: boolean;
  isEnabled: boolean;
  alarmEnabled?: boolean;
  alarmTemplateId?: string;
  breaksCount?: number;
  breakMinutes?: number;
  youtubeSurgical?: {
    blockShorts: boolean;
    blockHomepage: boolean;
    studyMode: boolean;
  };
  browserSurgical?: {
    blockAdult: boolean;
    studyMode: boolean;
  };
}

export const FOCUS_SCHEDULE_TEMPLATES: Omit<FocusScheduleRule, 'id' | 'packages'>[] = [
  {
    name: 'Morning Study',
    tag: 'Study',
    days: [1, 2, 3, 4, 5],
    startTime: '06:00',
    endTime: '08:00',
    strictMode: false,
    ultraFocus: false,
    isEnabled: false,
    alarmEnabled: true,
    alarmTemplateId: 'track',
    breaksCount: 2,
    breakMinutes: 5,
  },
  {
    name: 'Afternoon Study',
    tag: 'Deep Work',
    days: [1, 2, 3, 4, 5],
    startTime: '14:00',
    endTime: '16:00',
    strictMode: false,
    ultraFocus: false,
    isEnabled: false,
    alarmEnabled: true,
    alarmTemplateId: 'ninja_sunset',
    breaksCount: 2,
    breakMinutes: 5,
  },
  {
    name: 'Evening Deep Work',
    tag: 'Exam Prep',
    days: [1, 2, 3, 4, 5],
    startTime: '19:00',
    endTime: '21:00',
    strictMode: false,
    ultraFocus: false,
    isEnabled: false,
    alarmEnabled: true,
    alarmTemplateId: 'desk_night',
    breaksCount: 4,
    breakMinutes: 5,
  },
  {
    name: 'Night Wind-Down',
    tag: 'Sleep Shield',
    days: [0, 1, 2, 3, 4, 5, 6],
    startTime: '22:00',
    endTime: '07:00',
    strictMode: true,
    ultraFocus: true,
    isEnabled: false,
    alarmEnabled: false,
    alarmTemplateId: 'dojo_sprint',
    breaksCount: 0,
    breakMinutes: 5,
  },
];

function parseHHmm(hhmm: string): { hour: number; minute: number; totalMinutes: number } {
  const [hStr, mStr] = hhmm.split(':');
  const hour = Math.max(0, Math.min(23, parseInt(hStr || '0', 10) || 0));
  const minute = Math.max(0, Math.min(59, parseInt(mStr || '0', 10) || 0));
  return { hour, minute, totalMinutes: hour * 60 + minute };
}

export function isScheduleActiveNow(rule: FocusScheduleRule, now = new Date()): boolean {
  if (!rule.isEnabled || rule.days.length === 0) return false;
  const start = parseHHmm(rule.startTime).totalMinutes;
  const end = parseHHmm(rule.endTime).totalMinutes;
  const current = now.getHours() * 60 + now.getMinutes();
  const today = now.getDay();

  if (start === end) {
    return rule.days.includes(today);
  }
  if (start < end) {
    return rule.days.includes(today) && current >= start && current < end;
  }
  // Overnight window (e.g., 22:00 -> 07:00)
  const yesterday = (today + 6) % 7;
  if (current >= start) {
    return rule.days.includes(today);
  }
  if (current < end) {
    return rule.days.includes(yesterday);
  }
  return false;
}

export function getScheduleEndTimestampMs(rule: FocusScheduleRule, now = new Date()): number {
  const start = parseHHmm(rule.startTime);
  const end = parseHHmm(rule.endTime);
  const endDate = new Date(now);
  endDate.setSeconds(0, 0);
  endDate.setHours(end.hour, end.minute, 0, 0);

  if (end.totalMinutes <= start.totalMinutes && now.getHours() * 60 + now.getMinutes() >= start.totalMinutes) {
    endDate.setDate(endDate.getDate() + 1);
  }
  return endDate.getTime();
}

export async function getFocusSchedules(): Promise<FocusScheduleRule[]> {
  try {
    const raw = await AsyncStorage.getItem(FOCUS_SCHEDULES_KEY);
    if (!raw) {
      return FOCUS_SCHEDULE_TEMPLATES.map((t, idx) => ({
        ...t,
        id: `tpl_${idx + 1}`,
        packages: [],
      }));
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveFocusSchedules(rules: FocusScheduleRule[]): Promise<void> {
  await AsyncStorage.setItem(FOCUS_SCHEDULES_KEY, JSON.stringify(rules));
}

export async function upsertFocusSchedule(rule: FocusScheduleRule): Promise<FocusScheduleRule[]> {
  const existing = await getFocusSchedules();
  const idx = existing.findIndex((r) => r.id === rule.id);
  const next = idx >= 0 ? existing.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...existing];
  await saveFocusSchedules(next);
  return next;
}

export async function deleteFocusSchedule(id: string): Promise<FocusScheduleRule[]> {
  const existing = await getFocusSchedules();
  const next = existing.filter((r) => r.id !== id);
  await saveFocusSchedules(next);
  return next;
}

export function getMinutesUntilScheduleStart(rule: FocusScheduleRule, now = new Date()): number | null {
  if (!rule.isEnabled || rule.days.length === 0) return null;
  if (isScheduleActiveNow(rule, now)) return 0;
  const today = now.getDay();
  if (!rule.days.includes(today)) return null;
  const startMins = parseHHmm(rule.startTime).totalMinutes;
  const curMins = now.getHours() * 60 + now.getMinutes();
  if (startMins > curMins) {
    return startMins - curMins;
  }
  return null;
}

export async function scheduleFocusAlarmReminder(rule: FocusScheduleRule): Promise<void> {
  if (!rule.isEnabled || !rule.alarmEnabled) return;
  try {
    const { hour, minute } = parseHHmm(rule.startTime);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `⏳ ${rule.name} Starting`,
        body: 'Time to lock in! Your Focus Schedule is about to begin.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });
  } catch {}
}

export async function syncActiveFocusSchedules(
  fallbackPackages: string[]
): Promise<FocusScheduleRule | null> {
  const rules = await getFocusSchedules();
  const now = new Date();
  const active = rules.find((r) => isScheduleActiveNow(r, now));
  if (!active) return null;

  const pkgs = active.packages.length > 0 ? active.packages : fallbackPackages;
  if (Platform.OS === 'android' && pkgs.length > 0) {
    const endsAtMs = getScheduleEndTimestampMs(active, now);
    if (endsAtMs > Date.now()) {
      await blockerEngine.startFocusSessionLock({
        sessionName: active.name,
        endsAtMs,
        strictMode: Boolean(active.strictMode || active.ultraFocus),
        packages: pkgs,
      });
    }
  }
  return active;
}
