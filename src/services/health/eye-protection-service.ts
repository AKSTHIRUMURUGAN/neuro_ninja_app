import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { blockerEngine } from '../blocker/blocker-engine';

export const EYE_TINT_PRESETS = [
  { id: 'warm_amber', label: 'Warm Amber', hex: '#DA7C22', mode: 'EYE_SAFE' as const },
  { id: 'soft_sepia', label: 'Soft Sepia', hex: '#B48246', mode: 'EYE_SAFE' as const },
  { id: 'paper_cream', label: 'Paper Cream', hex: '#EBDEB9', mode: 'EYE_SAFE' as const },
  { id: 'night_red', label: 'Deep Night', hex: '#C32A1E', mode: 'EYE_SAFE' as const },
  { id: 'low_dopamine', label: 'Grayscale Veil', hex: '#26221C', mode: 'LOW_DOPAMINE' as const },
];

export interface EyeProtectionConfig {
  warmFilterEnabled: boolean;
  warmIntensity: number; // 5 to 85
  colorHex: string;
  readingModeEnabled: boolean;
  nightScheduleEnabled: boolean;
  nightStart: string; // HH:mm
  nightEnd: string;   // HH:mm
  breakReminder202020: boolean;
  lastBreakAt?: string;
}

const EYE_PROTECTION_KEY = 'neuroninja_eye_protection_v1';
const BREAK_NOTIF_ID = 'neuroninja_eye_break_202020';

export const DEFAULT_EYE_PROTECTION_CONFIG: EyeProtectionConfig = {
  warmFilterEnabled: false,
  warmIntensity: 35,
  colorHex: '#DA7C22',
  readingModeEnabled: false,
  nightScheduleEnabled: true,
  nightStart: '22:00',
  nightEnd: '06:30',
  breakReminder202020: true,
};

export async function getEyeProtectionConfig(): Promise<EyeProtectionConfig> {
  try {
    const raw = await AsyncStorage.getItem(EYE_PROTECTION_KEY);
    if (!raw) return DEFAULT_EYE_PROTECTION_CONFIG;
    return { ...DEFAULT_EYE_PROTECTION_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_EYE_PROTECTION_CONFIG;
  }
}

export async function saveEyeProtectionConfig(
  patch: Partial<EyeProtectionConfig>
): Promise<EyeProtectionConfig> {
  const current = await getEyeProtectionConfig();
  const next = { ...current, ...patch };
  await AsyncStorage.setItem(EYE_PROTECTION_KEY, JSON.stringify(next)).catch(() => {});

  // Sync directly with native full-screen EyeProtectionOverlayManager
  try {
    const existingNative = blockerEngine.getEyeShieldConfig();
    const isGray = next.colorHex.toUpperCase() === '#26221C';
    blockerEngine.setEyeShieldConfig({
      ...existingNative,
      enabled: next.warmFilterEnabled,
      mode: isGray ? 'LOW_DOPAMINE' : 'EYE_SAFE',
      intensity: next.warmIntensity,
      colorHex: next.colorHex,
    });
  } catch {}

  if (patch.breakReminder202020 !== undefined) {
    await Notifications.cancelScheduledNotificationAsync(BREAK_NOTIF_ID).catch(() => {});
    if (next.breakReminder202020) {
      await Notifications.scheduleNotificationAsync({
        identifier: BREAK_NOTIF_ID,
        content: {
          title: '20-20-20 Eye Break',
          body: 'Look at something 20 feet away for 20 seconds to relax your eyes.',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 20 * 60,
          repeats: true,
        },
      }).catch(() => {});
    }
  }

  return next;
}

export async function logEyeBreakCompleted(): Promise<EyeProtectionConfig> {
  return saveEyeProtectionConfig({ lastBreakAt: new Date().toISOString() });
}
