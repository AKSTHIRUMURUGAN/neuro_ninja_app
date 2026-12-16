import AsyncStorage from '@react-native-async-storage/async-storage';

export type ModuleCategory = 'focus' | 'productivity' | 'health' | 'finance' | 'shinobi';

export interface NinjaModuleItem {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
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
    subtitle: 'Pomodoro & Detox',
    icon: 'timer-outline',
    color: '#EC4899',
    route: '/focus/pomodoro',
    category: 'focus',
  },
  {
    id: 'ghost_mode',
    title: 'Ghost Mode',
    subtitle: 'Zero-Distraction UI',
    icon: 'ghost-outline',
    color: '#94A3B8',
    route: '/focus/ghost-launcher',
    category: 'focus',
  },
  {
    id: 'notif_filter',
    title: 'Notif Filter',
    subtitle: 'Staged Quiet Inbox',
    icon: 'bell-cancel-outline',
    color: '#06B6D4',
    route: '/notifications',
    category: 'focus',
  },
  {
    id: 'study_rooms',
    title: 'Study Lounges',
    subtitle: 'JEE, NEET, UPSC Rooms',
    icon: 'account-group-outline',
    color: '#A78BFA',
    route: '/focus/study-rooms',
    category: 'focus',
  },
  {
    id: 'safe_internet',
    title: 'Safe Internet',
    subtitle: 'DNS Threat Firewall',
    icon: 'shield-check',
    color: '#00E699',
    route: '/guardian',
    category: 'focus',
  },
  {
    id: 'family_safety',
    title: 'Family Safety',
    subtitle: 'Curfews & Supervision',
    icon: 'shield-account-outline',
    color: '#10B981',
    route: '/family',
    category: 'focus',
  },
  {
    id: 'app_armory',
    title: 'App Armory',
    subtitle: 'Blocklist & App Shield',
    icon: 'apps',
    color: '#10B981',
    route: '/(tabs)/blocklist',
    category: 'focus',
  },

  // Productivity & Time
  {
    id: 'ai',
    title: 'Neuro AI',
    subtitle: 'Dojo Companion & Voice',
    icon: 'robot-outline',
    color: '#10B981',
    route: '/lifeos/ai',
    category: 'productivity',
  },
  {
    id: 'alarms',
    title: 'Smart Alarms',
    subtitle: 'Math & Shake Missions',
    icon: 'alarm',
    color: '#EF4444',
    route: '/alarms',
    category: 'productivity',
  },
  {
    id: 'reminders',
    title: 'Smart Reminders',
    subtitle: 'Hydration, Mascot & Nag',
    icon: 'bell-ring-outline',
    color: '#A855F7',
    route: '/reminders',
    category: 'productivity',
  },
  {
    id: 'tasks',
    title: 'Tasks & Inbox',
    subtitle: 'Kanban, Matrix & NLP',
    icon: 'checkbox-marked-circle-outline',
    color: '#10B981',
    route: '/lifeos/tasks',
    category: 'productivity',
  },
  {
    id: 'calendar',
    title: 'Time Blocking',
    subtitle: 'Day Timeline & Plan Day',
    icon: 'calendar-clock',
    color: '#60A5FA',
    route: '/lifeos/calendar',
    category: 'productivity',
  },
  {
    id: 'routines',
    title: 'Routines',
    subtitle: 'Morning & Night Flows',
    icon: 'playlist-play',
    color: '#A855F7',
    route: '/lifeos/routines',
    category: 'productivity',
  },
  {
    id: 'goals',
    title: 'Goals & OKRs',
    subtitle: 'Milestones & Bounties',
    icon: 'target',
    color: '#10B981',
    route: '/lifeos/goals',
    category: 'productivity',
  },

  // Health & Mind
  {
    id: 'vitals',
    title: 'NeuroVitals',
    subtitle: 'Steps, Water & Meds',
    icon: 'heart-pulse',
    color: '#10B981',
    route: '/lifeos/vitals',
    category: 'health',
  },
  {
    id: 'health',
    title: 'Mental Health',
    subtitle: 'Mood & Breathwork',
    icon: 'meditation',
    color: '#38BDF8',
    route: '/lifeos/health',
    category: 'health',
  },
  {
    id: 'habits',
    title: 'Habit Matrix',
    subtitle: 'Streaks & Recovery',
    icon: 'fire',
    color: '#F59E0B',
    route: '/habits',
    category: 'health',
  },
  {
    id: 'sleep',
    title: 'Sleep & Sounds',
    subtitle: 'Diary & Bedtime Guard',
    icon: 'weather-night',
    color: '#06B6D4',
    route: '/lifeos/sleep',
    category: 'health',
  },
  {
    id: 'journal',
    title: 'Neuro Journal',
    subtitle: 'Gratitude & Vent',
    icon: 'book-open-page-variant',
    color: '#818CF8',
    route: '/lifeos/journal',
    category: 'health',
  },
  {
    id: 'notes',
    title: 'Neuro Notes',
    subtitle: 'Offline Markdown Hub',
    icon: 'note-text-outline',
    color: '#10B981',
    route: '/lifeos/notes',
    category: 'health',
  },

  // Finance
  {
    id: 'finance',
    title: 'NeuroFinance',
    subtitle: 'Budgets, UPI & Net Worth',
    icon: 'wallet-outline',
    color: '#10B981',
    route: '/lifeos/finance',
    category: 'finance',
  },
  {
    id: 'wallet',
    title: 'Focus Wallet',
    subtitle: 'Coins, Rewards & Ledger',
    icon: 'cash-multiple',
    color: '#F59E0B',
    route: '/lifeos/wallet',
    category: 'finance',
  },
  {
    id: 'shopping',
    title: 'Smart Lists',
    subtitle: 'Groceries & Packing',
    icon: 'cart-outline',
    color: '#38BDF8',
    route: '/lifeos/shopping',
    category: 'finance',
  },

  // Shinobi & Arena
  {
    id: 'arena',
    title: 'Neuro Arena',
    subtitle: '2P & Online Brain Duels',
    icon: 'gamepad-variant-outline',
    color: '#10B981',
    route: '/lifeos/arena',
    category: 'shinobi',
  },
  {
    id: 'brain_arcade',
    title: 'Brain Arcade',
    subtitle: 'Stroop & Dual N-Back',
    icon: 'controller-classic-outline',
    color: '#60A5FA',
    route: '/dojo-games',
    category: 'shinobi',
  },
  {
    id: 'battle_arenas',
    title: 'Battle Arenas',
    subtitle: 'Stakes & Challenges',
    icon: 'sword-cross',
    color: '#F97316',
    route: '/(tabs)/challenges',
    category: 'shinobi',
  },
  {
    id: 'villains',
    title: 'Boss Battles',
    subtitle: 'Daily Habit Villains',
    icon: 'skull-crossbones-outline',
    color: '#EF4444',
    route: '/lifeos/villains',
    category: 'shinobi',
  },
  {
    id: 'castle',
    title: 'Ninja Citadel',
    subtitle: 'Isometric Realm Base',
    icon: 'castle',
    color: '#F59E0B',
    route: '/lifeos/castle',
    category: 'shinobi',
  },
  {
    id: 'forge',
    title: 'Dojo Forge',
    subtitle: 'Weapons & Gear',
    icon: 'anvil',
    color: '#A78BFA',
    route: '/lifeos/forge',
    category: 'shinobi',
  },
  {
    id: 'friends',
    title: 'Shadow Clan',
    subtitle: 'Friends & Duels',
    icon: 'account-group',
    color: '#38BDF8',
    route: '/lifeos/friends',
    category: 'shinobi',
  },
  {
    id: 'profile',
    title: 'Shinobi Profile',
    subtitle: 'Belt, Stats & Badges',
    icon: 'ninja',
    color: '#10B981',
    route: '/lifeos/profile',
    category: 'shinobi',
  },
];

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
