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
      await fetch(`${apiUrl}/api/challenges`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newArena),
      });
    }
  } catch {
    // Non-fatal; persisted locally
  }

  const current = await getBattleArenas();
  const updated = [newArena, ...current];
  await saveBattleArenas(updated);
  return newArena;
}

export async function joinArena(arenaId: string): Promise<BattleArena[]> {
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
