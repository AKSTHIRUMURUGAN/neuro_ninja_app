import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { voiceBridge } from '../finance/native-finance-bridge';
import { voicePackManager } from './voice-pack-manager';
import { normalizeVoiceTranscript } from './voice-normalizer';

export type VoiceEngineTier = 'offline_lang' | 'offline_base' | 'os' | 'cloud';
export type SttPreferenceMode = 'hybrid_best' | 'strict_offline';
export type SttLanguageMode = 'auto' | 'en' | 'ta' | 'hi' | 'te' | 'ml' | 'kn';

const STT_PREF_KEY = '@nn_voice_stt_mode';
const STT_LANG_MODE_KEY = '@nn_stt_language_mode_v1';

export function resolveWhisperLanguageCode(mode: SttLanguageMode): string {
  return mode === 'auto' ? '' : mode;
}

export function detectTranscriptScriptLanguage(text: string): 'ta' | 'hi' | 'te' | 'ml' | 'kn' | 'en' {
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  return 'en';
}

export interface SpeakOptions {
  lang?: string;
  rate?: number;
  pitch?: number;
  speakerId?: number;
  allowCloudFallback?: boolean;
}

export interface ListenOptions {
  lang?: string;
  onPartial?: (text: string) => void;
  allowCloudFallback?: boolean;
}

export interface VoiceListenResult {
  text: string;
  engine: VoiceEngineTier;
  latencyMs: number;
}

export interface CloudVoiceFallback {
  stt?: (lang: string) => Promise<string>;
  tts?: (text: string, lang: string) => Promise<void>;
}

const OfflineSpeechNative = NativeModules.NinjaOfflineSpeechModule as
  | {
      speakOffline: (
        text: string,
        ttsDir: string,
        speed: number,
        speakerId: number
      ) => Promise<boolean>;
      stopSpeaking: () => Promise<boolean>;
      setSttLanguage?: (language: string) => Promise<boolean>;
      startOfflineListening: (sttDir: string, vadModelPath: string | null) => Promise<string>;
      stopOfflineListening: () => Promise<boolean>;
      startWakeWordListening: (kwsDir: string, vadModelPath: string | null) => Promise<boolean>;
      stopWakeWordListening: () => Promise<boolean>;
      warmUpModels?: (ttsDir: string | null, sttDir: string | null) => Promise<boolean>;
      requestAssistantAudioFocus?: () => Promise<boolean>;
      abandonAssistantAudioFocus?: () => Promise<boolean>;
      startBargeInMonitor?: (vadModelPath: string | null) => Promise<boolean>;
      stopBargeInMonitor?: () => Promise<boolean>;
      isHeadsetConnected?: () => Promise<boolean>;
      setCommunicationAudioMode?: (enabled: boolean) => Promise<boolean>;
      setBackgroundWakeWordService?: (enabled: boolean) => Promise<boolean>;
      openBatteryOptimizationSettings?: () => Promise<boolean>;
      setWakeWordSensitivity?: (threshold: number) => Promise<boolean>;
      setWakeWordMode?: (mode: string) => Promise<boolean>;
      recordCustomWakeSample?: (
        owwDir: string,
        durationMs: number
      ) => Promise<{ embeddingJson: string; rmsPct: number }>;
      recordRoomNoiseCalibration?: (
        owwDir: string,
        durationMs: number
      ) => Promise<{ negSamplesJson: string; bgMeanJson: string; rmsPct: number }>;
      saveCustomWakeProfile?: (
        owwDir: string,
        phrase: string,
        samplesJson: string,
        negSamplesJson: string | null,
        bgMeanJson: string | null,
        append: boolean
      ) => Promise<number>;
      getCustomWakeProfile?: (
        owwDir: string
      ) => Promise<{
        phrase: string;
        sampleCount: number;
        maxSamples?: number;
        hasNoiseCalibration?: boolean;
      } | null>;
      clearCustomWakeProfile?: (owwDir: string) => Promise<boolean>;
      playWakeChime?: () => Promise<boolean>;
      setIgnoreDeviceMediaAudio?: (enabled: boolean) => Promise<boolean>;
    }
  | undefined;

class UnifiedVoiceService {
  private cloudFallback: CloudVoiceFallback = {};

  registerCloudFallback(handler: CloudVoiceFallback): void {
    this.cloudFallback = handler;
  }

  /**
   * 4-Tier Progressive TTS:
   * Tier 1: Language-specific sherpa-onnx TTS (tts-<lang>)
   * Tier 2: Compact shared English TTS fallback (tts-en-in, for EN text)
   * Tier 3: Zero-download OS TTS (expo-speech)
   * Tier 4: Optional opt-in Cloud TTS
   */
  async speak(text: string, opts: SpeakOptions = {}): Promise<VoiceEngineTier> {
    const clean = text.trim();
    if (!clean) return 'os';

    const rate = opts.rate ?? 1.0;
    const speakerId = opts.speakerId ?? 0;
    const targetLang = (opts.lang || (await voicePackManager.getActiveLanguageId())).toLowerCase();

    if (Platform.OS === 'android' && OfflineSpeechNative) {
      // Safety guard: only invoke Tier-1 sherpa-onnx offline TTS for verified packs.
      // Indic MMS VITS packs (e.g. tts-ta-in) with CRLF tokens.txt or missing sherpa metadata
      // can trigger a native C++ exit(-1) (uncatchable EXIT_SELF) inside sherpa-onnx.
      // Route them cleanly to Android OS TextToSpeech (Tier 3) for crisp, zero-crash Indic speech!
      const isIndicOfflineTts =
        targetLang.startsWith('ta') ||
        targetLang.startsWith('hi') ||
        targetLang.startsWith('te') ||
        targetLang.startsWith('ml') ||
        targetLang.startsWith('kn');

      if (!isIndicOfflineTts) {
        // Tier 1: Language-specific offline TTS
        try {
          const langTtsDir = await voicePackManager.getInstalledDir(`tts-${targetLang}`);
          if (langTtsDir) {
            await OfflineSpeechNative.speakOffline(clean, langTtsDir, rate, speakerId);
            return 'offline_lang';
          }
        } catch (e) {
          console.warn('[VoiceService] Tier-1 TTS failed, trying fallback:', e);
        }
      }

      // Tier 2: Compact shared English TTS fallback for Latin-script prompts
      if (targetLang !== 'en-in' && /^[\x00-\x7F\s₹$%.,!?0-9]+$/.test(clean)) {
        try {
          const baseTtsDir = await voicePackManager.getInstalledDir('tts-en-in');
          if (baseTtsDir) {
            await OfflineSpeechNative.speakOffline(clean, baseTtsDir, rate, speakerId);
            return 'offline_base';
          }
        } catch (e) {
          console.warn('[VoiceService] Tier-2 TTS failed, falling back to OS:', e);
        }
      }
    }

    // Tier 3: Zero-download OS Speech (wait until TextToSpeech actually finishes speaking)
    try {
      await new Promise<void>((resolve) => {
        let settled = false;
        let pollTimer: ReturnType<typeof setInterval> | null = null;
        let maxTimer: ReturnType<typeof setTimeout> | null = null;
        const done = () => {
          if (!settled) {
            settled = true;
            if (pollTimer) clearInterval(pollTimer);
            if (maxTimer) clearTimeout(maxTimer);
            resolve();
          }
        };
        Speech.speak(clean, {
          language: opts.lang || 'en-IN',
          rate,
          pitch: opts.pitch ?? 1.0,
          onDone: done,
          onStopped: done,
          onError: done,
        });
        // Guard against missed onDone by polling Speech.isSpeakingAsync() after initial startup
        const minWait = Math.max(1800, clean.length * 85);
        setTimeout(() => {
          if (settled) return;
          pollTimer = setInterval(() => {
            void Speech.isSpeakingAsync()
              .then((speaking) => {
                if (!speaking) done();
              })
              .catch(() => done());
          }, 220);
        }, minWait);
        maxTimer = setTimeout(done, Math.max(6000, clean.length * 160));
      });
      return 'os';
    } catch (e) {
      if (opts.allowCloudFallback && this.cloudFallback.tts) {
        await this.cloudFallback.tts(clean, opts.lang || 'en-IN');
        return 'cloud';
      }
      throw e;
    }
  }

  async stopSpeaking(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative) {
      try {
        await OfflineSpeechNative.stopSpeaking();
      } catch {}
    }
    try {
      await Speech.stop();
    } catch {}
  }

  async getSttMode(): Promise<SttPreferenceMode> {
    try {
      const saved = await AsyncStorage.getItem(STT_PREF_KEY);
      return saved === 'strict_offline' ? 'strict_offline' : 'hybrid_best';
    } catch {
      return 'hybrid_best';
    }
  }

  async setSttMode(mode: SttPreferenceMode): Promise<void> {
    await AsyncStorage.setItem(STT_PREF_KEY, mode).catch(() => {});
  }

  async getSttLanguageMode(): Promise<SttLanguageMode> {
    try {
      const saved = await AsyncStorage.getItem(STT_LANG_MODE_KEY);
      if (
        saved === 'auto' ||
        saved === 'en' ||
        saved === 'ta' ||
        saved === 'hi' ||
        saved === 'te' ||
        saved === 'ml' ||
        saved === 'kn'
      ) {
        return saved;
      }
      return 'auto';
    } catch {
      return 'auto';
    }
  }

  async setSttLanguageMode(mode: SttLanguageMode): Promise<void> {
    await AsyncStorage.setItem(STT_LANG_MODE_KEY, mode).catch(() => {});
    if (Platform.OS === 'android' && OfflineSpeechNative?.setSttLanguage) {
      await OfflineSpeechNative.setSttLanguage(resolveWhisperLanguageCode(mode)).catch(() => {});
    }
  }

  /**
   * Progressive STT with Hybrid Best (OS SpeechRecognizer en-IN + offline Sherpa-ONNX fallback)
   * and phonetic post-STT domain normalization.
   */
  async startListening(opts: ListenOptions = {}): Promise<VoiceListenResult> {
    // Hard guard: never open STT mic while TTS is still speaking out of the speaker
    try {
      const stillSpeaking = await Speech.isSpeakingAsync();
      if (stillSpeaking) {
        await this.stopSpeaking();
        await new Promise((r) => setTimeout(r, 320));
      }
    } catch {}

    const t0 = Date.now();
    const activeLang = opts.lang || (await voicePackManager.getActiveLanguageId());
    const langKey = activeLang.toLowerCase();
    const sttMode = await this.getSttMode();

    const tryOsSpeech = async (): Promise<VoiceListenResult | null> => {
      const emitter = voiceBridge.getEmitter();
      const sub =
        emitter && opts.onPartial
          ? emitter.addListener('NinjaVoicePartial', (e: { value?: string }) => {
              if (e?.value) opts.onPartial?.(normalizeVoiceTranscript(e.value));
            })
          : null;
      try {
        const rawText = await voiceBridge.startListening(activeLang);
        const text = normalizeVoiceTranscript(rawText);
        if (text) {
          return { text, engine: 'os', latencyMs: Date.now() - t0 };
        }
        return null;
      } catch {
        return null;
      } finally {
        sub?.remove();
      }
    };

    const tryOfflineSpeech = async (): Promise<VoiceListenResult | null> => {
      if (Platform.OS !== 'android' || !OfflineSpeechNative) return null;
      const vadPath = await voicePackManager.getSharedVadPath();
      const sttLangMode = await this.getSttLanguageMode();
      const whisperLang = resolveWhisperLanguageCode(sttLangMode);
      try {
        await OfflineSpeechNative.setSttLanguage?.(whisperLang);
      } catch {}

      const langSttDir = await voicePackManager.getInstalledDir(`stt-${langKey}`);
      if (langSttDir) {
        try {
          const rawText = await OfflineSpeechNative.startOfflineListening(langSttDir, vadPath);
          return { text: normalizeVoiceTranscript(rawText), engine: 'offline_lang', latencyMs: Date.now() - t0 };
        } catch (e) {
          console.warn('[VoiceService] Tier-1 STT failed, trying Tier-2 base:', e);
        }
      }

      const baseSttDir = await voicePackManager.getInstalledDir('stt-base-multilingual');
      if (baseSttDir) {
        try {
          const rawText = await OfflineSpeechNative.startOfflineListening(baseSttDir, vadPath);
          return { text: normalizeVoiceTranscript(rawText), engine: 'offline_base', latencyMs: Date.now() - t0 };
        } catch (e) {
          console.warn('[VoiceService] Tier-2 STT failed:', e);
        }
      }
      return null;
    };

    if (sttMode === 'hybrid_best') {
      const osRes = await tryOsSpeech();
      if (osRes) return osRes;
      const offRes = await tryOfflineSpeech();
      if (offRes) return offRes;
    } else {
      const offRes = await tryOfflineSpeech();
      if (offRes) return offRes;
      const osRes = await tryOsSpeech();
      if (osRes) return osRes;
    }

    if (opts.allowCloudFallback && this.cloudFallback.stt) {
      const rawText = await this.cloudFallback.stt(activeLang);
      return { text: normalizeVoiceTranscript(rawText), engine: 'cloud', latencyMs: Date.now() - t0 };
    }

    throw new Error('Could not recognize speech. Please try again.');
  }

  async stopListening(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative) {
      try {
        await OfflineSpeechNative.stopOfflineListening();
      } catch {}
    }
    try {
      await voiceBridge.stopListening();
    } catch {}
  }

  async cancelListening(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative) {
      try {
        await OfflineSpeechNative.stopOfflineListening();
      } catch {}
    }
    try {
      await voiceBridge.cancelListening();
    } catch {}
  }

  getOfflineEmitter(): NativeEventEmitter | null {
    if (Platform.OS !== 'android' || !OfflineSpeechNative) return null;
    return new NativeEventEmitter(NativeModules.NinjaOfflineSpeechModule);
  }

  async startWakeWordListening(onDetected: (keyword: string) => void): Promise<() => void> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.startWakeWordListening) {
      return () => {};
    }
    const kwsDir = await voicePackManager.getWakeWordDir();
    if (!kwsDir) {
      return () => {};
    }
    const vadPath = await voicePackManager.getSharedVadPath();
    const emitter = new NativeEventEmitter(NativeModules.NinjaOfflineSpeechModule);
    const sub = emitter.addListener(
      'NinjaWakeWordDetected',
      (evt: { value?: string }) => {
        onDetected(evt?.value || 'HI NEURO NINJA');
      }
    );

    try {
      await OfflineSpeechNative.startWakeWordListening(kwsDir, vadPath);
    } catch (e) {
      console.warn('[VoiceService] Wake-word start skipped:', e);
    }

    return () => {
      sub.remove();
      void this.stopWakeWordListening();
    };
  }

  async stopWakeWordListening(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.stopWakeWordListening) {
      try {
        await OfflineSpeechNative.stopWakeWordListening();
      } catch {}
    }
  }

  async warmUp(langId?: string): Promise<void> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.warmUpModels) return;
    const lang = (langId || (await voicePackManager.getActiveLanguageId())).toLowerCase();
    const ttsDir =
      (await voicePackManager.getInstalledDir(`tts-${lang}`)) ||
      (await voicePackManager.getInstalledDir('tts-en-in'));
    const sttDir =
      (await voicePackManager.getInstalledDir(`stt-${lang}`)) ||
      (await voicePackManager.getInstalledDir('stt-base-multilingual'));
    try {
      await OfflineSpeechNative.warmUpModels(ttsDir, sttDir);
    } catch {}
  }

  async requestAudioFocus(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.requestAssistantAudioFocus) {
      try {
        await OfflineSpeechNative.requestAssistantAudioFocus();
      } catch {}
    }
  }

  async abandonAudioFocus(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.abandonAssistantAudioFocus) {
      try {
        await OfflineSpeechNative.abandonAssistantAudioFocus();
      } catch {}
    }
  }

  async startBargeInMonitor(onBargeIn: () => void): Promise<() => void> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.startBargeInMonitor) {
      return () => {};
    }
    const vadPath = await voicePackManager.getSharedVadPath();
    const emitter = new NativeEventEmitter(NativeModules.NinjaOfflineSpeechModule);
    const sub = emitter.addListener('NinjaBargeInDetected', () => {
      onBargeIn();
    });
    try {
      await OfflineSpeechNative.startBargeInMonitor(vadPath);
    } catch {}
    return () => {
      sub.remove();
      void this.stopBargeInMonitor();
    };
  }

  async stopBargeInMonitor(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.stopBargeInMonitor) {
      try {
        await OfflineSpeechNative.stopBargeInMonitor();
      } catch {}
    }
  }

  async isHeadsetConnected(): Promise<boolean> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.isHeadsetConnected) return false;
    try {
      return await OfflineSpeechNative.isHeadsetConnected();
    } catch {
      return false;
    }
  }

  async setCommunicationAudioMode(enabled: boolean): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.setCommunicationAudioMode) {
      try {
        await OfflineSpeechNative.setCommunicationAudioMode(enabled);
      } catch {}
    }
  }

  async setBackgroundWakeWordService(enabled: boolean): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.setBackgroundWakeWordService) {
      try {
        await OfflineSpeechNative.setBackgroundWakeWordService(enabled);
      } catch {}
    }
  }

  async openBatteryOptimizationSettings(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.openBatteryOptimizationSettings) {
      try {
        await OfflineSpeechNative.openBatteryOptimizationSettings();
      } catch {}
    }
  }

  async setWakeWordSensitivity(threshold: number): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.setWakeWordSensitivity) {
      try {
        await OfflineSpeechNative.setWakeWordSensitivity(threshold);
      } catch {}
    }
  }

  async setWakeWordMode(mode: 'auto' | 'builtin' | 'custom' | 'both'): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.setWakeWordMode) {
      try {
        await OfflineSpeechNative.setWakeWordMode(mode);
      } catch {}
    }
  }

  async recordCustomWakeSample(
    owwDir: string,
    durationMs = 1900
  ): Promise<{ embeddingJson: string; rmsPct: number }> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.recordCustomWakeSample) {
      throw new Error('Custom mic wake-word training is supported on Android native builds.');
    }
    return OfflineSpeechNative.recordCustomWakeSample(owwDir, durationMs);
  }

  async recordRoomNoiseCalibration(
    owwDir: string,
    durationMs = 2000
  ): Promise<{ negSamplesJson: string; bgMeanJson: string; rmsPct: number }> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.recordRoomNoiseCalibration) {
      throw new Error('Room noise calibration is supported on Android native builds.');
    }
    return OfflineSpeechNative.recordRoomNoiseCalibration(owwDir, durationMs);
  }

  async saveCustomWakeProfile(
    owwDir: string,
    phrase: string,
    samples: number[][],
    options?: {
      negSamplesJson?: string | null;
      bgMeanJson?: string | null;
      append?: boolean;
    }
  ): Promise<number> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.saveCustomWakeProfile) {
      return 0;
    }
    return OfflineSpeechNative.saveCustomWakeProfile(
      owwDir,
      phrase,
      JSON.stringify(samples),
      options?.negSamplesJson ?? null,
      options?.bgMeanJson ?? null,
      Boolean(options?.append)
    );
  }

  async getCustomWakeProfile(
    owwDir: string
  ): Promise<{
    phrase: string;
    sampleCount: number;
    maxSamples?: number;
    hasNoiseCalibration?: boolean;
  } | null> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.getCustomWakeProfile) {
      return null;
    }
    try {
      return await OfflineSpeechNative.getCustomWakeProfile(owwDir);
    } catch {
      return null;
    }
  }

  async clearCustomWakeProfile(owwDir: string): Promise<boolean> {
    if (Platform.OS !== 'android' || !OfflineSpeechNative?.clearCustomWakeProfile) {
      return false;
    }
    try {
      return await OfflineSpeechNative.clearCustomWakeProfile(owwDir);
    } catch {
      return false;
    }
  }

  async playWakeChime(): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.playWakeChime) {
      try {
        await OfflineSpeechNative.playWakeChime();
      } catch {}
    }
  }

  async setIgnoreDeviceMediaAudio(enabled: boolean): Promise<void> {
    if (Platform.OS === 'android' && OfflineSpeechNative?.setIgnoreDeviceMediaAudio) {
      try {
        await OfflineSpeechNative.setIgnoreDeviceMediaAudio(enabled);
      } catch {}
    }
  }
}

export const voiceService = new UnifiedVoiceService();
