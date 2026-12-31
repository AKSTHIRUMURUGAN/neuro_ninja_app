import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { Platform } from 'react-native';
import { assistantController } from './assistant-controller';
import { voicePackManager } from './voice-pack-manager';

const BOOTSTRAP_FLAG_KEY = '@nn_core_voice_bootstrapped_v1';
const CORE_PACK_IDS = ['vad-silero-v1', 'oww-en-v1'] as const;

let bootstrapPromise: Promise<boolean> | null = null;

export type CoreVoiceProgressListener = (state: {
  running: boolean;
  ready: boolean;
  progressPct: number;
}) => void;

const listeners = new Set<CoreVoiceProgressListener>();

function emitProgress(running: boolean, ready: boolean, progressPct: number): void {
  listeners.forEach((fn) => {
    try {
      fn({ running, ready, progressPct });
    } catch {}
  });
}

export function subscribeCoreVoiceBootstrap(fn: CoreVoiceProgressListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Silently ensures Smart Pause Detection (`vad-silero-v1`, ~2 MB) and
 * openWakeWord (`oww-en-v1`, ~3.5 MB) are installed on Android when online.
 * Safe to call multiple times (single-flight lock; never throws).
 */
export function bootstrapCoreVoicePacks(): Promise<boolean> {
  if (Platform.OS !== 'android') return Promise.resolve(false);
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    try {
      const mods = await voicePackManager.getModules();
      const missing = CORE_PACK_IDS.filter((id) => {
        const mod = mods.find((m) => m.id === id);
        return mod && mod.status !== 'installed';
      });

      if (missing.length === 0) {
        await AsyncStorage.setItem(BOOTSTRAP_FLAG_KEY, '1').catch(() => {});
        void assistantController.armWakeWord();
        emitProgress(false, true, 100);
        return true;
      }

      const net = await Network.getNetworkStateAsync().catch(() => null);
      if (!net || net.isConnected === false || net.isInternetReachable === false) {
        emitProgress(false, false, 0);
        return false;
      }

      emitProgress(true, false, 5);
      for (let i = 0; i < missing.length; i++) {
        const id = missing[i];
        const basePct = Math.round((i / missing.length) * 100);
        try {
          await voicePackManager.installModule(id, undefined, (pct) => {
            const overall = Math.min(99, Math.round(basePct + pct / missing.length));
            emitProgress(true, false, overall);
          });
        } catch {
          // Silently abort on offline/error; will retry cleanly next launch or Step 2
          emitProgress(false, false, 0);
          return false;
        }
      }

      await AsyncStorage.setItem(BOOTSTRAP_FLAG_KEY, '1').catch(() => {});
      void assistantController.armWakeWord();
      emitProgress(false, true, 100);
      return true;
    } catch {
      emitProgress(false, false, 0);
      return false;
    } finally {
      bootstrapPromise = null;
    }
  })();

  return bootstrapPromise;
}
