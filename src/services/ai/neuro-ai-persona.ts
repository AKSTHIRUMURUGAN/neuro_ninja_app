import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CharacterMode } from './ai-memory';
import { setPersonalityMode, type KagePersonalityMode } from './roast-mode-service';

export type MascotTone = 'strict_sensei' | 'friendly_buddy' | 'hype_coach' | 'calm_monk';
export type CompanionPersonalityId =
  | 'friendly'
  | 'roast'
  | 'sensei'
  | 'coach'
  | 'calm'
  | 'savage';

export interface CompanionPersonalityPreset {
  id: CompanionPersonalityId;
  label: string;
  badge: string;
  emoji: string;
  description: string;
  sampleLine: string;
  tone: MascotTone;
  roastMode: KagePersonalityMode;
  characterMode: CharacterMode;
}

export const PERSONALITY_PRESETS: CompanionPersonalityPreset[] = [
  {
    id: 'friendly',
    label: 'Friendly',
    badge: 'Warm',
    emoji: '😊',
    description: 'Supportive, kind everyday buddy.',
    sampleLine: "You've got this — let's knock out one small step.",
    tone: 'friendly_buddy',
    roastMode: 'soft',
    characterMode: 'friendly_companion',
  },
  {
    id: 'roast',
    label: 'Roast',
    badge: 'Playful',
    emoji: '😏',
    description: 'Witty banter that pushes you with humor.',
    sampleLine: 'Opening Reels again? Your homework says hi.',
    tone: 'hype_coach',
    roastMode: 'roast',
    characterMode: 'celebrator',
  },
  {
    id: 'sensei',
    label: 'Sensei',
    badge: 'Wise',
    emoji: '🧘',
    description: 'Calm, sharp, disciplined mentor.',
    sampleLine: 'Clear mind. Finish the one task that matters.',
    tone: 'strict_sensei',
    roastMode: 'soft',
    characterMode: 'sensei_mode',
  },
  {
    id: 'coach',
    label: 'Hype Coach',
    badge: 'Energy',
    emoji: '🔥',
    description: 'Celebrates wins & keeps momentum high.',
    sampleLine: 'Boom! Streak alive — keep rolling!',
    tone: 'hype_coach',
    roastMode: 'soft',
    characterMode: 'celebrator',
  },
  {
    id: 'calm',
    label: 'Calm Monk',
    badge: 'Chill',
    emoji: '🪷',
    description: 'Soft, gentle, zero-guilt pacing.',
    sampleLine: 'Take a breath. Progress counts at any speed.',
    tone: 'calm_monk',
    roastMode: 'soft',
    characterMode: 'friendly_companion',
  },
  {
    id: 'savage',
    label: 'Savage',
    badge: 'Spicy',
    emoji: '⚡',
    description: 'Bold tough-love accountability (opt-in).',
    sampleLine: 'Bro, 3 hours on Shorts? Lock in right now.',
    tone: 'strict_sensei',
    roastMode: 'savage',
    characterMode: 'sensei_mode',
  },
];

export function resolvePersonalityPresetId(
  tone?: MascotTone,
  roastMode?: KagePersonalityMode
): CompanionPersonalityId {
  if (roastMode === 'savage') return 'savage';
  if (roastMode === 'roast') return 'roast';
  if (tone === 'strict_sensei') return 'sensei';
  if (tone === 'hype_coach') return 'coach';
  if (tone === 'calm_monk') return 'calm';
  return 'friendly';
}

export async function applyPersonalityPreset(
  presetId: CompanionPersonalityId
): Promise<CompanionPersonalityPreset> {
  const preset =
    PERSONALITY_PRESETS.find((p) => p.id === presetId) ?? PERSONALITY_PRESETS[0];
  await Promise.all([
    saveMascotPersonaConfig({
      tone: preset.tone,
      characterMode: preset.characterMode,
    }),
    setPersonalityMode(preset.roastMode),
  ]);
  return preset;
}
export type MascotLanguage = 'en' | 'ta' | 'hi';
export type MascotSoundMode = 'chime' | 'bell' | 'system' | 'silent';

export interface MascotPersonaConfig {
  mascotName: string;
  tone: MascotTone;
  characterMode: CharacterMode;
  language: MascotLanguage;
  customGreeting: string;
  customPopupTemplate: string;
  voiceAlertEnabled: boolean;
  soundMode?: MascotSoundMode;
}

const PERSONA_STORAGE_KEY = 'neuroninja_mascot_persona_v1';

export const CHARACTER_MODE_META: Record<
  CharacterMode,
  { label: string; badge: string; description: string; mappedTone: MascotTone }
> = {
  friendly_companion: {
    label: 'Friendly Companion',
    badge: 'Warm',
    description: 'Warm, encouraging daily partner for balanced progress.',
    mappedTone: 'friendly_buddy',
  },
  sensei_mode: {
    label: 'Sensei Mode',
    badge: 'Focus',
    description: 'Calm, structured discipline for exams, habits, and deep work.',
    mappedTone: 'strict_sensei',
  },
  focus_guardian: {
    label: 'Focus Guardian',
    badge: 'Shield',
    description: 'Protects attention when distracting apps tempt you.',
    mappedTone: 'strict_sensei',
  },
  finance_buddy: {
    label: 'Finance Buddy',
    badge: 'Money',
    description: 'Practical, clear budgeting and savings guidance.',
    mappedTone: 'friendly_buddy',
  },
  health_companion: {
    label: 'Health Companion',
    badge: 'Care',
    description: 'Gentle reminders for water, steps, eye care, and sleep.',
    mappedTone: 'calm_monk',
  },
  celebrator: {
    label: 'Celebrator',
    badge: 'RPG',
    description: 'Celebrates streaks, XP wins, and Realm milestones.',
    mappedTone: 'hype_coach',
  },
};

export const DEFAULT_MASCOT_PERSONA: MascotPersonaConfig = {
  mascotName: 'NeuroNinja',
  tone: 'friendly_buddy',
  characterMode: 'friendly_companion',
  language: 'en',
  customGreeting: 'Ready to conquer your day, Ninja?',
  customPopupTemplate: 'Hey! Your {title} is starting now. Drop distractions and lock in!',
  voiceAlertEnabled: false,
  soundMode: 'chime',
};

export async function getMascotPersonaConfig(): Promise<MascotPersonaConfig> {
  try {
    const raw = await AsyncStorage.getItem(PERSONA_STORAGE_KEY);
    if (!raw) return DEFAULT_MASCOT_PERSONA;
    return { ...DEFAULT_MASCOT_PERSONA, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_MASCOT_PERSONA;
  }
}

export async function saveMascotPersonaConfig(
  patch: Partial<MascotPersonaConfig>
): Promise<MascotPersonaConfig> {
  const current = await getMascotPersonaConfig();
  const next = { ...current, ...patch };
  if (patch.characterMode && !patch.tone) {
    next.tone = CHARACTER_MODE_META[patch.characterMode].mappedTone;
  }
  await AsyncStorage.setItem(PERSONA_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function formatMascotPopupMessage(
  config: MascotPersonaConfig,
  title: string,
  customOverride?: string
): string {
  const base = (customOverride || config.customPopupTemplate || DEFAULT_MASCOT_PERSONA.customPopupTemplate).trim();
  const rendered = base
    .replace(/\{title\}/gi, title)
    .replace(/\{mascot\}/gi, config.mascotName);

  if (customOverride) return rendered;

  switch (config.characterMode) {
    case 'sensei_mode':
    case 'focus_guardian':
      return `[${config.mascotName}] Focus check: "${title}" starts NOW. Step away from distractions.`;
    case 'celebrator':
      return `🔥 LET'S GO! "${title}" is live! Crush it right now, Ninja!`;
    case 'health_companion':
      return `🪷 Gentle care from ${config.mascotName}: Time for "${title}".`;
    case 'finance_buddy':
      return `💰 ${config.mascotName} Money Check: "${title}" is due for review.`;
    case 'friendly_companion':
    default:
      return rendered;
  }
}
