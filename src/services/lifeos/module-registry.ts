import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CozyIconName } from '../../constants/cozy-icons';

export type ModuleCategory = 'focus' | 'productivity' | 'health' | 'finance' | 'shinobi';

export interface NinjaModuleItem {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  clayIcon: CozyIconName;
  color: string;
  route: string;
  category: ModuleCategory;
}

export const MODULE_CATEGORY_LABELS: Record<ModuleCategory, string> = {
  focus: 'FOCUS & SHIELD',
  productivity: 'PRODUCTIVITY & TIME',
  health: 'HEALTH & MIND',
  finance: 'FINANCE & WEALTH',
  shinobi: 'SHINOBI & ARENA',
};

export const ALL_NINJA_MODULES: NinjaModuleItem[] = [
  // Focus & Shield
  {
    id: 'deep_focus',
    title: 'Deep Focus',
    subtitle: 'Timer & Detox',
    icon: 'timer-outline',
    clayIcon: 'focus',
    color: '#EC4899',
    route: '/focus/pomodoro',
    category: 'focus',
  },
  {
    id: 'templates',
    title: 'Templates',
    subtitle: 'Collections',
    icon: 'layers-outline',
    clayIcon: 'notes',
    color: '#818CF8',
    route: '/lifeos/templates',
    category: 'productivity',
  },
  {
    id: 'scroll_guard',
    title: 'Scroll Guard',
    subtitle: 'Reels & Shorts',
    icon: 'shield-sun-outline',
    clayIcon: 'scroll_guard',
    color: '#10B981',
    route: '/focus/dopamine-guardian',
    category: 'focus',
  },
  {
    id: 'notif_filter',
    title: 'Notif Filter',
    subtitle: 'Quiet Inbox',
    icon: 'bell-cancel-outline',
    clayIcon: 'notification',
    color: '#06B6D4',
    route: '/notifications',
    category: 'focus',
  },
  {
    id: 'study_rooms',
    title: 'Study Lounges',
    subtitle: 'Live Rooms',
    icon: 'account-group-outline',
    clayIcon: 'room',
    color: '#A78BFA',
    route: '/focus/study-rooms',
    category: 'focus',
  },
  {
    id: 'safe_internet',
    title: 'Safe Internet',
    subtitle: 'DNS Shield',
    icon: 'shield-check',
    clayIcon: 'safe_internet',
    color: '#00E699',
    route: '/guardian',
    category: 'focus',
  },
  {
    id: 'family_safety',
    title: 'Family Safety',
    subtitle: 'Curfews',
    icon: 'shield-account-outline',
    clayIcon: 'family',
    color: '#10B981',
    route: '/family',
    category: 'focus',
  },
  {
    id: 'app_armory',
    title: 'App Armory',
    subtitle: 'App Limits',
    icon: 'apps',
    clayIcon: 'blocks',
    color: '#10B981',
    route: '/(tabs)/blocklist',
    category: 'focus',
  },

  // Productivity & Time
  {
    id: 'ai',
    title: 'Neuro AI',
    subtitle: 'Voice Buddy',
    icon: 'robot-outline',
    clayIcon: 'ai',
    color: '#10B981',
    route: '/lifeos/ai',
    category: 'productivity',
  },
  {
    id: 'alarms',
    title: 'Smart Alarms',
    subtitle: 'Missions',
    icon: 'alarm',
    clayIcon: 'alarm',
    color: '#EF4444',
    route: '/alarms',
    category: 'productivity',
  },
  {
    id: 'reminders',
    title: 'Reminders',
    subtitle: 'Mascot Pings',
    icon: 'bell-ring-outline',
    clayIcon: 'reminders',
    color: '#A855F7',
    route: '/reminders',
    category: 'productivity',
  },
  {
    id: 'tasks',
    title: 'Tasks & Inbox',
    subtitle: 'Quick To-Dos',
    icon: 'checkbox-marked-circle-outline',
    clayIcon: 'task',
    color: '#10B981',
    route: '/lifeos/tasks',
    category: 'productivity',
  },
  {
    id: 'calendar',
    title: 'Time Blocking',
    subtitle: 'Day Plan',
    icon: 'calendar-clock',
    clayIcon: 'calendar',
    color: '#60A5FA',
    route: '/lifeos/calendar',
    category: 'productivity',
  },
  {
    id: 'routines',
    title: 'Routines',
    subtitle: 'Daily Flows',
    icon: 'playlist-play',
    clayIcon: 'routine',
    color: '#A855F7',
    route: '/lifeos/routines',
    category: 'productivity',
  },
  {
    id: 'home_care',
    title: 'Home Care',
    subtitle: 'Room Chores',
    icon: 'home-heart',
    clayIcon: 'room',
    color: '#F59E0B',
    route: '/lifeos/home-care',
    category: 'productivity',
  },
  {
    id: 'goals',
    title: 'Goals & OKRs',
    subtitle: 'Milestones',
    icon: 'target',
    clayIcon: 'goal',
    color: '#10B981',
    route: '/lifeos/goals',
    category: 'productivity',
  },
  {
    id: 'bucket_list',
    title: 'Bucket List',
    subtitle: 'Life Dreams',
    icon: 'compass-outline',
    clayIcon: 'goal',
    color: '#F97316',
    route: '/lifeos/bucket-list',
    category: 'productivity',
  },
  {
    id: 'manifest',
    title: 'Manifest',
    subtitle: 'Affirm & Vision',
    icon: 'sparkles-outline',
    clayIcon: 'health',
    color: '#8B5CF6',
    route: '/lifeos/manifest',
    category: 'health',
  },

  // Health & Mind
  {
    id: 'vitals',
    title: 'NeuroVitals',
    subtitle: 'Steps & Water',
    icon: 'heart-pulse',
    clayIcon: 'vitals',
    color: '#10B981',
    route: '/lifeos/vitals',
    category: 'health',
  },
  {
    id: 'health',
    title: 'Mental Health',
    subtitle: 'Mood & Calm',
    icon: 'meditation',
    clayIcon: 'health',
    color: '#38BDF8',
    route: '/lifeos/health',
    category: 'health',
  },
  {
    id: 'medicine',
    title: 'Medicine',
    subtitle: 'Meds & Pings',
    icon: 'pill',
    clayIcon: 'medicine',
    color: '#18B98A',
    route: '/lifeos/medicine',
    category: 'health',
  },
  {
    id: 'habits',
    title: 'Habit Matrix',
    subtitle: 'Streaks',
    icon: 'fire',
    clayIcon: 'habit',
    color: '#F59E0B',
    route: '/habits',
    category: 'health',
  },
  {
    id: 'sleep',
    title: 'Sleep & Sounds',
    subtitle: 'Rest Guard',
    icon: 'weather-night',
    clayIcon: 'sleep',
    color: '#06B6D4',
    route: '/lifeos/sleep',
    category: 'health',
  },
  {
    id: 'journal',
    title: 'Neuro Journal',
    subtitle: 'Daily Notes',
    icon: 'book-open-page-variant',
    clayIcon: 'journal',
    color: '#818CF8',
    route: '/lifeos/journal',
    category: 'health',
  },
  {
    id: 'notes',
    title: 'Neuro Notes',
    subtitle: 'Quick Memos',
    icon: 'note-text-outline',
    clayIcon: 'notes',
    color: '#10B981',
    route: '/lifeos/notes',
    category: 'health',
  },

  // Finance
  {
    id: 'finance',
    title: 'NeuroFinance',
    subtitle: 'Budgets & UPI',
    icon: 'wallet-outline',
    clayIcon: 'finance',
    color: '#10B981',
    route: '/lifeos/finance',
    category: 'finance',
  },
  {
    id: 'wallet',
    title: 'Focus Wallet',
    subtitle: 'Coins & Perks',
    icon: 'cash-multiple',
    clayIcon: 'wallet',
    color: '#F59E0B',
    route: '/lifeos/wallet',
    category: 'finance',
  },
  {
    id: 'shopping',
    title: 'Smart Lists',
    subtitle: 'Groceries',
    icon: 'cart-outline',
    clayIcon: 'shopping',
    color: '#38BDF8',
    route: '/lifeos/shopping',
    category: 'finance',
  },

  // Shinobi & Arena
  {
    id: 'arena',
    title: 'Neuro Arena',
    subtitle: 'Brain Duels',
    icon: 'gamepad-variant-outline',
    clayIcon: 'arena',
    color: '#10B981',
    route: '/lifeos/arena',
    category: 'shinobi',
  },
  {
    id: 'battle_arenas',
    title: 'Battle Arenas',
    subtitle: 'Challenges',
    icon: 'sword-cross',
    clayIcon: 'battle_arena',
    color: '#F97316',
    route: '/(tabs)/challenges',
    category: 'shinobi',
  },
  {
    id: 'villains',
    title: 'Boss Battles',
    subtitle: 'Habit Bosses',
    icon: 'skull-crossbones-outline',
    clayIcon: 'boss',
    color: '#EF4444',
    route: '/lifeos/villains',
    category: 'shinobi',
  },
  {
    id: 'castle',
    title: 'Ninja Citadel',
    subtitle: 'Realm Base',
    icon: 'castle',
    clayIcon: 'citadel',
    color: '#F59E0B',
    route: '/lifeos/castle',
    category: 'shinobi',
  },
  {
    id: 'forge',
    title: 'Dojo Forge',
    subtitle: 'Gear & Craft',
    icon: 'anvil',
    clayIcon: 'forge',
    color: '#A78BFA',
    route: '/lifeos/forge',
    category: 'shinobi',
  },
  {
    id: 'friends',
    title: 'Shadow Clan',
    subtitle: 'Friends',
    icon: 'account-group',
    clayIcon: 'clan',
    color: '#38BDF8',
    route: '/lifeos/friends',
    category: 'shinobi',
  },
  {
    id: 'profile',
    title: 'Shinobi Profile',
    subtitle: 'Belt & Badges',
    icon: 'ninja',
    clayIcon: 'belt',
    color: '#10B981',
    route: '/lifeos/profile',
    category: 'shinobi',
  },
  {
    id: 'health_records',
    title: 'Health Records',
    subtitle: 'Labs & Vault',
    icon: 'folder-heart-outline',
    clayIcon: 'notes',
    color: '#8B5CF6',
    route: '/lifeos/health-records',
    category: 'health',
  },
  {
    id: 'privacy_shield',
    title: 'Privacy Shield',
    subtitle: 'Cam & Mic Audit',
    icon: 'shield-lock-outline',
    clayIcon: 'guardian',
    color: '#EF4444',
    route: '/lifeos/guardian/privacy-shield',
    category: 'focus',
  },
];

const MODULE_KEYWORDS: Record<string, string[]> = {
  deep_focus: ['pomodoro', 'timer', 'focus', 'detox', 'study'],
  scroll_guard: ['reel', 'reels', 'short', 'shorts', 'insta', 'instagram', 'doom', 'scroll'],
  notif_filter: ['notification', 'notif', 'quiet', 'inbox', 'mute'],
  safe_internet: ['dns', 'vpn', 'block', 'adult', 'website', 'internet'],
  app_armory: ['block', 'limit', 'armory', 'lock', 'vault', 'apps'],
  privacy_shield: ['camera', 'mic', 'microphone', 'privacy', 'permission', 'audit'],
  ai: ['jarvis', 'voice', 'buddy', 'assistant', 'chat', 'neuro'],
  alarms: ['wake', 'clock', 'morning', 'mission', 'alarm'],
  reminders: ['water', 'hydrate', 'hydration', 'birthday', 'nudge', 'remind'],
  habits: ['streak', 'daily', 'routine', 'habit'],
  tasks: ['todo', 'task', 'list', 'checklist'],
  notes: ['memo', 'write', 'note'],
  calendar: ['schedule', 'event', 'plan', 'calendar'],
  vitals: ['heart', 'bpm', 'spo2', 'oxygen', 'watch', 'boat', 'fit', 'health connect', 'steps', 'hrv', 'vo2', 'stress', 'bp'],
  body: ['period', 'cycle', 'fast', 'fasting', 'hydration', 'water', 'macro', 'calories', 'weight', 'bmi', 'body'],
  medicine: ['pill', 'med', 'meds', 'dose', 'tablet', 'refill', 'vitamin', 'supplement'],
  health_records: ['lab', 'report', 'prescription', 'vaccine', 'allergy', 'doctor', 'emergency', 'record', 'vault'],
  sleep: ['bed', 'nap', 'curfew', 'snore', 'dream', 'rest', 'sleep'],
  mind: ['breath', 'breathing', 'calm', 'meditate', 'meditation', 'mood', 'anxiety', 'amaidhi', 'mind'],
  finance: ['money', 'budget', 'expense', 'bill', 'bank', 'spend', 'upi', 'wallet', 'cash'],
  shopping: ['grocery', 'groceries', 'buy', 'cart', 'list', 'pantry', 'market', 'shop'],
};

/**
 * Searches LifeOS modules by title, subtitle, category, or natural synonym keywords.
 */
export function searchNinjaModules(query: string, limit = 6): NinjaModuleItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const scored: { mod: NinjaModuleItem; score: number }[] = [];
  for (const mod of ALL_NINJA_MODULES) {
    const title = mod.title.toLowerCase();
    const sub = mod.subtitle.toLowerCase();
    const cat = mod.category.toLowerCase();
    const keywords = MODULE_KEYWORDS[mod.id] ?? [];

    let score = 0;
    if (title === q) score = 100;
    else if (title.startsWith(q)) score = 80;
    else if (title.includes(q)) score = 60;
    else if (keywords.some((k) => k.startsWith(q))) score = 45;
    else if (keywords.some((k) => k.includes(q))) score = 35;
    else if (sub.includes(q)) score = 25;
    else if (cat.includes(q)) score = 15;

    if (score > 0) scored.push({ mod, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.mod.title.localeCompare(b.mod.title))
    .slice(0, limit)
    .map((s) => s.mod);
}

const DOJO_FAVORITES_KEY = '@neuroninja_dojo_favorites_v1';

export const DEFAULT_DOJO_FAVORITES = [
  'alarms',
  'deep_focus',
  'habits',
  'finance',
  'vitals',
  'ai',
];

export const DOJO_PRESETS: { id: string; label: string; ids: string[] }[] = [
  { id: 'minimal', label: 'Minimalist (4)', ids: ['alarms', 'deep_focus', 'tasks', 'ai'] },
  {
    id: 'student',
    label: 'Student Focus (6)',
    ids: ['alarms', 'deep_focus', 'study_rooms', 'calendar', 'habits', 'arena'],
  },
  {
    id: 'all_rounder',
    label: 'All-Rounder (8)',
    ids: ['alarms', 'deep_focus', 'habits', 'finance', 'vitals', 'reminders', 'notif_filter', 'ai'],
  },
];

export async function getDojoFavorites(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(DOJO_FAVORITES_KEY);
    if (!raw) return DEFAULT_DOJO_FAVORITES;
    const parsed = JSON.parse(raw) as string[];
    const valid = new Set(ALL_NINJA_MODULES.map((m) => m.id));
    const filtered = Array.isArray(parsed) ? parsed.filter((id) => valid.has(id)) : [];
    return filtered.length > 0 ? filtered : DEFAULT_DOJO_FAVORITES;
  } catch {
    return DEFAULT_DOJO_FAVORITES;
  }
}

export async function saveDojoFavorites(ids: string[]): Promise<string[]> {
  const valid = new Set(ALL_NINJA_MODULES.map((m) => m.id));
  const clean = Array.from(new Set(ids.filter((id) => valid.has(id))));
  await AsyncStorage.setItem(DOJO_FAVORITES_KEY, JSON.stringify(clean)).catch(() => {});
  return clean;
}

export async function toggleDojoFavorite(id: string): Promise<string[]> {
  const current = await getDojoFavorites();
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  return saveDojoFavorites(next);
}
