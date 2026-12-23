import * as Notifications from 'expo-notifications';

const NOTIF_IDS = [
  'nn_fast_ketosis_12h',
  'nn_fast_autophagy_16h',
  'nn_fast_goal_reached',
] as const;

export async function cancelFastingNotifications(): Promise<void> {
  for (const id of NOTIF_IDS) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // ignore if not scheduled
    }
  }
}

export async function scheduleFastingMilestones(
  startTimeIso: string,
  targetHours: number
): Promise<void> {
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return;
    await cancelFastingNotifications();

    const startMs = new Date(startTimeIso).getTime();
    const nowMs = Date.now();

    const scheduleIfFuture = async (
      identifier: string,
      hoursOffset: number,
      title: string,
      body: string
    ) => {
      const secs = Math.round((startMs + hoursOffset * 3600_000 - nowMs) / 1000);
      if (secs < 60) return;
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title, body, data: { route: '/lifeos/body' } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: secs,
        },
      });
    };

    if (targetHours >= 12) {
      await scheduleIfFuture(
        NOTIF_IDS[0],
        12,
        'Ketosis Zone Reached!',
        '12h complete — clean ketones & mental clarity are rising.'
      );
    }
    if (targetHours >= 16) {
      await scheduleIfFuture(
        NOTIF_IDS[1],
        16,
        'Autophagy Zone Unlocked!',
        '16h complete — cellular deep-clean mode is active.'
      );
    }
    await scheduleIfFuture(
      NOTIF_IDS[2],
      targetHours,
      'Fasting Goal Complete!',
      `You reached your ${targetHours}h fasting target. Refeed gently!`
    );
  } catch {
    // non-fatal on unsupported platforms
  }
}
