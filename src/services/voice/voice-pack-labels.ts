import type { VoicePackModule } from './voice-pack-manager';

export interface FriendlyPackMeta {
  title: string;
  subtitle: string;
  badge?: string;
}

const PACK_META_BY_ID: Record<string, FriendlyPackMeta> = {
  'llm-qwen2.5-0.5b-q4': {
    title: 'Local AI (Light)',
    subtitle: 'Fast & light · best for everyday tasks',
    badge: 'Recommended',
  },
  'llm-qwen2.5-1.5b-q4': {
    title: 'Local AI (Balanced)',
    subtitle: 'Smarter replies · best for 6 GB+ RAM',
  },
  'vad-silero-v1': {
    title: 'Smart Pause Detection',
    subtitle: 'Knows when you finish speaking',
  },
  'oww-en-v1': {
    title: 'Wake Word (Custom "Hi Ninja")',
    subtitle: 'Record your own phrase · ultra-low battery',
    badge: 'Recommended',
  },
  'kws-en-v1': {
    title: 'Wake Word (Basic Fallback)',
    subtitle: 'Simple built-in phrase · older engine',
  },
  'stt-base-multilingual': {
    title: 'Auto Hearing (All Languages)',
    subtitle: 'Hears Tamil, Hindi, English & more',
    badge: 'All-in-One',
  },
};

export function getFriendlyPackMeta(mod: Pick<VoicePackModule, 'id' | 'displayName' | 'capability'>): FriendlyPackMeta {
  const exact = PACK_META_BY_ID[mod.id];
  if (exact) return exact;

  if (mod.capability === 'llm') {
    return {
      title: 'Local AI',
      subtitle: 'Private on-device assistant',
    };
  }
  if (mod.capability === 'stt') {
    return {
      title: `${mod.displayName.replace(/\s*STT$/i, '')} Hearing`,
      subtitle: 'Offline speech-to-text',
    };
  }
  if (mod.capability === 'tts') {
    return {
      title: `${mod.displayName.replace(/\s*TTS$/i, '')} Voice`,
      subtitle: 'Natural offline voice reply',
    };
  }
  if (mod.capability === 'vad') {
    return {
      title: 'Smart Pause Detection',
      subtitle: 'Knows when you finish speaking',
    };
  }
  if (mod.capability === 'kws') {
    return {
      title: 'Hi Ninja Wake Word',
      subtitle: 'Call Kage hands-free anytime',
    };
  }
  return {
    title: mod.displayName,
    subtitle: 'Offline pack',
  };
}

export function formatCompactPackSize(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Small';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1000) return `${(mb / 1024).toFixed(1)} GB`;
  if (mb >= 1) return `${Math.round(mb)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
