import AsyncStorage from '@react-native-async-storage/async-storage';

const CONVERSATIONS_KEY = 'neuroninja_ai_conversations_v1';
const ACTIVE_CONV_ID_KEY = 'neuroninja_ai_active_conv_id_v1';
const MAX_CONVERSATIONS = 30;
const MAX_TURNS_PER_CONV = 60;

export interface AiChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  provider?: string;
  actions?: string[];
  timestamp: string;
}

export interface AiConversationThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiChatTurn[];
}

export async function listConversations(): Promise<AiConversationThread[]> {
  try {
    const raw = await AsyncStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveConversations(threads: AiConversationThread[]): Promise<void> {
  const trimmed = threads.slice(0, MAX_CONVERSATIONS);
  await AsyncStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(trimmed)).catch(() => {});
}

export async function getActiveConversationId(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(ACTIVE_CONV_ID_KEY);
  } catch {
    return null;
  }
}

export async function setActiveConversationId(id: string): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_CONV_ID_KEY, id).catch(() => {});
}

export async function createNewConversation(title = 'New Conversation'): Promise<AiConversationThread> {
  const now = new Date().toISOString();
  const thread: AiConversationThread = {
    id: `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  const existing = await listConversations();
  await saveConversations([thread, ...existing]);
  await setActiveConversationId(thread.id);
  return thread;
}

export async function getOrCreateActiveConversation(): Promise<AiConversationThread> {
  const [threads, activeId] = await Promise.all([
    listConversations(),
    getActiveConversationId(),
  ]);
  if (activeId) {
    const found = threads.find((t) => t.id === activeId);
    if (found) return found;
  }
  if (threads.length > 0) {
    await setActiveConversationId(threads[0].id);
    return threads[0];
  }
  return createNewConversation('Dojo Assistant');
}

export async function appendTurnToConversation(
  convId: string,
  turn: Omit<AiChatTurn, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
): Promise<AiConversationThread> {
  const now = new Date().toISOString();
  const newTurn: AiChatTurn = {
    id: turn.id || `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    role: turn.role,
    text: turn.text,
    provider: turn.provider,
    actions: turn.actions,
    timestamp: turn.timestamp || now,
  };

  const threads = await listConversations();
  const idx = threads.findIndex((t) => t.id === convId);
  let updated: AiConversationThread;

  if (idx >= 0) {
    const cur = threads[idx];
    const isFirstUserMsg = cur.messages.length === 0 && newTurn.role === 'user';
    const autoTitle = isFirstUserMsg
      ? newTurn.text.trim().slice(0, 40) || cur.title
      : cur.title;
    updated = {
      ...cur,
      title: autoTitle,
      updatedAt: now,
      messages: [...cur.messages, newTurn].slice(-MAX_TURNS_PER_CONV),
    };
    const rest = threads.filter((t) => t.id !== convId);
    await saveConversations([updated, ...rest]);
  } else {
    updated = {
      id: convId,
      title: newTurn.role === 'user' ? newTurn.text.trim().slice(0, 40) || 'Conversation' : 'Conversation',
      createdAt: now,
      updatedAt: now,
      messages: [newTurn],
    };
    await saveConversations([updated, ...threads]);
  }

  await setActiveConversationId(updated.id);
  return updated;
}

export async function deleteConversation(convId: string): Promise<AiConversationThread[]> {
  const threads = await listConversations();
  const next = threads.filter((t) => t.id !== convId);
  await saveConversations(next);
  const activeId = await getActiveConversationId();
  if (activeId === convId) {
    if (next.length > 0) {
      await setActiveConversationId(next[0].id);
    } else {
      await AsyncStorage.removeItem(ACTIVE_CONV_ID_KEY).catch(() => {});
    }
  }
  return next;
}
