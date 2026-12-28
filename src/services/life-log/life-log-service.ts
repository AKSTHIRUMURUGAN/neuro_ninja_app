import AsyncStorage from '@react-native-async-storage/async-storage';
import { realmApiClient } from '../shinobi-realm/realm-api-client';
import { getAllTasks } from '../tasks/task-engine';
import { getHabits } from '../habits/habit-service';
import { getJournalEntries } from '../journal/journal-service';
import { loadBooks } from '../../features/library/bookService';
import type {
  DayActivitySummary,
  LifeLogMemory,
  LifeLogSyncStatus,
} from '../../types/life-log';

const STORAGE_KEY = '@nn_life_log_memories_v1';

type SyncListener = (status: LifeLogSyncStatus) => void;

class LifeLogService {
  private status: LifeLogSyncStatus = 'saved';
  private listeners = new Set<SyncListener>();

  subscribeStatus(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(next: LifeLogSyncStatus) {
    this.status = next;
    this.listeners.forEach((fn) => fn(next));
  }

  async loadLocalMemories(): Promise<LifeLogMemory[]> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as LifeLogMemory[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async saveLocalMemories(list: LifeLogMemory[]): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {}
  }

  async loadMergedMemories(): Promise<LifeLogMemory[]> {
    const local = await this.loadLocalMemories();
    try {
      const res = await realmApiClient.request<{ memories: LifeLogMemory[] }>(
        'GET',
        '/api/life-log'
      );
      if (!res.ok || !res.data?.memories) {
        if (local.length > 0) this.setStatus('offline');
        return local;
      }
      const map = new Map<string, LifeLogMemory>();
      for (const m of local) map.set(m.id, m);
      for (const cm of res.data.memories) {
        const lm = map.get(cm.id);
        if (!lm || cm.updatedAt >= lm.updatedAt) {
          map.set(cm.id, cm);
        }
      }
      const merged = Array.from(map.values()).sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : a.orderIndex - b.orderIndex
      );
      await this.saveLocalMemories(merged);
      this.setStatus('saved');
      return merged;
    } catch {
      if (local.length > 0) this.setStatus('offline');
      return local;
    }
  }

  async saveMemory(all: LifeLogMemory[], item: LifeLogMemory): Promise<void> {
    await this.saveLocalMemories(all);
    this.setStatus('saving');
    try {
      const res = await realmApiClient.request<{ memory?: LifeLogMemory }>(
        'PUT',
        `/api/life-log/${encodeURIComponent(item.id)}`,
        item
      );
      if (res.ok) {
        this.setStatus('saved');
      } else if (res.status === 401) {
        this.setStatus('offline');
      } else {
        this.setStatus('retry');
      }
    } catch {
      this.setStatus('offline');
    }
  }

  async deleteMemory(remaining: LifeLogMemory[], id: string): Promise<void> {
    await this.saveLocalMemories(remaining);
    try {
      await realmApiClient.request('DELETE', `/api/life-log/${encodeURIComponent(id)}`);
    } catch {}
  }

  /**
   * Reads existing Tasks, Habits, Journal, and Library records read-only per YYYY-MM-DD.
   * Never creates duplicate logs.
   */
  async loadActivityByDate(): Promise<Record<string, DayActivitySummary>> {
    const map: Record<string, DayActivitySummary> = {};
    const ensure = (date: string): DayActivitySummary => {
      if (!map[date]) {
        map[date] = {
          date,
          tasksCompleted: 0,
          habitsDone: 0,
          journalCount: 0,
          booksReading: 0,
          sourceSnippets: [],
        };
      }
      return map[date];
    };

    try {
      const [tasks, habits, journals, books] = await Promise.all([
        getAllTasks().catch(() => []),
        getHabits().catch(() => []),
        getJournalEntries({ limit: 120 }).catch(() => []),
        loadBooks().catch(() => []),
      ]);

      for (const t of tasks) {
        if (t.status === 'completed' && t.completedAt) {
          const d = t.completedAt.slice(0, 10);
          const entry = ensure(d);
          entry.tasksCompleted += 1;
          if (entry.sourceSnippets.length < 4) {
            entry.sourceSnippets.push({ id: t.taskId, source: 'task', label: t.title });
          }
        }
      }

      for (const h of habits) {
        for (const d of h.completedDays ?? []) {
          const entry = ensure(d);
          entry.habitsDone += 1;
          if (entry.sourceSnippets.length < 4) {
            entry.sourceSnippets.push({ id: `${h.id}_${d}`, source: 'habit', label: h.title });
          }
        }
      }

      for (const j of journals) {
        if (j.isBurned) continue;
        const entry = ensure(j.date);
        entry.journalCount += 1;
        if (entry.sourceSnippets.length < 4) {
          entry.sourceSnippets.push({
            id: j.id,
            source: 'journal',
            label: j.title || `${j.type} reflection`,
          });
        }
      }

      const activeBooksCount = books.filter((b) => b.status === 'reading').length;
      if (activeBooksCount > 0) {
        const today = new Date().toISOString().slice(0, 10);
        ensure(today).booksReading = activeBooksCount;
      }
    } catch {}

    return map;
  }
}

export const lifeLogService = new LifeLogService();
