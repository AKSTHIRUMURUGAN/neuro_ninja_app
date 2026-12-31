import { NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { formatMascotPopupMessage, getMascotPersonaConfig } from './neuro-ai-persona';

export interface OverlayActionEvent {
  popupId: string;
  action: 'done';
  timestamp: number;
}

const { NinjaMascotOverlayModule } = NativeModules as {
  NinjaMascotOverlayModule?: {
    canDrawOverlays: () => Promise<boolean>;
    requestOverlayPermission: () => Promise<void>;
    scheduleMascotPopup: (
      id: string,
      triggerAtMillis: number,
      title: string,
      message: string,
      route: string,
      mood: string
    ) => Promise<boolean>;
    scheduleMascotPopupWithOptions?: (
      id: string,
      triggerAtMillis: number,
      title: string,
      message: string,
      route: string,
      mood: string,
      voiceEnabled: boolean,
      language: string,
      nagMinutes: number,
      soundMode?: string
    ) => Promise<boolean>;
    cancelMascotPopup: (id: string) => Promise<void>;
    showMascotNow: (title: string, message: string, route: string, mood: string) => Promise<boolean>;
    showMascotNowWithOptions?: (
      title: string,
      message: string,
      route: string,
      mood: string,
      voiceEnabled: boolean,
      language: string,
      soundMode?: string
    ) => Promise<boolean>;
    consumePendingOverlayActions?: () => Promise<OverlayActionEvent[]>;
    setAlwaysOnMascotEnabled?: (enabled: boolean) => Promise<boolean>;
    isAlwaysOnMascotEnabled?: () => Promise<boolean>;
    setAlwaysOnPeekEnabled?: (enabled: boolean) => Promise<boolean>;
    setAlwaysOnCuriosityPeekEnabled?: (enabled: boolean) => Promise<boolean>;
    setAlwaysOnQuietSleepEnabled?: (enabled: boolean) => Promise<boolean>;
    setAlwaysOnScale?: (scale: 'small' | 'medium' | 'large') => Promise<boolean>;
    getAlwaysOnKagePrefs?: () => Promise<{
      enabled: boolean;
      peekEnabled: boolean;
      curiosityPeekEnabled: boolean;
      quietSleepEnabled: boolean;
      scale: 'small' | 'medium' | 'large';
      dockEdge: string;
      xPct: number;
      yPct: number;
    }>;
    recenterAlwaysOnMascot?: () => Promise<boolean>;
  };
};

export async function canDrawMascotOverlay(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.canDrawOverlays) return false;
  try {
    return await NinjaMascotOverlayModule.canDrawOverlays();
  } catch {
    return false;
  }
}

export async function requestMascotOverlayPermission(): Promise<void> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.requestOverlayPermission) return;
  await NinjaMascotOverlayModule.requestOverlayPermission();
}

export async function setAlwaysOnMascotEnabled(enabled: boolean): Promise<boolean> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.setAlwaysOnMascotEnabled) {
    return false;
  }
  try {
    return await NinjaMascotOverlayModule.setAlwaysOnMascotEnabled(enabled);
  } catch {
    return false;
  }
}

export async function isAlwaysOnMascotEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.isAlwaysOnMascotEnabled) {
    return false;
  }
  try {
    return await NinjaMascotOverlayModule.isAlwaysOnMascotEnabled();
  } catch {
    return false;
  }
}

export async function setAlwaysOnPeekEnabled(enabled: boolean): Promise<boolean> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.setAlwaysOnPeekEnabled) {
    return false;
  }
  try {
    return await NinjaMascotOverlayModule.setAlwaysOnPeekEnabled(enabled);
  } catch {
    return false;
  }
}

export async function setAlwaysOnCuriosityPeekEnabled(enabled: boolean): Promise<boolean> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.setAlwaysOnCuriosityPeekEnabled) {
    return false;
  }
  try {
    return await NinjaMascotOverlayModule.setAlwaysOnCuriosityPeekEnabled(enabled);
  } catch {
    return false;
  }
}

export async function setAlwaysOnQuietSleepEnabled(enabled: boolean): Promise<boolean> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.setAlwaysOnQuietSleepEnabled) {
    return false;
  }
  try {
    return await NinjaMascotOverlayModule.setAlwaysOnQuietSleepEnabled(enabled);
  } catch {
    return false;
  }
}

export async function setAlwaysOnScale(scale: 'small' | 'medium' | 'large'): Promise<boolean> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.setAlwaysOnScale) {
    return false;
  }
  try {
    return await NinjaMascotOverlayModule.setAlwaysOnScale(scale);
  } catch {
    return false;
  }
}

export async function getAlwaysOnKagePrefs(): Promise<{
  enabled: boolean;
  peekEnabled: boolean;
  curiosityPeekEnabled: boolean;
  quietSleepEnabled: boolean;
  scale: 'small' | 'medium' | 'large';
} | null> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.getAlwaysOnKagePrefs) {
    return null;
  }
  try {
    return await NinjaMascotOverlayModule.getAlwaysOnKagePrefs();
  } catch {
    return null;
  }
}

export async function recenterAlwaysOnMascot(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.recenterAlwaysOnMascot) {
    return false;
  }
  try {
    return await NinjaMascotOverlayModule.recenterAlwaysOnMascot();
  } catch {
    return false;
  }
}

export async function scheduleMascotPopup(params: {
  id: string;
  triggerAt: Date;
  title: string;
  customMessage?: string;
  route?: string;
  nagMinutes?: number;
}): Promise<{ scheduledNative: boolean; message: string }> {
  const persona = await getMascotPersonaConfig();
  const message = formatMascotPopupMessage(persona, params.title, params.customMessage);
  const triggerAtMillis = params.triggerAt.getTime();
  const route = params.route || '/lifeos/timeline';

  if (Platform.OS === 'android') {
    try {
      if (NinjaMascotOverlayModule?.scheduleMascotPopupWithOptions) {
        const ok = await NinjaMascotOverlayModule.scheduleMascotPopupWithOptions(
          params.id,
          triggerAtMillis,
          params.title,
          message,
          route,
          persona.tone,
          Boolean(persona.voiceAlertEnabled),
          persona.language || 'en',
          params.nagMinutes ?? 0,
          persona.soundMode || 'chime'
        );
        if (ok) return { scheduledNative: true, message };
      } else if (NinjaMascotOverlayModule?.scheduleMascotPopup) {
        const ok = await NinjaMascotOverlayModule.scheduleMascotPopup(
          params.id,
          triggerAtMillis,
          params.title,
          message,
          route,
          persona.tone
        );
        if (ok) return { scheduledNative: true, message };
      }
    } catch (e) {
      console.warn('[MascotScheduler] Native schedule failed, falling back to notification:', e);
    }
  }

  const seconds = Math.max(5, Math.round((triggerAtMillis - Date.now()) / 1000));
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${persona.mascotName}: ${params.title}`,
      body: message,
      data: { route },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  }).catch(() => {});

  return { scheduledNative: false, message };
}

export async function cancelMascotPopup(id: string): Promise<void> {
  if (Platform.OS === 'android' && NinjaMascotOverlayModule?.cancelMascotPopup) {
    await NinjaMascotOverlayModule.cancelMascotPopup(id).catch(() => {});
  }
}

export async function showMascotPopupNow(
  title: string,
  customMessage?: string,
  route = '/lifeos/timeline'
): Promise<boolean> {
  const persona = await getMascotPersonaConfig();
  const message = formatMascotPopupMessage(persona, title, customMessage);
  if (Platform.OS === 'android') {
    try {
      if (NinjaMascotOverlayModule?.showMascotNowWithOptions) {
        return await NinjaMascotOverlayModule.showMascotNowWithOptions(
          title,
          message,
          route,
          persona.tone,
          Boolean(persona.voiceAlertEnabled),
          persona.language || 'en',
          persona.soundMode || 'chime'
        );
      }
      if (NinjaMascotOverlayModule?.showMascotNow) {
        return await NinjaMascotOverlayModule.showMascotNow(
          title,
          message,
          route,
          persona.tone
        );
      }
    } catch {
      return false;
    }
  }
  return false;
}

export async function consumePendingOverlayActions(): Promise<OverlayActionEvent[]> {
  if (Platform.OS !== 'android' || !NinjaMascotOverlayModule?.consumePendingOverlayActions) {
    return [];
  }
  try {
    return await NinjaMascotOverlayModule.consumePendingOverlayActions();
  } catch {
    return [];
  }
}
