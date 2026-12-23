import AsyncStorage from '@react-native-async-storage/async-storage';

export type AffirmationCategory =
  | 'success'
  | 'confidence'
  | 'health'
  | 'relationships'
  | 'abundance'
  | 'custom';

export interface AffirmationItem {
  id: string;
  text: string;
  category: AffirmationCategory;
  pinned?: boolean;
  repeatCount: number;
  createdAt: string;
}

export type VisionCategory =
  | 'career'
  | 'health'
  | 'relationships'
  | 'financial'
  | 'personal'
  | 'spiritual';

export interface VisionStatement {
  id: string;
  title: string;
  statement: string;
  category: VisionCategory;
  horizon?: string;
  createdAt: string;
}

export interface WhyStatement {
  id: string;
  title: string;
  text: string;
  intensity: 1 | 2 | 3 | 4 | 5;
  createdAt: string;
}

export interface ManifestData {
  affirmations: AffirmationItem[];
  visions: VisionStatement[];
  whys: WhyStatement[];
  ritualLog: { date: string; completedCount: number }[];
}

export const AFFIRMATION_CATEGORIES: { id: AffirmationCategory; label: string; color: string }[] = [
  { id: 'success', label: 'Success', color: '#F59E0B' },
  { id: 'confidence', label: 'Confidence', color: '#8B5CF6' },
  { id: 'health', label: 'Health', color: '#10B981' },
  { id: 'relationships', label: 'Relationships', color: '#EC4899' },
  { id: 'abundance', label: 'Abundance', color: '#0EA5E9' },
  { id: 'custom', label: 'Custom', color: '#6366F1' },
];

export const VISION_CATEGORIES: { id: VisionCategory; label: string; color: string }[] = [
  { id: 'career', label: 'Career', color: '#8B5CF6' },
  { id: 'health', label: 'Health', color: '#10B981' },
  { id: 'relationships', label: 'Relationships', color: '#EC4899' },
  { id: 'financial', label: 'Financial', color: '#0EA5E9' },
  { id: 'personal', label: 'Personal', color: '#F59E0B' },
  { id: 'spiritual', label: 'Spiritual', color: '#6366F1' },
];

const STORAGE_KEY = '@neuro_ninja_manifest_v1';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

const STARTER_DATA: ManifestData = {
  affirmations: [
    {
      id: 'aff_seed_1',
      text: 'I show up calmly and consistently, and my small steps compound every single day.',
      category: 'success',
      pinned: true,
      repeatCount: 0,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'aff_seed_2',
      text: 'I trust my focus, honor my rest, and protect my peace.',
      category: 'confidence',
      repeatCount: 0,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'aff_seed_3',
      text: 'My body is energized, strong, and grateful for every healthy choice I make.',
      category: 'health',
      repeatCount: 0,
      createdAt: new Date().toISOString(),
    },
  ],
  visions: [
    {
      id: 'vis_seed_1',
      title: 'A Calm, Creative Life',
      statement:
        'I wake up unhurried, build meaningful work I am proud of, stay deeply healthy, and spend unhurried evenings with people I love.',
      category: 'personal',
      horizon: '1 Year',
      createdAt: new Date().toISOString(),
    },
  ],
  whys: [
    {
      id: 'why_seed_1',
      title: 'For my future self',
      text: 'Every distraction I decline today buys back freedom, confidence, and peace for the person I am becoming.',
      intensity: 5,
      createdAt: new Date().toISOString(),
    },
  ],
  ritualLog: [],
};

async function readRaw(): Promise<ManifestData> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(STARTER_DATA));
      return STARTER_DATA;
    }
    const parsed = JSON.parse(raw) as ManifestData;
    return {
      affirmations: Array.isArray(parsed?.affirmations) ? parsed.affirmations : [],
      visions: Array.isArray(parsed?.visions) ? parsed.visions : [],
      whys: Array.isArray(parsed?.whys) ? parsed.whys : [],
      ritualLog: Array.isArray(parsed?.ritualLog) ? parsed.ritualLog : [],
    };
  } catch {
    return STARTER_DATA;
  }
}

async function writeRaw(data: ManifestData): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export const manifestService = {
  async getAll(): Promise<ManifestData> {
    return readRaw();
  },

  async getSummary(): Promise<{ affirmationCount: number; todayRitual: number }> {
    const data = await readRaw();
    const today = todayKey();
    const log = data.ritualLog.find((r) => r.date === today);
    return {
      affirmationCount: data.affirmations.length,
      todayRitual: log?.completedCount ?? 0,
    };
  },

  async claimAffirmation(id: string): Promise<{ data: ManifestData; todayRitual: number }> {
    const data = await readRaw();
    const today = todayKey();
    const affirmations = data.affirmations.map((a) =>
      a.id === id ? { ...a, repeatCount: a.repeatCount + 1 } : a
    );
    const existing = data.ritualLog.find((r) => r.date === today);
    const ritualLog = existing
      ? data.ritualLog.map((r) =>
          r.date === today ? { ...r, completedCount: r.completedCount + 1 } : r
        )
      : [...data.ritualLog, { date: today, completedCount: 1 }];
    const next = { ...data, affirmations, ritualLog };
    await writeRaw(next);
    const todayRitual = ritualLog.find((r) => r.date === today)?.completedCount ?? 1;
    return { data: next, todayRitual };
  },

  async upsertAffirmation(
    payload: { text: string; category: AffirmationCategory; pinned?: boolean },
    editId?: string
  ): Promise<ManifestData> {
    const data = await readRaw();
    const affirmations = editId
      ? data.affirmations.map((a) =>
          a.id === editId
            ? { ...a, text: payload.text.trim(), category: payload.category, pinned: payload.pinned ?? a.pinned }
            : a
        )
      : [
          {
            id: `aff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            text: payload.text.trim(),
            category: payload.category,
            pinned: payload.pinned ?? false,
            repeatCount: 0,
            createdAt: new Date().toISOString(),
          },
          ...data.affirmations,
        ];
    const next = { ...data, affirmations };
    await writeRaw(next);
    return next;
  },

  async togglePinAffirmation(id: string): Promise<ManifestData> {
    const data = await readRaw();
    const affirmations = data.affirmations.map((a) =>
      a.id === id ? { ...a, pinned: !a.pinned } : a
    );
    const next = { ...data, affirmations };
    await writeRaw(next);
    return next;
  },

  async deleteAffirmation(id: string): Promise<ManifestData> {
    const data = await readRaw();
    const next = { ...data, affirmations: data.affirmations.filter((a) => a.id !== id) };
    await writeRaw(next);
    return next;
  },

  async upsertVision(
    payload: { title: string; statement: string; category: VisionCategory; horizon?: string },
    editId?: string
  ): Promise<ManifestData> {
    const data = await readRaw();
    const visions = editId
      ? data.visions.map((v) =>
          v.id === editId
            ? {
                ...v,
                title: payload.title.trim(),
                statement: payload.statement.trim(),
                category: payload.category,
                horizon: payload.horizon?.trim() || undefined,
              }
            : v
        )
      : [
          {
            id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title: payload.title.trim(),
            statement: payload.statement.trim(),
            category: payload.category,
            horizon: payload.horizon?.trim() || undefined,
            createdAt: new Date().toISOString(),
          },
          ...data.visions,
        ];
    const next = { ...data, visions };
    await writeRaw(next);
    return next;
  },

  async deleteVision(id: string): Promise<ManifestData> {
    const data = await readRaw();
    const next = { ...data, visions: data.visions.filter((v) => v.id !== id) };
    await writeRaw(next);
    return next;
  },

  async upsertWhy(
    payload: { title: string; text: string; intensity: 1 | 2 | 3 | 4 | 5 },
    editId?: string
  ): Promise<ManifestData> {
    const data = await readRaw();
    const whys = editId
      ? data.whys.map((w) =>
          w.id === editId
            ? { ...w, title: payload.title.trim(), text: payload.text.trim(), intensity: payload.intensity }
            : w
        )
      : [
          {
            id: `why_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title: payload.title.trim(),
            text: payload.text.trim(),
            intensity: payload.intensity,
            createdAt: new Date().toISOString(),
          },
          ...data.whys,
        ];
    const next = { ...data, whys };
    await writeRaw(next);
    return next;
  },

  async deleteWhy(id: string): Promise<ManifestData> {
    const data = await readRaw();
    const next = { ...data, whys: data.whys.filter((w) => w.id !== id) };
    await writeRaw(next);
    return next;
  },
};
