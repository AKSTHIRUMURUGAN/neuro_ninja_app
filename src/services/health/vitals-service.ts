import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Pedometer } from 'expo-sensors';
import { generateUuid, getDatabase } from '../database/database';
import { neuroBodyEngine } from '../body/neurobody-engine';
import { neuroHealthEngine } from './neurohealth-engine';
import { getSleepDiaryEntries } from '../sleep/sleep-engine';
import type {
  DailyStepsRecord,
  HealthQuestStatus,
  HealthRecordKind,
  HealthRecordVaultItem,
  HealthWorkout,
  MedicationItem,
  PreventiveReminder,
  VitalReading,
  VitalReadingKind,
  WorkoutType,
} from './vitals-types';

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// 1. Steps & Activity
// ---------------------------------------------------------------------------

export async function getDailySteps(date = todayKey()): Promise<DailyStepsRecord> {
  const db = await getDatabase();
  try {
    const row = await db.getFirstAsync<any>('SELECT * FROM health_steps_daily WHERE date = ?', date);
    if (!row) {
      return {
        date,
        steps: 0,
        goalSteps: 8000,
        activeMinutes: 0,
        distanceKm: 0,
        source: 'manual',
        updatedAt: new Date().toISOString(),
      };
    }
    return {
      date: row.date,
      steps: Number(row.steps || 0),
      goalSteps: Number(row.goal_steps || 8000),
      activeMinutes: Number(row.active_minutes || 0),
      distanceKm: Number(row.distance_km || 0),
      source: row.source || 'manual',
      updatedAt: row.updated_at,
    };
  } catch {
    return {
      date,
      steps: 0,
      goalSteps: 8000,
      activeMinutes: 0,
      distanceKm: 0,
      source: 'manual',
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function saveDailySteps(
  steps: number,
  goalSteps?: number,
  activeMinutes?: number,
  date = todayKey(),
  source: 'pedometer' | 'accelerometer' | 'health_connect' | 'manual' = 'manual'
): Promise<DailyStepsRecord> {
  const db = await getDatabase();
  const prev = await getDailySteps(date);
  const nextSteps = Math.max(0, Math.round(steps));
  const nextGoal = goalSteps && goalSteps > 0 ? Math.round(goalSteps) : prev.goalSteps;
  const nextActive = activeMinutes !== undefined ? Math.max(0, Math.round(activeMinutes)) : Math.round(nextSteps / 100);
  const distanceKm = Math.round(nextSteps * 0.00076 * 100) / 100;
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO health_steps_daily (date, steps, goal_steps, active_minutes, distance_km, source, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       steps = excluded.steps,
       goal_steps = excluded.goal_steps,
       active_minutes = excluded.active_minutes,
       distance_km = excluded.distance_km,
       source = excluded.source,
       updated_at = excluded.updated_at`,
    date,
    nextSteps,
    nextGoal,
    nextActive,
    distanceKm,
    source,
    now
  );

  return {
    date,
    steps: nextSteps,
    goalSteps: nextGoal,
    activeMinutes: nextActive,
    distanceKm,
    source,
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// 2. Workouts & Personal Records
// ---------------------------------------------------------------------------

export async function getWorkouts(limit = 30): Promise<HealthWorkout[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      `SELECT * FROM health_workouts ORDER BY date DESC, created_at DESC LIMIT ${limit}`
    );
    return rows.map((r) => ({
      id: r.id,
      type: (r.type as WorkoutType) || 'custom',
      title: r.title,
      durationMin: Number(r.duration_min || 0),
      distanceKm: r.distance_km !== null && r.distance_km !== undefined ? Number(r.distance_km) : undefined,
      sets: r.sets_json ? JSON.parse(r.sets_json) : undefined,
      caloriesEst: r.calories_est !== null && r.calories_est !== undefined ? Number(r.calories_est) : undefined,
      rpeFatigue: r.rpe_fatigue !== null && r.rpe_fatigue !== undefined ? Number(r.rpe_fatigue) : undefined,
      isPr: r.is_pr === 1,
      date: r.date,
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function saveWorkout(w: Partial<HealthWorkout>): Promise<HealthWorkout> {
  const db = await getDatabase();
  const id = w.id || generateUuid('wk');
  const now = new Date().toISOString();
  const date = w.date || todayKey();
  const durationMin = Math.max(1, Math.round(w.durationMin || 30));
  const type = w.type || 'walking';
  const title = (w.title || `${type.toUpperCase()} Session`).trim();

  // Check if longest duration for this workout type (PR)
  const prevBest = await db.getFirstAsync<{ max_dur: number }>(
    'SELECT MAX(duration_min) as max_dur FROM health_workouts WHERE type = ?',
    type
  );
  const isPr = durationMin > Number(prevBest?.max_dur || 0);

  await db.runAsync(
    `INSERT INTO health_workouts (
       id, type, title, duration_min, distance_km, sets_json, calories_est, rpe_fatigue, is_pr, date, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       type = excluded.type,
       title = excluded.title,
       duration_min = excluded.duration_min,
       distance_km = excluded.distance_km,
       sets_json = excluded.sets_json,
       rpe_fatigue = excluded.rpe_fatigue`,
    id,
    type,
    title,
    durationMin,
    w.distanceKm ?? null,
    w.sets ? JSON.stringify(w.sets) : null,
    w.caloriesEst ?? Math.round(durationMin * 5.5),
    w.rpeFatigue ?? 5,
    isPr ? 1 : 0,
    date,
    now
  );

  return {
    id,
    type,
    title,
    durationMin,
    distanceKm: w.distanceKm,
    sets: w.sets,
    caloriesEst: w.caloriesEst ?? Math.round(durationMin * 5.5),
    rpeFatigue: w.rpeFatigue ?? 5,
    isPr,
    date,
    createdAt: now,
  };
}

export async function deleteWorkout(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM health_workouts WHERE id = ?', id);
}

// ---------------------------------------------------------------------------
// 3. Vitals & Extra Body Measurements (HR, BP, SpO2, Waist/Hip/BodyFat)
// ---------------------------------------------------------------------------

export async function getVitalReadings(kind?: VitalReadingKind): Promise<VitalReading[]> {
  const db = await getDatabase();
  try {
    const rows = kind
      ? await db.getAllAsync<any>('SELECT * FROM health_vitals_readings WHERE kind = ? ORDER BY recorded_at DESC LIMIT 30', kind)
      : await db.getAllAsync<any>('SELECT * FROM health_vitals_readings ORDER BY recorded_at DESC LIMIT 30');
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind as VitalReadingKind,
      valuePrimary: Number(r.value_primary),
      valueSecondary: r.value_secondary !== null && r.value_secondary !== undefined ? Number(r.value_secondary) : undefined,
      unit: r.unit,
      waistCm: r.waist_cm !== null && r.waist_cm !== undefined ? Number(r.waist_cm) : undefined,
      hipCm: r.hip_cm !== null && r.hip_cm !== undefined ? Number(r.hip_cm) : undefined,
      bodyFatPct: r.body_fat_pct !== null && r.body_fat_pct !== undefined ? Number(r.body_fat_pct) : undefined,
      muscleMassKg: r.muscle_mass_kg !== null && r.muscle_mass_kg !== undefined ? Number(r.muscle_mass_kg) : undefined,
      source: r.source || 'manual',
      recordedAt: r.recorded_at,
    }));
  } catch {
    return [];
  }
}

export async function saveVitalReading(v: Partial<VitalReading>): Promise<void> {
  const db = await getDatabase();
  const id = v.id || generateUuid('vit');
  await db.runAsync(
    `INSERT INTO health_vitals_readings (
       id, kind, value_primary, value_secondary, unit, waist_cm, hip_cm, body_fat_pct, muscle_mass_kg, source, recorded_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    v.kind || 'hr',
    Number(v.valuePrimary || 0),
    v.valueSecondary ?? null,
    v.unit || 'bpm',
    v.waistCm ?? null,
    v.hipCm ?? null,
    v.bodyFatPct ?? null,
    v.muscleMassKg ?? null,
    v.source || 'manual',
    v.recordedAt || new Date().toISOString()
  );
}

export async function deleteVitalReading(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM health_vitals_readings WHERE id = ?', id);
}

// ---------------------------------------------------------------------------
// 4. Medications & Supplements
// ---------------------------------------------------------------------------

export async function getMedications(date = todayKey()): Promise<MedicationItem[]> {
  const db = await getDatabase();
  try {
    const [meds, logs] = await Promise.all([
      db.getAllAsync<any>('SELECT * FROM health_medications ORDER BY schedule_time ASC'),
      db.getAllAsync<any>('SELECT * FROM health_med_logs WHERE date = ?', date),
    ]);
    const statusMap = new Map<string, 'taken' | 'skipped' | 'snoozed'>();
    logs.forEach((l) => statusMap.set(l.med_id, l.status));
    return meds.map((m) => ({
      id: m.id,
      name: m.name,
      dosage: m.dosage,
      scheduleTime: m.schedule_time,
      kind: (m.kind as 'medicine' | 'supplement') || 'medicine',
      refillDate: m.refill_date || undefined,
      expiryDate: m.expiry_date || undefined,
      enabled: m.enabled === 1,
      notes: m.notes || undefined,
      todayStatus: statusMap.get(m.id) || 'pending',
      updatedAt: m.updated_at,
    }));
  } catch {
    return [];
  }
}

export async function saveMedication(m: Partial<MedicationItem>): Promise<void> {
  const db = await getDatabase();
  const id = m.id || generateUuid('med');
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO health_medications (id, name, dosage, schedule_time, kind, refill_date, expiry_date, enabled, notes, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       dosage = excluded.dosage,
       schedule_time = excluded.schedule_time,
       kind = excluded.kind,
       refill_date = excluded.refill_date,
       expiry_date = excluded.expiry_date,
       enabled = excluded.enabled,
       notes = excluded.notes,
       updated_at = excluded.updated_at`,
    id,
    (m.name || 'Medication').trim(),
    (m.dosage || '1 tablet').trim(),
    m.scheduleTime || '08:00',
    m.kind || 'medicine',
    m.refillDate || null,
    m.expiryDate || null,
    m.enabled === false ? 0 : 1,
    m.notes || null,
    now
  );
}

export async function logMedicationStatus(
  medId: string,
  status: 'taken' | 'skipped' | 'snoozed',
  date = todayKey()
): Promise<void> {
  const db = await getDatabase();
  const id = `medlog_${medId}_${date}`;
  await db.runAsync(
    `INSERT INTO health_med_logs (id, med_id, date, status, logged_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET status = excluded.status, logged_at = excluded.logged_at`,
    id,
    medId,
    date,
    status,
    new Date().toISOString()
  );
}

export async function deleteMedication(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM health_medications WHERE id = ?', id);
}

// ---------------------------------------------------------------------------
// 5. Private Health Records Vault & Preventive Care
// ---------------------------------------------------------------------------

export async function getHealthVaultItems(kind?: HealthRecordKind): Promise<HealthRecordVaultItem[]> {
  const db = await getDatabase();
  try {
    const rows = kind
      ? await db.getAllAsync<any>('SELECT * FROM health_records_vault WHERE kind = ? ORDER BY updated_at DESC', kind)
      : await db.getAllAsync<any>('SELECT * FROM health_records_vault ORDER BY updated_at DESC');
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind as HealthRecordKind,
      title: r.title,
      subtitle: r.subtitle || undefined,
      date: r.date || undefined,
      attachmentUri: r.attachment_uri || undefined,
      notes: r.notes || undefined,
      updatedAt: r.updated_at,
    }));
  } catch {
    return [];
  }
}

export async function saveHealthVaultItem(item: Partial<HealthRecordVaultItem>): Promise<void> {
  const db = await getDatabase();
  const id = item.id || generateUuid('hrv');
  await db.runAsync(
    `INSERT INTO health_records_vault (id, kind, title, subtitle, date, attachment_uri, notes, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       kind = excluded.kind,
       title = excluded.title,
       subtitle = excluded.subtitle,
       date = excluded.date,
       attachment_uri = excluded.attachment_uri,
       notes = excluded.notes,
       updated_at = excluded.updated_at`,
    id,
    item.kind || 'lab_report',
    (item.title || 'Health Record').trim(),
    item.subtitle || null,
    item.date || todayKey(),
    item.attachmentUri || null,
    item.notes || null,
    new Date().toISOString()
  );
}

export async function deleteHealthVaultItem(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM health_records_vault WHERE id = ?', id);
}

export async function getPreventiveReminders(): Promise<PreventiveReminder[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>('SELECT * FROM health_preventive_reminders ORDER BY next_due_date ASC');
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      cadenceDays: Number(r.cadence_days || 180),
      nextDueDate: r.next_due_date,
      enabled: r.enabled === 1,
    }));
  } catch {
    return [];
  }
}

export async function savePreventiveReminder(rem: Partial<PreventiveReminder>): Promise<void> {
  const db = await getDatabase();
  const id = rem.id || generateUuid('prev');
  await db.runAsync(
    `INSERT INTO health_preventive_reminders (id, kind, title, cadence_days, next_due_date, enabled)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       kind = excluded.kind,
       title = excluded.title,
       cadence_days = excluded.cadence_days,
       next_due_date = excluded.next_due_date,
       enabled = excluded.enabled`,
    id,
    rem.kind || 'checkup',
    (rem.title || 'Annual Health Checkup').trim(),
    rem.cadenceDays || 180,
    rem.nextDueDate || todayKey(),
    rem.enabled === false ? 0 : 1
  );
}

// ---------------------------------------------------------------------------
// 6. Health Quests (Safe, Non-Punitive RPG Integration)
// ---------------------------------------------------------------------------

export async function getHealthQuestsStatus(): Promise<HealthQuestStatus[]> {
  const db = await getDatabase();
  const today = todayKey();
  const [steps, workouts, body, mental, sleepEntries, claims] = await Promise.all([
    getDailySteps(today),
    getWorkouts(15),
    neuroBodyEngine.getDaySummary(today),
    neuroHealthEngine.getTodayLog(today),
    getSleepDiaryEntries().catch(() => []),
    db.getAllAsync<{ claim_key: string }>('SELECT claim_key FROM health_quest_claims WHERE period_key = ?', today).catch(() => []),
  ]);

  const claimedSet = new Set(claims.map((c) => c.claim_key));
  const todayWorkouts = workouts.filter((w) => w.date === today);
  const todaySleep = sleepEntries.some((s) => s.wakeTime.startsWith(today));

  const defs = [
    {
      id: 'hydration_hero',
      title: 'Hydration Hero',
      description: 'Reach 2,000 ml water today',
      xpReward: 40,
      completed: (body?.waterTotalMl || 0) >= 2000,
    },
    {
      id: 'walking_warrior',
      title: 'Walking Warrior',
      description: 'Log your daily step goal',
      xpReward: 50,
      completed: steps.steps >= steps.goalSteps,
    },
    {
      id: 'sleep_guardian',
      title: 'Sleep Guardian',
      description: 'Log last night sleep diary',
      xpReward: 40,
      completed: todaySleep,
    },
    {
      id: 'protein_ninja',
      title: 'Protein Ninja',
      description: 'Log meals with nutrition today',
      xpReward: 45,
      completed: (body?.meals?.length || 0) >= 1 && (body?.totalProtein || 0) >= 30,
    },
    {
      id: 'mindful_master',
      title: 'Mindful Master',
      description: 'Complete today mental check-in',
      xpReward: 40,
      completed: Boolean(mental),
    },
    {
      id: 'fitness_forge',
      title: 'Fitness Forge',
      description: 'Complete 1 planned workout',
      xpReward: 60,
      completed: todayWorkouts.length >= 1,
    },
    {
      id: 'recovery_guardian',
      title: 'Recovery Guardian',
      description: 'Log rest, mobility, or yoga safely',
      xpReward: 35,
      completed: todayWorkouts.some((w) => w.type === 'yoga' || (w.rpeFatigue || 5) <= 4) || todaySleep,
    },
    {
      id: 'consistency_champion',
      title: 'Consistency Champion',
      description: 'Complete 3+ wellness pillars today',
      xpReward: 75,
      completed:
        [(body?.waterTotalMl || 0) > 0, steps.steps > 0, todaySleep, Boolean(mental), todayWorkouts.length > 0].filter(Boolean)
          .length >= 3,
    },
  ];

  return defs.map((d) => ({
    ...d,
    claimed: claimedSet.has(`${d.id}_${today}`),
  }));
}

export async function claimHealthQuest(questId: string, xpReward: number): Promise<boolean> {
  const db = await getDatabase();
  const today = todayKey();
  const claimKey = `${questId}_${today}`;
  const existing = await db.getFirstAsync('SELECT claim_key FROM health_quest_claims WHERE claim_key = ?', claimKey);
  if (existing) return false;

  await db.runAsync(
    'INSERT INTO health_quest_claims (claim_key, quest_id, period_key, xp_awarded, claimed_at) VALUES (?, ?, ?, ?, ?)',
    claimKey,
    questId,
    today,
    xpReward,
    new Date().toISOString()
  );
  try {
    const { realmEventEngine } = await import('../shinobi-realm/realm-event-engine');
    await realmEventEngine.emitAction({
      dedupeKey: `health_quest:${claimKey}`,
      source: 'vitality_log',
      actionKey: questId,
      actionLabel: `Health Quest: ${questId}`,
      baseAmount: xpReward,
      domain: 'health',
      verification: 'self',
    });
  } catch {
    // ignore if realm unavailable
  }
  return true;
}

// ---------------------------------------------------------------------------
// 7. Hardware Pedometer, Weekly Trends, Pattern Discovery & Privacy Controls
// ---------------------------------------------------------------------------

export async function syncHardwarePedometerSteps(): Promise<{
  available: boolean;
  permissionGranted: boolean;
  steps: number;
  mode: 'pedometer' | 'accelerometer' | 'denied' | 'unavailable';
}> {
  if (Platform.OS === 'web') {
    return { available: false, permissionGranted: false, steps: 0, mode: 'unavailable' };
  }

  const current = await getDailySteps();
  let avail = false;
  try {
    avail = await Pedometer.isAvailableAsync();
  } catch {
    avail = false;
  }

  if (!avail) {
    // Hardware step counter missing — callers can fall back to Accelerometer
    return {
      available: false,
      permissionGranted: true,
      steps: current.steps,
      mode: 'accelerometer',
    };
  }

  let granted = false;
  try {
    const perm = await Pedometer.requestPermissionsAsync();
    granted = Boolean(perm?.granted);
  } catch {
    granted = false;
  }

  if (!granted) {
    return {
      available: true,
      permissionGranted: false,
      steps: current.steps,
      mode: 'denied',
    };
  }

  // IMPORTANT: Pedometer.getStepCountAsync(start, end) is iOS-only (CoreMotion).
  // Calling it on Android always throws an unsupported exception!
  if (Platform.OS === 'ios') {
    try {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date();
      const res = await Pedometer.getStepCountAsync(start, end);
      const hwSteps = Math.max(0, Math.round(res?.steps || 0));
      const merged = Math.max(current.steps, hwSteps);
      if (merged > current.steps) {
        await saveDailySteps(merged, current.goalSteps, undefined, todayKey(), 'pedometer');
      }
      return { available: true, permissionGranted: true, steps: merged, mode: 'pedometer' };
    } catch {
      // fall through to persisted steps without falsely reporting no sensor
    }
  }

  return {
    available: true,
    permissionGranted: true,
    steps: current.steps,
    mode: 'pedometer',
  };
}

export async function subscribeLivePedometer(
  onStepIncrement: (deltaSteps: number) => void
): Promise<{ stop: () => void; granted: boolean }> {
  if (Platform.OS === 'web') return { stop: () => {}, granted: false };
  try {
    const avail = await Pedometer.isAvailableAsync();
    if (!avail) return { stop: () => {}, granted: false };
    const perm = await Pedometer.requestPermissionsAsync();
    if (!perm.granted) return { stop: () => {}, granted: false };
    let lastCount = 0;
    const sub = Pedometer.watchStepCount((result) => {
      const next = Math.max(0, Math.round(result?.steps || 0));
      const delta = Math.max(0, next - lastCount);
      lastCount = next;
      if (delta > 0) onStepIncrement(delta);
    });
    return {
      granted: true,
      stop: () => {
        try {
          sub.remove();
        } catch {}
      },
    };
  } catch {
    return { stop: () => {}, granted: false };
  }
}

export async function getWeeklyHealthTrends(days = 7): Promise<
  { date: string; label: string; steps: number; workoutMin: number; sleepHrs: number; waterMl: number }[]
> {
  const db = await getDatabase();
  const sleepEntries = await getSleepDiaryEntries().catch(() => []);
  const out: { date: string; label: string; steps: number; workoutMin: number; sleepHrs: number; waterMl: number }[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
    const [st, wks, water] = await Promise.all([
      getDailySteps(key),
      db.getAllAsync<{ duration_min: number }>('SELECT duration_min FROM health_workouts WHERE date = ?', key).catch(() => []),
      neuroBodyEngine.getWaterLog(key).catch(() => ({ totalMl: 0 })),
    ]);
    const sl = sleepEntries.filter((s) => s.wakeTime.startsWith(key));
    const sleepHrs = sl.length > 0 ? Math.round((sl.reduce((s, e) => s + e.durationMinutes, 0) / 60) * 10) / 10 : 0;
    out.push({
      date: key,
      label,
      steps: st.steps,
      workoutMin: wks.reduce((s, w) => s + Number(w.duration_min || 0), 0),
      sleepHrs,
      waterMl: water.totalMl || 0,
    });
  }
  return out;
}

export async function getSleepConsistencyAndHydrationStreak(): Promise<{
  sleepConsistencyPct: number;
  hydrationStreakDays: number;
}> {
  const sleepEntries = await getSleepDiaryEntries().catch(() => []);
  let sleepConsistencyPct = 0;
  if (sleepEntries.length >= 2) {
    const recent = sleepEntries.slice(0, 7);
    const avg = recent.reduce((s, e) => s + e.durationMinutes, 0) / recent.length;
    const avgDev = recent.reduce((s, e) => s + Math.abs(e.durationMinutes - avg), 0) / recent.length;
    sleepConsistencyPct = Math.max(0, Math.min(100, Math.round(100 - (avgDev / 120) * 100)));
  }

  let hydrationStreakDays = 0;
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const w = await neuroBodyEngine.getWaterLog(key).catch(() => ({ totalMl: 0, targetMl: 2500 }));
    if (w.totalMl >= Math.min(1500, w.targetMl * 0.6)) hydrationStreakDays += 1;
    else if (i > 0) break;
  }

  return { sleepConsistencyPct, hydrationStreakDays };
}

export async function getHealthPatternInsights(): Promise<string[]> {
  const trends = await getWeeklyHealthTrends(7);
  const insights: string[] = [];
  const activeDays = trends.filter((t) => t.steps >= 5000 || t.workoutMin >= 20).length;
  const goodSleepDays = trends.filter((t) => t.sleepHrs >= 7).length;
  const hydratedDays = trends.filter((t) => t.waterMl >= 1500).length;

  insights.push(`Active on ${activeDays}/7 days this week (5,000+ steps or 20m+ workout).`);
  if (goodSleepDays > 0) {
    insights.push(`Logged 7h+ sleep on ${goodSleepDays}/7 nights — steady sleep supports daily energy.`);
  } else {
    insights.push('Log your sleep duration for 3+ nights to unlock sleep-vs-activity patterns.');
  }
  insights.push(`Reached baseline hydration (1.5L+) on ${hydratedDays}/7 days.`);
  return insights;
}

export async function getBodyMonthlyComparison(): Promise<{
  currentAvgWaist?: number;
  prevAvgWaist?: number;
  currentAvgBf?: number;
}> {
  const readings = await getVitalReadings('weight_extra');
  const nowMonth = todayKey().substring(0, 7);
  const prevD = new Date();
  prevD.setMonth(prevD.getMonth() - 1);
  const prevMonth = `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, '0')}`;

  const cur = readings.filter((r) => r.recordedAt.startsWith(nowMonth));
  const prev = readings.filter((r) => r.recordedAt.startsWith(prevMonth));
  const avg = (arr: number[]) => (arr.length > 0 ? Math.round((arr.reduce((s, n) => s + n, 0) / arr.length) * 10) / 10 : undefined);

  return {
    currentAvgWaist: avg(cur.map((c) => c.waistCm || 0).filter((n) => n > 0)),
    prevAvgWaist: avg(prev.map((c) => c.waistCm || 0).filter((n) => n > 0)),
    currentAvgBf: avg(cur.map((c) => c.bodyFatPct || 0).filter((n) => n > 0)),
  };
}

export async function getPersonalHealthTimeline(): Promise<
  { id: string; date: string; kind: string; title: string; detail: string }[]
> {
  const [workouts, vitals, records, meds] = await Promise.all([
    getWorkouts(10),
    getVitalReadings(),
    getHealthVaultItems(),
    getMedications(),
  ]);
  const events: { id: string; date: string; kind: string; title: string; detail: string }[] = [
    ...workouts.map((w) => ({
      id: `tl_w_${w.id}`,
      date: w.date,
      kind: 'WORKOUT',
      title: w.title,
      detail: `${w.durationMin}m${w.isPr ? ' • Personal Record' : ''}`,
    })),
    ...vitals.slice(0, 8).map((v) => ({
      id: `tl_v_${v.id}`,
      date: v.recordedAt.substring(0, 10),
      kind: 'VITAL',
      title: v.kind.replace('_', ' ').toUpperCase(),
      detail: `${v.valuePrimary}${v.valueSecondary ? `/${v.valueSecondary}` : ''} ${v.unit}`,
    })),
    ...records.map((r) => ({
      id: `tl_r_${r.id}`,
      date: r.date || r.updatedAt.substring(0, 10),
      kind: r.kind.replace('_', ' ').toUpperCase(),
      title: r.title,
      detail: r.subtitle || 'Saved in Health Vault',
    })),
    ...meds.map((m) => ({
      id: `tl_m_${m.id}`,
      date: m.updatedAt.substring(0, 10),
      kind: 'MEDICATION',
      title: `${m.name} (${m.dosage})`,
      detail: `Scheduled ${m.scheduleTime}`,
    })),
  ];
  return events.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 25);
}

export async function scheduleMedicationNotification(name: string, dosage: string, scheduleTime: string): Promise<void> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted') return;
    const [hh, mm] = scheduleTime.split(':').map((x) => Number(x) || 0);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Medication Reminder: ${name}`,
        body: `Scheduled dose: ${dosage}`,
        data: { route: '/lifeos/vitals' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: Math.min(23, Math.max(0, hh)),
        minute: Math.min(59, Math.max(0, mm)),
      },
    });
  } catch {
    // ignore
  }
}

export async function scheduleHydrationIntervalReminders(enabled: boolean): Promise<void> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted' || !enabled) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Hydration Check-In',
        body: 'Take a few sips of water to stay on track with your daily hydration goal.',
        data: { route: '/lifeos/vitals' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 7200,
        repeats: true,
      },
    });
  } catch {
    // ignore
  }
}

export async function exportHealthSummaryText(): Promise<string> {
  const [steps, workouts, meds, records, insights] = await Promise.all([
    getDailySteps(),
    getWorkouts(10),
    getMedications(),
    getHealthVaultItems(),
    getHealthPatternInsights(),
  ]);
  return [
    `NEURONINJA HEALTH SUMMARY (${todayKey()})`,
    `=======================================`,
    `Today Steps: ${steps.steps.toLocaleString()} / ${steps.goalSteps.toLocaleString()} (${steps.distanceKm} km)`,
    `Recent Workouts: ${workouts.length} logged`,
    `Medications/Supplements: ${meds.length} active`,
    `Health Vault Records: ${records.length} items`,
    `Weekly Insights:`,
    ...insights.map((i) => `- ${i}`),
  ].join('\n');
}

export async function deleteAllVitalsData(): Promise<void> {
  const db = await getDatabase();
  for (const tbl of [
    'health_workouts',
    'health_steps_daily',
    'health_vitals_readings',
    'health_medications',
    'health_med_logs',
    'health_records_vault',
    'health_preventive_reminders',
    'health_quest_claims',
  ]) {
    await db.runAsync(`DELETE FROM ${tbl}`).catch(() => {});
  }
}
