import AsyncStorage from '@react-native-async-storage/async-storage';

export type BucketCategory =
  | 'career'
  | 'travel'
  | 'health'
  | 'impact'
  | 'personal'
  | 'adventure';

export type BucketPriority = 'low' | 'medium' | 'high' | 'dream';
export type BucketStatus = 'dream' | 'planned' | 'in-progress' | 'achieved';

export interface BucketMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface BucketListItem {
  id: string;
  title: string;
  description?: string;
  category: BucketCategory;
  priority: BucketPriority;
  status: BucketStatus;
  progress: number; // 0-100
  targetDate?: string; // YYYY-MM-DD
  estimatedCost?: string;
  location?: string;
  milestones: BucketMilestone[];
  notes?: string;
  tags: string[];
  createdAt: string;
  achievedAt?: string;
}

export interface CreateBucketItemInput {
  title: string;
  description?: string;
  category: BucketCategory;
  priority: BucketPriority;
  status: BucketStatus;
  targetDate?: string;
  estimatedCost?: string;
  location?: string;
  milestones?: BucketMilestone[];
  notes?: string;
  tags?: string[];
}

const STORAGE_KEY = '@neuro_ninja_bucket_list_v1';

export const BUCKET_CATEGORIES: {
  id: BucketCategory;
  label: string;
  icon: string;
  color: string;
}[] = [
  { id: 'travel', label: 'Travel', icon: 'airplane-outline', color: '#0EA5E9' },
  { id: 'adventure', label: 'Adventure', icon: 'compass-outline', color: '#F97316' },
  { id: 'career', label: 'Career', icon: 'briefcase-outline', color: '#8B5CF6' },
  { id: 'health', label: 'Health', icon: 'heart-outline', color: '#10B981' },
  { id: 'impact', label: 'Impact', icon: 'earth-outline', color: '#EC4899' },
  { id: 'personal', label: 'Personal', icon: 'sparkles-outline', color: '#F59E0B' },
];

export const BUCKET_CATEGORY_META: Record<
  BucketCategory,
  { label: string; icon: string; color: string }
> = BUCKET_CATEGORIES.reduce(
  (acc, c) => {
    acc[c.id] = { label: c.label, icon: c.icon, color: c.color };
    return acc;
  },
  {} as Record<BucketCategory, { label: string; icon: string; color: string }>
);

const STARTER_ITEMS: BucketListItem[] = [
  {
    id: 'bl_seed_kyoto',
    title: 'Walk the bamboo groves in Kyoto',
    description: 'Slow morning tea, autumn shrines, and zero alarms for a week.',
    category: 'travel',
    priority: 'dream',
    status: 'dream',
    progress: 0,
    location: 'Kyoto, Japan',
    estimatedCost: '$2,200',
    milestones: [
      { id: 'ms_k1', title: 'Save travel fund', done: false },
      { id: 'ms_k2', title: 'Pick autumn dates', done: false },
    ],
    notes: 'Visit Arashiyama at sunrise before the crowds.',
    tags: ['japan', 'slow-travel'],
    createdAt: new Date().toISOString(),
  },
  {
    id: 'bl_seed_halfmarathon',
    title: 'Finish my first half marathon',
    description: 'Run 21.1 km smiling at the finish line.',
    category: 'health',
    priority: 'high',
    status: 'planned',
    progress: 33,
    milestones: [
      { id: 'ms_h1', title: 'Run 5km comfortably', done: true },
      { id: 'ms_h2', title: 'Run 10km without stopping', done: false },
      { id: 'ms_h3', title: 'Register for local race', done: false },
    ],
    tags: ['running', 'endurance'],
    createdAt: new Date().toISOString(),
  },
  {
    id: 'bl_seed_stargaze',
    title: 'Camp under a Milky Way sky',
    description: 'Dark-sky reserve, warm cocoa, and a meteor shower night.',
    category: 'adventure',
    priority: 'medium',
    status: 'dream',
    progress: 0,
    location: 'Dark Sky Reserve',
    milestones: [],
    tags: ['nature', 'weekend'],
    createdAt: new Date().toISOString(),
  },
];

function computeProgress(milestones: BucketMilestone[], status: BucketStatus): number {
  if (status === 'achieved') return 100;
  if (milestones.length === 0) return status === 'in-progress' ? 25 : 0;
  const done = milestones.filter((m) => m.done).length;
  return Math.round((done / milestones.length) * 100);
}

async function readRaw(): Promise<BucketListItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(STARTER_ITEMS));
      return STARTER_ITEMS;
    }
    const parsed = JSON.parse(raw) as BucketListItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeRaw(items: BucketListItem[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export const bucketListService = {
  async getAll(): Promise<BucketListItem[]> {
    return readRaw();
  },

  async getSummary(): Promise<{ total: number; achieved: number; active: number }> {
    const items = await readRaw();
    return {
      total: items.length,
      achieved: items.filter((i) => i.status === 'achieved').length,
      active: items.filter((i) => i.status === 'in-progress' || i.status === 'planned').length,
    };
  },

  async create(input: CreateBucketItemInput): Promise<BucketListItem> {
    const items = await readRaw();
    const milestones = input.milestones ?? [];
    const now = new Date().toISOString();
    const next: BucketListItem = {
      id: `bl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: input.title.trim(),
      description: input.description?.trim() || undefined,
      category: input.category,
      priority: input.priority,
      status: input.status,
      progress: computeProgress(milestones, input.status),
      targetDate: input.targetDate?.trim() || undefined,
      estimatedCost: input.estimatedCost?.trim() || undefined,
      location: input.location?.trim() || undefined,
      milestones,
      notes: input.notes?.trim() || undefined,
      tags: input.tags ?? [],
      createdAt: now,
      achievedAt: input.status === 'achieved' ? now : undefined,
    };
    const updated = [next, ...items];
    await writeRaw(updated);
    return next;
  },

  async update(
    id: string,
    patch: Partial<CreateBucketItemInput>
  ): Promise<BucketListItem | null> {
    const items = await readRaw();
    let result: BucketListItem | null = null;
    const updated = items.map((item) => {
      if (item.id !== id) return item;
      const status = patch.status ?? item.status;
      const milestones = patch.milestones ?? item.milestones;
      result = {
        ...item,
        ...patch,
        title: patch.title !== undefined ? patch.title.trim() || item.title : item.title,
        status,
        milestones,
        progress: computeProgress(milestones, status),
        achievedAt:
          status === 'achieved'
            ? item.achievedAt ?? new Date().toISOString()
            : undefined,
      };
      return result;
    });
    await writeRaw(updated);
    return result;
  },

  async toggleMilestone(itemId: string, milestoneId: string): Promise<BucketListItem | null> {
    const items = await readRaw();
    let result: BucketListItem | null = null;
    const updated = items.map((item) => {
      if (item.id !== itemId) return item;
      const milestones = item.milestones.map((m) =>
        m.id === milestoneId ? { ...m, done: !m.done } : m
      );
      const allDone = milestones.length > 0 && milestones.every((m) => m.done);
      const status: BucketStatus = allDone
        ? 'achieved'
        : item.status === 'achieved'
          ? 'in-progress'
          : item.status;
      result = {
        ...item,
        milestones,
        status,
        progress: computeProgress(milestones, status),
        achievedAt: status === 'achieved' ? item.achievedAt ?? new Date().toISOString() : undefined,
      };
      return result;
    });
    await writeRaw(updated);
    return result;
  },

  async markAchieved(id: string): Promise<BucketListItem | null> {
    return this.update(id, { status: 'achieved' });
  },

  async remove(id: string): Promise<void> {
    const items = await readRaw();
    await writeRaw(items.filter((i) => i.id !== id));
  },
};
