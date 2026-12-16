import AsyncStorage from '@react-native-async-storage/async-storage';

const KNOWLEDGE_KEY = 'neuroninja_ai_knowledge_base_v1';
const USER_CALL_PREF_KEY = 'neuroninja_ai_user_call_pref_v1';

export type KnowledgeCategory = 'identity' | 'routine' | 'goal' | 'preference' | 'fact';

export interface KnowledgeEntry {
  id: string;
  category: KnowledgeCategory;
  title: string;
  content: string;
  updatedAt: string;
}

export interface UserCallingPreference {
  preferredUserName: string; // How the AI should address the user, e.g. "Boss", "Alex"
  responseStyle: 'concise' | 'detailed' | 'coaching';
}

const DEFAULT_CALLING_PREF: UserCallingPreference = {
  preferredUserName: '',
  responseStyle: 'concise',
};

export async function getUserCallingPreference(): Promise<UserCallingPreference> {
  try {
    const raw = await AsyncStorage.getItem(USER_CALL_PREF_KEY);
    if (!raw) return DEFAULT_CALLING_PREF;
    return { ...DEFAULT_CALLING_PREF, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CALLING_PREF;
  }
}

export async function saveUserCallingPreference(
  patch: Partial<UserCallingPreference>
): Promise<UserCallingPreference> {
  const cur = await getUserCallingPreference();
  const next = { ...cur, ...patch };
  await AsyncStorage.setItem(USER_CALL_PREF_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export async function listKnowledgeEntries(): Promise<KnowledgeEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(KNOWLEDGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function addKnowledgeEntry(input: {
  category: KnowledgeCategory;
  title: string;
  content: string;
}): Promise<KnowledgeEntry[]> {
  const now = new Date().toISOString();
  const entry: KnowledgeEntry = {
    id: `kb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    category: input.category,
    title: input.title.trim() || 'Personal Note',
    content: input.content.trim(),
    updatedAt: now,
  };
  const normTitle = (input.title.trim() || 'Personal Note').toLowerCase();
  const existing = await listKnowledgeEntries();
  const dupIdx = existing.findIndex(
    (e) => e.category === input.category && e.title.trim().toLowerCase() === normTitle
  );
  let next: KnowledgeEntry[];
  if (dupIdx >= 0) {
    const updated: KnowledgeEntry = {
      ...existing[dupIdx],
      content: input.content.trim(),
      updatedAt: now,
    };
    next = [updated, ...existing.filter((_, i) => i !== dupIdx)].slice(0, 80);
  } else {
    next = [entry, ...existing].slice(0, 80);
  }
  await AsyncStorage.setItem(KNOWLEDGE_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export async function deleteKnowledgeEntry(id: string): Promise<KnowledgeEntry[]> {
  const existing = await listKnowledgeEntries();
  const next = existing.filter((e) => e.id !== id);
  await AsyncStorage.setItem(KNOWLEDGE_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export async function retrieveRelevantKnowledge(
  query: string,
  limit = 4
): Promise<KnowledgeEntry[]> {
  const entries = await listKnowledgeEntries();
  if (entries.length <= limit) return entries;

  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const scored = entries.map((e, idx) => {
    const titleLower = e.title.toLowerCase();
    const contentLower = e.content.toLowerCase();
    let score = e.category === 'identity' ? 2 : 0;
    for (const tok of tokens) {
      if (titleLower.includes(tok)) score += 2;
      if (contentLower.includes(tok)) score += 1;
    }
    // Slight recency boost
    score += Math.max(0, 0.5 - idx * 0.02);
    return { entry: e, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
}

export async function formatKnowledgePromptBlock(query = ''): Promise<string> {
  const [callPref, entries] = await Promise.all([
    getUserCallingPreference(),
    retrieveRelevantKnowledge(query, 4),
  ]);

  const parts: string[] = [];
  if (callPref.preferredUserName.trim()) {
    parts.push(`USER_NAME: "${callPref.preferredUserName.trim()}"`);
  }
  parts.push(`STYLE: ${callPref.responseStyle}`);
  if (entries.length > 0) {
    const top = entries
      .map((e) => `- [${e.category}] ${e.title}: ${e.content}`)
      .join('\n');
    parts.push(`KB:\n${top}`);
  }
  return parts.join('\n');
}
