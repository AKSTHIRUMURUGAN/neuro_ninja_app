import AsyncStorage from '@react-native-async-storage/async-storage';

export type RoomId = 'kitchen' | 'living' | 'bedroom' | 'bathroom' | 'dojo';
export type ChoreFrequency = 'daily' | 'weekly';

export interface HomeChore {
  id: string;
  roomId: RoomId;
  title: string;
  frequency: ChoreFrequency;
  lastDoneDate: string | null; // YYYY-MM-DD
  streak: number;
}

export interface RoomSpec {
  id: RoomId;
  label: string;
}

export const HOME_ROOMS: RoomSpec[] = [
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'living', label: 'Living' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'bathroom', label: 'Bath' },
  { id: 'dojo', label: 'Desk / Dojo' },
];

const STORAGE_KEY = '@nn_mobile_home_care_v1';

const DEFAULT_CHORES: HomeChore[] = [
  { id: 'hc-1', roomId: 'kitchen', title: 'Wipe kitchen counter & sink', frequency: 'daily', lastDoneDate: null, streak: 0 },
  { id: 'hc-2', roomId: 'kitchen', title: 'Wash dishes before sleep', frequency: 'daily', lastDoneDate: null, streak: 0 },
  { id: 'hc-3', roomId: 'living', title: '10-minute clutter reset', frequency: 'daily', lastDoneDate: null, streak: 0 },
  { id: 'hc-4', roomId: 'bedroom', title: 'Make bed & air out room', frequency: 'daily', lastDoneDate: null, streak: 0 },
  { id: 'hc-5', roomId: 'bathroom', title: 'Refresh towels & mirror', frequency: 'weekly', lastDoneDate: null, streak: 0 },
  { id: 'hc-6', roomId: 'dojo', title: 'Clear desk & coil cables', frequency: 'daily', lastDoneDate: null, streak: 0 },
];

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isChoreDoneForPeriod(chore: HomeChore, todayIso = todayIsoDate()): boolean {
  if (!chore.lastDoneDate) return false;
  if (chore.frequency === 'daily') {
    return chore.lastDoneDate === todayIso;
  }
  const diffDays = Math.floor(
    (new Date(todayIso).getTime() - new Date(chore.lastDoneDate).getTime()) / 86_400_000
  );
  return diffDays < 7;
}

export async function loadHomeChores(): Promise<HomeChore[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CHORES;
    const parsed = JSON.parse(raw) as HomeChore[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CHORES;
  } catch {
    return DEFAULT_CHORES;
  }
}

export async function saveHomeChores(chores: HomeChore[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(chores));
  } catch {}
}
