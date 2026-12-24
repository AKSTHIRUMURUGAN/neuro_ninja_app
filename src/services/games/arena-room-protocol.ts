import * as Device from 'expo-device';
import { unifiedGamificationEngine } from '../gamification/unified-gamification-engine';
import { arenaEngine } from './arena-engine';

export type ArenaTransport = 'offline_local' | 'lan' | 'online';

export interface ArenaPlayerProfile {
  id: string;
  name: string;
  avatarKey: 'idle' | 'happy' | 'focused' | 'celebrate';
  level: number;
  belt: string;
  wins: number;
  losses: number;
  ready: boolean;
  isHost: boolean;
  accentColor: string;
}

export interface ArenaChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  ts: number;
  isQuick?: boolean;
}

export interface ArenaEmojiEvent {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  ts: number;
}

export const QUICK_CHAT_PHRASES: string[] = [
  'Good luck!',
  'Ready!',
  'Nice move!',
  'Oops!',
  'One sec!',
  'Close one!',
  'Well played!',
  'Rematch?',
];

export const COZY_EMOJI_SET: string[] = ['👋', '😄', '🔥', '👏', '😮', '🤔', '🎉', '💪'];

export const ONLINE_ROOM_GAME_OPTIONS: { slug: string; label: string }[] = [
  { slug: 'chess-ai', label: 'Chess' },
  { slug: 'sudoku', label: 'Sudoku' },
  { slug: 'tile-1024', label: '1024' },
  { slug: 'memory-grid', label: 'Memory' },
  { slug: 'codebreaker', label: 'Codebreaker' },
  { slug: 'connect-4', label: 'Connect 4' },
  { slug: 'dots-and-boxes', label: 'Dots' },
  { slug: 'dual-math', label: 'Math Duel' },
];

let cachedProfile: ArenaPlayerProfile | null = null;

export async function buildLocalPlayerProfile(
  playerId: string,
  gameSlug?: string,
  isHost = true
): Promise<ArenaPlayerProfile> {
  if (cachedProfile && cachedProfile.id === playerId) {
    return { ...cachedProfile, isHost };
  }
  try {
    const [rpg, stats] = await Promise.all([
      unifiedGamificationEngine.getPlayerRpgState().catch(() => null),
      gameSlug ? arenaEngine.getGameStats(gameSlug).catch(() => null) : Promise.resolve(null),
    ]);
    const wins = stats?.gamesPlayed ? Math.max(0, stats.gamesPlayed) : 0;
    const profile: ArenaPlayerProfile = {
      id: playerId,
      name: Device.modelName || 'Ninja Player',
      avatarKey: 'focused',
      level: rpg?.playerLevel ?? 1,
      belt: rpg?.ninjaBelt ?? 'White Belt',
      wins,
      losses: 0,
      ready: true,
      isHost,
      accentColor: '#10B981',
    };
    cachedProfile = profile;
    return profile;
  } catch {
    return {
      id: playerId,
      name: Device.modelName || 'Ninja Player',
      avatarKey: 'idle',
      level: 1,
      belt: 'White Belt',
      wins: 0,
      losses: 0,
      ready: true,
      isHost,
      accentColor: '#10B981',
    };
  }
}

export function getCachedLocalProfile(): ArenaPlayerProfile | null {
  return cachedProfile;
}
