export type PaperStyle = 'classic_cream' | 'sakura_blush' | 'dojo_parchment' | 'midnight_ink';
export type SealColor = 'crimson' | 'gold' | 'emerald' | 'plum';
export type SealEmblem = 'crest' | 'heart' | 'moon' | 'lotus';
export type LetterLockMode = 'scheduled' | 'none';
export type LetterFont = 'classic_serif' | 'handwritten' | 'typewriter' | 'editorial';

export interface FutureLetter {
  id: string;
  userId?: string;
  title: string;
  salutation?: string;
  body: string;
  signOff?: string;
  lockMode?: LetterLockMode;
  unlockAt?: string | null;
  unlockDate: string; // YYYY-MM-DD ("" when lockMode === 'none')
  createdAt: string; // YYYY-MM-DD or ISO
  paperStyle?: PaperStyle;
  sealColor?: SealColor;
  sealEmblem?: SealEmblem;
  fontStyle?: LetterFont;
  ruledPaper?: boolean;
}

export interface LetterFontMeta {
  id: LetterFont;
  label: string;
  hint: string;
  fontFamily: string;
  bodySize: number;
  lineHeight: number;
}

export const LETTER_FONTS: Record<LetterFont, LetterFontMeta> = {
  classic_serif: {
    id: 'classic_serif',
    label: 'Literary',
    hint: 'Warm serif',
    fontFamily: 'Lora_400Regular',
    bodySize: 16,
    lineHeight: 28,
  },
  handwritten: {
    id: 'handwritten',
    label: 'Handwritten',
    hint: 'Pen script',
    fontFamily: 'Caveat_400Regular',
    bodySize: 22,
    lineHeight: 30,
  },
  typewriter: {
    id: 'typewriter',
    label: 'Typewriter',
    hint: 'Vintage key',
    fontFamily: 'CourierPrime_400Regular',
    bodySize: 15,
    lineHeight: 26,
  },
  editorial: {
    id: 'editorial',
    label: 'Editorial',
    hint: 'Clean modern',
    fontFamily: 'Baloo2_500Medium',
    bodySize: 16,
    lineHeight: 27,
  },
};

export interface PaperPalette {
  id: PaperStyle;
  label: string;
  bg: string;
  ruleLine: string;
  ink: string;
  mutedInk: string;
  border: string;
  envelopeBody: string;
  envelopeFlap: string;
  envelopePocket: string;
}

export const PAPER_PALETTES: Record<PaperStyle, PaperPalette> = {
  classic_cream: {
    id: 'classic_cream',
    label: 'Cream',
    bg: '#FDF8EE',
    ruleLine: 'rgba(180, 155, 118, 0.28)',
    ink: '#2C221E',
    mutedInk: '#7A6858',
    border: '#E5D8C0',
    envelopeBody: '#F4EBD7',
    envelopeFlap: '#EADCC2',
    envelopePocket: '#EFE4CE',
  },
  sakura_blush: {
    id: 'sakura_blush',
    label: 'Sakura',
    bg: '#FDF2F4',
    ruleLine: 'rgba(219, 130, 155, 0.26)',
    ink: '#3B1D2A',
    mutedInk: '#8C5A6E',
    border: '#F3D1DA',
    envelopeBody: '#F9E4EA',
    envelopeFlap: '#F2D2DC',
    envelopePocket: '#F6DCE4',
  },
  dojo_parchment: {
    id: 'dojo_parchment',
    label: 'Parchment',
    bg: '#F5ECD8',
    ruleLine: 'rgba(155, 125, 84, 0.3)',
    ink: '#261F17',
    mutedInk: '#705D46',
    border: '#DECBA9',
    envelopeBody: '#EADBC0',
    envelopeFlap: '#DFCCA9',
    envelopePocket: '#E5D3B3',
  },
  midnight_ink: {
    id: 'midnight_ink',
    label: 'Midnight',
    bg: '#141B29',
    ruleLine: 'rgba(148, 163, 184, 0.18)',
    ink: '#E9EEF7',
    mutedInk: '#94A3B8',
    border: '#2A354D',
    envelopeBody: '#1B2436',
    envelopeFlap: '#243047',
    envelopePocket: '#1E293D',
  },
};

export interface SealPalette {
  id: SealColor;
  label: string;
  fill: string;
  rim: string;
  highlight: string;
}

export const SEAL_PALETTES: Record<SealColor, SealPalette> = {
  crimson: {
    id: 'crimson',
    label: 'Crimson',
    fill: '#B91C1C',
    rim: '#7F1D1D',
    highlight: '#F87171',
  },
  gold: {
    id: 'gold',
    label: 'Gold',
    fill: '#D97706',
    rim: '#92400E',
    highlight: '#FCD34D',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    fill: '#047857',
    rim: '#064E3B',
    highlight: '#34D399',
  },
  plum: {
    id: 'plum',
    label: 'Plum',
    fill: '#7E22CE',
    rim: '#581C87',
    highlight: '#C084FC',
  },
};

export const SEAL_EMBLEMS: { id: SealEmblem; label: string; glyph: string }[] = [
  { id: 'crest', label: 'Crest', glyph: '忍' },
  { id: 'heart', label: 'Heart', glyph: '♥' },
  { id: 'moon', label: 'Moon', glyph: '☾' },
  { id: 'lotus', label: 'Lotus', glyph: '✿' },
];

export function toLocalDateIso(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalDateIso(d);
}

export function buildUnlockIso(dateIso: string, hour24: number, minute: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  return new Date(y, m - 1, d, hour24, minute, 0, 0).toISOString();
}

export function isLetterUnlocked(letter: FutureLetter, now = new Date()): boolean {
  if (letter.lockMode === 'none') return true;
  if (letter.unlockAt) {
    const t = new Date(letter.unlockAt).getTime();
    if (!Number.isNaN(t)) return t <= now.getTime();
  }
  if (!letter.unlockDate) return true;
  return letter.unlockDate <= toLocalDateIso(now);
}

export function formatUnlockDisplay(letter: Pick<FutureLetter, 'lockMode' | 'unlockAt' | 'unlockDate'>): string {
  if (letter.lockMode === 'none') return 'Open Anytime · Keepsake';
  if (letter.unlockAt) {
    const dt = new Date(letter.unlockAt);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }
  }
  return letter.unlockDate || 'Open Anytime';
}

export function daysUntilIso(targetIso: string): number {
  if (!targetIso) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, day] = targetIso.split('-').map(Number);
  if (!y || !m || !day) return 0;
  const target = new Date(y, m - 1, day).getTime();
  return Math.max(0, Math.ceil((target - today) / (1000 * 60 * 60 * 24)));
}
