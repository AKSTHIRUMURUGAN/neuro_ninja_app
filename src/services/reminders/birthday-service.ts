import { getDatabase, generateUuid } from '../database/database';

export type BirthdayRelationship =
  | 'family'
  | 'best_friend'
  | 'partner'
  | 'college'
  | 'work'
  | 'other';

export type BirthdayColorKey =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'warning'
  | 'info'
  | 'danger';

export interface BirthdayEntry {
  id: string;
  name: string;
  relationship: BirthdayRelationship;
  birthMonth: number; // 1..12
  birthDay: number; // 1..31
  birthYear: number | null;
  colorKey: BirthdayColorKey;
  giftIdea: string;
  wishMessage: string;
  remind7dBefore: boolean;
  remind1dBefore: boolean;
  remind1dTime: string; // HH:mm
  remindDayOf: boolean;
  remindDayTime: string; // HH:mm
  midnightAlarmEnabled: boolean;
  lastWishedYear: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertBirthdayInput {
  id?: string;
  name: string;
  relationship?: BirthdayRelationship;
  birthMonth: number;
  birthDay: number;
  birthYear?: number | null;
  colorKey?: BirthdayColorKey;
  giftIdea?: string;
  wishMessage?: string;
  remind7dBefore?: boolean;
  remind1dBefore?: boolean;
  remind1dTime?: string;
  remindDayOf?: boolean;
  remindDayTime?: string;
  midnightAlarmEnabled?: boolean;
}

export const RELATIONSHIP_LABELS: Record<BirthdayRelationship, string> = {
  family: 'Family',
  best_friend: 'Best Friend',
  partner: 'Partner',
  college: 'College',
  work: 'Work',
  other: 'Friend',
};

export const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

let schemaReady = false;
const listeners = new Set<() => void>();

export function subscribeBirthdayChanges(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitChange(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Isolate listener errors
    }
  }
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function normalizeDayForYear(month: number, day: number, year: number): number {
  const maxDay =
    month === 2
      ? isLeapYear(year)
        ? 29
        : 28
      : [4, 6, 9, 11].includes(month)
        ? 30
        : 31;
  return Math.max(1, Math.min(day, maxDay));
}

export function getNextBirthdayDate(
  birthMonth: number,
  birthDay: number,
  now: Date = new Date()
): Date {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const thisYearDay = normalizeDayForYear(birthMonth, birthDay, today.getFullYear());
  const candidate = new Date(today.getFullYear(), birthMonth - 1, thisYearDay);
  if (candidate.getTime() < today.getTime()) {
    const nextYear = today.getFullYear() + 1;
    const nextYearDay = normalizeDayForYear(birthMonth, birthDay, nextYear);
    return new Date(nextYear, birthMonth - 1, nextYearDay);
  }
  return candidate;
}

export function getDaysUntilBirthday(
  birthMonth: number,
  birthDay: number,
  now: Date = new Date()
): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = getNextBirthdayDate(birthMonth, birthDay, now);
  return Math.round((next.getTime() - today.getTime()) / 86400000);
}

export function getTurningAge(
  birthYear: number | null,
  birthMonth: number,
  birthDay: number,
  now: Date = new Date()
): number | null {
  if (!birthYear || birthYear < 1900 || birthYear > now.getFullYear()) return null;
  const next = getNextBirthdayDate(birthMonth, birthDay, now);
  return Math.max(0, next.getFullYear() - birthYear);
}

export function formatBirthdayDate(birthMonth: number, birthDay: number): string {
  const m = MONTH_SHORT[Math.max(0, Math.min(11, birthMonth - 1))] ?? 'Jan';
  return `${m} ${birthDay}`;
}

export function sortUpcomingBirthdays(
  list: BirthdayEntry[],
  now: Date = new Date()
): BirthdayEntry[] {
  return [...list].sort((a, b) => {
    const da = getDaysUntilBirthday(a.birthMonth, a.birthDay, now);
    const db = getDaysUntilBirthday(b.birthMonth, b.birthDay, now);
    if (da !== db) return da - db;
    return a.name.localeCompare(b.name);
  });
}

export function buildDefaultWishMessage(entry: BirthdayEntry): string {
  if (entry.wishMessage.trim()) return entry.wishMessage.trim();
  const age = getTurningAge(entry.birthYear, entry.birthMonth, entry.birthDay);
  const agePart = age != null && age > 0 ? ` on turning ${age}` : '';
  return `Happy Birthday ${entry.name}! Wishing you the happiest year ahead${agePart}! 🎂🎉`;
}

async function ensureBirthdaySchema(): Promise<void> {
  if (schemaReady) return;
  const db = await getDatabase();
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS birthdays (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      relationship TEXT NOT NULL DEFAULT 'other',
      birth_month INTEGER NOT NULL,
      birth_day INTEGER NOT NULL,
      birth_year INTEGER,
      color_key TEXT NOT NULL DEFAULT 'primary',
      gift_idea TEXT NOT NULL DEFAULT '',
      wish_message TEXT NOT NULL DEFAULT '',
      remind_7d_before INTEGER NOT NULL DEFAULT 0,
      remind_1d_before INTEGER NOT NULL DEFAULT 1,
      remind_1d_time TEXT NOT NULL DEFAULT '09:00',
      remind_day_of INTEGER NOT NULL DEFAULT 1,
      remind_day_time TEXT NOT NULL DEFAULT '08:00',
      midnight_alarm_enabled INTEGER NOT NULL DEFAULT 0,
      last_wished_year INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  schemaReady = true;
}

interface RawBirthdayRow {
  id: string;
  name: string;
  relationship: string;
  birth_month: number;
  birth_day: number;
  birth_year: number | null;
  color_key: string;
  gift_idea: string;
  wish_message: string;
  remind_7d_before: number;
  remind_1d_before: number;
  remind_1d_time: string;
  remind_day_of: number;
  remind_day_time: string;
  midnight_alarm_enabled: number;
  last_wished_year: number | null;
  created_at: string;
  updated_at: string;
}

function mapRow(r: RawBirthdayRow): BirthdayEntry {
  return {
    id: r.id,
    name: r.name,
    relationship: (r.relationship || 'other') as BirthdayRelationship,
    birthMonth: r.birth_month,
    birthDay: r.birth_day,
    birthYear: r.birth_year,
    colorKey: (r.color_key || 'primary') as BirthdayColorKey,
    giftIdea: r.gift_idea ?? '',
    wishMessage: r.wish_message ?? '',
    remind7dBefore: r.remind_7d_before === 1,
    remind1dBefore: r.remind_1d_before === 1,
    remind1dTime: r.remind_1d_time || '09:00',
    remindDayOf: r.remind_day_of === 1,
    remindDayTime: r.remind_day_time || '08:00',
    midnightAlarmEnabled: r.midnight_alarm_enabled === 1,
    lastWishedYear: r.last_wished_year,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function getBirthdays(): Promise<BirthdayEntry[]> {
  await ensureBirthdaySchema();
  const db = await getDatabase();
  const rows = await db.getAllAsync<RawBirthdayRow>('SELECT * FROM birthdays');
  return sortUpcomingBirthdays(rows.map(mapRow));
}

export async function getBirthdayById(id: string): Promise<BirthdayEntry | null> {
  await ensureBirthdaySchema();
  const db = await getDatabase();
  const row = await db.getFirstAsync<RawBirthdayRow>('SELECT * FROM birthdays WHERE id = ?', id);
  return row ? mapRow(row) : null;
}

export async function upsertBirthday(input: UpsertBirthdayInput): Promise<BirthdayEntry> {
  await ensureBirthdaySchema();
  const db = await getDatabase();
  const nowIso = new Date().toISOString();
  const id = input.id ?? generateUuid('bday');
  const existing = input.id ? await getBirthdayById(input.id) : null;

  const entry: BirthdayEntry = {
    id,
    name: input.name.trim(),
    relationship: input.relationship ?? 'other',
    birthMonth: Math.max(1, Math.min(12, Math.floor(input.birthMonth))),
    birthDay: Math.max(1, Math.min(31, Math.floor(input.birthDay))),
    birthYear: input.birthYear && input.birthYear >= 1900 ? Math.floor(input.birthYear) : null,
    colorKey: input.colorKey ?? 'primary',
    giftIdea: input.giftIdea?.trim() ?? '',
    wishMessage: input.wishMessage?.trim() ?? '',
    remind7dBefore: input.remind7dBefore ?? false,
    remind1dBefore: input.remind1dBefore ?? true,
    remind1dTime: input.remind1dTime ?? '09:00',
    remindDayOf: input.remindDayOf ?? true,
    remindDayTime: input.remindDayTime ?? '08:00',
    midnightAlarmEnabled: input.midnightAlarmEnabled ?? false,
    lastWishedYear: existing?.lastWishedYear ?? null,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  await db.runAsync(
    `INSERT OR REPLACE INTO birthdays (
      id, name, relationship, birth_month, birth_day, birth_year, color_key,
      gift_idea, wish_message, remind_7d_before, remind_1d_before, remind_1d_time,
      remind_day_of, remind_day_time, midnight_alarm_enabled, last_wished_year,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    entry.id,
    entry.name,
    entry.relationship,
    entry.birthMonth,
    entry.birthDay,
    entry.birthYear,
    entry.colorKey,
    entry.giftIdea,
    entry.wishMessage,
    entry.remind7dBefore ? 1 : 0,
    entry.remind1dBefore ? 1 : 0,
    entry.remind1dTime,
    entry.remindDayOf ? 1 : 0,
    entry.remindDayTime,
    entry.midnightAlarmEnabled ? 1 : 0,
    entry.lastWishedYear,
    entry.createdAt,
    entry.updatedAt
  );

  emitChange();
  return entry;
}

export async function toggleBirthdayMidnightAlarm(
  id: string,
  enabled: boolean
): Promise<BirthdayEntry | null> {
  await ensureBirthdaySchema();
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE birthdays SET midnight_alarm_enabled = ?, updated_at = ? WHERE id = ?',
    enabled ? 1 : 0,
    new Date().toISOString(),
    id
  );
  emitChange();
  return getBirthdayById(id);
}

export async function markBirthdayWished(
  id: string,
  year: number = new Date().getFullYear()
): Promise<BirthdayEntry | null> {
  await ensureBirthdaySchema();
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE birthdays SET last_wished_year = ?, updated_at = ? WHERE id = ?',
    year,
    new Date().toISOString(),
    id
  );
  emitChange();
  return getBirthdayById(id);
}

export async function deleteBirthday(id: string): Promise<void> {
  await ensureBirthdaySchema();
  const db = await getDatabase();
  await db.runAsync('DELETE FROM birthdays WHERE id = ?', id);
  emitChange();
}
