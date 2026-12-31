import { voicePackManager, type VoicePackModule } from './voice-pack-manager';
import { formatCompactPackSize, getFriendlyPackMeta } from './voice-pack-labels';

export interface LanguageGreetingMeta {
  code: string;
  shortLabel: string;
  displayName: string;
  greetingText: string;
  greetingSpeak: string;
  placeholder: string;
  missingPackCopy: string;
  allReadyCopy: string;
  packLangId: string; // matches voice_pack_modules.language_id
}

export const LANGUAGE_GREETINGS: Record<string, LanguageGreetingMeta> = {
  auto: {
    code: 'auto',
    shortLabel: 'AUTO',
    displayName: 'Auto (EN + Indic)',
    greetingText: 'Hi! Speak or type in English, Tamil, Hindi & more.',
    greetingSpeak: 'Hi! Speak or type anytime.',
    placeholder: 'Type or tap mic to ask Kage…',
    missingPackCopy: 'Install an offline brain for faster replies without internet:',
    allReadyCopy: 'All set! Offline voice & AI are ready.',
    packLangId: 'en',
  },
  'en-IN': {
    code: 'en-IN',
    shortLabel: 'EN',
    displayName: 'English',
    greetingText: 'Hi! I’m Kage. What would you like to do?',
    greetingSpeak: 'Hi! I am Kage. What can I do for you?',
    placeholder: 'Type or tap mic to ask Kage…',
    missingPackCopy: 'Install these packs once for fast offline English voice & AI:',
    allReadyCopy: 'All set! Offline English voice & hearing are ready.',
    packLangId: 'en',
  },
  'ta-IN': {
    code: 'ta-IN',
    shortLabel: 'தமிழ்',
    displayName: 'Tamil',
    greetingText: 'வணக்கம்! (Vanakkam!) நான் காகே. என்ன செய்யலாம்?',
    greetingSpeak: 'வணக்கம்! நான் காகே. என்ன செய்யலாம்?',
    placeholder: 'தமிழில் அல்லது English-இல் தட்டச்சு செய்க…',
    missingPackCopy: 'தமிழில் ஆஃப்லைனில் கேட்க & பேச, ஒரு கிளிக்கில் இன்ஸ்டால் செய்க:',
    allReadyCopy: 'சூப்பர்! தமிழ் ஆஃப்லைன் குரல் தயார். வணக்கம்!',
    packLangId: 'ta',
  },
  'hi-IN': {
    code: 'hi-IN',
    shortLabel: 'हिन्दी',
    displayName: 'Hindi',
    greetingText: 'नमस्ते! (Namaste!) मैं कागे हूँ। क्या मदद करूँ?',
    greetingSpeak: 'नमस्ते! मैं कागे हूँ। क्या मदद करूँ?',
    placeholder: 'हिन्दी या English में टाइप करें…',
    missingPackCopy: 'ऑफ़लाइन हिन्दी आवाज़ और समझने के लिए एक क्लिक में इंस्टॉल करें:',
    allReadyCopy: 'तैयार! हिन्दी ऑफ़लाइन वॉइस सेट है। नमस्ते!',
    packLangId: 'hi',
  },
  'te-IN': {
    code: 'te-IN',
    shortLabel: 'తెలుగు',
    displayName: 'Telugu',
    greetingText: 'నమస్కారం! నేను కాగే. ఏమి చేయాలి?',
    greetingSpeak: 'నమస్కారం! నేను కాగే.',
    placeholder: 'తెలుగు లేదా English లో టైప్ చేయండి…',
    missingPackCopy: 'తెలుగు ఆఫ్‌లైన్ వాయిస్ కోసం ఒక క్లిక్‌తో ఇన్‌స్టాల్ చేయండి:',
    allReadyCopy: 'సిద్ధం! తెలుగు ఆఫ్‌లైన్ వాయిస్ రెడీ.',
    packLangId: 'te',
  },
  'ml-IN': {
    code: 'ml-IN',
    shortLabel: 'മലയാളം',
    displayName: 'Malayalam',
    greetingText: 'നമസ്കാരം! ഞാൻ കാഗേ. എന്താണ് സഹായം?',
    greetingSpeak: 'നമസ്കാരം! ഞാൻ കാഗേ.',
    placeholder: 'മലയാളത്തിൽ ടൈപ്പ് ചെയ്യുക…',
    missingPackCopy: 'മലയാളം ഓഫ്‌ലൈൻ വോയിസിനായി ഒറ്റ ക്ലിക്കിൽ ഇൻസ്റ്റാൾ ചെയ്യുക:',
    allReadyCopy: 'തയ്യാർ! മലയാളം ഓഫ്‌ലൈൻ വോയിസ് റെഡിയാണ്.',
    packLangId: 'ml',
  },
  'kn-IN': {
    code: 'kn-IN',
    shortLabel: 'ಕನ್ನಡ',
    displayName: 'Kannada',
    greetingText: 'ನಮಸ್ಕಾರ! ನಾನು ಕಾಗೇ. ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?',
    greetingSpeak: 'ನಮಸ್ಕಾರ! ನಾನು ಕಾಗೇ.',
    placeholder: 'ಕನ್ನಡದಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ…',
    missingPackCopy: 'ಕನ್ನಡ ಆಫ್‌ಲೈನ್ ಧ್ವನಿಗಾಗಿ ಒಂದೇ ಕ್ಲಿಕ್‌ನಲ್ಲಿ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ:',
    allReadyCopy: 'ಸಿದ್ಧವಾಗಿದೆ! ಕನ್ನಡ ಆಫ್‌ಲೈನ್ ಧ್ವನಿ ರೆಡಿ.',
    packLangId: 'kn',
  },
};

export function resolveLanguageGreeting(langCode?: string): LanguageGreetingMeta {
  if (!langCode) return LANGUAGE_GREETINGS.auto;
  const direct = LANGUAGE_GREETINGS[langCode];
  if (direct) return direct;
  const short = langCode.split('-')[0].toLowerCase();
  const byShort = Object.values(LANGUAGE_GREETINGS).find((g) => g.packLangId === short);
  return byShort || LANGUAGE_GREETINGS['en-IN'];
}

export interface MissingPackDisplay {
  module: VoicePackModule;
  title: string;
  sizeLabel: string;
}

export interface LanguageReadinessReport {
  meta: LanguageGreetingMeta;
  isFullyReady: boolean;
  missingPacks: MissingPackDisplay[];
  totalMissingBytes: number;
  totalMissingLabel: string;
  hasLocalBrain: boolean;
  hasStt: boolean;
  hasTts: boolean;
}

export async function checkLanguageReadiness(langCode: string): Promise<LanguageReadinessReport> {
  const meta = resolveLanguageGreeting(langCode);
  let modules: VoicePackModule[] = [];
  try {
    modules = await voicePackManager.getModules();
  } catch {
    modules = [];
  }

  const targetLang = meta.packLangId;
  const sttInstalled = modules.some(
    (m) => m.capability === 'stt' && m.status === 'installed' && (m.languageId === targetLang || m.id.includes(`-${targetLang}-`))
  );
  const ttsInstalled = modules.some(
    (m) => m.capability === 'tts' && m.status === 'installed' && (m.languageId === targetLang || m.id.includes(`-${targetLang}-`))
  );
  const llmInstalled = modules.some((m) => m.capability === 'llm' && m.status === 'installed');

  const missingModules: VoicePackModule[] = [];

  if (langCode !== 'auto') {
    if (!sttInstalled) {
      const candidate = modules.find(
        (m) => m.capability === 'stt' && m.status !== 'installed' && (m.languageId === targetLang || m.id.includes(`-${targetLang}-`))
      );
      if (candidate) missingModules.push(candidate);
    }
    if (!ttsInstalled) {
      const candidate = modules.find(
        (m) => m.capability === 'tts' && m.status !== 'installed' && (m.languageId === targetLang || m.id.includes(`-${targetLang}-`))
      );
      if (candidate) missingModules.push(candidate);
    }
  }

  if (!llmInstalled) {
    const lightBrain =
      modules.find((m) => m.capability === 'llm' && m.status !== 'installed' && m.id.includes('0.5b')) ||
      modules.find((m) => m.capability === 'llm' && m.status !== 'installed');
    if (lightBrain) missingModules.push(lightBrain);
  }

  const missingPacks: MissingPackDisplay[] = missingModules.map((mod) => {
    const friendly = getFriendlyPackMeta(mod);
    return {
      module: mod,
      title: friendly.title,
      sizeLabel: formatCompactPackSize(mod.sizeBytes),
    };
  });

  const totalMissingBytes = missingModules.reduce((acc, m) => acc + (m.sizeBytes || 0), 0);

  return {
    meta,
    isFullyReady: missingPacks.length === 0,
    missingPacks,
    totalMissingBytes,
    totalMissingLabel: formatCompactPackSize(totalMissingBytes),
    hasLocalBrain: llmInstalled,
    hasStt: sttInstalled,
    hasTts: ttsInstalled,
  };
}
