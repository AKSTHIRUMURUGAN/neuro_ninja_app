export type TranslateLangCode = 'en' | 'ta' | 'hi' | 'te' | 'kn' | 'bn' | 'ml';

export interface TranslateLanguageInfo {
  code: TranslateLangCode;
  label: string;
  nativeLabel: string;
  localeTag: string;
  mlkitSupported: boolean;
  approxSizeMb: number;
  fallbackNote?: string;
}

export const TRANSLATE_LANGUAGES: TranslateLanguageInfo[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', localeTag: 'en-IN', mlkitSupported: true, approxSizeMb: 30 },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', localeTag: 'ta-IN', mlkitSupported: true, approxSizeMb: 30 },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', localeTag: 'hi-IN', mlkitSupported: true, approxSizeMb: 30 },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', localeTag: 'te-IN', mlkitSupported: true, approxSizeMb: 30 },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', localeTag: 'kn-IN', mlkitSupported: true, approxSizeMb: 30 },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', localeTag: 'bn-IN', mlkitSupported: true, approxSizeMb: 30 },
  {
    code: 'ml',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    localeTag: 'ml-IN',
    mlkitSupported: false,
    approxSizeMb: 333,
    fallbackNote: 'Not supported by ML Kit yet. Planned as an optional future IndicTrans2 download pack.',
  },
];

export type TranslateErrorCode =
  | 'UNSUPPORTED_LANGUAGE'
  | 'MODEL_NOT_DOWNLOADED'
  | 'NATIVE_UNAVAILABLE'
  | 'TRANSLATION_FAILED';

export interface VoiceSupportInfo {
  onDeviceAsrAvailable: boolean;
  ttsStatus: 'available' | 'missing_data' | 'unsupported';
}

export interface TranslationHistoryItem {
  id: string;
  sourceLang: TranslateLangCode;
  targetLang: TranslateLangCode;
  sourceText: string;
  translatedText: string;
  isFavorite: boolean;
  createdAt: number;
}

export function getTranslateLanguage(code: string): TranslateLanguageInfo {
  const norm = code.trim().toLowerCase().split(/[-_]/)[0];
  return TRANSLATE_LANGUAGES.find((l) => l.code === norm) ?? TRANSLATE_LANGUAGES[0];
}
