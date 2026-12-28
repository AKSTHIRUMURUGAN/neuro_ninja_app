import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  BOARD_BACKGROUNDS,
  VISION_TEMPLATES,
  type BoardBackground,
  type SyncStatus,
  type VisionBoard,
  type VisionItem,
} from '../../../types/vision-board';
import { visionBoardService } from '../../../services/vision-board/vision-board-service';
import { goalService } from '../../../services/goals/goal-service';
import { getTaskById, toggleTaskComplete } from '../../../services/tasks/task-engine';
import { VisionCanvas } from '../../../components/vision-board/VisionCanvas';
import { AddVisionItemSheet } from '../../../components/vision-board/AddVisionItemSheet';
import { EditVisionItemModal } from '../../../components/vision-board/EditVisionItemModal';
import { VisionSlideshowModal } from '../../../components/vision-board/VisionSlideshowModal';

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });

export default function VisionBoardScreen() {
  const router = useRouter();
  const [boards, setBoards] = useState<VisionBoard[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saved');
  const [addOpen, setAddOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [boardMetaOpen, setBoardMetaOpen] = useState(false);
  const [sharePreviewOpen, setSharePreviewOpen] = useState(false);
  const [draftBoardTitle, setDraftBoardTitle] = useState('');
  const [draftBoardYear, setDraftBoardYear] = useState('');
  const [draftBoardIntention, setDraftBoardIntention] = useState('');
  const [editingItem, setEditingItem] = useState<VisionItem | null>(null);
  const [inspectItem, setInspectItem] = useState<VisionItem | null>(null);
  const [inspectLinkStatus, setInspectLinkStatus] = useState<string | null>(null);

  // Undo / Redo stacks per session
  const [undoStack, setUndoStack] = useState<VisionItem[][]>([]);
  const [redoStack, setRedoStack] = useState<VisionItem[][]>([]);

  useEffect(() => {
    const unsub = visionBoardService.subscribeStatus(setSyncStatus);
    void visionBoardService.loadMergedBoards().then((loaded) => {
      setBoards(loaded);
      if (loaded.length > 0) setActiveBoardId(loaded[0].id);
    });
    return unsub;
  }, []);

  const activeBoard = boards.find((b) => b.id === activeBoardId) ?? null;

  const updateBoard = (nextBoard: VisionBoard, pushUndo = true) => {
    if (pushUndo && activeBoard) {
      setUndoStack((prev) => [...prev.slice(-19), activeBoard.items]);
      setRedoStack([]);
    }
    const stamped: VisionBoard = {
      ...nextBoard,
      updatedAt: new Date().toISOString(),
    };
    const nextAll = boards.map((b) => (b.id === stamped.id ? stamped : b));
    setBoards(nextAll);
    visionBoardService.persistAndQueueSync(nextAll, stamped);
  };

  const handleCreateBoard = (templateId?: string) => {
    const nb = visionBoardService.createBoard({
      title: templateId
        ? VISION_TEMPLATES.find((t) => t.id === templateId)?.name ?? '2027 Vision'
        : '2027 Vision',
      templateId,
    });
    const nextAll = [nb, ...boards];
    setBoards(nextAll);
    setActiveBoardId(nb.id);
    setTemplateOpen(false);
    visionBoardService.persistAndQueueSync(nextAll, nb);
  };

  const handleCommitTransform = (
    id: string,
    patch: { x?: number; y?: number; width?: number; height?: number; rotation?: number }
  ) => {
    if (!activeBoard) return;
    const nextItems = activeBoard.items.map((it) =>
      it.id === id ? ({ ...it, ...patch } as VisionItem) : it
    );
    updateBoard({ ...activeBoard, items: nextItems });
  };

  const handleUndo = () => {
    if (!activeBoard || undoStack.length === 0) return;
    const prevItems = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, activeBoard.items]);
    updateBoard({ ...activeBoard, items: prevItems }, false);
  };

  const handleRedo = () => {
    if (!activeBoard || redoStack.length === 0) return;
    const nextItems = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, activeBoard.items]);
    updateBoard({ ...activeBoard, items: nextItems }, false);
  };

  const handleAutoArrange = () => {
    if (!activeBoard) return;
    const arranged = activeBoard.items.map((it, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      return {
        ...it,
        x: 60 + col * 340,
        y: 60 + row * 250,
        rotation: ((idx % 3) - 1) * 1.5,
      } as VisionItem;
    });
    updateBoard({ ...activeBoard, items: arranged });
  };

  const handleInspect = async (item: VisionItem) => {
    setInspectItem(item);
    setInspectLinkStatus(null);
    if (item.type === 'goal' && item.linkedGoalId) {
      const g = await goalService.getGoalById(item.linkedGoalId).catch(() => null);
      setInspectLinkStatus(
        g ? `Live progress: ${g.progress}%${g.targetDate ? ` · Target ${g.targetDate}` : ''}` : 'Link unavailable (goal deleted)'
      );
    } else if (item.type === 'task' && item.linkedTaskId) {
      const t = await getTaskById(item.linkedTaskId).catch(() => null);
      setInspectLinkStatus(
        t
          ? t.status === 'completed'
            ? 'Completed'
            : 'Pending milestone'
          : 'Link unavailable (task deleted)'
      );
    }
  };

  const selectedItem = activeBoard?.items.find((i) => i.id === selectedId) ?? null;

  const mutateSelected = (fn: (item: VisionItem) => VisionItem | null) => {
    if (!activeBoard || !selectedItem) return;
    const nextItems: VisionItem[] = [];
    for (const it of activeBoard.items) {
      if (it.id === selectedItem.id) {
        const res = fn(it);
        if (res) nextItems.push(res);
      } else {
        nextItems.push(it);
      }
    }
    updateBoard({ ...activeBoard, items: nextItems });
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={20} color="#2F2118" />
        </TouchableOpacity>

        <TouchableOpacity
          style={{ flex: 1, minWidth: 0 }}
          onPress={() => {
            if (!activeBoard) return;
            setDraftBoardTitle(activeBoard.title);
            setDraftBoardYear(activeBoard.year ?? '');
            setDraftBoardIntention(activeBoard.intention ?? '');
            setBoardMetaOpen(true);
          }}
        >
          <Text style={styles.boardTitle} numberOfLines={1}>
            {activeBoard?.title ?? 'Vision Studio'}
            {activeBoard?.year ? ` · ${activeBoard.year}` : ''}
          </Text>
          {activeBoard?.intention ? (
            <Text style={styles.syncLabel} numberOfLines={1}>
              {activeBoard.intention}
            </Text>
          ) : null}
          <TouchableOpacity
            onPress={() => {
              if (activeBoard && (syncStatus === 'offline' || syncStatus === 'retry')) {
                void visionBoardService.pushBoardToCloud(activeBoard, boards);
              }
            }}
          >
            <Text style={styles.syncLabel}>
              {syncStatus === 'saving'
                ? 'Saving...'
                : syncStatus === 'offline'
                  ? 'Offline · Tap to retry sync'
                  : syncStatus === 'retry'
                    ? 'Sync failed · Tap to retry'
                    : 'Synced to cloud'}
            </Text>
          </TouchableOpacity>
        </TouchableOpacity>

        {activeBoard && !isEditMode ? (
          <>
            <TouchableOpacity
              onPress={() => setSharePreviewOpen(true)}
              style={styles.iconBtn}
              accessibilityLabel="Export or share board"
            >
              <Ionicons name="share-outline" size={18} color="#2F2118" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setSlideshowOpen(true)}
              style={[styles.modePill, { marginRight: 4 }]}
            >
              <Ionicons name="play" size={13} color="#2F2118" />
              <Text style={styles.modeText}>Slideshow</Text>
            </TouchableOpacity>
          </>
        ) : null}

        <TouchableOpacity
          onPress={() => {
            void Haptics.selectionAsync();
            setSelectedId(null);
            setIsEditMode((v) => !v);
          }}
          style={[styles.modePill, !isEditMode && styles.modePillView]}
        >
          <Ionicons
            name={isEditMode ? 'eye-outline' : 'pencil'}
            size={14}
            color={isEditMode ? '#2F2118' : '#FFFFFF'}
          />
          <Text style={[styles.modeText, !isEditMode && { color: '#FFFFFF' }]}>
            {isEditMode ? 'View' : 'Edit'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Board Switcher & Background Swatches */}
      {activeBoard ? (
        <View style={styles.subBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subRow}>
            {boards.map((b) => (
              <TouchableOpacity
                key={b.id}
                onPress={() => {
                  setActiveBoardId(b.id);
                  setSelectedId(null);
                }}
                style={[styles.boardChip, b.id === activeBoard.id && styles.boardChipActive]}
              >
                <Text
                  style={[styles.boardChipText, b.id === activeBoard.id && { color: '#FFF' }]}
                >
                  {b.title}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => setTemplateOpen(true)} style={styles.newBoardChip}>
              <Ionicons name="add" size={14} color="#5C3A28" />
              <Text style={styles.boardChipText}>New Board</Text>
            </TouchableOpacity>

            {(Object.keys(BOARD_BACKGROUNDS) as BoardBackground[]).map((bg) => (
              <TouchableOpacity
                key={bg}
                onPress={() => updateBoard({ ...activeBoard, background: bg })}
                style={[
                  styles.bgDot,
                  { backgroundColor: BOARD_BACKGROUNDS[bg].bg },
                  activeBoard.background === bg && styles.bgDotActive,
                ]}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Main Board or Empty State */}
      {!activeBoard ? (
        <View style={styles.emptyWrap}>
          <Ionicons name="sparkles-outline" size={44} color="#8C6D3F" />
          <Text style={styles.emptyTitle}>Your Personal Vision Wall</Text>
          <Text style={styles.emptySub}>
            Pin photos, handwritten notes, places, and goals onto a tactile board synced across Web &amp; Mobile.
          </Text>
          <View style={styles.emptyActions}>
            <TouchableOpacity onPress={() => handleCreateBoard()} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Start Blank</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setTemplateOpen(true)} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Choose a Template</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <VisionCanvas
          board={activeBoard}
          selectedId={selectedId}
          isEditMode={isEditMode}
          snapToGrid={snapToGrid}
          onSelect={setSelectedId}
          onInspect={(it) => void handleInspect(it)}
          onCommitTransform={handleCommitTransform}
        />
      )}

      {/* Floating Edit Toolbar */}
      {activeBoard && isEditMode ? (
        <View style={styles.bottomBar}>
          <View style={styles.toolGroup}>
            <TouchableOpacity onPress={handleUndo} disabled={undoStack.length === 0} style={styles.toolBtn}>
              <Ionicons name="arrow-undo" size={18} color={undoStack.length ? '#2F2118' : '#C4B5A5'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleRedo} disabled={redoStack.length === 0} style={styles.toolBtn}>
              <Ionicons name="arrow-redo" size={18} color={redoStack.length ? '#2F2118' : '#C4B5A5'} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setSnapToGrid((s) => !s)}
              style={[styles.toolBtn, snapToGrid && styles.toolBtnActive]}
            >
              <Ionicons name="grid-outline" size={17} color={snapToGrid ? '#FFF' : '#2F2118'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleAutoArrange} style={styles.toolBtn}>
              <Ionicons name="apps-outline" size={17} color="#2F2118" />
            </TouchableOpacity>
          </View>

          {selectedItem ? (
            <View style={styles.toolGroup}>
              <TouchableOpacity
                onPress={() => setEditingItem(selectedItem)}
                style={styles.toolBtn}
              >
                <Ionicons name="create-outline" size={17} color="#2F2118" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const copy: VisionItem = {
                    ...selectedItem,
                    id: `vi_${Date.now()}`,
                    x: selectedItem.x + 24,
                    y: selectedItem.y + 24,
                    zIndex: Math.max(...activeBoard.items.map((x) => x.zIndex), 0) + 1,
                  };
                  updateBoard({ ...activeBoard, items: [...activeBoard.items, copy] });
                  setSelectedId(copy.id);
                }}
                style={styles.toolBtn}
              >
                <Ionicons name="copy-outline" size={17} color="#2F2118" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  mutateSelected((it) => ({
                    ...it,
                    zIndex: Math.max(...activeBoard.items.map((x) => x.zIndex), 0) + 1,
                  }))
                }
                style={styles.toolBtn}
              >
                <Ionicons name="arrow-up" size={17} color="#2F2118" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  mutateSelected((it) => ({ ...it, zIndex: Math.max(0, it.zIndex - 1) }))
                }
                style={styles.toolBtn}
              >
                <Ionicons name="arrow-down" size={17} color="#2F2118" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => mutateSelected((it) => ({ ...it, locked: !it.locked }))}
                style={styles.toolBtn}
              >
                <Ionicons
                  name={selectedItem.locked ? 'lock-closed' : 'lock-open-outline'}
                  size={17}
                  color="#2F2118"
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  mutateSelected(() => null);
                  setSelectedId(null);
                }}
                style={styles.toolBtn}
              >
                <Ionicons name="trash-outline" size={17} color="#DC2626" />
              </TouchableOpacity>
            </View>
          ) : null}

          <TouchableOpacity onPress={() => setAddOpen(true)} style={styles.fab}>
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Add Item Sheet */}
      {activeBoard ? (
        <AddVisionItemSheet
          visible={addOpen}
          nextZIndex={Math.max(...activeBoard.items.map((i) => i.zIndex), 0) + 1}
          onClose={() => setAddOpen(false)}
          onAdd={(item) => updateBoard({ ...activeBoard, items: [...activeBoard.items, item] })}
        />
      ) : null}

      {/* Template Chooser Modal */}
      <Modal visible={templateOpen} transparent animationType="fade" onRequestClose={() => setTemplateOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setTemplateOpen(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.templateCard}>
            <Text style={styles.templateHeading}>Choose a Board Starter</Text>
            {VISION_TEMPLATES.map((t) => (
              <TouchableOpacity
                key={t.id}
                onPress={() => handleCreateBoard(t.id)}
                style={styles.templateRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.templateTitle}>{t.name}</Text>
                  <Text style={styles.templateSub}>{t.subtitle}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#7B6452" />
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => handleCreateBoard()} style={styles.blankRow}>
              <Text style={styles.templateTitle}>Start Blank Board</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <EditVisionItemModal
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onSave={(updated) => {
          if (!activeBoard) return;
          updateBoard({
            ...activeBoard,
            items: activeBoard.items.map((i) => (i.id === updated.id ? updated : i)),
          });
        }}
      />

      <VisionSlideshowModal
        visible={slideshowOpen}
        board={activeBoard}
        onClose={() => setSlideshowOpen(false)}
      />

      {/* Board Title, Year & Intention Modal */}
      <Modal visible={boardMetaOpen} transparent animationType="fade" onRequestClose={() => setBoardMetaOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setBoardMetaOpen(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.templateCard}>
            <Text style={styles.templateHeading}>Board Details</Text>
            <TextInput
              style={styles.metaInput}
              value={draftBoardTitle}
              onChangeText={setDraftBoardTitle}
              placeholder="Board title (e.g., 2027 Vision)"
              placeholderTextColor="#9A8575"
            />
            <TextInput
              style={styles.metaInput}
              value={draftBoardYear}
              onChangeText={setDraftBoardYear}
              placeholder="Year (optional)"
              placeholderTextColor="#9A8575"
            />
            <TextInput
              style={[styles.metaInput, { minHeight: 64, textAlignVertical: 'top' }]}
              value={draftBoardIntention}
              onChangeText={setDraftBoardIntention}
              placeholder="Short personal intention..."
              placeholderTextColor="#9A8575"
              multiline
            />
            <TouchableOpacity
              onPress={() => {
                if (!activeBoard) return;
                updateBoard({
                  ...activeBoard,
                  title: draftBoardTitle.trim() || activeBoard.title,
                  year: draftBoardYear.trim() || undefined,
                  intention: draftBoardIntention.trim(),
                });
                setBoardMetaOpen(false);
              }}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Save Board Details</Text>
            </TouchableOpacity>
            {boards.length > 1 && activeBoard ? (
              <TouchableOpacity
                onPress={() => {
                  const remaining = boards.filter((b) => b.id !== activeBoard.id);
                  setBoards(remaining);
                  setActiveBoardId(remaining[0]?.id ?? null);
                  setBoardMetaOpen(false);
                  void visionBoardService.deleteBoard(activeBoard.id, remaining);
                }}
                style={styles.blankRow}
              >
                <Text style={[styles.templateTitle, { color: '#DC2626' }]}>Delete This Board</Text>
              </TouchableOpacity>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Private Export / Share Confirmation Modal */}
      <Modal visible={sharePreviewOpen} transparent animationType="fade" onRequestClose={() => setSharePreviewOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setSharePreviewOpen(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.templateCard}>
            <Text style={styles.templateHeading}>Share Private Board?</Text>
            <Text style={styles.templateSub}>
              Vision boards are private by default. Confirm before exporting “{activeBoard?.title}” ({activeBoard?.items.length ?? 0} items).
            </Text>
            <TouchableOpacity
              onPress={() => {
                if (!activeBoard) return;
                const lines = activeBoard.items
                  .map((it) =>
                    'text' in it
                      ? `• ${it.text}`
                      : 'label' in it
                        ? `• ${it.label}`
                        : 'title' in it
                          ? `• ${it.title}`
                          : it.type === 'photo' && it.caption
                            ? `• ${it.caption}`
                            : null
                  )
                  .filter(Boolean)
                  .join('\n');
                setSharePreviewOpen(false);
                void Share.share({
                  title: activeBoard.title,
                  message: `${activeBoard.title}${activeBoard.intention ? ` — ${activeBoard.intention}` : ''}\n\n${lines}`,
                });
              }}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Confirm &amp; Export Summary</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setSharePreviewOpen(false)} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Keep Private</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* View Mode Item Inspect Modal */}
      <Modal visible={Boolean(inspectItem)} transparent animationType="fade" onRequestClose={() => setInspectItem(null)}>
        <Pressable style={styles.modalBg} onPress={() => setInspectItem(null)}>
          <View style={styles.templateCard}>
            <Text style={styles.templateHeading}>
              {inspectItem?.type === 'place'
                ? inspectItem.label
                : inspectItem?.type === 'goal' || inspectItem?.type === 'task'
                  ? inspectItem.title
                  : inspectItem?.type === 'photo'
                    ? inspectItem.caption || 'Vision Photo'
                    : 'Vision Note'}
            </Text>
            {inspectItem && 'text' in inspectItem ? (
              <Text style={styles.templateSub}>{inspectItem.text}</Text>
            ) : null}
            {inspectLinkStatus ? (
              <Text style={styles.templateSub}>{inspectLinkStatus}</Text>
            ) : null}
            {inspectItem?.type === 'goal' ? (
              <TouchableOpacity
                onPress={() => {
                  setInspectItem(null);
                  router.push('/lifeos/goals' as any);
                }}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>Open Goals</Text>
              </TouchableOpacity>
            ) : null}
            {inspectItem?.type === 'task' && inspectItem.linkedTaskId ? (
              <TouchableOpacity
                onPress={() => {
                  void toggleTaskComplete(inspectItem.linkedTaskId!).then(() => {
                    if (activeBoard) {
                      updateBoard({
                        ...activeBoard,
                        items: activeBoard.items.map((x) =>
                          x.id === inspectItem.id && x.type === 'task'
                            ? { ...x, completed: !x.completed }
                            : x
                        ),
                      });
                    }
                    setInspectItem(null);
                  });
                }}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>Toggle Milestone Complete</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={() => setInspectItem(null)} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FAF4EA' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5D8C0',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFE5D8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boardTitle: { fontFamily: SERIF_FONT, fontSize: 18, fontWeight: '700', color: '#2F2118' },
  syncLabel: { fontSize: 11, fontWeight: '600', color: '#7B6452' },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  modePillView: { backgroundColor: '#5C3A28' },
  modeText: { fontSize: 12, fontWeight: '800', color: '#2F2118' },
  subBar: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5D8C0',
  },
  subRow: { paddingHorizontal: 14, gap: 8, alignItems: 'center' },
  boardChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  boardChipActive: { backgroundColor: '#5C3A28' },
  boardChipText: { fontSize: 12, fontWeight: '700', color: '#5C3A28' },
  newBoardChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C7A882',
  },
  bgDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#D6C4AD',
  },
  bgDotActive: { borderColor: '#2F2118', transform: [{ scale: 1.1 }] },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
  },
  emptyTitle: { fontFamily: SERIF_FONT, fontSize: 22, fontWeight: '700', color: '#2F2118' },
  emptySub: { fontSize: 13.5, color: '#7B6452', textAlign: 'center', lineHeight: 20 },
  emptyActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  primaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#5C3A28',
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFF' },
  secondaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#EFE5D8',
  },
  secondaryBtnText: { fontSize: 13.5, fontWeight: '800', color: '#5C3A28' },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FAF4EA',
    borderTopWidth: 1,
    borderTopColor: '#E5D8C0',
  },
  toolGroup: { flexDirection: 'row', gap: 6 },
  toolBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFE5D8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolBtnActive: { backgroundColor: '#5C3A28' },
  fab: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#5C3A28',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 8, 0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  templateCard: {
    backgroundColor: '#FAF4EA',
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  templateHeading: { fontFamily: SERIF_FONT, fontSize: 19, fontWeight: '700', color: '#2F2118' },
  metaInput: {
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2D5C3',
    padding: 11,
    fontSize: 14,
    color: '#2F2118',
  },
  templateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#EFE5D8',
  },
  blankRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C7A882',
    alignItems: 'center',
  },
  templateTitle: { fontSize: 14, fontWeight: '800', color: '#2F2118' },
  templateSub: { fontSize: 12, color: '#7B6452', marginTop: 2 },
});
