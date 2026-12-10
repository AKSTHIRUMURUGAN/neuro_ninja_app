import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  getAccounts,
  getBillReminders,
  getEmisV2,
  getProfileV2,
} from './finance-service';

const BILL_CHANNEL_ID = 'finance_bill_reminders';

function nextOccurrenceDate(dueDay: number, daysBefore: number): Date | null {
  const now = new Date();
  const clampedDay = Math.min(28, Math.max(1, dueDay));
  // Try current month, then next month
  for (let monthOffset = 0; monthOffset <= 1; monthOffset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth() + monthOffset,
      clampedDay - daysBefore,
      9,
      0,
      0,
      0
    );
    if (candidate.getTime() > now.getTime() + 60_000) {
      return candidate;
    }
  }
  return null;
}

export async function syncBillReminderNotifications(): Promise<number> {
  if (Platform.OS === 'web') return 0;

  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return 0;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(BILL_CHANNEL_ID, {
        name: 'EMI, Rent & Bill Reminders',
        importance: 4, // AndroidImportance.HIGH
        vibrationPattern: [0, 200, 150, 200],
      });
    }

    // Clear existing finance bill notifications before rescheduling
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of scheduled) {
      if (req.content.data?.type === 'finance_bill_reminder') {
        await Notifications.cancelScheduledNotificationAsync(req.identifier);
      }
    }

    const [profile, bills, emis, accounts] = await Promise.all([
      getProfileV2(),
      getBillReminders(),
      getEmisV2(),
      getAccounts(),
    ]);

    const currency = profile.currency || '₹';
    const currentMonth = new Date().toISOString().slice(0, 7);

    const items: { id: string; title: string; amount: number; dueDay: number }[] = [];

    for (const b of bills) {
      if (!b.enabled || b.lastPaidMonth === currentMonth) continue;
      items.push({ id: b.id, title: b.name, amount: b.amount, dueDay: b.dueDay });
    }

    for (const e of emis) {
      if (!e.isActive || !e.dueDayOfMonth) continue;
      items.push({
        id: `emi_${e.id}`,
        title: `${e.loanName} EMI`,
        amount: e.emiAmount,
        dueDay: e.dueDayOfMonth,
      });
    }

    for (const a of accounts) {
      if (a.type !== 'credit_card' || !a.dueDay || a.currentBalance <= 0) continue;
      items.push({
        id: `cc_${a.id}`,
        title: `${a.name} Card Bill`,
        amount: a.currentBalance,
        dueDay: a.dueDay,
      });
    }

    let scheduledCount = 0;
    for (const item of items) {
      const amtText = item.amount > 0 ? ` (${currency}${item.amount.toLocaleString()})` : '';
      for (const daysBefore of [2, 0]) {
        const triggerDate = nextOccurrenceDate(item.dueDay, daysBefore);
        if (!triggerDate) continue;
        await Notifications.scheduleNotificationAsync({
          content: {
            title:
              daysBefore === 0
                ? `Due Today: ${item.title}`
                : `Upcoming Bill in 2 Days: ${item.title}`,
            body:
              daysBefore === 0
                ? `${item.title}${amtText} is due today — pay on time to avoid late fees.`
                : `${item.title}${amtText} is due on day ${item.dueDay}. Plan ahead so there are no late fees.`,
            data: { type: 'finance_bill_reminder', billId: item.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerDate,
            channelId: Platform.OS === 'android' ? BILL_CHANNEL_ID : undefined,
          },
        });
        scheduledCount++;
      }
    }

    return scheduledCount;
  } catch (err) {
    console.warn('[BillReminderService] Failed syncing bill notifications:', err);
    return 0;
  }
}
