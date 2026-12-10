import { NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { formatMascotPopupMessage, getMascotPersonaConfig } from './neuro-ai-persona';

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
    cancelMascotPopup: (id: string) => Promise<void>;
    showMascotNow: (title: string, message: string, route: string, mood: string) => Promise<boolean>;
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

export async function scheduleMascotPopup(params: {
  id: string;
  triggerAt: Date;
  title: string;
  customMessage?: string;
  route?: string;
}): Promise<{ scheduledNative: boolean; message: string }> {
  const persona = await getMascotPersonaConfig();
  const message = formatMascotPopupMessage(persona, params.title, params.customMessage);
  const triggerAtMillis = params.triggerAt.getTime();
  const route = params.route || '/lifeos/timeline';

  if (Platform.OS === 'android' && NinjaMascotOverlayModule?.scheduleMascotPopup) {
    try {
      const ok = await NinjaMascotOverlayModule.scheduleMascotPopup(
        params.id,
        triggerAtMillis,
        params.title,
        message,
        route,
        persona.tone
      );
      if (ok) {
        return { scheduledNative: true, message };
      }
    } catch (e) {
      console.warn('[MascotScheduler] Native schedule failed, falling back to notification:', e);
    }
  }

  // Fallback to local notification if native overlay is unavailable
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

export async function showMascotPopupNow(title: string, customMessage?: string): Promise<boolean> {
  const persona = await getMascotPersonaConfig();
  const message = formatMascotPopupMessage(persona, title, customMessage);
  if (Platform.OS === 'android' && NinjaMascotOverlayModule?.showMascotNow) {
    try {
      return await NinjaMascotOverlayModule.showMascotNow(
        title,
        message,
        '/lifeos/timeline',
        persona.tone
      );
    } catch {
      return false;
    }
  }
  return false;
}
