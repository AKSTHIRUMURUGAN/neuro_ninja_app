import { getDatabase, generateUuid } from '../database/database';
import {
  FOOD_TIMING_LABELS,
  MEDICATION_FORM_META,
  type CreateMedicationInput,
  type DoseStatus,
  type FoodTiming,
  type Medication,
  type MedicationColorKey,
  type MedicationForm,
  type MedicationLog,
  type MedicationUnit,
  type MedicineAdherenceDay,
  type MedicineAdherenceStats,
  type ScheduledDoseSlot,
  type ScheduleType,
  type TimeBucket,
} from './medicine-types';

let schemaReady = false;

type MedicineListener = () => void;
const listeners = new Set<MedicineListener>();

export function subscribeMedicineChanges(listener: MedicineListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitMedicineChange(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Isolate listener errors
    }
  }
}

export function getDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTime12h(hhmm: string): string {
  const [rawH, rawM] = hhmm.split(':').map((n) => parseInt(n, 10));
  const h = Number.isFinite(rawH) ? rawH : 8;
  const m = Number.isFinite(rawM) ? rawM : 0;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getTimeBucket(hhmm: string | null): TimeBucket {
  if (!hhmm) return 'as_needed';
  const hour = parseInt(hhmm.split(':')[0] ?? '8', 10);
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function formatDosage(med: Pick<Medication, 'dosageAmount' | 'dosageUnit'>): string {
  const amt = Number.isInteger(med.dosageAmount)
    ? String(med.dosageAmount)
    : med.dosageAmount.toFixed(1).replace(/\.0$/, '');
  return `${amt} ${med.dosageUnit}`;
}

export function isMedicationLowStock(med: Medication): boolean {
  if (!med.isActive) return false;
  if (med.inventoryCount == null || med.refillAlertAt == null) return false;
  return med.inventoryCount <= med.refillAlertAt;
}

export function getDaysSupplyRemaining(med: Medication): number | null {
  if (!med.isActive || med.inventoryCount == null || med.scheduleType === 'as_needed') return null;
  const dailySlots = getScheduledTimesForDate(med, new Date()).length;
  const perDay = dailySlots * Math.max(0.25, med.dosageAmount || 1);
  if (perDay <= 0) return null;
  return Math.max(0, Math.floor(med.inventoryCount / perDay));
}

export function isDoseSlotOverdue(slot: ScheduledDoseSlot, graceMinutes = 120): boolean {
  if (slot.status !== 'pending' && slot.status !== 'snoozed') return false;
  if (!slot.scheduledTime) return false;
  if (slot.dateKey !== getDateKey()) return slot.dateKey < getDateKey();
  const [h, m] = slot.scheduledTime.split(':').map((n) => parseInt(n, 10) || 0);
  const now = new Date();
  const scheduled = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  return now.getTime() - scheduled.getTime() > graceMinutes * 60 * 1000;
}

export function getScheduledTimesForDate(med: Medication, date: Date): string[] {
  if (!med.isActive || med.scheduleType === 'as_needed') return [];

  const dateKey = getDateKey(date);
  if (med.startDate && dateKey < med.startDate) return [];
  if (med.endDate && dateKey > med.endDate) return [];

  if (med.scheduleType === 'specific_days') {
    const weekday = date.getDay();
    if (med.days && med.days.length > 0 && !med.days.includes(weekday)) {
      return [];
    }
    return [...med.times].sort();
  }

  if (med.scheduleType === 'interval_hours') {
    const step = Math.max(1, Math.min(24, med.intervalHours ?? 8));
    const anchor = med.times[0] ?? '08:00';
    const [startH, startM] = anchor.split(':').map((n) => parseInt(n, 10) || 0);
    const out: string[] = [];
    for (let h = startH; h < 24; h += step) {
      out.push(`${String(h).padStart(2, '0')}:${String(startM).padStart(2, '0')}`);
    }
    return out;
  }

  return [...med.times].sort();
}

export function findDuplicateIngredients(
  candidateName: string,
  candidateIngredient: string | null | undefined,
  existing: Medication[],
  excludeId?: string
): Medication[] {
  const normName = candidateName.trim().toLowerCase();
  const normIng = (candidateIngredient ?? '').trim().toLowerCase();
  if (!normName && !normIng) return [];

  return existing.filter((m) => {
    if (!m.isActive) return false;
    if (excludeId && m.id === excludeId) return false;
    const otherName = m.name.trim().toLowerCase();
    const otherIng = (m.activeIngredient ?? '').trim().toLowerCase();
    if (normIng && otherIng && normIng === otherIng) return true;
    if (normIng && otherName === normIng) return true;
    if (normName && otherIng && otherIng === normName) return true;
    if (normName && normName === otherName) return true;
    return false;
  });
}

async function ensureMedicineSchema(): Promise<void> {
  if (schemaReady) return;
  const db = await getDatabase();
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS medications (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      active_ingredient TEXT,
      form TEXT NOT NULL,
      color_key TEXT NOT NULL DEFAULT 'primary',
      dosage_amount REAL NOT NULL DEFAULT 1,
      dosage_unit TEXT NOT NULL DEFAULT 'tab',
      food_timing TEXT NOT NULL DEFAULT 'after_food',
      schedule_type TEXT NOT NULL DEFAULT 'daily_times',
      times_json TEXT NOT NULL DEFAULT '["08:00"]',
      days_json TEXT,
      interval_hours INTEGER,
      inventory_count REAL,
      refill_alert_at REAL,
      notes TEXT NOT NULL DEFAULT '',
      follow_up_nudge INTEGER NOT NULL DEFAULT 1,
      caregiver_alert_minutes INTEGER,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medication_logs (
      id TEXT PRIMARY KEY,
      medication_id TEXT NOT NULL,
      scheduled_time TEXT,
      date_key TEXT NOT NULL,
      status TEXT NOT NULL,
      taken_at_iso TEXT,
      snooze_until_iso TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_med_logs_date
      ON medication_logs(date_key, medication_id);
  `);

  // Safe backward-compatible column migration for course start/end dates
  try {
    await db.execAsync('ALTER TABLE medications ADD COLUMN start_date TEXT;');
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync('ALTER TABLE medications ADD COLUMN end_date TEXT;');
  } catch {
    // Column already exists
  }

  schemaReady = true;
}

interface RawMedicationRow {
  id: string;
  name: string;
  active_ingredient: string | null;
  form: string;
  color_key: string;
  dosage_amount: number;
  dosage_unit: string;
  food_timing: string;
  schedule_type: string;
  times_json: string;
  days_json: string | null;
  interval_hours: number | null;
  inventory_count: number | null;
  refill_alert_at: number | null;
  notes: string;
  follow_up_nudge: number;
  caregiver_alert_minutes: number | null;
  start_date?: string | null;
  end_date?: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface RawLogRow {
  id: string;
  medication_id: string;
  scheduled_time: string | null;
  date_key: string;
  status: string;
  taken_at_iso: string | null;
  snooze_until_iso: string | null;
  note: string;
  created_at: string;
}

function mapMedication(row: RawMedicationRow): Medication {
  let times: string[] = ['08:00'];
  try {
    const parsed = JSON.parse(row.times_json);
    if (Array.isArray(parsed)) times = parsed.map((t) => String(t));
  } catch {
    times = ['08:00'];
  }

  let days: number[] | null = null;
  if (row.days_json) {
    try {
      const parsed = JSON.parse(row.days_json);
      if (Array.isArray(parsed)) days = parsed.map((d) => Number(d));
    } catch {
      days = null;
    }
  }

  return {
    id: row.id,
    name: row.name,
    activeIngredient: row.active_ingredient,
    form: row.form as MedicationForm,
    colorKey: (row.color_key || 'primary') as MedicationColorKey,
    dosageAmount: row.dosage_amount,
    dosageUnit: row.dosage_unit as MedicationUnit,
    foodTiming: row.food_timing as FoodTiming,
    scheduleType: row.schedule_type as ScheduleType,
    times,
    days,
    intervalHours: row.interval_hours,
    inventoryCount: row.inventory_count,
    refillAlertAt: row.refill_alert_at,
    notes: row.notes ?? '',
    followUpNudge: row.follow_up_nudge === 1,
    caregiverAlertMinutes: row.caregiver_alert_minutes,
    startDate: row.start_date ?? null,
    endDate: row.end_date ?? null,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapLog(row: RawLogRow): MedicationLog {
  return {
    id: row.id,
    medicationId: row.medication_id,
    scheduledTime: row.scheduled_time,
    dateKey: row.date_key,
    status: row.status as MedicationLog['status'],
    takenAtIso: row.taken_at_iso,
    snoozeUntilIso: row.snooze_until_iso,
    note: row.note ?? '',
    createdAt: row.created_at,
  };
}

export async function getMedications(includeArchived = false): Promise<Medication[]> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  const query = includeArchived
    ? 'SELECT * FROM medications ORDER BY is_active DESC, name ASC'
    : 'SELECT * FROM medications WHERE is_active = 1 ORDER BY name ASC';
  const rows = await db.getAllAsync<RawMedicationRow>(query);
  return rows.map(mapMedication);
}

export async function getMedicationById(id: string): Promise<Medication | null> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  const row = await db.getFirstAsync<RawMedicationRow>(
    'SELECT * FROM medications WHERE id = ?',
    id
  );
  return row ? mapMedication(row) : null;
}

export async function upsertMedication(input: CreateMedicationInput): Promise<Medication> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  const now = new Date().toISOString();
  const id = input.id ?? generateUuid('med');
  const existing = input.id ? await getMedicationById(input.id) : null;
  const times =
    input.scheduleType === 'as_needed'
      ? []
      : input.times.length > 0
        ? Array.from(new Set(input.times)).sort()
        : ['08:00'];

  const record: Medication = {
    id,
    name: input.name.trim(),
    activeIngredient: input.activeIngredient?.trim() || null,
    form: input.form,
    colorKey: input.colorKey,
    dosageAmount: Math.max(0.25, Number(input.dosageAmount) || 1),
    dosageUnit: input.dosageUnit,
    foodTiming: input.foodTiming,
    scheduleType: input.scheduleType,
    times,
    days: input.days ?? null,
    intervalHours: input.scheduleType === 'interval_hours' ? input.intervalHours ?? 8 : null,
    inventoryCount:
      input.inventoryCount === undefined || input.inventoryCount === null
        ? null
        : Math.max(0, Number(input.inventoryCount)),
    refillAlertAt:
      input.refillAlertAt === undefined || input.refillAlertAt === null
        ? null
        : Math.max(0, Number(input.refillAlertAt)),
    notes: input.notes?.trim() ?? '',
    followUpNudge: input.followUpNudge ?? true,
    caregiverAlertMinutes: input.caregiverAlertMinutes ?? null,
    startDate: input.startDate ?? null,
    endDate: input.endDate ?? null,
    isActive: input.isActive ?? true,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await db.runAsync(
    `INSERT OR REPLACE INTO medications (
      id, name, active_ingredient, form, color_key, dosage_amount, dosage_unit,
      food_timing, schedule_type, times_json, days_json, interval_hours,
      inventory_count, refill_alert_at, notes, follow_up_nudge,
      caregiver_alert_minutes, start_date, end_date, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    record.id,
    record.name,
    record.activeIngredient ?? null,
    record.form,
    record.colorKey,
    record.dosageAmount,
    record.dosageUnit,
    record.foodTiming,
    record.scheduleType,
    JSON.stringify(record.times),
    record.days ? JSON.stringify(record.days) : null,
    record.intervalHours,
    record.inventoryCount,
    record.refillAlertAt,
    record.notes,
    record.followUpNudge ? 1 : 0,
    record.caregiverAlertMinutes,
    record.startDate ?? null,
    record.endDate ?? null,
    record.isActive ? 1 : 0,
    record.createdAt,
    record.updatedAt
  );

  emitMedicineChange();
  return record;
}

export async function archiveMedication(id: string, archived = true): Promise<void> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE medications SET is_active = ?, updated_at = ? WHERE id = ?',
    archived ? 0 : 1,
    new Date().toISOString(),
    id
  );
  emitMedicineChange();
}

export async function deleteMedication(id: string): Promise<void> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM medication_logs WHERE medication_id = ?', id);
    await db.runAsync('DELETE FROM medications WHERE id = ?', id);
  });
  emitMedicineChange();
}

export async function refillMedication(id: string, addCount: number): Promise<Medication | null> {
  const med = await getMedicationById(id);
  if (!med) return null;
  const nextCount = Math.max(0, (med.inventoryCount ?? 0) + Math.max(0, addCount));
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE medications SET inventory_count = ?, updated_at = ? WHERE id = ?',
    nextCount,
    new Date().toISOString(),
    id
  );
  emitMedicineChange();
  return { ...med, inventoryCount: nextCount };
}

export async function getLogsForDate(dateKey: string): Promise<MedicationLog[]> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  const rows = await db.getAllAsync<RawLogRow>(
    'SELECT * FROM medication_logs WHERE date_key = ? ORDER BY created_at DESC',
    dateKey
  );
  return rows.map(mapLog);
}

export async function getTodaySchedule(targetDate: Date = new Date()): Promise<{
  dateKey: string;
  slots: ScheduledDoseSlot[];
  prnMeds: { medication: Medication; lastLog: MedicationLog | null; todayCount: number }[];
  takenCount: number;
  totalCount: number;
  lowStockMeds: Medication[];
}> {
  const dateKey = getDateKey(targetDate);
  const [meds, logs] = await Promise.all([getMedications(false), getLogsForDate(dateKey)]);

  const logBySlot = new Map<string, MedicationLog>();
  const prnLogsByMed = new Map<string, MedicationLog[]>();
  for (const log of logs) {
    if (log.scheduledTime) {
      const k = `${log.medicationId}_${dateKey}_${log.scheduledTime}`;
      if (!logBySlot.has(k)) logBySlot.set(k, log);
    } else {
      const arr = prnLogsByMed.get(log.medicationId) ?? [];
      arr.push(log);
      prnLogsByMed.set(log.medicationId, arr);
    }
  }

  const slots: ScheduledDoseSlot[] = [];
  const prnMeds: { medication: Medication; lastLog: MedicationLog | null; todayCount: number }[] = [];

  for (const med of meds) {
    if (med.scheduleType === 'as_needed') {
      const mLogs = prnLogsByMed.get(med.id) ?? [];
      prnMeds.push({
        medication: med,
        lastLog: mLogs[0] ?? null,
        todayCount: mLogs.filter((l) => l.status === 'taken').length,
      });
      continue;
    }

    const times = getScheduledTimesForDate(med, targetDate);
    for (const time of times) {
      const slotKey = `${med.id}_${dateKey}_${time}`;
      const log = logBySlot.get(slotKey) ?? null;
      const status: DoseStatus = log ? log.status : 'pending';
      slots.push({
        slotKey,
        medication: med,
        dateKey,
        scheduledTime: time,
        bucket: getTimeBucket(time),
        status,
        log,
        isLowStock: isMedicationLowStock(med),
      });
    }
  }

  slots.sort((a, b) => (a.scheduledTime ?? '').localeCompare(b.scheduledTime ?? ''));

  const takenCount = slots.filter((s) => s.status === 'taken').length;
  const lowStockMeds = meds.filter(isMedicationLowStock);

  return {
    dateKey,
    slots,
    prnMeds,
    takenCount,
    totalCount: slots.length,
    lowStockMeds,
  };
}

export async function logDose(params: {
  medicationId: string;
  scheduledTime: string | null;
  status: Exclude<DoseStatus, 'pending'>;
  dateKey?: string;
  snoozeUntilIso?: string | null;
  note?: string;
}): Promise<{ log: MedicationLog; triggeredLowStock: boolean; medication: Medication | null }> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  const dateKey = params.dateKey ?? getDateKey();
  const nowIso = new Date().toISOString();

  const med = await getMedicationById(params.medicationId);
  if (!med) {
    throw new Error('Medication not found');
  }

  let existing: RawLogRow | null = null;
  if (params.scheduledTime) {
    existing = await db.getFirstAsync<RawLogRow>(
      'SELECT * FROM medication_logs WHERE medication_id = ? AND date_key = ? AND scheduled_time = ?',
      params.medicationId,
      dateKey,
      params.scheduledTime
    );
  }

  const prevStatus = existing?.status as MedicationLog['status'] | undefined;
  const id = existing?.id ?? generateUuid('medlog');
  const takenAtIso = params.status === 'taken' ? nowIso : null;

  let triggeredLowStock = false;
  let updatedInventory = med.inventoryCount;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT OR REPLACE INTO medication_logs (
        id, medication_id, scheduled_time, date_key, status, taken_at_iso, snooze_until_iso, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      params.medicationId,
      params.scheduledTime,
      dateKey,
      params.status,
      takenAtIso,
      params.snoozeUntilIso ?? null,
      params.note ?? '',
      existing?.created_at ?? nowIso
    );

    if (med.inventoryCount != null) {
      let delta = 0;
      if (prevStatus !== 'taken' && params.status === 'taken') delta = -1;
      if (prevStatus === 'taken' && params.status !== 'taken') delta = 1;
      if (delta !== 0) {
        updatedInventory = Math.max(0, med.inventoryCount + delta);
        await db.runAsync(
          'UPDATE medications SET inventory_count = ?, updated_at = ? WHERE id = ?',
          updatedInventory,
          nowIso,
          med.id
        );
        if (
          delta < 0 &&
          med.refillAlertAt != null &&
          updatedInventory <= med.refillAlertAt &&
          med.inventoryCount > med.refillAlertAt
        ) {
          triggeredLowStock = true;
        }
      }
    }
  });

  emitMedicineChange();
  return {
    log: {
      id,
      medicationId: params.medicationId,
      scheduledTime: params.scheduledTime,
      dateKey,
      status: params.status,
      takenAtIso,
      snoozeUntilIso: params.snoozeUntilIso ?? null,
      note: params.note ?? '',
      createdAt: existing?.created_at ?? nowIso,
    },
    triggeredLowStock,
    medication: { ...med, inventoryCount: updatedInventory },
  };
}

export async function undoDoseLog(logId: string): Promise<void> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  const existing = await db.getFirstAsync<RawLogRow>(
    'SELECT * FROM medication_logs WHERE id = ?',
    logId
  );
  if (!existing) return;

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM medication_logs WHERE id = ?', logId);
    if (existing.status === 'taken') {
      await db.runAsync(
        'UPDATE medications SET inventory_count = inventory_count + 1, updated_at = ? WHERE id = ? AND inventory_count IS NOT NULL',
        new Date().toISOString(),
        existing.medication_id
      );
    }
  });
  emitMedicineChange();
}

export async function getMedicineQuickSummary(): Promise<{
  taken: number;
  total: number;
  lowStockCount: number;
  subtitle: string;
  hasPending: boolean;
}> {
  const data = await getTodaySchedule();
  if (data.totalCount === 0 && data.prnMeds.length === 0) {
    return {
      taken: 0,
      total: 0,
      lowStockCount: 0,
      subtitle: 'Add meds',
      hasPending: false,
    };
  }
  if (data.lowStockMeds.length > 0 && data.takenCount >= data.totalCount) {
    return {
      taken: data.takenCount,
      total: data.totalCount,
      lowStockCount: data.lowStockMeds.length,
      subtitle: 'Refill soon',
      hasPending: true,
    };
  }
  if (data.totalCount === 0) {
    return {
      taken: 0,
      total: 0,
      lowStockCount: data.lowStockMeds.length,
      subtitle: `${data.prnMeds.length} PRN ready`,
      hasPending: false,
    };
  }
  const done = data.takenCount >= data.totalCount;
  return {
    taken: data.takenCount,
    total: data.totalCount,
    lowStockCount: data.lowStockMeds.length,
    subtitle: done ? 'All done ✓' : `${data.takenCount}/${data.totalCount} taken`,
    hasPending: !done || data.lowStockMeds.length > 0,
  };
}

export async function getAdherenceStats(days = 30): Promise<MedicineAdherenceStats> {
  await ensureMedicineSchema();
  const db = await getDatabase();
  const meds = await getMedications(false);
  const scheduledMeds = meds.filter((m) => m.scheduleType !== 'as_needed');

  const today = new Date();
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - (days - 1));
  const startKey = getDateKey(startDate);

  const logs = await db.getAllAsync<RawLogRow>(
    'SELECT * FROM medication_logs WHERE date_key >= ?',
    startKey
  );

  const logIndex = new Map<string, MedicationLog>();
  for (const raw of logs) {
    const mapped = mapLog(raw);
    if (mapped.scheduledTime) {
      logIndex.set(`${mapped.medicationId}_${mapped.dateKey}_${mapped.scheduledTime}`, mapped);
    }
  }

  let totalScheduled = 0;
  let totalTaken = 0;
  let totalSkipped = 0;
  const dailyHistory: MedicineAdherenceDay[] = [];
  const perMedMap = new Map<string, { scheduled: number; taken: number }>();

  for (const m of scheduledMeds) {
    perMedMap.set(m.id, { scheduled: 0, taken: 0 });
  }

  for (let i = 0; i < days; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const key = getDateKey(d);
    let dayScheduled = 0;
    let dayTaken = 0;
    let daySkipped = 0;

    for (const m of scheduledMeds) {
      const times = getScheduledTimesForDate(m, d);
      const entry = perMedMap.get(m.id)!;
      for (const t of times) {
        dayScheduled++;
        entry.scheduled++;
        const log = logIndex.get(`${m.id}_${key}_${t}`);
        if (log?.status === 'taken') {
          dayTaken++;
          entry.taken++;
        } else if (log?.status === 'skipped') {
          daySkipped++;
        }
      }
    }

    totalScheduled += dayScheduled;
    totalTaken += dayTaken;
    totalSkipped += daySkipped;
    dailyHistory.push({
      dateKey: key,
      scheduled: dayScheduled,
      taken: dayTaken,
      skipped: daySkipped,
      rate: dayScheduled > 0 ? Math.round((dayTaken / dayScheduled) * 100) : -1,
    });
  }

  let currentStreak = 0;
  for (let i = dailyHistory.length - 1; i >= 0; i--) {
    const day = dailyHistory[i];
    if (day.scheduled === 0) continue;
    if (day.taken >= day.scheduled) {
      currentStreak++;
    } else if (i === dailyHistory.length - 1 && day.taken < day.scheduled) {
      // Allow today to still be in progress without breaking yesterday's streak
      continue;
    } else {
      break;
    }
  }

  return {
    days,
    totalScheduled,
    totalTaken,
    totalSkipped,
    adherenceRate: totalScheduled > 0 ? Math.round((totalTaken / totalScheduled) * 100) : 0,
    currentStreak,
    dailyHistory,
    perMedication: scheduledMeds.map((m) => {
      const entry = perMedMap.get(m.id) ?? { scheduled: 0, taken: 0 };
      return {
        medicationId: m.id,
        name: m.name,
        form: m.form,
        scheduled: entry.scheduled,
        taken: entry.taken,
        rate: entry.scheduled > 0 ? Math.round((entry.taken / entry.scheduled) * 100) : 0,
      };
    }),
  };
}

export async function buildDoctorReportText(days = 30): Promise<string> {
  const [meds, stats] = await Promise.all([getMedications(false), getAdherenceStats(days)]);
  const lines: string[] = [
    `NeuroNinja Medicine Summary (Last ${days} days)`,
    `Generated: ${new Date().toLocaleDateString()}`,
    `Overall Adherence: ${stats.adherenceRate}% (${stats.totalTaken}/${stats.totalScheduled} doses taken)`,
    `Gentle Streak: ${stats.currentStreak} day(s)`,
    '',
    'Active Medications:',
  ];

  if (meds.length === 0) {
    lines.push('  (None recorded)');
  } else {
    for (const m of meds) {
      const formLabel = MEDICATION_FORM_META[m.form]?.label ?? m.form;
      const food = FOOD_TIMING_LABELS[m.foodTiming];
      const schedule =
        m.scheduleType === 'as_needed'
          ? 'As needed (PRN)'
          : m.times.map(formatTime12h).join(', ');
      const stock = m.inventoryCount != null ? ` | Stock: ${m.inventoryCount}` : '';
      lines.push(`  • ${m.name} (${formLabel}, ${formatDosage(m)}) — ${food} | ${schedule}${stock}`);
      if (m.notes) lines.push(`    Note: ${m.notes}`);
    }
  }

  if (stats.perMedication.length > 0) {
    lines.push('', 'Per-Medication Adherence:');
    for (const p of stats.perMedication) {
      lines.push(`  • ${p.name}: ${p.rate}% (${p.taken}/${p.scheduled})`);
    }
  }

  lines.push('', 'Note: Self-tracked reminder log only. Always follow your doctor’s advice.');
  return lines.join('\n');
}
