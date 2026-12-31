import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';

const CACHE_KEY = '@nn_ui_locator_cache_v1';
const MAX_ENTRIES = 120;
const MAX_FAILS_BEFORE_EVICT = 2;

export interface CachedLocator {
  packageName: string;
  intentKey: string;
  screenSignature: string;
  matchText?: string;
  matchDesc?: string;
  x: number;
  y: number;
  hitCount: number;
  failCount: number;
  lastVerifiedAt: string;
}

class UiLocatorCache {
  private memory: CachedLocator[] | null = null;

  private makeKey(pkg: string, intentKey: string): string {
    return `${pkg.toLowerCase()}::${intentKey.toLowerCase()}`;
  }

  private async load(): Promise<CachedLocator[]> {
    if (this.memory) return this.memory;
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      const parsed = raw ? (JSON.parse(raw) as CachedLocator[]) : [];
      this.memory = Array.isArray(parsed) ? parsed : [];
    } catch {
      this.memory = [];
    }
    return this.memory;
  }

  private async persist(entries: CachedLocator[]): Promise<void> {
    this.memory = entries
      .sort((a, b) => b.hitCount - a.hitCount || b.lastVerifiedAt.localeCompare(a.lastVerifiedAt))
      .slice(0, MAX_ENTRIES);
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(this.memory)).catch(() => {});
  }

  async getLocator(packageName: string, intentKey: string): Promise<CachedLocator | null> {
    if (!packageName || !intentKey) return null;
    const entries = await this.load();
    const target = this.makeKey(packageName, intentKey);
    return entries.find((e) => this.makeKey(e.packageName, e.intentKey) === target) ?? null;
  }

  async recordSuccess(entry: {
    packageName: string;
    intentKey: string;
    screenSignature: string;
    matchText?: string;
    matchDesc?: string;
    x: number;
    y: number;
  }): Promise<void> {
    if (!entry.packageName || !entry.intentKey) return;
    const entries = await this.load();
    const key = this.makeKey(entry.packageName, entry.intentKey);
    const now = new Date().toISOString();
    const existing = entries.find((e) => this.makeKey(e.packageName, e.intentKey) === key);

    if (existing) {
      existing.screenSignature = entry.screenSignature;
      existing.matchText = entry.matchText ?? existing.matchText;
      existing.matchDesc = entry.matchDesc ?? existing.matchDesc;
      existing.x = Math.round(entry.x);
      existing.y = Math.round(entry.y);
      existing.hitCount += 1;
      existing.failCount = 0;
      existing.lastVerifiedAt = now;
    } else {
      entries.push({
        ...entry,
        x: Math.round(entry.x),
        y: Math.round(entry.y),
        hitCount: 1,
        failCount: 0,
        lastVerifiedAt: now,
      });
    }
    await this.persist(entries);
  }

  async recordFailure(packageName: string, intentKey: string): Promise<void> {
    const entries = await this.load();
    const key = this.makeKey(packageName, intentKey);
    const idx = entries.findIndex((e) => this.makeKey(e.packageName, e.intentKey) === key);
    if (idx === -1) return;
    entries[idx].failCount += 1;
    if (entries[idx].failCount >= MAX_FAILS_BEFORE_EVICT) {
      entries.splice(idx, 1); // Auto-evict stale selector so agent re-learns
    }
    await this.persist(entries);
  }

  async clear(): Promise<void> {
    this.memory = [];
    await AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
  }
}

export const uiLocatorCache = new UiLocatorCache();

export async function getNativeLearnedCount(): Promise<number> {
  if (Platform.OS !== 'android') return 0;
  try {
    return (await NativeModules.NinjaScreenAgentBridge?.getLearnedLocatorCount?.()) ?? 0;
  } catch {
    return 0;
  }
}

export async function clearNativeLearnedMemory(): Promise<void> {
  if (Platform.OS === 'android') {
    await NativeModules.NinjaScreenAgentBridge?.clearLearnedLocators?.().catch(() => {});
  }
  await AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
}
