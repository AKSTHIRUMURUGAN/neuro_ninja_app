import { NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { getDatabase, generateUuid } from '../database/database';

export type MissionType =
  | 'math'
  | 'memory'
  | 'typing'
  | 'shake'
  | 'movement'
  | 'qr'
  | 'photo';

export interface AlarmMissionConfig {
  difficulty?: 'easy' | 'medium' | 'hard';
  questionCount?: number;
  memoryLength?: number;
  memoryMode?: 'sequence' | 'numbers';
  typingPhrase?: string;
  targetShakes?: number;
  shakeThreshold?: number;
  shakeSensitivity?: 'low' | 'medium' | 'high';
  targetSteps?: number;
  qrHash?: string;
  qrLabel?: string;
  photoSignature?: string;
  photoLocationLabel?: string;
}

export interface MissionAlarm {
  id: string;
  label: string;
  time: string; // "HH:MM" 24h
  days: number[]; // 0=Sun..6=Sat
  isEnabled: boolean;
  mission: MissionType;
  missionConfig: AlarmMissionConfig;
  difficulty: 'easy' | 'medium' | 'hard';
  soundId: string;
  vibrate: boolean;
  volumePercent?: number; // 10..100, default 90
  gentleWakeSeconds?: number; // 0 | 15 | 30 | 60, default 30
  wallpaperId?: string;
  snoozeLimit: number;
  snoozeIntervalMinutes: number;
  wakeCheckEnabled: boolean;
  wakeCheckDelayMinutes: number;
  linkedRoutineId?: string | null;
  linkedHabitId?: string | null;
}

export type AlarmSoundId =
  | 'zen_bell'
  | 'digital_pulse'
  | 'gentle_rise'
  | 'sensei_call'
  | 'ambient_ocean'
  | 'ambient_rain'
  | 'bamboo_flute'
  | 'morning_birds'
  | 'crystal_chime'
  | 'lo_fi_sunrise'
  | 'taiko_war_drum'
  | 'siren_rush';

export type AlarmSoundCategory = 'Calm & Zen' | 'Nature' | 'Ninja Dojo' | 'Loud & Tactical';
export type AlarmSoundIntensity = 'Gentle' | 'Medium' | 'Loud';

export interface AlarmSoundOption {
  id: AlarmSoundId | string;
  name: string;
  description: string;
  category: AlarmSoundCategory;
  intensity: AlarmSoundIntensity;
  asset: number;
}

export const ALARM_SOUNDS: AlarmSoundOption[] = [
  {
    id: 'zen_bell',
    name: 'Zen Dojo Bell',
    description: 'Resonant 528 Hz temple singing bowl',
    category: 'Calm & Zen',
    intensity: 'Gentle',
    asset: require('../../../assets/sounds/zen_bell.wav'),
  },
  {
    id: 'gentle_rise',
    name: 'Gentle Dawn Rise',
    description: 'Ascending C-major warm chimes',
    category: 'Calm & Zen',
    intensity: 'Gentle',
    asset: require('../../../assets/sounds/gentle_rise.wav'),
  },
  {
    id: 'bamboo_flute',
    name: 'Bamboo Morning Flute',
    description: 'Warm pentatonic shakuhachi melody',
    category: 'Calm & Zen',
    intensity: 'Gentle',
    asset: require('../../../assets/sounds/bamboo_flute.wav'),
  },
  {
    id: 'crystal_chime',
    name: 'Starlight Chimes',
    description: 'Shimmering high-clarity wind chimes',
    category: 'Calm & Zen',
    intensity: 'Gentle',
    asset: require('../../../assets/sounds/crystal_chime.wav'),
  },
  {
    id: 'lo_fi_sunrise',
    name: 'Warm Sunrise Keys',
    description: 'Soft electric-piano chord arpeggio',
    category: 'Calm & Zen',
    intensity: 'Medium',
    asset: require('../../../assets/sounds/lo_fi_sunrise.wav'),
  },
  {
    id: 'morning_birds',
    name: 'Dawn Chorus Birds',
    description: 'Crisp forest bird trills & chirps',
    category: 'Nature',
    intensity: 'Medium',
    asset: require('../../../assets/sounds/morning_birds.wav'),
  },
  {
    id: 'ambient_ocean',
    name: 'Ocean Waves',
    description: 'Rolling coastal surf & tide',
    category: 'Nature',
    intensity: 'Gentle',
    asset: require('../../../assets/sounds/ambient_ocean.wav'),
  },
  {
    id: 'ambient_rain',
    name: 'Soft Dojo Rain',
    description: 'Steady cozy rainfall on cedar eaves',
    category: 'Nature',
    intensity: 'Gentle',
    asset: require('../../../assets/sounds/ambient_rain.wav'),
  },
  {
    id: 'sensei_call',
    name: 'Sensei Gong',
    description: 'Urgent deep harmonic wake strike',
    category: 'Ninja Dojo',
    intensity: 'Loud',
    asset: require('../../../assets/sounds/sensei_call.wav'),
  },
  {
    id: 'taiko_war_drum',
    name: 'Dojo Taiko Cadence',
    description: 'Rhythmic resonant taiko wake drums',
    category: 'Ninja Dojo',
    intensity: 'Loud',
    asset: require('../../../assets/sounds/taiko_war_drum.wav'),
  },
  {
    id: 'digital_pulse',
    name: 'Tactical Pulse',
    description: 'Crisp double-beep digital cadence',
    category: 'Loud & Tactical',
    intensity: 'Loud',
    asset: require('../../../assets/sounds/digital_pulse.wav'),
  },
  {
    id: 'siren_rush',
    name: 'Hyper Wake Pulse',
    description: 'High-clarity dual-tone tactical alert',
    category: 'Loud & Tactical',
    intensity: 'Loud',
    asset: require('../../../assets/sounds/siren_rush.wav'),
  },
];

const NativeAlarm = NativeModules.NinjaAlarmModule as
  | {
      canScheduleExactAlarms(): Promise<boolean>;
      openExactAlarmSettings(): void;
      scheduleNativeAlarm(
        alarmId: string,
        label: string,
        hour: number,
        minute: number,
        daysCsv: string,
        mission: string,
        soundId: string,
        triggerAtMillis: number
      ): Promise<boolean>;
      cancelNativeAlarm(alarmId: string): Promise<boolean>;
      startAlarmSound(soundId: string): void;
      startAlarmSoundWithOptions?: (soundId: string, volumePercent: number, gentleWakeSeconds: number) => void;
      stopAlarmSound(): void;
    }
  | undefined;

const ACTIVE_MISSION_STATE_KEY = '@nn_active_alarm_mission_state_v1';

let previewPlayer: AudioPlayer | null = null;
let previewFadeTimer: ReturnType<typeof setInterval> | null = null;

export function hashMissionCode(rawCode: string): string {
  // Lightweight deterministic salted FNV-1a hex hash so raw QR codes are not stored
  let hash = 2166136261;
  const salted = `neuroninja_qr_salt::${rawCode.trim()}`;
  for (let i = 0; i < salted.length; i++) {
    hash ^= salted.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeNextAlarmDate(hour: number, minute: number, days: number[]): Date {
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  const allowed = new Set(days);

  for (let offset = 0; offset <= 7; offset++) {
    const probe = new Date(base);
    probe.setDate(probe.getDate() + offset);
    if (probe.getTime() <= now.getTime()) continue;
    if (allowed.size === 0 || allowed.has(probe.getDay())) {
      return probe;
    }
  }
  base.setDate(base.getDate() + 1);
  return base;
}

async function ensureSeededAlarms(): Promise<void> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM alarms');
  if ((row?.count ?? 0) > 0) return;

  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT OR IGNORE INTO alarms
       (alarm_id, label, hour, minute, days_json, enabled, sound_id, vibrate, snooze_limit, snooze_interval_minutes, wake_check_enabled, wake_check_delay_minutes, created_at, updated_at)
       VALUES ('alarm_1', 'Ninja Morning Wakeup', 6, 30, '[1,2,3,4,5]', 1, 'zen_bell', 1, 3, 5, 1, 3, ?, ?)`,
      now,
      now
    );
    await db.runAsync(
      `INSERT OR IGNORE INTO alarm_missions (mission_id, alarm_id, mission_type, config_json, fallback_type, enabled)
       VALUES ('mis_alarm_1', 'alarm_1', 'math', '{"difficulty":"medium","questionCount":3}', 'emergency', 1)`
    );
    await db.runAsync(
      `INSERT OR IGNORE INTO alarms
       (alarm_id, label, hour, minute, days_json, enabled, sound_id, vibrate, snooze_limit, snooze_interval_minutes, wake_check_enabled, wake_check_delay_minutes, created_at, updated_at)
       VALUES ('alarm_2', 'Evening Study Kickoff', 19, 30, '[1,2,3,4,5]', 0, 'gentle_rise', 1, 2, 5, 0, 3, ?, ?)`,
      now,
      now
    );
    await db.runAsync(
      `INSERT OR IGNORE INTO alarm_missions (mission_id, alarm_id, mission_type, config_json, fallback_type, enabled)
       VALUES ('mis_alarm_2', 'alarm_2', 'typing', '{"typingPhrase":"Discipline creates freedom"}', 'emergency', 1)`
    );
  });
}

export async function getAlarms(): Promise<MissionAlarm[]> {
  await ensureSeededAlarms();
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    alarm_id: string;
    label: string;
    hour: number;
    minute: number;
    days_json: string;
    enabled: number;
    sound_id: string;
    vibrate: number;
    snooze_limit: number;
    snooze_interval_minutes: number;
    wake_check_enabled: number;
    wake_check_delay_minutes: number;
    linked_routine_id: string | null;
    linked_habit_id: string | null;
  }>('SELECT * FROM alarms ORDER BY hour ASC, minute ASC');

  const missionRows = await db.getAllAsync<{
    alarm_id: string;
    mission_type: string;
    config_json: string;
  }>('SELECT alarm_id, mission_type, config_json FROM alarm_missions WHERE enabled = 1');

  const missionMap = new Map<string, { type: MissionType; config: AlarmMissionConfig }>();
  for (const m of missionRows) {
    let cfg: AlarmMissionConfig = {};
    try {
      cfg = JSON.parse(m.config_json) as AlarmMissionConfig;
    } catch {
      cfg = {};
    }
    missionMap.set(m.alarm_id, { type: m.mission_type as MissionType, config: cfg });
  }

  return rows.map((r) => {
    let days: number[] = [1, 2, 3, 4, 5];
    try {
      days = JSON.parse(r.days_json) as number[];
    } catch {
      days = [1, 2, 3, 4, 5];
    }
    const mis = missionMap.get(r.alarm_id);
    return {
      id: r.alarm_id,
      label: r.label,
      time: `${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`,
      days,
      isEnabled: Boolean(r.enabled),
      mission: mis?.type ?? 'math',
      missionConfig: mis?.config ?? { difficulty: 'medium', questionCount: 3 },
      difficulty: mis?.config.difficulty ?? 'medium',
      soundId: r.sound_id || 'zen_bell',
      vibrate: Boolean(r.vibrate),
      snoozeLimit: r.snooze_limit,
      snoozeIntervalMinutes: r.snooze_interval_minutes,
      wakeCheckEnabled: Boolean(r.wake_check_enabled),
      wakeCheckDelayMinutes: r.wake_check_delay_minutes,
      linkedRoutineId: r.linked_routine_id,
      linkedHabitId: r.linked_habit_id,
    };
  });
}

export async function getAlarmById(id: string): Promise<MissionAlarm | null> {
  const all = await getAlarms();
  return all.find((a) => a.id === id) ?? null;
}

export async function getNextEnabledAlarm(): Promise<{
  alarm: MissionAlarm;
  nextTriggerDate: Date;
} | null> {
  const all = await getAlarms();
  const enabled = all.filter((a) => a.isEnabled);
  if (enabled.length === 0) return null;

  let best: { alarm: MissionAlarm; nextTriggerDate: Date } | null = null;
  for (const alarm of enabled) {
    const [h, m] = alarm.time.split(':').map(Number);
    const nextTriggerDate = computeNextAlarmDate(h, m, alarm.days);
    if (!best || nextTriggerDate.getTime() < best.nextTriggerDate.getTime()) {
      best = { alarm, nextTriggerDate };
    }
  }
  return best;
}

export async function canScheduleExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeAlarm) return true;
  try {
    return await NativeAlarm.canScheduleExactAlarms();
  } catch {
    return false;
  }
}

export function openExactAlarmSettings(): void {
  if (Platform.OS === 'android' && NativeAlarm) {
    NativeAlarm.openExactAlarmSettings();
  }
}

export async function ensureAlarmNotificationPermission(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('neuroninja_alarms', {
        name: 'NeuroNinja Mission Alarms',
        description: 'Urgent wake-up alarms with mission challenges',
        importance: 5, // AndroidImportance.MAX
        vibrationPattern: [0, 350, 200, 350],
        enableVibrate: true,
        lockscreenVisibility: 1, // AndroidNotificationVisibility.PUBLIC
        bypassDnd: true,
        sound: null, // Audio handled by NinjaAlarmAudioService on STREAM_ALARM
      });
    }

    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.status === 'granted') {
      return true;
    }

    const requested = await Notifications.requestPermissionsAsync();
    return Boolean(requested.granted || requested.status === 'granted');
  } catch (e) {
    console.warn('[AlarmEngine] Failed to request notification permission:', e);
    return false;
  }
}

export async function scheduleAlarmNative(alarm: MissionAlarm, explicitTriggerMs?: number): Promise<void> {
  const [hour, minute] = alarm.time.split(':').map(Number);
  const triggerDate = explicitTriggerMs
    ? new Date(explicitTriggerMs)
    : computeNextAlarmDate(hour, minute, alarm.days);

  // Ensure POST_NOTIFICATIONS & the neuroninja_alarms channel are enabled on Android 13+
  // so alarm ring notifications are never silently dropped while audio rings.
  const hasNotifPerm = await ensureAlarmNotificationPermission();
  if (!hasNotifPerm) {
    console.warn('[AlarmEngine] Notification permission denied — alarm audio may ring without a notification.');
  }

  if (Platform.OS === 'android' && NativeAlarm) {
    await NativeAlarm.scheduleNativeAlarm(
      alarm.id,
      alarm.label,
      hour,
      minute,
      alarm.days.join(','),
      alarm.mission,
      alarm.soundId,
      triggerDate.getTime()
    ).catch((e) => console.warn('Native exact alarm scheduling failed:', e));
  } else {
    try {
      if (hasNotifPerm) {
        await Notifications.scheduleNotificationAsync({
          identifier: alarm.id,
          content: {
            title: alarm.label,
            body: `Wake-up mission: ${alarm.mission.toUpperCase()}`,
            data: { alarmId: alarm.id, mission: alarm.mission, type: 'alarm' },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerDate,
          },
        });
      }
    } catch {
      // non-fatal
    }
  }
}

export async function cancelAlarmNative(alarmId: string): Promise<void> {
  if (Platform.OS === 'android' && NativeAlarm) {
    await NativeAlarm.cancelNativeAlarm(alarmId).catch(() => {});
  }
  await Notifications.cancelScheduledNotificationAsync(alarmId).catch(() => {});
}

export class DuplicateAlarmTimeError extends Error {
  constructor(
    public readonly conflictingAlarm: MissionAlarm,
    message?: string
  ) {
    super(
      message ||
        `An alarm ("${conflictingAlarm.label}") is already set for ${conflictingAlarm.time} on overlapping days.`
    );
    this.name = 'DuplicateAlarmTimeError';
  }
}

export async function findConflictingAlarm(
  time: string,
  days: number[],
  excludeAlarmId?: string
): Promise<MissionAlarm | null> {
  const existing = await getAlarms();
  for (const alarm of existing) {
    if (excludeAlarmId && alarm.id === excludeAlarmId) continue;
    if (alarm.time !== time) continue;
    const oneTimeConflict = alarm.days.length === 0 || days.length === 0;
    const dayOverlap = alarm.days.some((d: number) => days.includes(d));
    if (oneTimeConflict || dayOverlap) {
      return alarm;
    }
  }
  return null;
}

export async function addOrUpdateAlarm(
  input: Omit<MissionAlarm, 'id'> & { id?: string }
): Promise<MissionAlarm[]> {
  const conflict = await findConflictingAlarm(input.time, input.days, input.id);
  if (conflict) {
    throw new DuplicateAlarmTimeError(conflict);
  }
  const db = await getDatabase();
  const id = input.id ?? generateUuid('alarm');
  const [hour, minute] = input.time.split(':').map(Number);
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO alarms (
         alarm_id, label, hour, minute, days_json, enabled, sound_id, vibrate,
         snooze_limit, snooze_interval_minutes, wake_check_enabled, wake_check_delay_minutes,
         linked_routine_id, linked_habit_id, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(alarm_id) DO UPDATE SET
         label = excluded.label,
         hour = excluded.hour,
         minute = excluded.minute,
         days_json = excluded.days_json,
         enabled = excluded.enabled,
         sound_id = excluded.sound_id,
         vibrate = excluded.vibrate,
         snooze_limit = excluded.snooze_limit,
         snooze_interval_minutes = excluded.snooze_interval_minutes,
         wake_check_enabled = excluded.wake_check_enabled,
         wake_check_delay_minutes = excluded.wake_check_delay_minutes,
         linked_routine_id = excluded.linked_routine_id,
         linked_habit_id = excluded.linked_habit_id,
         updated_at = excluded.updated_at`,
      id,
      input.label.trim() || 'Ninja Wakeup',
      hour,
      minute,
      JSON.stringify(input.days),
      input.isEnabled ? 1 : 0,
      input.soundId || 'zen_bell',
      input.vibrate ? 1 : 0,
      input.snoozeLimit,
      input.snoozeIntervalMinutes,
      input.wakeCheckEnabled ? 1 : 0,
      input.wakeCheckDelayMinutes,
      input.linkedRoutineId ?? null,
      input.linkedHabitId ?? null,
      now,
      now
    );

    await db.runAsync('DELETE FROM alarm_missions WHERE alarm_id = ?', id);
    await db.runAsync(
      `INSERT INTO alarm_missions (mission_id, alarm_id, mission_type, config_json, fallback_type, enabled)
       VALUES (?, ?, ?, ?, 'emergency', 1)`,
      `mis_${id}`,
      id,
      input.mission,
      JSON.stringify({ ...input.missionConfig, difficulty: input.difficulty })
    );
  });

  const saved = await getAlarmById(id);
  if (saved) {
    if (saved.isEnabled) await scheduleAlarmNative(saved);
    else await cancelAlarmNative(saved.id);
  }

  return getAlarms();
}

export const addAlarm = addOrUpdateAlarm;

export async function toggleAlarm(id: string): Promise<MissionAlarm[]> {
  const db = await getDatabase();
  const current = await getAlarmById(id);
  if (!current) return getAlarms();

  const nextEnabled = !current.isEnabled;
  await db.runAsync(
    'UPDATE alarms SET enabled = ?, updated_at = ? WHERE alarm_id = ?',
    nextEnabled ? 1 : 0,
    new Date().toISOString(),
    id
  );

  const updated = { ...current, isEnabled: nextEnabled };
  if (nextEnabled) await scheduleAlarmNative(updated);
  else await cancelAlarmNative(id);

  return getAlarms();
}

export async function deleteAlarm(id: string): Promise<MissionAlarm[]> {
  const db = await getDatabase();
  await cancelAlarmNative(id);
  await db.runAsync('DELETE FROM alarms WHERE alarm_id = ?', id);
  return getAlarms();
}

export async function snoozeAlarm(alarmId: string): Promise<Date | null> {
  const alarm = await getAlarmById(alarmId);
  stopRingingAlarmAudio();
  if (!alarm) return null;

  const snoozeDate = new Date(Date.now() + Math.max(1, alarm.snoozeIntervalMinutes) * 60_000);
  await scheduleAlarmNative(alarm, snoozeDate.getTime());
  return snoozeDate;
}

export async function recordAlarmOccurrence(input: {
  alarmId: string;
  missionStatus: 'completed' | 'emergency' | 'snoozed';
  fallbackUsed: boolean;
}): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO alarm_occurrences (occurrence_id, alarm_id, scheduled_at, rang_at, dismissed_at, mission_status, fallback_used, delivery_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'delivered')`,
    generateUuid('occ'),
    input.alarmId,
    now,
    now,
    now,
    input.missionStatus,
    input.fallbackUsed ? 1 : 0
  );
}

export async function scheduleWakeUpCheckNotification(
  alarmLabel: string,
  delayMinutes: number
): Promise<void> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Wake-Up Check: ${alarmLabel}`,
        body: 'Still awake and moving? Tap to confirm (no puzzle).',
        data: { type: 'wake_up_check' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(60, delayMinutes * 60),
        repeats: false,
      },
    });
  } catch {
    // non-fatal
  }
}

export function startRingingAlarmAudio(
  soundId: string,
  volumePercent: number = 90,
  gentleWakeSeconds: number = 30
): void {
  if (Platform.OS === 'android' && NativeAlarm) {
    if (typeof NativeAlarm.startAlarmSoundWithOptions === 'function') {
      NativeAlarm.startAlarmSoundWithOptions(soundId, volumePercent, gentleWakeSeconds);
    } else {
      NativeAlarm.startAlarmSound(soundId);
    }
    return;
  }
  void previewSound(soundId, true, volumePercent, gentleWakeSeconds);
}

export function stopRingingAlarmAudio(): void {
  if (Platform.OS === 'android' && NativeAlarm) {
    NativeAlarm.stopAlarmSound();
  }
  stopPreviewSound();
}

export async function previewSound(
  soundId: string,
  loop: boolean = false,
  volumePercent: number = 90,
  gentleWakeSeconds: number = 0
): Promise<void> {
  stopPreviewSound();
  const opt = ALARM_SOUNDS.find((s) => s.id === soundId) ?? ALARM_SOUNDS[0];
  try {
    await setAudioModeAsync({ playsInSilentMode: true });
    const player = createAudioPlayer(opt.asset);
    player.loop = loop;
    const maxGain = Math.max(0.1, Math.min(1, volumePercent / 100));
    if (gentleWakeSeconds > 0) {
      const startGain = Math.min(0.05, maxGain);
      player.volume = startGain;
      player.play();
      const totalSteps = Math.max(1, gentleWakeSeconds * 2);
      let step = 0;
      previewFadeTimer = setInterval(() => {
        step += 1;
        const t = Math.min(1, step / totalSteps);
        const v = Math.min(maxGain, startGain + (maxGain - startGain) * (t * t));
        try {
          player.volume = v;
        } catch {}
        if (step >= totalSteps && previewFadeTimer) {
          clearInterval(previewFadeTimer);
          previewFadeTimer = null;
        }
      }, 500);
    } else {
      player.volume = maxGain;
      player.play();
    }
    previewPlayer = player;
  } catch (e) {
    console.warn('Audio preview error:', e);
  }
}

export function stopPreviewSound(): void {
  if (previewFadeTimer) {
    clearInterval(previewFadeTimer);
    previewFadeTimer = null;
  }
  if (previewPlayer) {
    try {
      previewPlayer.pause();
      previewPlayer.release();
    } catch {
      // ignore
    }
    previewPlayer = null;
  }
}

export async function saveActiveMissionProgress(
  alarmId: string,
  missionType: MissionType,
  stateJson: Record<string, unknown>
): Promise<void> {
  await AsyncStorage.setItem(
    ACTIVE_MISSION_STATE_KEY,
    JSON.stringify({ alarmId, missionType, stateJson, updatedAt: Date.now() })
  ).catch(() => {});
}

export async function loadActiveMissionProgress(
  alarmId: string,
  missionType: MissionType
): Promise<Record<string, unknown> | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_MISSION_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      alarmId: string;
      missionType: MissionType;
      stateJson: Record<string, unknown>;
      updatedAt: number;
    };
    if (
      parsed.alarmId === alarmId &&
      parsed.missionType === missionType &&
      Date.now() - parsed.updatedAt < 30 * 60_000
    ) {
      return parsed.stateJson;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearActiveMissionProgress(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_MISSION_STATE_KEY).catch(() => {});
}

export interface AlarmHistoryStats {
  currentStreak: number;
  bestStreak: number;
  completedCount: number;
  snoozedCount: number;
  emergencyCount: number;
  onTimePct: number;
  monthLabel: string;
  calendarCells: (
    | {
        dateKey: string;
        dayNumber: number;
        status: 'completed' | 'snoozed' | 'none';
      }
    | null
  )[];
}

export async function getAlarmStatsAndCalendar(): Promise<AlarmHistoryStats> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    dismissed_at: string;
    mission_status: string;
  }>('SELECT dismissed_at, mission_status FROM alarm_occurrences ORDER BY dismissed_at DESC LIMIT 400');

  let completedCount = 0;
  let snoozedCount = 0;
  let emergencyCount = 0;
  const dayStatus = new Map<string, 'completed' | 'snoozed'>();

  for (const row of rows) {
    const key = String(row.dismissed_at || '').slice(0, 10);
    if (row.mission_status === 'completed') {
      completedCount++;
      if (key && !dayStatus.has(key)) dayStatus.set(key, 'completed');
    } else if (row.mission_status === 'snoozed') {
      snoozedCount++;
      if (key && !dayStatus.has(key)) dayStatus.set(key, 'snoozed');
    } else if (row.mission_status === 'emergency') {
      emergencyCount++;
      if (key && !dayStatus.has(key)) dayStatus.set(key, 'snoozed');
    }
  }

  let currentStreak = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    if (dayStatus.get(d) === 'completed') {
      currentStreak++;
    } else if (i > 0) {
      break;
    }
  }

  const bestStreak = Math.max(currentStreak, completedCount > 0 ? currentStreak : 0);
  const totalDismissals = completedCount + emergencyCount;
  const onTimePct = totalDismissals > 0 ? Math.round((completedCount / totalDismissals) * 100) : 0;

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = now.toLocaleString('default', { month: 'long', year: 'numeric' });

  const calendarCells: AlarmHistoryStats['calendarCells'] = [];
  for (let i = 0; i < firstDay; i++) calendarCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    calendarCells.push({
      dateKey,
      dayNumber: d,
      status: dayStatus.get(dateKey) || 'none',
    });
  }

  return {
    currentStreak,
    bestStreak,
    completedCount,
    snoozedCount,
    emergencyCount,
    onTimePct,
    monthLabel,
    calendarCells,
  };
}

export async function skipAlarmOnce(alarmId: string): Promise<Date | null> {
  const alarm = await getAlarmById(alarmId);
  if (!alarm || !alarm.isEnabled) return null;
  const [h, m] = alarm.time.split(':').map(Number);
  const nextRing = computeNextAlarmDate(h || 0, m || 0, alarm.days);
  // Find the occurrence strictly after nextRing
  const afterNext = new Date(nextRing.getTime() + 86400_000);
  const allowed = new Set(alarm.days);
  let target = afterNext;
  for (let offset = 0; offset <= 7; offset++) {
    const cand = new Date(afterNext.getTime() + offset * 86400_000);
    if (allowed.size === 0 || allowed.has(cand.getDay())) {
      target = cand;
      break;
    }
  }
  await scheduleAlarmNative(alarm, target.getTime());
  return target;
}

export async function duplicateAlarm(alarmId: string): Promise<MissionAlarm[]> {
  const alarm = await getAlarmById(alarmId);
  if (!alarm) return getAlarms();
  await addOrUpdateAlarm({
    label: `${alarm.label} (Copy)`,
    time: alarm.time,
    days: alarm.days,
    isEnabled: false,
    mission: alarm.mission,
    missionConfig: alarm.missionConfig,
    difficulty: alarm.difficulty,
    soundId: alarm.soundId,
    vibrate: alarm.vibrate,
    snoozeLimit: alarm.snoozeLimit,
    snoozeIntervalMinutes: alarm.snoozeIntervalMinutes,
    wakeCheckEnabled: alarm.wakeCheckEnabled,
    wakeCheckDelayMinutes: alarm.wakeCheckDelayMinutes,
    linkedRoutineId: alarm.linkedRoutineId,
    linkedHabitId: alarm.linkedHabitId,
  });
  return getAlarms();
}
