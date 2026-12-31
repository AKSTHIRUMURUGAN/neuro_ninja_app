import { Linking, NativeEventEmitter, NativeModules, Platform } from 'react-native';
import {
  isDefaultLauncher as nativeIsDefaultLauncher,
  requestDefaultLauncher as nativeRequestDefaultLauncher,
  openHomeSettings as nativeOpenHomeSettings,
  launchApp as nativeLaunchApp,
} from 'expo-app-blocker';
import { blockerEngine } from '../blocker/blocker-engine';

export interface InstalledLauncherApp {
  packageName: string;
  name: string;
}

const NinjaLauncherNative = NativeModules.NinjaLauncherModule as
  | {
      getInstalledLauncherApps?: () => Promise<InstalledLauncherApp[]>;
    }
  | undefined;

export async function getRealtimeInstalledLauncherApps(): Promise<InstalledLauncherApp[]> {
  if (Platform.OS !== 'android') return [];
  if (NinjaLauncherNative?.getInstalledLauncherApps) {
    try {
      const list = await NinjaLauncherNative.getInstalledLauncherApps();
      if (Array.isArray(list) && list.length > 0) {
        return list;
      }
    } catch (error) {
      console.warn('[LauncherService] NinjaLauncherModule.getInstalledLauncherApps failed:', error);
    }
  }
  const fallback = await blockerEngine.getInstalledApps(false);
  return fallback.map((a) => ({ packageName: a.packageName, name: a.name }));
}

export function subscribeToPackageChanges(
  onChanged: (payload: { reason?: string; packageName?: string }) => void
): () => void {
  if (Platform.OS !== 'android' || !NativeModules.NinjaLauncherModule) {
    return () => {};
  }
  const emitter = new NativeEventEmitter(NativeModules.NinjaLauncherModule);
  const sub = emitter.addListener('NinjaPackageChanged', onChanged);
  return () => sub.remove();
}

export interface LauncherStatus {
  isSupported: boolean;
  isDefault: boolean;
}

export async function checkLauncherStatus(): Promise<LauncherStatus> {
  if (Platform.OS !== 'android') {
    return { isSupported: false, isDefault: false };
  }

  try {
    const isDefault = await nativeIsDefaultLauncher();
    return { isSupported: true, isDefault };
  } catch (error) {
    console.warn('[LauncherService] Failed to check default launcher status:', error);
    return { isSupported: true, isDefault: false };
  }
}

export function promptSetDefaultLauncher(): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    return nativeRequestDefaultLauncher();
  } catch (error) {
    console.warn('[LauncherService] Failed to request default launcher:', error);
    return false;
  }
}

export function openNormalLauncherSettings(): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    return nativeOpenHomeSettings();
  } catch (error) {
    console.warn('[LauncherService] Failed to open home settings:', error);
    return false;
  }
}

export function launchApplication(packageName: string): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    return nativeLaunchApp(packageName);
  } catch (error) {
    console.warn('[LauncherService] Failed to launch application:', packageName, error);
    return false;
  }
}

const AssistantActionsNative = NativeModules.NinjaAssistantActionsModule as
  | {
      openCamera?: (front: boolean, captureMode: string) => Promise<boolean>;
    }
  | undefined;

export async function openDeviceCamera(videoMode = false): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (AssistantActionsNative?.openCamera) {
      const ok = await AssistantActionsNative.openCamera(false, videoMode ? 'video' : 'photo');
      if (ok) return true;
    }
  } catch {}
  for (const pkg of [
    'com.motorola.camera3',
    'com.motorola.camera2',
    'com.google.android.GoogleCamera',
    'com.sec.android.app.camera',
    'com.android.camera2',
    'com.android.camera',
  ]) {
    if (launchApplication(pkg)) return true;
  }
  return false;
}

export async function openDevicePhotos(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  for (const pkg of [
    'com.google.android.apps.photos',
    'com.sec.android.gallery3d',
    'com.motorola.MotGallery2',
    'com.miui.gallery',
    'com.coloros.gallery3d',
    'com.android.gallery3d',
  ]) {
    if (launchApplication(pkg)) return true;
  }
  try {
    await Linking.openURL('content://media/internal/images/media');
    return true;
  } catch {
    return false;
  }
}

export async function openDevicePhone(): Promise<boolean> {
  try {
    await Linking.openURL('tel:');
    return true;
  } catch {
    return false;
  }
}

export async function openDeviceMessages(): Promise<boolean> {
  try {
    await Linking.openURL('sms:');
    return true;
  } catch {
    return false;
  }
}

export async function openDeviceContacts(): Promise<boolean> {
  if (Platform.OS === 'android') {
    for (const pkg of [
      'com.google.android.contacts',
      'com.samsung.android.app.contacts',
      'com.android.contacts',
    ]) {
      if (launchApplication(pkg)) return true;
    }
  }
  try {
    await Linking.openURL('content://contacts/people/');
    return true;
  } catch {
    return false;
  }
}

