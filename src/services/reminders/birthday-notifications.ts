import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  getBirthdayById,
  getBirthdays,
  getNextBirthdayDate,
  markBirthdayWished,
  toggleBirthdayMidnightAlarm,
  type BirthdayEntry,
} from './birthday-service';

export const CATEGORY_BIRTHDAY = 'CATEGORY_BIRTHDAY';
export const ACTION_BDAY_SET_MIDNIGHT = 'ACTION_BDAY_SET_MIDNIGHT';
export const ACTION_BDAY_MARK_WISHED = 'ACTION_BDAY_MARK_WISHED';

const BDAY_CHANNEL_ID = 'birthday_reminders_channel';
const BDAY_NOTIF_MAP_KEY = '@neuroninja_birthday_notif_ids_v1';

type NotifMap = Record<string, string[]>;

async function loadMap(): Promise<NotifMap> {
  try {
    const raw = await AsyncStorage.getItem(BDAY_NOTIF_MAP_KEY);
    return raw ? (JSON.parse(raw) as NotifMap) : {};
  } catch {
    return {};
  }
}

async function saveMap(map: NotifMap): Promise<void> {
  try {
    await AsyncStorage.setItem(BDAY_NOTIF_MAP_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal
  }
}

export async function initBirthdayNotificationChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(BDAY_CHANNEL_ID, {
      name: 'Birthday Reminders & 12 AM Alarm',
      importance: 4, // AndroidImportance.HIGH
      vibrationPattern: [0, 300, 150, 300],
      enableVibrate: true,
      showBadge: true,
    });
  }

  await Notifications.setNotificationCategoryAsync(CATEGORY_BIRTHDAY, [
    {
      identifier: ACTION_BDAY_SET_MIDNIGHT,
      buttonTitle: '⏰ Set 12 AM Alarm',
      options: { opensAppToForeground: false },
    },
    {
      identifier: ACTION_BDAY_MARK_WISHED,
      buttonTitle: '✓ Wished',
      options: { opensAppToForeground: false },
    },
  ]);
}

function withTime(base: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10) || 0);
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d;
}

export async function cancelBirthdayNotifications(birthdayId: string): Promise<void> {
  const map = await loadMap();
  const ids = map[birthdayId] ?? [];
  for (const nid of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(nid);
    } catch {
      // Ignore already cancelled
    }
  }
  delete map[birthdayId];
  await saveMap(map);
}

export async function scheduleBirthdayNotifications(entry: BirthdayEntry): Promise<void> {
  await initBirthdayNotificationChannel();
  await cancelBirthdayNotifications(entry.id);

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;

  const now = new Date();
  const nextDate = getNextBirthdayDate(entry.birthMonth, entry.birthDay, now);
  const ids: string[] = [];

  const scheduleAt = async (fireDate: Date, title: string, body: string, stage: string) => {
    if (fireDate.getTime() <= now.getTime() + 5000) return;
    try {
      const nid = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          categoryIdentifier: CATEGORY_BIRTHDAY,
          sound: true,
          data: {
            type: 'birthday_reminder',
            birthdayId: entry.id,
            stage,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: fireDate,
          channelId: BDAY_CHANNEL_ID,
        },
      });
      ids.push(nid);
    } catch {
      // Skip invalid date slot
    }
  };

  if (entry.remind7dBefore) {
    const d7 = new Date(nextDate);
    d7.setDate(d7.getDate() - 7);
    await scheduleAt(
      withTime(d7, '09:00'),
      `🎂 ${entry.name}'s birthday is in 7 days`,
      entry.giftIdea
        ? `Gift idea saved: ${entry.giftIdea}`
        : 'Time to plan a thoughtful wish or gift!',
      '7d'
    );
  }

  if (entry.remind1dBefore) {
    const d1 = new Date(nextDate);
    d1.setDate(d1.getDate() - 1);
    await scheduleAt(
      withTime(d1, entry.remind1dTime || '09:00'),
      `Tomorrow is ${entry.name}'s birthday! 🎂`,
      entry.midnightAlarmEnabled
        ? 'Your 12:00 AM wish alarm is already ON!'
        : 'Tap "Set 12 AM Alarm" to wish first tonight at midnight!',
      '1d'
    );
  }

  if (entry.midnightAlarmEnabled) {
    await scheduleAt(
      withTime(nextDate, '00:00'),
      `🎉 It's 12:00 AM — ${entry.name}'s Birthday!`,
      `Be the first to wish ${entry.name} a Happy Birthday! 🎂`,
      'midnight'
    );
  }

  if (entry.remindDayOf) {
    await scheduleAt(
      withTime(nextDate, entry.remindDayTime || '08:00'),
      `🎂 Today is ${entry.name}'s birthday!`,
      'Tap to send a cozy wish right away!',
      'day_of'
    );
  }

  const map = await loadMap();
  map[entry.id] = ids;
  await saveMap(map);
}

export async function syncAllBirthdayNotifications(): Promise<void> {
  const list = await getBirthdays();
  await initBirthdayNotificationChannel();
  for (const item of list) {
    await scheduleBirthdayNotifications(item);
  }
}

export async function handleBirthdayNotificationAction(
  actionIdentifier: string,
  data: Record<string, unknown>
): Promise<boolean> {
  const birthdayId = typeof data.birthdayId === 'string' ? data.birthdayId : null;
  if (!birthdayId) return false;

  if (actionIdentifier === ACTION_BDAY_SET_MIDNIGHT) {
    const updated = await toggleBirthdayMidnightAlarm(birthdayId, true);
    if (updated) {
      await scheduleBirthdayNotifications(updated);
    }
    return true;
  }

  if (actionIdentifier === ACTION_BDAY_MARK_WISHED) {
    await markBirthdayWished(birthdayId);
    const entry = await getBirthdayById(birthdayId);
    if (entry) {
      await cancelBirthdayNotifications(entry.id);
    }
    return true;
  }

  return false;
}
