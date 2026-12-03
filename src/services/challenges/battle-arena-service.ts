import AsyncStorage from '@react-native-async-storage/async-storage';
import { BattleArena, ArenaTask, ArenaHabit } from './battle-arena-types';
import { syncEngine } from '../sync/sync-engine';

const STORAGE_KEY = '@neuroninja_battle_arenas_v3';

export async function getBattleArenas(): Promise<BattleArena[]> {
  try {
    const [token, apiUrl] = await Promise.all([syncEngine.getAuthToken(), syncEngine.getApiUrl()]);
    if (token && apiUrl) {
      const res = await fetch(`${apiUrl}/api/challenges`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as
          | { challenges?: BattleArena[]; data?: BattleArena[] }
          | BattleArena[];
        const remote = Array.isArray(json) ? json : json.challenges ?? json.data ?? [];
        if (Array.isArray(remote)) {
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(remote));
          return remote;
        }
      }
    }
  } catch {
    // Fall through to locally cached real arenas
  }

  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as BattleArena[];
  } catch (e) {
    console.warn('Failed to load battle arenas:', e);
    return [];
  }
}

export async function saveBattleArenas(arenas: BattleArena[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(arenas));
  } catch (e) {
    console.error('Failed to save battle arenas:', e);
  }
}

export async function createBattleArena(params: {
  title: string;
  description: string;
  type: 'collection' | 'streak' | 'elimination' | 'custom';
  duration: number;
  stakeAmount: number;
  visibility: 'public' | 'password' | 'private';
  tasks: ArenaTask[];
  habits: ArenaHabit[];
  participantEmails?: string[];
}): Promise<BattleArena> {
  const newArena: BattleArena = {
    id: `arena_${Date.now()}`,
    creatorId: 'user_self',
    title: params.title.trim(),
    description: params.description.trim() || 'No description',
    type: params.type,
    targetValue: 100,
    duration: params.duration,
    stakeAmount: params.stakeAmount,
    status: 'active',
    visibility: params.visibility,
    isCreator: true,
    createdAt: new Date().toISOString(),
    participants: [
      {
        userId: 'user_self',
        name: 'You',
        score: 0,
        status: 'accepted',
        rank: 1,
        level: 1,
      },
      ...(params.participantEmails || []).map((email) => ({
        userId: email.trim().toLowerCase(),
        name: email.split('@')[0],
        email: email.trim().toLowerCase(),
        score: 0,
        status: 'invited' as const,
      })),
    ],
    tasks: params.tasks,
    habits: params.habits,
    userProgress: {
      completedTasks: 0,
      totalTasks: params.tasks.length,
      completedHabits: 0,
      totalHabits: params.habits.length,
      currentScore: 0,
    },
  };

  try {
    const [token, apiUrl] = await Promise.all([syncEngine.getAuthToken(), syncEngine.getApiUrl()]);
    if (token && apiUrl) {
      const res = await fetch(`${apiUrl}/api/challenges`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newArena),
      });
      if (res.ok) {
        const created = (await res.json()) as { id?: string; challenge?: BattleArena } & Partial<BattleArena>;
        const serverArena = created?.challenge ?? created;
        if (serverArena?.id) {
          newArena.id = serverArena.id;
        }
      }
    }
  } catch {
    // Non-fatal; persisted locally
  }

  const current = await getBattleArenas();
  const updated = [newArena, ...current.filter((a) => a.id !== newArena.id)];
  await saveBattleArenas(updated);
  return newArena;
}

export async function joinArena(arenaId: string, bidAmount = 0): Promise<BattleArena[]> {
  try {
    const [token, apiUrl] = await Promise.all([syncEngine.getAuthToken(), syncEngine.getApiUrl()]);
    if (token && apiUrl) {
      if (bidAmount > 0) {
        await fetch(`${apiUrl}/api/challenges/${arenaId}/bid`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ bidAmount }),
        });
      } else {
        await fetch(`${apiUrl}/api/challenges/${arenaId}/start`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
      }
    }
  } catch {
    // Non-fatal local fallback
  }

  const arenas = await getBattleArenas();
  const updated = arenas.map((a) => {
    if (a.id === arenaId) {
      const alreadyJoined = a.participants.some((p) => p.userId === 'user_self');
      if (!alreadyJoined) {
        return {
          ...a,
          status: 'active' as const,
          participants: [
            ...a.participants,
            {
              userId: 'user_self',
              name: 'You',
              score: 0,
              status: 'accepted' as const,
              rank: a.participants.length + 1,
              level: 1,
            },
          ],
        };
      }
    }
    return a;
  });

  await saveBattleArenas(updated);
  return updated;
}

export async function completeArenaTask(
  arenaId: string,
  taskId: string
): Promise<{ ok: boolean; arenas: BattleArena[]; message?: string }> {
  try {
    const [token, apiUrl] = await Promise.all([syncEngine.getAuthToken(), syncEngine.getApiUrl()]);
    if (token && apiUrl) {
      const res = await fetch(`${apiUrl}/api/challenges/${arenaId}/complete-task`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ taskId }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        return { ok: false, arenas: await getBattleArenas(), message: err.error || `HTTP ${res.status}` };
      }
    }
  } catch {
    // Offline fallback
  }

  const arenas = await getBattleArenas();
  const updated = arenas.map((a) => {
    if (a.id !== arenaId) return a;
    return {
      ...a,
      tasks: (a.tasks || []).map((t) => (t.id === taskId ? { ...t, completed: true } : t)),
    };
  });
  await saveBattleArenas(updated);
  const refreshed = await getBattleArenas();
  return { ok: true, arenas: refreshed };
}

export async function completeArenaHabit(
  arenaId: string,
  habitId: string
): Promise<{ ok: boolean; arenas: BattleArena[]; message?: string }> {
  const today = new Date().toISOString().split('T')[0];
  try {
    const [token, apiUrl] = await Promise.all([syncEngine.getAuthToken(), syncEngine.getApiUrl()]);
    if (token && apiUrl) {
      const res = await fetch(`${apiUrl}/api/challenges/${arenaId}/complete-habit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ habitId, date: today, action: 'complete' }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        return { ok: false, arenas: await getBattleArenas(), message: err.error || `HTTP ${res.status}` };
      }
    }
  } catch {
    // Offline fallback
  }

  const arenas = await getBattleArenas();
  const updated = arenas.map((a) => {
    if (a.id !== arenaId) return a;
    return {
      ...a,
      habits: (a.habits || []).map((h) =>
        h.id === habitId ? { ...h, completedDays: (h.completedDays || 0) + 1 } : h
      ),
    };
  });
  await saveBattleArenas(updated);
  const refreshed = await getBattleArenas();
  return { ok: true, arenas: refreshed };
}
