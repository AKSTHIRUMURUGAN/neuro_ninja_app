import AsyncStorage from '@react-native-async-storage/async-storage';

export type KagePersonalityMode = 'soft' | 'roast' | 'savage';

const KEY_MODE = '@nn_kage_personality_mode_v1';
const KEY_SOFT_OVERRIDE_UNTIL = '@nn_kage_soft_override_until_v1';
const KEY_SAVAGE_BANNER_SEEN = '@nn_kage_savage_banner_seen_v1';
const KEY_INSTALL_DATE = '@nn_kage_install_date_v1';
const KEY_LAST_ROAST_MS = '@nn_roast_last_at_ms_v1';
const KEY_DAILY_ROAST = '@nn_roast_daily_count_v1';
const KEY_REVISION_HISTORY = '@nn_revision_history_v1';

const DEESCALATION_PATTERNS = [
  /\bstop\b/i,
  /\bhurt\s+aachu\b/i,
  /\bsoft\s+aagu\b/i,
  /\bstop\s+roast(ing)?\b/i,
  /\bbe\s+nice\b/i,
  /\btoo\s+harsh\b/i,
  /\bfeels?\s+bad\b/i,
];

function getTodayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function ensureInstallDateRecorded(): Promise<string> {
  try {
    const existing = await AsyncStorage.getItem(KEY_INSTALL_DATE);
    if (existing) return existing;
    const today = getTodayDateStr();
    await AsyncStorage.setItem(KEY_INSTALL_DATE, today);
    return today;
  } catch {
    return getTodayDateStr();
  }
}

export async function getConfiguredPersonalityMode(): Promise<KagePersonalityMode> {
  try {
    const raw = await AsyncStorage.getItem(KEY_MODE);
    if (raw === 'soft' || raw === 'roast' || raw === 'savage') return raw;
  } catch {}
  return 'soft';
}

export async function setPersonalityMode(mode: KagePersonalityMode): Promise<void> {
  await AsyncStorage.setItem(KEY_MODE, mode).catch(() => {});
  if (mode !== 'soft') {
    await AsyncStorage.removeItem(KEY_SOFT_OVERRIDE_UNTIL).catch(() => {});
  }
}

export async function getSoftOverrideRemainingMs(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(KEY_SOFT_OVERRIDE_UNTIL);
    if (!raw) return 0;
    const until = parseInt(raw, 10) || 0;
    return Math.max(0, until - Date.now());
  } catch {
    return 0;
  }
}

export async function getEffectivePersonalityMode(): Promise<KagePersonalityMode> {
  const overrideLeft = await getSoftOverrideRemainingMs();
  if (overrideLeft > 0) return 'soft';
  return getConfiguredPersonalityMode();
}

export async function hasSeenSavageBanner(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY_SAVAGE_BANNER_SEEN)) === '1';
  } catch {
    return false;
  }
}

export async function markSavageBannerSeen(): Promise<void> {
  await AsyncStorage.setItem(KEY_SAVAGE_BANNER_SEEN, '1').catch(() => {});
}

export function detectDeescalationPhrase(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  return DEESCALATION_PATTERNS.some((rx) => rx.test(clean));
}

export async function trigger24hSoftOverride(): Promise<void> {
  const until = Date.now() + 24 * 3600_000;
  await AsyncStorage.setItem(KEY_SOFT_OVERRIDE_UNTIL, String(until)).catch(() => {});
}

export async function clearSoftOverride(): Promise<void> {
  await AsyncStorage.removeItem(KEY_SOFT_OVERRIDE_UNTIL).catch(() => {});
}

export async function reportRoastTooHarsh(): Promise<KagePersonalityMode> {
  const current = await getConfiguredPersonalityMode();
  const next: KagePersonalityMode =
    current === 'savage' ? 'roast' : current === 'roast' ? 'soft' : 'soft';
  await setPersonalityMode(next);
  return next;
}

export async function canFireRoastNow(): Promise<boolean> {
  const mode = await getEffectivePersonalityMode();
  if (mode === 'soft') return false;

  const now = new Date();
  const hour = now.getHours();
  // Quiet window: no roasts after 10 PM or before 5 AM
  if (hour >= 22 || hour < 5) return false;

  // No roast on first day of install
  const installDate = await ensureInstallDateRecorded();
  const today = getTodayDateStr();
  if (installDate === today) return false;

  // Max 1 roast per 30 minutes
  const lastMsRaw = await AsyncStorage.getItem(KEY_LAST_ROAST_MS);
  const lastMs = lastMsRaw ? parseInt(lastMsRaw, 10) || 0 : 0;
  if (Date.now() - lastMs < 30 * 60_000) return false;

  // Max 3 roasts per day
  const dailyRaw = await AsyncStorage.getItem(KEY_DAILY_ROAST);
  if (dailyRaw) {
    try {
      const parsed = JSON.parse(dailyRaw) as { date: string; count: number };
      if (parsed.date === today && parsed.count >= 3) return false;
    } catch {}
  }

  return true;
}

export async function recordRoastFired(): Promise<void> {
  const today = getTodayDateStr();
  await AsyncStorage.setItem(KEY_LAST_ROAST_MS, String(Date.now())).catch(() => {});
  let count = 0;
  try {
    const raw = await AsyncStorage.getItem(KEY_DAILY_ROAST);
    if (raw) {
      const parsed = JSON.parse(raw) as { date: string; count: number };
      if (parsed.date === today) count = parsed.count;
    }
  } catch {}
  await AsyncStorage.setItem(KEY_DAILY_ROAST, JSON.stringify({ date: today, count: count + 1 })).catch(() => {});
}

export function getRoastVoiceRate(mode: KagePersonalityMode): number {
  if (mode === 'savage') return 1.12;
  if (mode === 'roast') return 1.08;
  return 1.0;
}

export function buildRoastSystemPromptBlock(mode: KagePersonalityMode): string {
  if (mode === 'soft') {
    return 'PERSONALITY MODE: SOFT. Be warm, calm, encouraging, and never tease or roast.';
  }
  const intensity =
    mode === 'savage'
      ? 'stronger playful punchline, still caring underneath'
      : 'light teasing, direct, friendly brotherly tone';
  return [
    `PERSONALITY MODE: ${mode.toUpperCase()} (${intensity}).`,
    'STRICT BEHAVIOR-ONLY RULE: Only tease app behavior (missed tasks, snooze count, screen time, late starts, excuse repetition, dare fail).',
    'FORBIDDEN: Never roast mental health, body, family, money status, education, gender, caste, or religion.',
    'Keep replies short (<= 2 lines), Tanglish-friendly if user uses Tanglish, max 1 emphasized word, never shout in ALL CAPS.',
    'Always include 1 concrete helpful next step.',
  ].join(' ');
}

export interface RevisionRecord {
  key: string;
  label: string;
  count: number;
  lastChangedAtMs: number;
}

export async function recordAndCheckRevision(
  key: string,
  label: string
): Promise<{ record: RevisionRecord; shouldPromptOttoCard: boolean }> {
  let map: Record<string, RevisionRecord> = {};
  try {
    const raw = await AsyncStorage.getItem(KEY_REVISION_HISTORY);
    if (raw) map = JSON.parse(raw) as Record<string, RevisionRecord>;
  } catch {}

  const prev = map[key];
  const next: RevisionRecord = {
    key,
    label,
    count: (prev?.count ?? 0) + 1,
    lastChangedAtMs: prev?.lastChangedAtMs ?? Date.now(),
  };
  map[key] = next;
  await AsyncStorage.setItem(KEY_REVISION_HISTORY, JSON.stringify(map)).catch(() => {});

  return {
    record: next,
    shouldPromptOttoCard: next.count >= 2,
  };
}

export async function commitRevisionTimestamp(key: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY_REVISION_HISTORY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, RevisionRecord>;
    if (map[key]) {
      map[key].lastChangedAtMs = Date.now();
      await AsyncStorage.setItem(KEY_REVISION_HISTORY, JSON.stringify(map));
    }
  } catch {}
}
