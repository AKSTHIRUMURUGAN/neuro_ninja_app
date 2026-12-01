import { getDatabase } from './database';

export interface WellbeingAppEntry {
  packageName: string;
  name: string;
  minutes: number;
  opens: number;
  notifications?: number;
}

export interface WellbeingDayRecord {
  dateKey: string;
  dayLabel: string;
  totalMinutes: number;
  unlocksCount: number;
  totalOpens: number;
  notificationsCount?: number;
  apps: WellbeingAppEntry[];
}

export async function upsertWellbeingDays(days: WellbeingDayRecord[]): Promise<void> {
  if (!days || days.length === 0) return;
  try {
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.withTransactionAsync(async () => {
      for (const d of days) {
        await db.runAsync(
          `INSERT INTO wellbeing_daily (
            date_key, total_minutes, unlocks_count, total_opens, notifications_count, apps_json, updated_at, synced
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0)
          ON CONFLICT(date_key) DO UPDATE SET
            total_minutes = MAX(wellbeing_daily.total_minutes, excluded.total_minutes),
            unlocks_count = MAX(wellbeing_daily.unlocks_count, excluded.unlocks_count),
            total_opens = MAX(wellbeing_daily.total_opens, excluded.total_opens),
            notifications_count = MAX(wellbeing_daily.notifications_count, excluded.notifications_count),
            apps_json = CASE
              WHEN length(excluded.apps_json) > 2 THEN excluded.apps_json
              ELSE wellbeing_daily.apps_json
            END,
            updated_at = excluded.updated_at,
            synced = 0`,
          d.dateKey,
          d.totalMinutes,
          d.unlocksCount,
          d.totalOpens,
          d.notificationsCount ?? 0,
          JSON.stringify(d.apps ?? []),
          now
        );
      }
    });
  } catch (e) {
    console.warn('[WellbeingStore] upsert failed:', e);
  }
}

export async function getUnsyncedWellbeingDays(): Promise<
  (WellbeingDayRecord & { updatedAt: string })[]
> {
  try {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      date_key: string;
      total_minutes: number;
      unlocks_count: number;
      total_opens: number;
      notifications_count: number;
      apps_json: string;
      updated_at: string;
    }>('SELECT * FROM wellbeing_daily WHERE synced = 0 ORDER BY date_key DESC LIMIT 30');

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return rows.map((r) => {
      const dt = new Date(`${r.date_key}T12:00:00`);
      return {
        dateKey: r.date_key,
        dayLabel: dayNames[dt.getDay()] ?? 'Day',
        totalMinutes: r.total_minutes,
        unlocksCount: r.unlocks_count,
        totalOpens: r.total_opens,
        notificationsCount: r.notifications_count,
        apps: JSON.parse(r.apps_json || '[]') as WellbeingAppEntry[],
        updatedAt: r.updated_at,
      };
    });
  } catch {
    return [];
  }
}

export async function markWellbeingDaysSynced(dateKeys: string[]): Promise<void> {
  if (!dateKeys.length) return;
  try {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      for (const k of dateKeys) {
        await db.runAsync('UPDATE wellbeing_daily SET synced = 1 WHERE date_key = ?', k);
      }
    });
  } catch {
    // ignore
  }
}
