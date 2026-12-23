import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SavedChessMatch {
  id: string;
  dateIso: string;
  mode: 'ai' | 'local_2p' | 'online';
  opponentName: string;
  playerColor: 'w' | 'b';
  timeControl: string;
  result: 'win' | 'loss' | 'draw';
  reason: string;
  pgn: string;
  moves: string[];
  fenHistory: string[]; // index 0 = starting position
}

const HISTORY_KEY = '@neuroninja_chess_history_v1';
const MAX_SAVED = 50;

export async function getChessMatches(): Promise<SavedChessMatch[]> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedChessMatch[]) : [];
  } catch {
    return [];
  }
}

export async function saveChessMatch(match: SavedChessMatch): Promise<void> {
  const existing = await getChessMatches();
  const next = [match, ...existing.filter((m) => m.id !== match.id)].slice(0, MAX_SAVED);
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

export async function deleteChessMatch(id: string): Promise<void> {
  const existing = await getChessMatches();
  await AsyncStorage.setItem(
    HISTORY_KEY,
    JSON.stringify(existing.filter((m) => m.id !== id))
  );
}
