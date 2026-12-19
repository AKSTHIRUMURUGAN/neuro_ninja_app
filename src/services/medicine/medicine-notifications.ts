import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  formatDosage,
  getMedicationById,
  getMedications,
  getDateKey,
  logDose,
} from './medicine-service';
import { FOOD_TIMING_LABELS, type Medication } from './medicine-types';

export const CATEGORY_MEDICINE = 'CATEGORY_MEDICINE';
export const ACTION_MED_TAKEN = 'ACTION_MED_TAKEN';
export const ACTION_MED_SNOOZE_15 = 'ACTION_MED_SNOOZE_15';
export const ACTION_MED_SKIP = 'ACTION_MED_SKIP';

const MED_NOTIF_MAP_KEY = '@neuroninja_medicine_notif_ids_v1';
const MED_CHANNEL_ID = 'medicine_reminders_channel';

type NotifMap = Record<string, string[]>;

async function loadNotifMap(): Promise<NotifMap> {
  try {
    const raw = await AsyncStorage.getItem(MED_NOTIF_MAP_KEY);
    return raw ? (JSON.parse(raw) as NotifMap) : {};
  } catch {
    return {};
  }
}

async function saveNotifMap(map: NotifMap): Promise<void> {
  try {
    await AsyncStorage.setItem(MED_NOTIF_MAP_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal
  }
}

export async function initMedicineNotificationChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(MED_CHANNEL_ID, {
      name: 'Medicine Reminders',
      importance: 4, // AndroidImportance.HIGH
      vibrationPattern: [0, 220, 180, 220],
      enableVibrate: true,
      showBadge: true,
    });
  }

  await Notifications.setNotificationCategoryAsync(CATEGORY_MEDICINE, [
    {
      identifier: ACTION_MED_TAKEN,
      buttonTitle: '✓ Taken',
      options: { opensAppToForeground: false },
    },
    {
      identifier: ACTION_MED_SNOOZE_15,
      buttonTitle: 'Snooze 15m',
      options: { opensAppToForeground: false },
    },
    {
      identifier: ACTION_MED_SKIP,
      buttonTitle: 'Skip',
      options: { opensAppToForeground: false },
    },
  ]);
}

function buildReminderCopy(med: Medication): { title: string; body: string } {
  const dose = formatDosage(med);
  const food = FOOD_TIMING_LABELS[med.foodTiming];
  return {
    title: `Time for ${med.name}`,
    body: `${dose} · ${food}${med.notes ? ` · ${med.notes.slice(0, 48)}` : ''}`,
  };
}

export async function cancelMedicationNotifications(medicationId: string): Promise<void> {
  const map = await loadNotifMap();
  const ids = map[medicationId] ?? [];
  for (const nid of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(nid);
    } catch {
      // Ignore already cancelled notifications
    }
  }
  delete map[medicationId];
  await saveNotifMap(map);
}

export async function scheduleMedicationNotifications(med: Medication): Promise<void> {
  await initMedicineNotificationChannel();
  await cancelMedicationNotifications(med.id);

  if (!med.isActive || med.scheduleType === 'as_needed') return;

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;

  const copy = buildReminderCopy(med);
  const scheduledIds: string[] = [];

  if (med.scheduleType === 'daily_times' || med.scheduleType === 'interval_hours') {
    const times =
      med.scheduleType === 'interval_hours'
        ? (() => {
            const step = Math.max(1, Math.min(24, med.intervalHours ?? 8));
            const anchor = med.times[0] ?? '08:00';
            const [startH, startM] = anchor.split(':').map((n) => parseInt(n, 10) || 0);
            const list: string[] = [];
            for (let h = startH; h < 24; h += step) {
              list.push(`${String(h).padStart(2, '0')}:${String(startM).padStart(2, '0')}`);
            }
            return list;
          })()
        : med.times;

    for (const time of times) {
      const [hour, minute] = time.split(':').map((n) => parseInt(n, 10) || 0);
      try {
        const nid = await Notifications.scheduleNotificationAsync({
          content: {
            title: copy.title,
            body: copy.body,
            categoryIdentifier: CATEGORY_MEDICINE,
            data: {
              type: 'medicine_reminder',
              medicationId: med.id,
              scheduledTime: time,
            },
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour,
            minute,
            channelId: MED_CHANNEL_ID,
          },
        });
        scheduledIds.push(nid);
      } catch {
        // Skip invalid schedule slot
      }
    }
  } else if (med.scheduleType === 'specific_days') {
    const days = med.days && med.days.length > 0 ? med.days : [0, 1, 2, 3, 4, 5, 6];
    for (const time of med.times) {
      const [hour, minute] = time.split(':').map((n) => parseInt(n, 10) || 0);
      for (const jsDay of days) {
        // expo-notifications WeeklyTrigger weekday: 1=Sunday .. 7=Saturday
        const weekday = jsDay + 1;
        try {
          const nid = await Notifications.scheduleNotificationAsync({
            content: {
              title: copy.title,
              body: copy.body,
              categoryIdentifier: CATEGORY_MEDICINE,
              data: {
                type: 'medicine_reminder',
                medicationId: med.id,
                scheduledTime: time,
              },
              sound: true,
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday,
              hour,
              minute,
              channelId: MED_CHANNEL_ID,
            },
          });
          scheduledIds.push(nid);
        } catch {
          // Skip invalid weekly slot
        }
      }
    }
  }

  const map = await loadNotifMap();
  map[med.id] = scheduledIds;
  await saveNotifMap(map);
}

export async function syncAllMedicineNotifications(): Promise<void> {
  const meds = await getMedications(false);
  await initMedicineNotificationChannel();
  for (const med of meds) {
    await scheduleMedicationNotifications(med);
  }
}

export async function scheduleRefillAlertNotification(med: Medication): Promise<void> {
  if (med.inventoryCount == null) return;
  try {
    await initMedicineNotificationChannel();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Refill soon: ${med.name}`,
        body: `Only ${med.inventoryCount} left in your Medicine Cabinet.`,
        data: { type: 'medicine_refill', medicationId: med.id },
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        channelId: MED_CHANNEL_ID,
      },
    });
  } catch {
    // Non-fatal
  }
}

export async function handleMedicineNotificationAction(
  actionIdentifier: string,
  data: Record<string, unknown>
): Promise<boolean> {
  const medicationId = typeof data.medicationId === 'string' ? data.medicationId : null;
  const scheduledTime = typeof data.scheduledTime === 'string' ? data.scheduledTime : null;
  if (!medicationId) return false;

  if (actionIdentifier === ACTION_MED_TAKEN) {
    const res = await logDose({
      medicationId,
      scheduledTime,
      status: 'taken',
      dateKey: getDateKey(),
    });
    if (res.triggeredLowStock && res.medication) {
      await scheduleRefillAlertNotification(res.medication);
    }
    return true;
  }

  if (actionIdentifier === ACTION_MED_SKIP) {
    await logDose({
      medicationId,
      scheduledTime,
      status: 'skipped',
      dateKey: getDateKey(),
    });
    return true;
  }

  if (actionIdentifier === ACTION_MED_SNOOZE_15) {
    const snoozeUntil = new Date(Date.now() + 15 * 60 * 1000);
    await logDose({
      medicationId,
      scheduledTime,
      status: 'snoozed',
      dateKey: getDateKey(),
      snoozeUntilIso: snoozeUntil.toISOString(),
    });
    const med = await getMedicationById(medicationId);
    if (med) {
      const copy = buildReminderCopy(med);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Snoozed: ${copy.title}`,
          body: copy.body,
          categoryIdentifier: CATEGORY_MEDICINE,
          data: {
            type: 'medicine_reminder',
            medicationId,
            scheduledTime,
          },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 15 * 60,
          channelId: MED_CHANNEL_ID,
        },
      });
    }
    return true;
  }

  return false;
}
