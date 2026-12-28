import AsyncStorage from '@react-native-async-storage/async-storage';
import { realmApiClient } from '../shinobi-realm/realm-api-client';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  VISION_TEMPLATES,
  type BoardBackground,
  type SyncStatus,
  type VisionBoard,
} from '../../types/vision-board';

const STORAGE_KEY = '@nn_vision_boards_v1';

type SyncListener = (status: SyncStatus) => void;

class VisionBoardService {
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private status: SyncStatus = 'saved';
  private listeners = new Set<SyncListener>();

  subscribeStatus(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(next: SyncStatus) {
    this.status = next;
    this.listeners.forEach((fn) => fn(next));
  }

  async loadLocalBoards(): Promise<VisionBoard[]> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as VisionBoard[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async saveLocalBoards(boards: VisionBoard[]): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
    } catch {}
  }

  async fetchCloudBoards(): Promise<VisionBoard[] | null> {
    try {
      const res = await realmApiClient.request<{ boards: VisionBoard[] }>(
        'GET',
        '/api/vision-boards'
      );
      if (!res.ok || !res.data?.boards) return null;
      return res.data.boards;
    } catch {
      return null;
    }
  }

  /**
   * Loads local boards immediately, then merges newer cloud boards if authenticated.
   */
  async loadMergedBoards(): Promise<VisionBoard[]> {
    const local = await this.loadLocalBoards();
    const cloud = await this.fetchCloudBoards();
    if (!cloud) {
      if (local.length > 0) this.setStatus('offline');
      return local;
    }

    const map = new Map<string, VisionBoard>();
    for (const b of local) map.set(b.id, b);
    for (const cb of cloud) {
      const lb = map.get(cb.id);
      if (!lb || cb.updatedAt >= lb.updatedAt) {
        map.set(cb.id, cb);
      }
    }
    const merged = Array.from(map.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    await this.saveLocalBoards(merged);
    this.setStatus('saved');
    return merged;
  }

  createBoard(opts: {
    title: string;
    year?: string;
    intention?: string;
    background?: BoardBackground;
    templateId?: string;
  }): VisionBoard {
    const now = new Date().toISOString();
    const tpl = opts.templateId
      ? VISION_TEMPLATES.find((t) => t.id === opts.templateId)
      : undefined;

    return {
      id: `vb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: opts.title.trim() || tpl?.name || '2027 Vision',
      year: opts.year ?? '2027',
      intention: opts.intention ?? tpl?.intention ?? '',
      background: opts.background ?? tpl?.background ?? 'warm_paper',
      logicalWidth: LOGICAL_WIDTH,
      logicalHeight: LOGICAL_HEIGHT,
      version: 1,
      items: (tpl?.items ?? []).map((it, idx) => ({
        ...it,
        id: `vi_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      })),
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * Saves locally immediately and debounces cloud sync (1.2s) so gestures never spam API.
   */
  persistAndQueueSync(allBoards: VisionBoard[], changedBoard: VisionBoard): void {
    void this.saveLocalBoards(allBoards);
    this.setStatus('saving');

    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      void this.pushBoardToCloud(changedBoard, allBoards);
    }, 1200);
  }

  async pushBoardToCloud(board: VisionBoard, allBoards?: VisionBoard[]): Promise<boolean> {
    try {
      const res = await realmApiClient.request<{ board?: VisionBoard }>(
        'PUT',
        `/api/vision-boards/${encodeURIComponent(board.id)}`,
        board
      );
      if (res.ok && res.data?.board) {
        if (allBoards) {
          const updated = allBoards.map((b) =>
            b.id === board.id ? res.data!.board! : b
          );
          await this.saveLocalBoards(updated);
        }
        this.setStatus('saved');
        return true;
      }
      if (res.status === 401) {
        this.setStatus('offline');
        return false;
      }
      this.setStatus('retry');
      return false;
    } catch {
      this.setStatus('offline');
      return false;
    }
  }

  async deleteBoard(boardId: string, remaining: VisionBoard[]): Promise<void> {
    await this.saveLocalBoards(remaining);
    try {
      await realmApiClient.request(
        'DELETE',
        `/api/vision-boards/${encodeURIComponent(boardId)}`
      );
    } catch {}
  }
}

export const visionBoardService = new VisionBoardService();
