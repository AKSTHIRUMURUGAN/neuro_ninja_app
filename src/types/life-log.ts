export type LifeMood = 'calm' | 'happy' | 'focused' | 'tired' | 'grateful';

export interface LifeLogMemory {
  id: string;
  userId?: string;
  date: string; // Local YYYY-MM-DD
  timeLabel: string; // HH:mm
  text: string;
  photoUri?: string;
  mood?: LifeMood;
  tags: string[];
  favorite: boolean;
  prompt?: string;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface DayActivitySummary {
  date: string;
  tasksCompleted: number;
  habitsDone: number;
  journalCount: number;
  booksReading: number;
  sourceSnippets: { id: string; source: 'journal' | 'task' | 'habit'; label: string }[];
}

export type LifeLogSyncStatus = 'saving' | 'saved' | 'offline' | 'retry';

export const LIFE_MOODS: { id: LifeMood; label: string; color: string }[] = [
  { id: 'calm', label: 'Calm', color: '#0EA5E9' },
  { id: 'happy', label: 'Happy', color: '#F59E0B' },
  { id: 'focused', label: 'Focused', color: '#8B5CF6' },
  { id: 'tired', label: 'Tired', color: '#64748B' },
  { id: 'grateful', label: 'Grateful', color: '#10B981' },
];

export const MEMORY_PROMPTS = [
  'What happened?',
  'What mattered?',
  'What would I like to remember?',
] as const;

export function toLocalDateIso(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatTimeLabel(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
