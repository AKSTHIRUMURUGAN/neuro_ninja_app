import AsyncStorage from '@react-native-async-storage/async-storage';

export type TreeSpecies = 'bonsai' | 'bamboo' | 'sakura' | 'lotus';

export interface TreeSpeciesMeta {
  id: TreeSpecies;
  name: string;
  tagline: string;
  cost: number;
  accent: string;
  canopyColor: string;
  iconName: 'tree-outline' | 'sprout' | 'flower-tulip-outline' | 'spa';
}

export interface PlantRecord {
  id: string;
  species: TreeSpecies;
  name: string;
  timestamp: number;
  durationMinutes: number;
  completed: boolean;
}

export const TREE_SPECIES_CATALOG: Record<TreeSpecies, TreeSpeciesMeta> = {
  bonsai: {
    id: 'bonsai',
    name: 'Zen Bonsai',
    tagline: 'Ancient calm & steady roots',
    cost: 0,
    accent: '#10B981',
    canopyColor: '#10B981',
    iconName: 'tree-outline',
  },
  bamboo: {
    id: 'bamboo',
    name: 'Jade Bamboo',
    tagline: 'Tall resilience in every block',
    cost: 50,
    accent: '#22C55E',
    canopyColor: '#4ADE80',
    iconName: 'sprout',
  },
  sakura: {
    id: 'sakura',
    name: 'Sakura Cherry',
    tagline: 'Blossoms of deep presence',
    cost: 100,
    accent: '#EC4899',
    canopyColor: '#F472B6',
    iconName: 'flower-tulip-outline',
  },
  lotus: {
    id: 'lotus',
    name: 'Golden Lotus',
    tagline: 'Rare bloom of unbreakable focus',
    cost: 150,
    accent: '#F59E0B',
    canopyColor: '#FBBF24',
    iconName: 'spa',
  },
};

const GROVE_STORAGE_KEY = '@neuro_ninja_focus_grove_v1';
const ACTIVE_SEED_KEY = '@neuro_ninja_active_seed_v1';
const UNLOCKED_SEEDS_KEY = '@neuro_ninja_unlocked_seeds_v1';

type ForestListener = () => void;
const listeners = new Set<ForestListener>();

function notifyForestChanged() {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

export function subscribeFocusForest(listener: ForestListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function getActiveSeed(): Promise<TreeSpecies> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_SEED_KEY);
    if (raw && raw in TREE_SPECIES_CATALOG) return raw as TreeSpecies;
  } catch {}
  return 'bonsai';
}

export async function setActiveSeed(species: TreeSpecies): Promise<void> {
  try {
    await AsyncStorage.setItem(ACTIVE_SEED_KEY, species);
    notifyForestChanged();
  } catch {}
}

export async function getUnlockedSeeds(): Promise<TreeSpecies[]> {
  try {
    const raw = await AsyncStorage.getItem(UNLOCKED_SEEDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TreeSpecies[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return Array.from(new Set<TreeSpecies>(['bonsai', ...parsed]));
      }
    }
  } catch {}
  return ['bonsai'];
}

export async function unlockSeed(species: TreeSpecies): Promise<TreeSpecies[]> {
  const current = await getUnlockedSeeds();
  const next = Array.from(new Set<TreeSpecies>([...current, species]));
  try {
    await AsyncStorage.setItem(UNLOCKED_SEEDS_KEY, JSON.stringify(next));
    await AsyncStorage.setItem(ACTIVE_SEED_KEY, species);
    notifyForestChanged();
  } catch {}
  return next;
}

export async function getGrovePlants(): Promise<PlantRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(GROVE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PlantRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function addPlantToGrove(
  species: TreeSpecies,
  name: string,
  durationMinutes: number
): Promise<void> {
  try {
    const list = await getGrovePlants();
    list.unshift({
      id: `plant_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      species,
      name: name || TREE_SPECIES_CATALOG[species].name,
      timestamp: Date.now(),
      durationMinutes,
      completed: true,
    });
    await AsyncStorage.setItem(GROVE_STORAGE_KEY, JSON.stringify(list));
    notifyForestChanged();
  } catch (e) {
    console.error('Failed to add plant to grove:', e);
  }
}

export async function addWitheredPlantToGrove(
  species: TreeSpecies = 'bonsai',
  durationMinutes = 0
): Promise<void> {
  try {
    const list = await getGrovePlants();
    list.unshift({
      id: `plant_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      species,
      name: `Withered ${TREE_SPECIES_CATALOG[species].name}`,
      timestamp: Date.now(),
      durationMinutes,
      completed: false,
    });
    await AsyncStorage.setItem(GROVE_STORAGE_KEY, JSON.stringify(list));
    notifyForestChanged();
  } catch (e) {
    console.error('Failed to add withered plant to grove:', e);
  }
}
