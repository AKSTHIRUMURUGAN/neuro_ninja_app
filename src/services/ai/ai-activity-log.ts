import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AiModuleKey, PermissionCategory } from './ai-permissions';
import type { NinjaVoiceIntent } from './voice-agent-tools';

export interface AiActivityEntry {
  id: string;
  timestamp: string;
  module: AiModuleKey;
  category: PermissionCategory;
  actionLabel: string;
  summary: string;
  intent: NinjaVoiceIntent;
  createdItemId?: string;
  undone: boolean;
}

const ACTIVITY_LOG_KEY = 'neuroninja_ai_activity_log_v1';
const MAX_ACTIVITY_ENTRIES = 60;

export async function getAiActivityLog(): Promise<AiActivityEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVITY_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function recordAiActivity(
  entry: Omit<AiActivityEntry, 'id' | 'timestamp' | 'undone'>
): Promise<AiActivityEntry> {
  const existing = await getAiActivityLog();
  const nextItem: AiActivityEntry = {
    ...entry,
    id: `ai_act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    undone: false,
  };
  const updated = [nextItem, ...existing].slice(0, MAX_ACTIVITY_ENTRIES);
  await AsyncStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify(updated)).catch(() => {});
  return nextItem;
}

export async function markAiActivityUndone(id: string): Promise<void> {
  const existing = await getAiActivityLog();
  const updated = existing.map((item) => (item.id === id ? { ...item, undone: true } : item));
  await AsyncStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify(updated)).catch(() => {});
}

export async function clearAiActivityLog(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVITY_LOG_KEY).catch(() => {});
}
