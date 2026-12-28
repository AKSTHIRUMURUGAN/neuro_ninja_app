export type BoardBackground = 'warm_paper' | 'cork' | 'linen' | 'wood';

export type PlaceKey =
  | 'mountains'
  | 'city'
  | 'ocean'
  | 'forest'
  | 'night_sky'
  | 'home'
  | 'study'
  | 'travel'
  | 'creative';

export type StickerKey = 'tape' | 'pin' | 'leaf' | 'star' | 'lantern' | 'ninja';

export type PhotoFrameStyle = 'polaroid' | 'taped' | 'pinned' | 'clean';

export interface VisionItemBase {
  id: string;
  x: number; // Logical 0..1200
  y: number; // Logical 0..900
  width: number;
  height: number;
  rotation: number; // degrees
  zIndex: number;
  locked?: boolean;
  linkedGoalId?: string;
  linkedTaskId?: string;
  linkedHabitId?: string;
}

export type VisionItem =
  | (VisionItemBase & {
      type: 'photo';
      imageUri?: string;
      placeFallback?: PlaceKey;
      caption?: string;
      frame: PhotoFrameStyle;
      crop: { x: number; y: number; scale: number };
    })
  | (VisionItemBase & {
      type: 'note';
      text: string;
      paperColor: string;
      fontStyle: 'serif' | 'handwritten' | 'sans';
      align: 'left' | 'center';
      checklist?: { id: string; text: string; done: boolean }[];
    })
  | (VisionItemBase & {
      type: 'quote';
      text: string;
      quoteStyle: 'strip' | 'framed' | 'handwritten';
    })
  | (VisionItemBase & {
      type: 'place';
      placeKey: PlaceKey;
      label: string;
    })
  | (VisionItemBase & {
      type: 'goal';
      title: string;
      targetDate?: string;
      progress: number;
      nextAction?: string;
    })
  | (VisionItemBase & {
      type: 'task';
      title: string;
      completed: boolean;
    })
  | (VisionItemBase & {
      type: 'sticker';
      stickerKey: StickerKey;
    })
  | (VisionItemBase & {
      type: 'reflection';
      prompt: string;
      text: string;
      linkedJournalId?: string;
    });

export interface VisionBoard {
  id: string;
  userId?: string;
  title: string;
  year?: string;
  intention?: string;
  background: BoardBackground;
  logicalWidth: number;
  logicalHeight: number;
  version: number;
  items: VisionItem[];
  createdAt: string;
  updatedAt: string;
}

export type SyncStatus = 'saving' | 'saved' | 'offline' | 'retry';

export const LOGICAL_WIDTH = 1200;
export const LOGICAL_HEIGHT = 900;

export const BOARD_BACKGROUNDS: Record<
  BoardBackground,
  { id: BoardBackground; label: string; bg: string; dot: string; text: string; sub: string }
> = {
  warm_paper: {
    id: 'warm_paper',
    label: 'Warm Paper',
    bg: '#F7EFE2',
    dot: 'rgba(138, 108, 76, 0.14)',
    text: '#2F2118',
    sub: '#7B6452',
  },
  cork: {
    id: 'cork',
    label: 'Corkboard',
    bg: '#C79F70',
    dot: 'rgba(74, 46, 20, 0.2)',
    text: '#28180A',
    sub: '#4E331A',
  },
  linen: {
    id: 'linen',
    label: 'Cozy Linen',
    bg: '#EAE4DA',
    dot: 'rgba(90, 82, 72, 0.12)',
    text: '#2A2622',
    sub: '#6C645B',
  },
  wood: {
    id: 'wood',
    label: 'Dojo Wood',
    bg: '#5C3A28',
    dot: 'rgba(250, 240, 224, 0.12)',
    text: '#FAF2E6',
    sub: '#DEC9B0',
  },
};

export const NOTE_COLORS = ['#FFF6C7', '#FCE1E4', '#E2F3E4', '#E1EEFF', '#F3E8FF'] as const;

export const PLACE_OPTIONS: { key: PlaceKey; label: string }[] = [
  { key: 'mountains', label: 'Mountain Retreat' },
  { key: 'ocean', label: 'Ocean Horizon' },
  { key: 'forest', label: 'Bamboo Forest' },
  { key: 'city', label: 'Creative City' },
  { key: 'night_sky', label: 'Starlit Sky' },
  { key: 'home', label: 'Warm Home' },
  { key: 'study', label: 'Quiet Study' },
  { key: 'travel', label: 'World Travel' },
  { key: 'creative', label: 'Art Studio' },
];

export const STICKER_OPTIONS: { key: StickerKey; label: string }[] = [
  { key: 'tape', label: 'Washi Tape' },
  { key: 'pin', label: 'Pushpin' },
  { key: 'leaf', label: 'Leaf' },
  { key: 'star', label: 'Gold Star' },
  { key: 'lantern', label: 'Lantern' },
  { key: 'ninja', label: 'Mini Ninja' },
];

export interface VisionTemplate {
  id: string;
  name: string;
  subtitle: string;
  background: BoardBackground;
  intention: string;
  items: VisionItem[];
}

export const VISION_TEMPLATES: VisionTemplate[] = [
  {
    id: 'cozy_scrapbook',
    name: 'Cozy Scrapbook',
    subtitle: 'Warm notes, places & words to live by',
    background: 'warm_paper',
    intention: 'Slow, steady days that feel like mine.',
    items: [
      {
        id: 'tpl-1',
        type: 'place',
        placeKey: 'mountains',
        label: 'Quiet Mornings',
        x: 70,
        y: 80,
        width: 240,
        height: 210,
        rotation: -3,
        zIndex: 1,
      },
      {
        id: 'tpl-2',
        type: 'quote',
        text: 'Small daily rituals build an extraordinary year.',
        quoteStyle: 'strip',
        x: 360,
        y: 90,
        width: 320,
        height: 92,
        rotation: 1.5,
        zIndex: 2,
      },
      {
        id: 'tpl-3',
        type: 'note',
        text: 'What matters most this season?\n• Health first\n• Deep creative focus',
        paperColor: '#FFF6C7',
        fontStyle: 'handwritten',
        align: 'left',
        x: 370,
        y: 230,
        width: 260,
        height: 190,
        rotation: -2,
        zIndex: 3,
      },
      {
        id: 'tpl-4',
        type: 'place',
        placeKey: 'study',
        label: 'Focused Craft',
        x: 710,
        y: 120,
        width: 230,
        height: 210,
        rotation: 2.5,
        zIndex: 4,
      },
      {
        id: 'tpl-5',
        type: 'sticker',
        stickerKey: 'lantern',
        x: 640,
        y: 65,
        width: 76,
        height: 76,
        rotation: -6,
        zIndex: 5,
      },
    ],
  },
  {
    id: 'yearly_vision',
    name: 'Yearly Vision',
    subtitle: '2027 pillars, intentions & milestones',
    background: 'linen',
    intention: 'One clear direction for 2027.',
    items: [
      {
        id: 'tpl-yv-1',
        type: 'quote',
        text: '2027: Calm energy, finished work, present evenings.',
        quoteStyle: 'framed',
        x: 110,
        y: 70,
        width: 420,
        height: 110,
        rotation: 0,
        zIndex: 1,
      },
      {
        id: 'tpl-yv-2',
        type: 'place',
        placeKey: 'ocean',
        label: 'Rest & Horizon',
        x: 100,
        y: 230,
        width: 240,
        height: 210,
        rotation: -2,
        zIndex: 2,
      },
      {
        id: 'tpl-yv-3',
        type: 'reflection',
        prompt: 'Why this matters',
        text: 'Replace with your personal why.',
        x: 390,
        y: 240,
        width: 280,
        height: 185,
        rotation: 1.5,
        zIndex: 3,
      },
    ],
  },
  {
    id: 'japanese_dojo',
    name: 'Japanese Dojo',
    subtitle: 'Discipline, stillness & mastery',
    background: 'wood',
    intention: 'Discipline with warmth.',
    items: [
      {
        id: 'tpl-jd-1',
        type: 'place',
        placeKey: 'forest',
        label: 'Stillness',
        x: 90,
        y: 90,
        width: 240,
        height: 210,
        rotation: -2,
        zIndex: 1,
      },
      {
        id: 'tpl-jd-2',
        type: 'sticker',
        stickerKey: 'ninja',
        x: 370,
        y: 80,
        width: 88,
        height: 88,
        rotation: 4,
        zIndex: 2,
      },
      {
        id: 'tpl-jd-3',
        type: 'quote',
        text: 'One breath, one stroke, one honest hour.',
        quoteStyle: 'handwritten',
        x: 360,
        y: 210,
        width: 310,
        height: 110,
        rotation: -1,
        zIndex: 3,
      },
    ],
  },
  {
    id: 'career_learning',
    name: 'Career & Learning',
    subtitle: 'Deep craft, study goals & milestones',
    background: 'linen',
    intention: 'Build rare skill with calm focus.',
    items: [
      {
        id: 'tpl-cl-1',
        type: 'place',
        placeKey: 'study',
        label: 'Deep Work Desk',
        x: 80,
        y: 80,
        width: 240,
        height: 205,
        rotation: -2,
        zIndex: 1,
      },
      {
        id: 'tpl-cl-2',
        type: 'note',
        text: 'Core Skills 2027\n• Ship meaningful projects\n• Read 12 books\n• Mentor & share',
        paperColor: '#E1EEFF',
        fontStyle: 'serif',
        align: 'left',
        x: 370,
        y: 90,
        width: 270,
        height: 195,
        rotation: 1.5,
        zIndex: 2,
      },
      {
        id: 'tpl-cl-3',
        type: 'quote',
        text: 'Mastery is built in quiet, unhurried hours.',
        quoteStyle: 'strip',
        x: 110,
        y: 330,
        width: 340,
        height: 92,
        rotation: 0.5,
        zIndex: 3,
      },
    ],
  },
  {
    id: 'health_wellbeing',
    name: 'Health & Wellbeing',
    subtitle: 'Movement, sleep, nourishment & calm',
    background: 'warm_paper',
    intention: 'Strong body, unhurried mind.',
    items: [
      {
        id: 'tpl-hw-1',
        type: 'place',
        placeKey: 'home',
        label: 'Restful Evenings',
        x: 80,
        y: 80,
        width: 235,
        height: 205,
        rotation: -1.5,
        zIndex: 1,
      },
      {
        id: 'tpl-hw-2',
        type: 'note',
        text: 'Daily Vitality\n• 8h sleep\n• 2.5L water\n• Morning sunlight walk',
        paperColor: '#E2F3E4',
        fontStyle: 'handwritten',
        align: 'left',
        x: 365,
        y: 95,
        width: 255,
        height: 185,
        rotation: 2,
        zIndex: 2,
      },
      {
        id: 'tpl-hw-3',
        type: 'sticker',
        stickerKey: 'leaf',
        x: 645,
        y: 75,
        width: 78,
        height: 78,
        rotation: -8,
        zIndex: 3,
      },
    ],
  },
  {
    id: 'travel_dreams',
    name: 'Travel Dreams',
    subtitle: 'Places to explore & memories to collect',
    background: 'cork',
    intention: 'See the world with curious eyes.',
    items: [
      {
        id: 'tpl-td-1',
        type: 'place',
        placeKey: 'travel',
        label: 'Next Horizon',
        x: 80,
        y: 85,
        width: 245,
        height: 210,
        rotation: -3,
        zIndex: 1,
      },
      {
        id: 'tpl-td-2',
        type: 'place',
        placeKey: 'ocean',
        label: 'Coastal Mornings',
        x: 375,
        y: 110,
        width: 245,
        height: 210,
        rotation: 2.5,
        zIndex: 2,
      },
      {
        id: 'tpl-td-3',
        type: 'quote',
        text: 'Collect quiet mornings in unfamiliar cities.',
        quoteStyle: 'handwritten',
        x: 150,
        y: 340,
        width: 340,
        height: 98,
        rotation: -1,
        zIndex: 3,
      },
    ],
  },
  {
    id: 'minimal_editorial',
    name: 'Minimal Editorial',
    subtitle: 'Clean typography & focused space',
    background: 'warm_paper',
    intention: 'Less noise, more meaning.',
    items: [
      {
        id: 'tpl-me-1',
        type: 'quote',
        text: 'Protect your attention like your life depends on it.',
        quoteStyle: 'framed',
        x: 100,
        y: 90,
        width: 440,
        height: 115,
        rotation: 0,
        zIndex: 1,
      },
      {
        id: 'tpl-me-2',
        type: 'reflection',
        prompt: 'Core Intention',
        text: 'Write the single theme guiding your year.',
        x: 100,
        y: 250,
        width: 320,
        height: 175,
        rotation: 0,
        zIndex: 2,
      },
    ],
  },
];
