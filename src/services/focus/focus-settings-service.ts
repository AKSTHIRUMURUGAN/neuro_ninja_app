import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FocusThemeId } from '../../constants/focus-themes';

export type FocusMode = 'timer' | 'stopwatch' | 'pomodoro';
export type PausePolicy = 'free' | 'limited' | 'locked';
export type FocusAudioCategory = 'off' | 'rain' | 'nature' | 'lofi' | 'white_noise';

export interface CustomPomodoroConfig {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  roundsBeforeLongBreak: number;
  autoStartBreak: boolean;
  autoStartWork: boolean;
}

export interface PauseRulesConfig {
  policy: PausePolicy;
  maxPausesPerSession: number;
  maxPauseSeconds: number;
}

export interface FocusAudioPrefs {
  category: FocusAudioCategory;
  volume: number; // 0..1
  syncWithTimer: boolean;
}

export interface FocusEngineConfig {
  mode: FocusMode;
  customTimerMinutes: number;
  pomodoro: CustomPomodoroConfig;
  pauseRules: PauseRulesConfig;
  themeId: FocusThemeId;
  audioPrefs: FocusAudioPrefs;
  dailyGoalMinutes: number;
  customTags: string[];
}

const FOCUS_CONFIG_KEY = '@neuroninja_focus_engine_config_v1';
const configListeners = new Set<(config: FocusEngineConfig) => void>();

export function subscribeFocusConfig(
  listener: (config: FocusEngineConfig) => void
): () => void {
  configListeners.add(listener);
  return () => {
    configListeners.delete(listener);
  };
}

export const DEFAULT_FOCUS_CONFIG: FocusEngineConfig = {
  mode: 'pomodoro',
  customTimerMinutes: 25,
  pomodoro: {
    workMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    roundsBeforeLongBreak: 4,
    autoStartBreak: false,
    autoStartWork: false,
  },
  pauseRules: {
    policy: 'limited',
    maxPausesPerSession: 2,
    maxPauseSeconds: 120,
  },
  themeId: 'aurora',
  audioPrefs: {
    category: 'off',
    volume: 0.65,
    syncWithTimer: true,
  },
  dailyGoalMinutes: 120,
  customTags: [],
};

export async function getFocusEngineConfig(): Promise<FocusEngineConfig> {
  try {
    const raw = await AsyncStorage.getItem(FOCUS_CONFIG_KEY);
    if (!raw) return DEFAULT_FOCUS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<FocusEngineConfig>;
    return {
      ...DEFAULT_FOCUS_CONFIG,
      ...parsed,
      pomodoro: { ...DEFAULT_FOCUS_CONFIG.pomodoro, ...(parsed.pomodoro ?? {}) },
      pauseRules: { ...DEFAULT_FOCUS_CONFIG.pauseRules, ...(parsed.pauseRules ?? {}) },
      audioPrefs: { ...DEFAULT_FOCUS_CONFIG.audioPrefs, ...(parsed.audioPrefs ?? {}) },
      customTags: Array.isArray(parsed.customTags) ? parsed.customTags : [],
    };
  } catch {
    return DEFAULT_FOCUS_CONFIG;
  }
}

export async function saveFocusEngineConfig(
  patch: Partial<FocusEngineConfig>
): Promise<FocusEngineConfig> {
  const cur = await getFocusEngineConfig();
  const next: FocusEngineConfig = {
    ...cur,
    ...patch,
    pomodoro: { ...cur.pomodoro, ...(patch.pomodoro ?? {}) },
    pauseRules: { ...cur.pauseRules, ...(patch.pauseRules ?? {}) },
    audioPrefs: { ...cur.audioPrefs, ...(patch.audioPrefs ?? {}) },
  };
  await AsyncStorage.setItem(FOCUS_CONFIG_KEY, JSON.stringify(next));
  configListeners.forEach((fn) => fn(next));
  return next;
}
