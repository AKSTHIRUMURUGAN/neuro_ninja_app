import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  formatDosage,
  formatTime12h,
  getDateKey,
  getMedicationById,
  getMedications,
  logDose,
} from './medicine-service';
import { FOOD_TIMING_LABELS, type Medication } from './medicine-types';

export const CATEGORY_MEDICINE = 'CATEGORY_MEDICINE';
export const ACTION_MED_TAKEN = 'ACTION_MED_TAKEN';
export const ACTION_MED_SNOOZE_15 = 'ACTION_MED_SNOOZE_15';
export const ACTION_MED_SKIP = 'ACTION_MED_SKIP';

const MED_NOTIF_MAP_KEY = '@neuroninja_medicine_notif_ids_v1';
const MED_FOLLOWUP_MAP_KEY = '@neuroninja_medicine_followup_ids_v1';
const MED_CHANNEL_ID = 'medicine_reminders_channel';

type NotifMap = Record<string, string[]>;

export interface ScheduleMedicationResult {
  scheduledCount: number;
  permissionGranted: boolean;
  nextTriggerLabel: string | null;
  error?: string;
}

export interface MedicineNotificationHealth {
  permissionGranted: boolean;
  status: string;
  scheduledCount: number;
}

async function loadMap(key: string): Promise<NotifMap> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as NotifMap) : {};
  } catch {
    return {};
  }
}

async function saveMap(key: string, map: NotifMap): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Non-fatal
  }
}

export async function ensureMedicinePermissions(
  promptIfNeeded = false
): Promise<{ granted: boolean; status: string }> {
  if (Platform.OS === 'web') return { granted: false, status: 'unsupported' };
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') {
      return { granted: true, status: current.status };
    }
    if (promptIfNeeded && current.canAskAgain !== false) {
      const requested = await Notifications.requestPermissionsAsync();
      return {
        granted: requested.status === 'granted',
        status: requested.status,
      };
    }
    return { granted: false, status: current.status };
  } catch (err) {
    console.warn('[MedicineNotif] permission check error:', err);
    return { granted: false, status: 'error' };
  }
}

export async function initMedicineNotificationChannel(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(MED_CHANNEL_ID, {
      name: 'Medicine Reminders',
      importance: 4, // AndroidImportance.HIGH
      sound: 'default',
      vibrationPattern: [0, 300, 200, 300],
      enableVibrate: true,
      enableLights: true,
      showBadge: true,
      lockscreenVisibility: 1, // AndroidNotificationVisibility.PUBLIC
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

function addMinutesToHhMm(hhmm: string, addMinutes: number): { hour: number; minute: number } {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10) || 0);
  const total = (h * 60 + m + addMinutes) % (24 * 60);
  return {
    hour: Math.floor(total / 60),
    minute: total % 60,
  };
}

export async function cancelMedicationNotifications(medicationId: string): Promise<void> {
  const map = await loadMap(MED_NOTIF_MAP_KEY);
  const ids = map[medicationId] ?? [];
  for (const nid of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(nid);
    } catch {
      // Ignore already cancelled notifications
    }
  }
  delete map[medicationId];
  await saveMap(MED_NOTIF_MAP_KEY, map);

  const followMap = await loadMap(MED_FOLLOWUP_MAP_KEY);
  for (const key of Object.keys(followMap)) {
    if (key.startsWith(`${medicationId}_`)) {
      for (const nid of followMap[key] ?? []) {
        try {
          await Notifications.cancelScheduledNotificationAsync(nid);
        } catch {}
      }
      delete followMap[key];
    }
  }
  await saveMap(MED_FOLLOWUP_MAP_KEY, followMap);
}

export async function cancelFollowUpForSlot(
  medicationId: string,
  scheduledTime: string | null
): Promise<void> {
  if (!scheduledTime) return;
  const followKey = `${medicationId}_${scheduledTime}`;
  const followMap = await loadMap(MED_FOLLOWUP_MAP_KEY);
  const ids = followMap[followKey] ?? [];
  for (const nid of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(nid);
    } catch {}
  }
  if (ids.length > 0) {
    delete followMap[followKey];
    await saveMap(MED_FOLLOWUP_MAP_KEY, followMap);
  }
}

export async function scheduleMedicationNotifications(
  med: Medication,
  promptPermission = false
): Promise<ScheduleMedicationResult> {
  if (Platform.OS === 'web') {
    return { scheduledCount: 0, permissionGranted: false, nextTriggerLabel: null };
  }

  await initMedicineNotificationChannel();
  await cancelMedicationNotifications(med.id);

  if (!med.isActive || med.scheduleType === 'as_needed') {
    return { scheduledCount: 0, permissionGranted: true, nextTriggerLabel: null };
  }

  const todayKey = getDateKey();
  if (med.endDate && todayKey > med.endDate) {
    return { scheduledCount: 0, permissionGranted: true, nextTriggerLabel: null };
  }

  const perm = await ensureMedicinePermissions(promptPermission);
  if (!perm.granted) {
    return {
      scheduledCount: 0,
      permissionGranted: false,
      nextTriggerLabel: null,
      error: 'Notification permission is not enabled.',
    };
  }

  const copy = buildReminderCopy(med);
  const scheduledIds: string[] = [];
  const followMap = await loadMap(MED_FOLLOWUP_MAP_KEY);
  const sortedTimes: string[] = [];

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
        : [...med.times].sort();

    sortedTimes.push(...times);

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
            sound: 'default',
            priority: Notifications.AndroidNotificationPriority.HIGH,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour,
            minute,
            channelId: MED_CHANNEL_ID,
          },
        });
        scheduledIds.push(nid);

        // Schedule +20m follow-up nudge if enabled
        if (med.followUpNudge) {
          const fu = addMinutesToHhMm(time, 20);
          try {
            const fId = await Notifications.scheduleNotificationAsync({
              content: {
                title: `Gentle reminder: ${med.name}`,
                body: `Still need to take ${formatDosage(med)}? Tap Taken when done.`,
                categoryIdentifier: CATEGORY_MEDICINE,
                data: {
                  type: 'medicine_reminder',
                  medicationId: med.id,
                  scheduledTime: time,
                  isFollowUp: true,
                },
                sound: 'default',
                priority: Notifications.AndroidNotificationPriority.HIGH,
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DAILY,
                hour: fu.hour,
                minute: fu.minute,
                channelId: MED_CHANNEL_ID,
              },
            });
            const fKey = `${med.id}_${time}`;
            followMap[fKey] = [...(followMap[fKey] ?? []), fId];
          } catch (err) {
            console.warn('[MedicineNotif] follow-up schedule error:', err);
          }
        }
      } catch (err) {
        console.warn(`[MedicineNotif] daily schedule error for ${med.name} @ ${time}:`, err);
      }
    }
  } else if (med.scheduleType === 'specific_days') {
    const days = med.days && med.days.length > 0 ? med.days : [0, 1, 2, 3, 4, 5, 6];
    const times = [...med.times].sort();
    sortedTimes.push(...times);

    for (const time of times) {
      const [hour, minute] = time.split(':').map((n) => parseInt(n, 10) || 0);
      for (const jsDay of days) {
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
              sound: 'default',
              priority: Notifications.AndroidNotificationPriority.HIGH,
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
        } catch (err) {
          console.warn(`[MedicineNotif] weekly schedule error for ${med.name} @ ${time}:`, err);
        }
      }
    }
  }

  const map = await loadMap(MED_NOTIF_MAP_KEY);
  map[med.id] = scheduledIds;
  await saveMap(MED_NOTIF_MAP_KEY, map);
  await saveMap(MED_FOLLOWUP_MAP_KEY, followMap);

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const nextSlot =
    sortedTimes.find((t) => {
      const [h, m] = t.split(':').map((n) => parseInt(n, 10) || 0);
      return h * 60 + m > nowMins;
    }) ?? sortedTimes[0];

  return {
    scheduledCount: scheduledIds.length,
    permissionGranted: true,
    nextTriggerLabel: nextSlot ? formatTime12h(nextSlot) : null,
  };
}

export async function syncAllMedicineNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const meds = await getMedications(false);
    await initMedicineNotificationChannel();
    const perm = await ensureMedicinePermissions(false);
    if (!perm.granted) return;
    for (const med of meds) {
      await scheduleMedicationNotifications(med, false);
    }
  } catch (err) {
    console.warn('[MedicineNotif] syncAll error:', err);
  }
}

export async function getMedicineNotificationHealth(): Promise<MedicineNotificationHealth> {
  if (Platform.OS === 'web') {
    return { permissionGranted: false, status: 'unsupported', scheduledCount: 0 };
  }
  const perm = await ensureMedicinePermissions(false);
  let scheduledCount = 0;
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    scheduledCount = all.filter(
      (n) => (n.content.data as Record<string, unknown> | undefined)?.type === 'medicine_reminder'
    ).length;
  } catch {
    const map = await loadMap(MED_NOTIF_MAP_KEY);
    scheduledCount = Object.values(map).reduce((sum, list) => sum + list.length, 0);
  }
  return {
    permissionGranted: perm.granted,
    status: perm.status,
    scheduledCount,
  };
}

export async function sendTestMedicineNotification(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await initMedicineNotificationChannel();
  const perm = await ensureMedicinePermissions(true);
  if (!perm.granted) return false;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Test: Medicine Reminder Works!',
        body: 'Your NeuroNinja reminders are active with sound & quick actions.',
        categoryIdentifier: CATEGORY_MEDICINE,
        data: {
          type: 'medicine_reminder',
          isTest: true,
        },
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 5,
        channelId: MED_CHANNEL_ID,
      },
    });
    return true;
  } catch (err) {
    console.warn('[MedicineNotif] test notification failed:', err);
    return false;
  }
}

export async function scheduleSnoozeNotification(
  medicationId: string,
  scheduledTime: string | null,
  minutes = 15
): Promise<void> {
  const med = await getMedicationById(medicationId);
  if (!med) return;
  await initMedicineNotificationChannel();
  const copy = buildReminderCopy(med);
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Snoozed (${minutes}m): ${copy.title}`,
      body: copy.body,
      categoryIdentifier: CATEGORY_MEDICINE,
      data: {
        type: 'medicine_reminder',
        medicationId,
        scheduledTime,
      },
      sound: 'default',
      priority: Notifications.AndroidNotificationPriority.HIGH,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: minutes * 60,
      channelId: MED_CHANNEL_ID,
    },
  });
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
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        channelId: MED_CHANNEL_ID,
      },
    });
  } catch (err) {
    console.warn('[MedicineNotif] refill alert error:', err);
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
    await cancelFollowUpForSlot(medicationId, scheduledTime);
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
    await cancelFollowUpForSlot(medicationId, scheduledTime);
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
    await scheduleSnoozeNotification(medicationId, scheduledTime, 15);
    return true;
  }

  return false;
}
