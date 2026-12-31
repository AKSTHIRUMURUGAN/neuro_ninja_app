import { NativeModules, Platform } from 'react-native';
import { getDatabase } from '@/services/database/database';
import { hasIndicScript, transliterateIndicToLatin } from '@/services/ai/indic-translator';
import {
  getTranslateLanguage,
  TRANSLATE_LANGUAGES,
  type TranslateLangCode,
  type TranslationHistoryItem,
  type VoiceSupportInfo,
} from './translate-types';

interface NativeTranslateBridge {
  isLanguageSupported(code: string): Promise<boolean>;
  identifyLanguage(text: string): Promise<{ code: string; confidence: number }>;
  getDownloadedModels(): Promise<string[]>;
  downloadModel(source: string, target: string, allowCellular: boolean): Promise<boolean>;
  deleteModel(code: string): Promise<boolean>;
  translate(text: string, source: string, target: string): Promise<string>;
  getVoiceSupport(localeTag: string): Promise<VoiceSupportInfo>;
  startListening(localeTag: string): Promise<{ isTrueOffline: boolean }>;
  stopListening(): Promise<boolean>;
  speak(text: string, localeTag: string): Promise<boolean>;
  stopSpeaking(): Promise<boolean>;
  openTtsInstallSettings(): Promise<boolean>;
}

const NativeTranslate = NativeModules.NinjaTranslateModule as NativeTranslateBridge | undefined;
const MAX_HISTORY_ROWS = 500;

function normalizeLang(raw: string): TranslateLangCode {
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  if (TRANSLATE_LANGUAGES.some((l) => l.code === base)) {
    return base as TranslateLangCode;
  }
  return 'en';
}

export class TranslateError extends Error {
  code: string;
  missingLangs?: string[];
  constructor(code: string, message: string, missingLangs?: string[]) {
    super(message);
    this.code = code;
    this.missingLangs = missingLangs;
  }
}

export const translationService = {
  isNativeAvailable(): boolean {
    return Platform.OS === 'android' && Boolean(NativeTranslate?.translate);
  },

  isLanguageSupported(code: string): boolean {
    return getTranslateLanguage(code).mlkitSupported;
  },

  getTransliterationHint(text: string): string {
    return hasIndicScript(text) ? transliterateIndicToLatin(text).trim() : '';
  },

  async identifyLanguage(text: string): Promise<{ code: TranslateLangCode | 'und'; confidence: number }> {
    const clean = text.trim();
    if (!clean) return { code: 'und', confidence: 0 };
    if (this.isNativeAvailable()) {
      try {
        const res = await NativeTranslate!.identifyLanguage(clean);
        const norm = res.code.toLowerCase();
        if (TRANSLATE_LANGUAGES.some((l) => l.code === norm)) {
          return { code: norm as TranslateLangCode, confidence: res.confidence };
        }
      } catch {}
    }
    // Lightweight Unicode script fallback for JS/iOS/missing native module
    if (/[\u0B80-\u0BFF]/.test(clean)) return { code: 'ta', confidence: 0.9 };
    if (/[\u0900-\u097F]/.test(clean)) return { code: 'hi', confidence: 0.85 };
    if (/[\u0C00-\u0C7F]/.test(clean)) return { code: 'te', confidence: 0.9 };
    if (/[\u0C80-\u0CFF]/.test(clean)) return { code: 'kn', confidence: 0.9 };
    if (/[\u0980-\u09FF]/.test(clean)) return { code: 'bn', confidence: 0.9 };
    if (/[\u0D00-\u0D7F]/.test(clean)) return { code: 'ml', confidence: 0.9 };
    return { code: 'en', confidence: 0.7 };
  },

  async getDownloadedModels(): Promise<TranslateLangCode[]> {
    if (!this.isNativeAvailable()) return [];
    try {
      const models = await NativeTranslate!.getDownloadedModels();
      const valid = models.map((m) => normalizeLang(m));
      const db = await getDatabase();
      const now = Date.now();
      for (const code of TRANSLATE_LANGUAGES.filter((l) => l.mlkitSupported).map((l) => l.code)) {
        const status = valid.includes(code) ? 'installed' : 'not_installed';
        await db.runAsync(
          `INSERT INTO translation_models (lang_code, status, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(lang_code) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
          [code, status, now]
        );
      }
      return valid;
    } catch {
      return [];
    }
  },

  async downloadModel(
    source: TranslateLangCode,
    target: TranslateLangCode,
    allowCellular = false
  ): Promise<boolean> {
    if (!this.isNativeAvailable()) {
      throw new TranslateError('NATIVE_UNAVAILABLE', 'Offline ML Kit translation requires the Android dev build.');
    }
    if (!this.isLanguageSupported(source)) {
      throw new TranslateError('UNSUPPORTED_LANGUAGE', `${getTranslateLanguage(source).label} is not supported by ML Kit yet.`);
    }
    if (!this.isLanguageSupported(target)) {
      throw new TranslateError('UNSUPPORTED_LANGUAGE', `${getTranslateLanguage(target).label} is not supported by ML Kit yet.`);
    }
    const ok = await NativeTranslate!.downloadModel(source, target, allowCellular);
    await this.getDownloadedModels();
    return ok;
  },

  async deleteModel(code: TranslateLangCode): Promise<boolean> {
    if (!this.isNativeAvailable()) return false;
    const ok = await NativeTranslate!.deleteModel(code);
    await this.getDownloadedModels();
    return ok;
  },

  async translate(
    text: string,
    source: TranslateLangCode,
    target: TranslateLangCode,
    opts?: { saveHistory?: boolean }
  ): Promise<string> {
    const clean = text.trim();
    if (!clean) return '';
    if (source === target) return clean;
    if (!this.isNativeAvailable()) {
      throw new TranslateError('NATIVE_UNAVAILABLE', 'Rebuild the Android app to enable on-device ML Kit translation.');
    }
    if (!this.isLanguageSupported(source)) {
      throw new TranslateError('UNSUPPORTED_LANGUAGE', `${getTranslateLanguage(source).label} is not supported by ML Kit yet.`);
    }
    if (!this.isLanguageSupported(target)) {
      throw new TranslateError('UNSUPPORTED_LANGUAGE', `${getTranslateLanguage(target).label} is not supported by ML Kit yet.`);
    }

    try {
      const result = await NativeTranslate!.translate(clean, source, target);
      if (opts?.saveHistory !== false && result.trim()) {
        await this.addHistory(source, target, clean, result.trim());
      }
      return result;
    } catch (err: any) {
      const code = String(err?.code || 'TRANSLATION_FAILED');
      const msg = String(err?.message || 'Translation failed');
      const missing =
        code === 'MODEL_NOT_DOWNLOADED'
          ? msg.replace(/^MODEL_NOT_DOWNLOADED:/, '').split(',').filter(Boolean)
          : undefined;
      throw new TranslateError(code, msg, missing);
    }
  },

  async getVoiceSupport(lang: TranslateLangCode): Promise<VoiceSupportInfo> {
    if (!this.isNativeAvailable()) {
      return { onDeviceAsrAvailable: false, ttsStatus: 'unsupported' };
    }
    try {
      return await NativeTranslate!.getVoiceSupport(getTranslateLanguage(lang).localeTag);
    } catch {
      return { onDeviceAsrAvailable: false, ttsStatus: 'unsupported' };
    }
  },

  async startListening(lang: TranslateLangCode): Promise<{ isTrueOffline: boolean }> {
    if (!this.isNativeAvailable()) {
      throw new TranslateError('NATIVE_UNAVAILABLE', 'Voice translation requires the Android dev build.');
    }
    return NativeTranslate!.startListening(getTranslateLanguage(lang).localeTag);
  },

  async stopListening(): Promise<void> {
    if (!this.isNativeAvailable()) return;
    await NativeTranslate!.stopListening().catch(() => {});
  },

  async speak(text: string, lang: TranslateLangCode): Promise<boolean> {
    if (!this.isNativeAvailable()) return false;
    return NativeTranslate!.speak(text, getTranslateLanguage(lang).localeTag);
  },

  async stopSpeaking(): Promise<void> {
    if (!this.isNativeAvailable()) return;
    await NativeTranslate!.stopSpeaking().catch(() => {});
  },

  async openTtsInstallSettings(): Promise<boolean> {
    if (!this.isNativeAvailable()) return false;
    return NativeTranslate!.openTtsInstallSettings().catch(() => false);
  },

  async addHistory(
    sourceLang: TranslateLangCode,
    targetLang: TranslateLangCode,
    sourceText: string,
    translatedText: string
  ): Promise<void> {
    const db = await getDatabase();
    const id = `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await db.runAsync(
      `INSERT INTO translation_history (id, source_lang, target_lang, source_text, translated_text, is_favorite, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
      [id, sourceLang, targetLang, sourceText, translatedText, Date.now()]
    );
    await db.runAsync(
      `DELETE FROM translation_history
       WHERE is_favorite = 0 AND id NOT IN (
         SELECT id FROM translation_history ORDER BY created_at DESC LIMIT ?
       )`,
      [MAX_HISTORY_ROWS]
    );
  },

  async getHistory(favoritesOnly = false): Promise<TranslationHistoryItem[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      id: string;
      source_lang: string;
      target_lang: string;
      source_text: string;
      translated_text: string;
      is_favorite: number;
      created_at: number;
    }>(
      favoritesOnly
        ? `SELECT * FROM translation_history WHERE is_favorite = 1 ORDER BY created_at DESC LIMIT 100`
        : `SELECT * FROM translation_history ORDER BY created_at DESC LIMIT 100`
    );
    return rows.map((r) => ({
      id: r.id,
      sourceLang: normalizeLang(r.source_lang),
      targetLang: normalizeLang(r.target_lang),
      sourceText: r.source_text,
      translatedText: r.translated_text,
      isFavorite: r.is_favorite === 1,
      createdAt: r.created_at,
    }));
  },

  async toggleFavorite(id: string, isFavorite: boolean): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(`UPDATE translation_history SET is_favorite = ? WHERE id = ?`, [
      isFavorite ? 1 : 0,
      id,
    ]);
  },

  async deleteHistoryItem(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(`DELETE FROM translation_history WHERE id = ?`, [id]);
  },

  async getPref(key: string, fallback: string): Promise<string> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM translation_prefs WHERE key = ?`,
      [key]
    );
    return row?.value ?? fallback;
  },

  async setPref(key: string, value: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO translation_prefs (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value]
    );
  },
};
