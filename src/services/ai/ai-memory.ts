import AsyncStorage from '@react-native-async-storage/async-storage';

export type CharacterMode =
  | 'friendly_companion'
  | 'sensei_mode'
  | 'focus_guardian'
  | 'finance_buddy'
  | 'health_companion'
  | 'celebrator';

export type CommunicationStyle =
  | 'friendly'
  | 'minimal'
  | 'motivational'
  | 'professional'
  | 'tamil_bilingual'
  | 'voice_first';

export interface ScopedPreferenceMemory {
  wakeTime: string;
  sleepTime: string;
  focusHours: string;
  preferredCharacterMode: CharacterMode;
  communicationStyle: CommunicationStyle;
  reminderStyle: 'gentle' | 'firm' | 'short';
  proactiveSuggestionsEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  customPreferences: string[];
}

const MEMORY_STORAGE_KEY = 'neuroninja_ai_scoped_memory_v1';

export const DEFAULT_SCOPED_MEMORY: ScopedPreferenceMemory = {
  wakeTime: '06:30',
  sleepTime: '23:00',
  focusHours: '09:00 - 12:30',
  preferredCharacterMode: 'friendly_companion',
  communicationStyle: 'friendly',
  reminderStyle: 'gentle',
  proactiveSuggestionsEnabled: true,
  quietHoursStart: '22:30',
  quietHoursEnd: '06:30',
  customPreferences: [],
};

export async function getScopedPreferenceMemory(): Promise<ScopedPreferenceMemory> {
  try {
    const raw = await AsyncStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return DEFAULT_SCOPED_MEMORY;
    return { ...DEFAULT_SCOPED_MEMORY, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SCOPED_MEMORY;
  }
}

export async function saveScopedPreferenceMemory(
  patch: Partial<ScopedPreferenceMemory>
): Promise<ScopedPreferenceMemory> {
  const current = await getScopedPreferenceMemory();
  const next = { ...current, ...patch };
  await AsyncStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export async function addCustomPreferenceRule(rule: string): Promise<ScopedPreferenceMemory> {
  const cleaned = rule.trim();
  if (!cleaned) return getScopedPreferenceMemory();
  // Scoped memory guard: do not persist raw financial numbers, passwords, or medical records
  const sensitivePattern = /\b(pin|password|otp|cvv|account\s*no|balance\s*is|diagnosis)\b/i;
  if (sensitivePattern.test(cleaned)) {
    return getScopedPreferenceMemory();
  }
  const current = await getScopedPreferenceMemory();
  const nextRules = Array.from(new Set([cleaned, ...current.customPreferences])).slice(0, 12);
  return saveScopedPreferenceMemory({ customPreferences: nextRules });
}

export async function removeCustomPreferenceRule(index: number): Promise<ScopedPreferenceMemory> {
  const current = await getScopedPreferenceMemory();
  const nextRules = current.customPreferences.filter((_, idx) => idx !== index);
  return saveScopedPreferenceMemory({ customPreferences: nextRules });
}

export async function clearScopedPreferenceMemory(): Promise<ScopedPreferenceMemory> {
  await AsyncStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(DEFAULT_SCOPED_MEMORY)).catch(() => {});
  return DEFAULT_SCOPED_MEMORY;
}

export function formatMemoryForPrompt(memory: ScopedPreferenceMemory): string {
  const rules = memory.customPreferences.length > 0 ? memory.customPreferences.join('; ') : 'None';
  return [
    `Wake=${memory.wakeTime}, Sleep=${memory.sleepTime}, FocusHours=${memory.focusHours}`,
    `CharacterMode=${memory.preferredCharacterMode}, Style=${memory.communicationStyle}, Reminder=${memory.reminderStyle}`,
    `QuietHours=${memory.quietHoursStart}-${memory.quietHoursEnd}`,
    `UserPreferences=${rules}`,
  ].join(' | ');
}
