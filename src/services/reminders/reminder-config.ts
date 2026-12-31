import AsyncStorage from '@react-native-async-storage/async-storage';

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

const QUIET_HOURS_KEY = '@neuroninja_reminder_quiet_hours_v1';

export const DEFAULT_QUIET_HOURS: QuietHoursConfig = {
  enabled: true,
  startTime: '22:30',
  endTime: '07:00',
};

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
