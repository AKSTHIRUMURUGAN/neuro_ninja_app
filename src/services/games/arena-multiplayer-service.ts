import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import { syncEngine } from '../sync/sync-engine';
import { randomSeed } from './seeded-rng';

const ARENA_ROOM_KEY = '@nn_arena_active_room_v1';

export type ArenaPlayMode = 'solo' | '2p_local' | 'room';

export interface ArenaRoomPlayer {
  name: string;
  score: number;
  durationSeconds: number;
  finished: boolean;
}

export interface ArenaRoomState {
  roomId: string;
  roomCode: string;
  gameSlug: string;
  seed: number;
  hostName: string;
  status: 'waiting' | 'playing' | 'finished';
  onlineSynced: boolean;
  players: ArenaRoomPlayer[];
}

class ArenaMultiplayerService {
  async createRoom(gameSlug: string): Promise<ArenaRoomState> {
    const seed = randomSeed();
    const roomCode = `ARENA-${Math.floor(1000 + Math.random() * 9000)}`;
    const roomId = `ar_${Date.now().toString(36)}_${seed}`;
    const hostName = Device.modelName || 'Host Ninja';

    const room: ArenaRoomState = {
      roomId,
      roomCode,
      gameSlug,
      seed,
      hostName,
      status: 'waiting',
      onlineSynced: false,
      players: [{ name: hostName, score: 0, durationSeconds: 0, finished: false }],
    };

    const ok = await this.tryPost('/api/arena/room/create', room);
    room.onlineSynced = ok;
    await AsyncStorage.setItem(ARENA_ROOM_KEY, JSON.stringify(room)).catch(() => {});
    return room;
  }

  buildRoomQrPayload(room: ArenaRoomState): string {
    return JSON.stringify({
      v: 1,
      type: 'arena_room',
      roomId: room.roomId,
      roomCode: room.roomCode,
      gameSlug: room.gameSlug,
      seed: room.seed,
    });
  }

  parseRoomQrOrCode(raw: string): {
    roomId?: string;
    roomCode: string;
    gameSlug?: string;
    seed?: number;
  } {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as {
          roomId?: string;
          roomCode?: string;
          gameSlug?: string;
          seed?: number;
        };
        if (parsed.roomCode) {
          return {
            roomId: parsed.roomId,
            roomCode: parsed.roomCode,
            gameSlug: parsed.gameSlug,
            seed: parsed.seed,
          };
        }
      } catch {}
    }
    const cleanCode = trimmed.toUpperCase();
    // Derive deterministic seed from manual code so offline Same-WiFi friends still get the identical board!
    let hash = 0;
    for (let i = 0; i < cleanCode.length; i++) {
      hash = (hash * 31 + cleanCode.charCodeAt(i)) >>> 0;
    }
    return { roomCode: cleanCode, seed: (hash % 899999) + 100000 };
  }

  async joinRoom(rawQrOrCode: string, fallbackSlug = 'sudoku'): Promise<ArenaRoomState> {
    const parsed = this.parseRoomQrOrCode(rawQrOrCode);
    const playerName = Device.modelName || 'Challenger Ninja';
    const roomId = parsed.roomId || `ar_${parsed.roomCode.replace(/[^A-Z0-9]/gi, '')}`;
    const seed = parsed.seed || 424242;
    const gameSlug = parsed.gameSlug || fallbackSlug;

    const remote = await this.tryGet<ArenaRoomState>(
      `/api/arena/room?roomId=${encodeURIComponent(roomId)}&code=${encodeURIComponent(parsed.roomCode)}`
    );

    const room: ArenaRoomState = remote || {
      roomId,
      roomCode: parsed.roomCode,
      gameSlug,
      seed,
      hostName: 'Offline Room',
      status: 'waiting',
      onlineSynced: false,
      players: [{ name: playerName, score: 0, durationSeconds: 0, finished: false }],
    };

    if (remote) {
      room.onlineSynced = true;
      await this.tryPost('/api/arena/room/join', { roomId: room.roomId, playerName });
    }
    await AsyncStorage.setItem(ARENA_ROOM_KEY, JSON.stringify(room)).catch(() => {});
    return room;
  }

  async submitRoomScore(
    roomId: string,
    score: number,
    durationSeconds: number
  ): Promise<ArenaRoomState | null> {
    const playerName = Device.modelName || 'Ninja';
    await this.tryPost('/api/arena/room/score', {
      roomId,
      playerName,
      score,
      durationSeconds,
    });
    return this.tryGet<ArenaRoomState>(`/api/arena/room?roomId=${encodeURIComponent(roomId)}`);
  }

  private async tryPost(path: string, body: unknown): Promise<boolean> {
    try {
      const base = await syncEngine.getApiUrl();
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(t);
      return res.ok;
    } catch {
      return false;
    }
  }

  private async tryGet<T>(path: string): Promise<T | null> {
    try {
      const base = await syncEngine.getApiUrl();
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`${base}${path}`, { signal: controller.signal });
      clearTimeout(t);
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }
}

export const arenaMultiplayerService = new ArenaMultiplayerService();
