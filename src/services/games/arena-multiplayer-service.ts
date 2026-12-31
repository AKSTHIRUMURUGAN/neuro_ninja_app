import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import { generateSecureUuid } from '../security/secure-store';
import { syncEngine } from '../sync/sync-engine';
import { isDeviceOnline, promptTurnOnInternet } from '../network/network-guard';
import { randomSeed } from './seeded-rng';
import { resolveMobileSlug, toWebSlug } from './arena-engine';

const ARENA_ROOM_KEY = '@nn_arena_active_room_v1';
const ARENA_GUEST_KEY = '@nn_arena_guest_id_v1';
const ARENA_2P_NAMES_KEY = '@nn_arena_2p_names_v1';

export type ArenaPlayMode = 'solo' | '2p_local' | 'room';
export type RoomMode = 'seeded_race' | 'sync_rounds' | 'turn_based';

export interface ArenaEmojiReaction {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  ts: number;
}

export interface ArenaPlayerProfile2P {
  p1Name: string;
  p2Name: string;
  p1Color: string;
  p2Color: string;
}

export interface ArenaRoomPlayer {
  userId?: string;
  name: string;
  score: number;
  durationSeconds: number;
  finished: boolean;
  progressPct?: number;
  isHost?: boolean;
}

export interface ArenaRoomState {
  roomId: string;
  roomCode: string;
  gameSlug: string;
  roomMode?: RoomMode;
  seed: number;
  level?: number;
  hostName: string;
  status: 'waiting' | 'in_progress' | 'finished' | 'completed';
  onlineSynced: boolean;
  localPlayerId?: string;
  boardState?: Record<string, unknown>;
  winnerUserId?: string;
  matchStartedAtMs?: number;
  matchDurationMs?: number;
  emojiReactions?: ArenaEmojiReaction[];
  chatMessages?: { id: string; senderId: string; senderName: string; text: string; ts: number; isQuick?: boolean }[];
  readyMap?: Record<string, boolean>;
  players: ArenaRoomPlayer[];
}

interface BackendRoomResponse {
  success?: boolean;
  playerId?: string;
  room?: {
    code: string;
    status: string;
    hostId?: string;
    winnerUserId?: string;
    boardState?: Record<string, unknown>;
    settings: {
      gameSlug: string;
      roomMode?: RoomMode;
      seed?: number;
      level?: number;
    };
    players: Array<{
      userId: string;
      userName: string;
      score: number;
      isHost?: boolean;
      finished?: boolean;
      progressPct?: number;
      durationMs?: number;
    }>;
  };
}

class ArenaMultiplayerService {
  async getGuestIdentity(): Promise<{ guestId: string; guestName: string }> {
    let guestId = await AsyncStorage.getItem(ARENA_GUEST_KEY).catch(() => null);
    if (!guestId) {
      guestId = `guest_${generateSecureUuid().replace(/-/g, '').slice(0, 12)}`;
      await AsyncStorage.setItem(ARENA_GUEST_KEY, guestId).catch(() => {});
    }
    const guestName = Device.modelName || 'Mobile Ninja';
    return { guestId, guestName };
  }

  private async getHeaders(): Promise<Record<string, string>> {
    const { guestId, guestName } = await this.getGuestIdentity();
    const token = await syncEngine.getAuthToken().catch(() => null);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-guest-id': guestId,
      'x-guest-name': guestName,
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  private mapBackendRoom(raw: BackendRoomResponse['room'], localPlayerId?: string): ArenaRoomState | null {
    if (!raw) return null;
    const host = raw.players.find((p) => p.isHost) || raw.players[0];
    return {
      roomId: raw.code,
      roomCode: raw.code,
      gameSlug: resolveMobileSlug(raw.settings.gameSlug),
      roomMode: raw.settings.roomMode,
      seed: raw.settings.seed ?? 424242,
      level: raw.settings.level ?? 15,
      hostName: host?.userName || 'Ninja Host',
      status: raw.status as ArenaRoomState['status'],
      onlineSynced: true,
      localPlayerId,
      boardState: raw.boardState,
      winnerUserId: raw.winnerUserId,
      matchStartedAtMs:
        typeof raw.boardState?.matchStartedAtMs === 'number'
          ? raw.boardState.matchStartedAtMs
          : undefined,
      matchDurationMs:
        typeof raw.boardState?.matchDurationMs === 'number'
          ? raw.boardState.matchDurationMs
          : undefined,
      emojiReactions: Array.isArray(raw.boardState?.emojiReactions)
        ? (raw.boardState?.emojiReactions as ArenaEmojiReaction[])
        : [],
      chatMessages: Array.isArray(raw.boardState?.chatMessages)
        ? (raw.boardState?.chatMessages as ArenaRoomState['chatMessages'])
        : [],
      readyMap:
        raw.boardState?.readyMap && typeof raw.boardState.readyMap === 'object'
          ? (raw.boardState.readyMap as Record<string, boolean>)
          : undefined,
      players: raw.players.map((p) => ({
        userId: p.userId,
        name: p.userName,
        score: p.score,
        durationSeconds: Math.round((p.durationMs ?? 0) / 1000),
        finished: Boolean(p.finished),
        progressPct: p.progressPct ?? 0,
        isHost: p.isHost,
      })),
    };
  }

  async createRoom(gameSlug: string, level = 15): Promise<ArenaRoomState> {
    if (!(await isDeviceOnline(true))) {
      promptTurnOnInternet('Creating an Online Game Room');
    }
    const seed = randomSeed();
    const fallbackCode = `ARENA-${Math.floor(1000 + Math.random() * 9000)}`;
    const { guestId, guestName } = await this.getGuestIdentity();
    const webSlug = toWebSlug(gameSlug);

    const remote = await this.requestJson<BackendRoomResponse>('POST', '/api/brain-games/rooms', {
      gameSlug: webSlug,
      gameName: webSlug,
      seed,
      level,
      guestId,
      guestName,
      isPrivate: false,
    });

    const mapped = this.mapBackendRoom(remote?.room, remote?.playerId || guestId);
    if (mapped) {
      await AsyncStorage.setItem(ARENA_ROOM_KEY, JSON.stringify(mapped)).catch(() => {});
      return mapped;
    }

    const offlineRoom: ArenaRoomState = {
      roomId: fallbackCode,
      roomCode: fallbackCode,
      gameSlug: resolveMobileSlug(gameSlug),
      seed,
      level,
      hostName: guestName,
      status: 'waiting',
      onlineSynced: false,
      localPlayerId: guestId,
      players: [{ userId: guestId, name: guestName, score: 0, durationSeconds: 0, finished: false, isHost: true }],
    };
    await AsyncStorage.setItem(ARENA_ROOM_KEY, JSON.stringify(offlineRoom)).catch(() => {});
    return offlineRoom;
  }

  buildRoomQrPayload(room: ArenaRoomState): string {
    return JSON.stringify({
      v: 1,
      type: 'arena_room',
      roomId: room.roomId,
      roomCode: room.roomCode,
      gameSlug: toWebSlug(room.gameSlug),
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
            roomCode: parsed.roomCode.toUpperCase(),
            gameSlug: parsed.gameSlug ? resolveMobileSlug(parsed.gameSlug) : undefined,
            seed: parsed.seed,
          };
        }
      } catch {}
    }
    const cleanCode = trimmed.toUpperCase();
    let hash = 0;
    for (let i = 0; i < cleanCode.length; i++) {
      hash = (hash * 31 + cleanCode.charCodeAt(i)) >>> 0;
    }
    return { roomCode: cleanCode, seed: (hash % 899999) + 100000 };
  }

  async joinRoom(rawQrOrCode: string, fallbackSlug = 'sudoku'): Promise<ArenaRoomState> {
    const parsed = this.parseRoomQrOrCode(rawQrOrCode);
    const { guestId, guestName } = await this.getGuestIdentity();

    const joined = await this.requestJson<BackendRoomResponse>(
      'POST',
      `/api/brain-games/rooms/${encodeURIComponent(parsed.roomCode)}`,
      { guestId, guestName }
    );
    const mapped = this.mapBackendRoom(joined?.room, joined?.playerId || guestId);
    if (mapped) {
      await AsyncStorage.setItem(ARENA_ROOM_KEY, JSON.stringify(mapped)).catch(() => {});
      return mapped;
    }

    const offline: ArenaRoomState = {
      roomId: parsed.roomId || parsed.roomCode,
      roomCode: parsed.roomCode,
      gameSlug: parsed.gameSlug || fallbackSlug,
      seed: parsed.seed || 424242,
      hostName: 'Offline Room',
      status: 'waiting',
      onlineSynced: false,
      localPlayerId: guestId,
      players: [{ userId: guestId, name: guestName, score: 0, durationSeconds: 0, finished: false }],
    };
    await AsyncStorage.setItem(ARENA_ROOM_KEY, JSON.stringify(offline)).catch(() => {});
    return offline;
  }

  async fetchRoom(roomCode: string): Promise<ArenaRoomState | null> {
    const { guestId } = await this.getGuestIdentity();
    const res = await this.requestJson<BackendRoomResponse>(
      'GET',
      `/api/brain-games/rooms/${encodeURIComponent(roomCode.toUpperCase())}`
    );
    return this.mapBackendRoom(res?.room, guestId);
  }

  async startRoom(roomCode: string, durationMs = 90_000): Promise<ArenaRoomState | null> {
    const { guestId } = await this.getGuestIdentity();
    const matchStartedAtMs = Date.now() + 3200;
    const res = await this.requestJson<BackendRoomResponse>(
      'PATCH',
      `/api/brain-games/rooms/${encodeURIComponent(roomCode.toUpperCase())}`,
      { action: 'start', guestId, matchStartedAtMs, matchDurationMs: durationMs }
    );
    const mapped = this.mapBackendRoom(res?.room, guestId);
    if (mapped && !mapped.matchStartedAtMs) {
      mapped.matchStartedAtMs = matchStartedAtMs;
      mapped.matchDurationMs = durationMs;
    }
    return mapped;
  }

  async sendEmojiReaction(roomCode: string, emoji: string): Promise<ArenaRoomState | null> {
    const { guestId, guestName } = await this.getGuestIdentity();
    const reaction: ArenaEmojiReaction = {
      id: `emo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: guestId,
      senderName: guestName,
      emoji,
      ts: Date.now(),
    };
    return this.submitTurnMove(roomCode, {
      type: 'emoji',
      reaction,
    });
  }

  async sendChatMessage(
    roomCode: string,
    text: string,
    isQuick = false
  ): Promise<ArenaRoomState | null> {
    const clean = text.trim().slice(0, 80);
    if (!clean) return null;
    const { guestId, guestName } = await this.getGuestIdentity();
    return this.submitTurnMove(roomCode, {
      type: 'chat',
      message: {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: guestId,
        senderName: guestName,
        text: clean,
        ts: Date.now(),
        isQuick,
      },
    });
  }

  async setPlayerReady(roomCode: string, ready: boolean): Promise<ArenaRoomState | null> {
    const { guestId } = await this.getGuestIdentity();
    return this.submitTurnMove(roomCode, {
      type: 'ready',
      userId: guestId,
      ready,
    });
  }

  async get2PProfiles(): Promise<ArenaPlayerProfile2P> {
    const defaults: ArenaPlayerProfile2P = {
      p1Name: 'Player 1',
      p2Name: 'Player 2',
      p1Color: '#10B981',
      p2Color: '#38BDF8',
    };
    try {
      const raw = await AsyncStorage.getItem(ARENA_2P_NAMES_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  async save2PProfiles(profiles: ArenaPlayerProfile2P): Promise<void> {
    await AsyncStorage.setItem(ARENA_2P_NAMES_KEY, JSON.stringify(profiles)).catch(() => {});
  }

  async rematchRoom(roomCode: string): Promise<ArenaRoomState | null> {
    const { guestId } = await this.getGuestIdentity();
    const res = await this.requestJson<BackendRoomResponse>(
      'PATCH',
      `/api/brain-games/rooms/${encodeURIComponent(roomCode.toUpperCase())}`,
      { action: 'rematch', guestId }
    );
    return this.mapBackendRoom(res?.room, guestId);
  }

  async submitProgress(
    roomCode: string,
    payload: { progressPct: number; score: number; mistakes?: number; finished?: boolean; durationMs?: number }
  ): Promise<ArenaRoomState | null> {
    const { guestId } = await this.getGuestIdentity();
    const res = await this.requestJson<BackendRoomResponse>(
      'POST',
      `/api/brain-games/rooms/${encodeURIComponent(roomCode.toUpperCase())}/progress`,
      { ...payload, guestId }
    );
    return this.mapBackendRoom(res?.room, guestId);
  }

  async submitTurnMove(
    roomCode: string,
    payload: Record<string, unknown>
  ): Promise<ArenaRoomState | null> {
    const { guestId } = await this.getGuestIdentity();
    const res = await this.requestJson<BackendRoomResponse>(
      'POST',
      `/api/brain-games/rooms/${encodeURIComponent(roomCode.toUpperCase())}/move`,
      { ...payload, guestId }
    );
    return this.mapBackendRoom(res?.room, guestId);
  }

  async submitRoomScore(
    roomCodeOrId: string,
    score: number,
    durationSeconds: number
  ): Promise<ArenaRoomState | null> {
    return this.submitProgress(roomCodeOrId, {
      progressPct: 100,
      score,
      finished: true,
      durationMs: durationSeconds * 1000,
    });
  }

  private async requestJson<T>(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown): Promise<T | null> {
    try {
      const base = await syncEngine.getApiUrl();
      const headers = await this.getHeaders();
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${base}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(t);
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }
}

export const arenaMultiplayerService = new ArenaMultiplayerService();
