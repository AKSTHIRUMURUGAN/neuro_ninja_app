import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  ActivityIndicator,
  AppState,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import {
  getNotes,
  saveNote,
  deleteNote,
  togglePinNote,
  type NoteItem,
} from '../../../services/notes/notes-service';
import { distillMobileNote, type MobileDistilledNote } from '../../../services/notes/note-distiller';
import { createTask } from '../../../services/tasks/task-engine';
import { NoteExportSheet } from '../../../components/notes/NoteExportSheet';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const CATEGORIES = ['All', 'Ideas', 'Meeting', 'Research', 'Personal', 'Project'];

export default function NeuroNotesScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast, showAlert } = useNinjaAlert();

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Editor Modal State
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingNote, setEditingNote] = useState<Partial<NoteItem>>({
    title: '',
    content: '',
    category: 'Ideas',
    tags: [],
    isPinned: false,
  });
  const [tagsInput, setTagsInput] = useState<string>('');
  const [distilled, setDistilled] = useState<MobileDistilledNote | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);

  // Autosave refs (prevent stale closures, duplicate inserts & delete resurrection)
  const draftRef = useRef<{ note: Partial<NoteItem>; tagsInput: string }>({
    note: { title: '', content: '', category: 'Ideas', tags: [], isPinned: false },
    tagsInput: '',
  });
  const isDirtyRef = useRef(false);
  const deletedRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightSaveRef = useRef<Promise<NoteItem | null> | null>(null);

  const loadNotesData = useCallback(async () => {
    try {
      const items = await getNotes({
        category: selectedCategory === 'All' ? undefined : selectedCategory,
        search: searchQuery.trim() || undefined,
        isArchived: false,
      });
      setNotes(items);
    } catch (e) {
      console.warn('[NeuroNotes] Error loading notes:', e);
    }
  }, [selectedCategory, searchQuery]);

  const flushSave = useCallback(async (): Promise<NoteItem | null> => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    // If a write is already running, wait for it to finish, then re-flush if still dirty
    if (inFlightSaveRef.current) {
      await inFlightSaveRef.current;
      if (!isDirtyRef.current || deletedRef.current) return null;
    }

    if (deletedRef.current || !isDirtyRef.current) return null;

    const { note, tagsInput: rawTags } = draftRef.current;
    const trimmedTitle = note.title?.trim() || '';
    const trimmedContent = note.content?.trim() || '';
    const parsedTags = rawTags
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);

    // Empty new-note guard: never clutter DB with untouched "Untitled Note"
    if (!note.id && !trimmedTitle && !trimmedContent && parsedTags.length === 0) {
      isDirtyRef.current = false;
      setSaveStatus('idle');
      return null;
    }

    isDirtyRef.current = false;
    setSaveStatus('saving');

    const writePromise = (async () => {
      try {
        const saved = await saveNote({
          ...note,
          tags: parsedTags,
        });
        if (!deletedRef.current) {
          draftRef.current = {
            ...draftRef.current,
            note: {
              ...draftRef.current.note,
              id: saved.id,
              createdAt: saved.createdAt,
              updatedAt: saved.updatedAt,
            },
          };
          setEditingNote((prev) => ({
            ...prev,
            id: prev.id || saved.id,
            createdAt: prev.createdAt || saved.createdAt,
            updatedAt: saved.updatedAt,
          }));
          setLastSavedAt(saved.updatedAt);
          setSaveStatus(isDirtyRef.current ? 'saving' : 'saved');
        }
        return saved;
      } catch (e) {
        console.warn('[NeuroNotes] Autosave failed:', e);
        isDirtyRef.current = true;
        if (!deletedRef.current) setSaveStatus('error');
        return null;
      } finally {
        inFlightSaveRef.current = null;
      }
    })();

    inFlightSaveRef.current = writePromise;
    return writePromise;
  }, []);

  const scheduleAutosave = useCallback(() => {
    if (deletedRef.current) return;
    isDirtyRef.current = true;
    setSaveStatus('saving');
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void flushSave();
    }, 800);
  }, [flushSave]);

  const updateDraftNote = useCallback(
    (updater: (prev: Partial<NoteItem>) => Partial<NoteItem>) => {
      const next = updater(draftRef.current.note);
      draftRef.current = { ...draftRef.current, note: next };
      setEditingNote(next);
      scheduleAutosave();
    },
    [scheduleAutosave]
  );

  const updateDraftTags = useCallback(
    (val: string) => {
      draftRef.current = { ...draftRef.current, tagsInput: val };
      setTagsInput(val);
      scheduleAutosave();
    },
    [scheduleAutosave]
  );

  // Flush immediately when app goes to background/inactive while editor is open
  useEffect(() => {
    if (!isEditorOpen) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' && isDirtyRef.current && !deletedRef.current) {
        void flushSave();
      }
    });
    return () => {
      sub.remove();
    };
  }, [isEditorOpen, flushSave]);

  // Final flush on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (isDirtyRef.current && !deletedRef.current) {
        void flushSave();
      }
    };
  }, [flushSave]);

  useEffect(() => {
    let ignore = false;
    void getNotes({
      category: selectedCategory === 'All' ? undefined : selectedCategory,
      search: searchQuery.trim() || undefined,
      isArchived: false,
    }).then((items) => {
      if (!ignore) {
        setNotes(items);
      }
    });
    return () => {
      ignore = true;
    };
  }, [selectedCategory, searchQuery]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadNotesData();
    setIsRefreshing(false);
  };

  const handleOpenEditor = (note?: NoteItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    deletedRef.current = false;
    isDirtyRef.current = false;
    setDistilled(null);

    if (note) {
      const tagsStr = note.tags.join(', ');
      draftRef.current = { note, tagsInput: tagsStr };
      setEditingNote(note);
      setTagsInput(tagsStr);
      setLastSavedAt(note.updatedAt);
      setSaveStatus('saved');
    } else {
      const initialNote: Partial<NoteItem> = {
        title: '',
        content: '',
        category: selectedCategory === 'All' ? 'Ideas' : selectedCategory,
        tags: [],
        isPinned: false,
      };
      draftRef.current = { note: initialNote, tagsInput: '' };
      setEditingNote(initialNote);
      setTagsInput('');
      setLastSavedAt(null);
      setSaveStatus('idle');
    }
    setIsEditorOpen(true);
  };

  const handleCloseEditor = async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (isDirtyRef.current && !deletedRef.current) {
      await flushSave();
    } else if (inFlightSaveRef.current) {
      await inFlightSaveRef.current;
    }
    setIsEditorOpen(false);
    await loadNotesData();
  };

  const handleSave = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isDirtyRef.current && !deletedRef.current) {
      const saved = await flushSave();
      if (!saved && saveStatus === 'error') {
        showToast({
          title: 'Error Saving',
          message: 'Could not save your note. Please retry.',
          type: 'error',
          icon: 'close-circle',
        });
        return;
      }
    } else if (inFlightSaveRef.current) {
      await inFlightSaveRef.current;
    }
    setIsEditorOpen(false);
    await loadNotesData();
  };

  const handleDelete = (id?: string) => {
    if (!id) return;
    showAlert({
      title: 'Delete Note?',
      message: 'This will permanently delete this note across all synchronized devices.',
      type: 'warning',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            deletedRef.current = true;
            isDirtyRef.current = false;
            if (debounceTimerRef.current) {
              clearTimeout(debounceTimerRef.current);
              debounceTimerRef.current = null;
            }
            if (inFlightSaveRef.current) {
              await inFlightSaveRef.current;
            }
            await deleteNote(id);
            setIsEditorOpen(false);
            await loadNotesData();
            showToast({
              title: 'Note Deleted',
              message: 'Note removed permanently.',
              type: 'info',
              icon: 'delete',
            });
          },
        },
      ],
    });
  };

  const handleTogglePin = async (id: string, e?: any) => {
    e?.stopPropagation?.();
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await togglePinNote(id);
    await loadNotesData();
  };

  const pinnedNotes = useMemo(() => notes.filter((n) => n.isPinned), [notes]);
  const regularNotes = useMemo(() => notes.filter((n) => !n.isPinned), [notes]);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.headerTitle}>Neuro Notes</Text>
          <Text style={styles.headerSub}>Offline-First Markdown Knowledge Hub</Text>
        </View>
        <TouchableOpacity style={styles.createBtn} onPress={() => handleOpenEditor()}>
          <Ionicons name="add" size={20} color="#070A11" />
          <Text style={styles.createBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color="#64748B" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search titles, tags, content..."
          placeholderTextColor="#64748B"
          value={searchQuery}
          onChangeText={setSearchQuery}
          clearButtonMode="while-editing"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {/* Categories Horizontal Carousel */}
      <View style={styles.categoriesWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesContent}>
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.categoryPill, isActive && styles.categoryPillActive]}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedCategory(cat);
                }}
              >
                <Text style={[styles.categoryPillText, isActive && styles.categoryPillTextActive]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Notes List */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor="#00E699" />}
      >
        {/* Pinned Notes Section */}
        {pinnedNotes.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons name="pin" size={16} color="#F59E0B" />
              <Text style={styles.sectionTitle}>PINNED NOTES</Text>
            </View>
            <View style={styles.notesGrid}>
              {pinnedNotes.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.noteCard, styles.noteCardPinned]}
                  onPress={() => handleOpenEditor(item)}
                >
                  <View style={styles.noteTopRow}>
                    <Text style={styles.categoryBadge}>{item.category}</Text>
                    <TouchableOpacity onPress={(e) => handleTogglePin(item.id, e)} hitSlop={8}>
                      <MaterialCommunityIcons name="pin" size={18} color="#F59E0B" />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.noteTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.noteSnippet} numberOfLines={3}>
                    {item.content || 'No additional content'}
                  </Text>
                  <View style={styles.noteFooter}>
                    <Text style={styles.noteDate}>
                      {new Date(item.updatedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </Text>
                    {item.syncStatus === 'pending' && (
                      <View style={styles.pendingDot} />
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Regular Notes Section */}
        <View style={styles.section}>
          {pinnedNotes.length > 0 && regularNotes.length > 0 && (
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons name="note-text-outline" size={16} color="#94A3B8" />
              <Text style={styles.sectionTitle}>ALL NOTES</Text>
            </View>
          )}

          {regularNotes.length === 0 && pinnedNotes.length === 0 ? (
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="notebook-outline" size={54} color="#334155" />
              <Text style={styles.emptyTitle}>No Notes Yet</Text>
              <Text style={styles.emptySub}>
                Capture thoughts, meeting briefs, and ideas with zero latency offline.
              </Text>
              <TouchableOpacity style={styles.emptyBtn} onPress={() => handleOpenEditor()}>
                <Text style={styles.emptyBtnText}>Create Your First Note</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.notesGrid}>
              {regularNotes.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.noteCard}
                  onPress={() => handleOpenEditor(item)}
                >
                  <View style={styles.noteTopRow}>
                    <Text style={styles.categoryBadge}>{item.category}</Text>
                    <TouchableOpacity onPress={(e) => handleTogglePin(item.id, e)} hitSlop={8}>
                      <MaterialCommunityIcons name="pin-outline" size={18} color="#64748B" />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.noteTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.noteSnippet} numberOfLines={3}>
                    {item.content || 'No additional text'}
                  </Text>
                  <View style={styles.noteFooter}>
                    <Text style={styles.noteDate}>
                      {new Date(item.updatedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </Text>
                    {item.syncStatus === 'pending' && (
                      <View style={styles.pendingDot} />
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Edit / Create Note Modal */}
      <Modal
        visible={isEditorOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => void handleCloseEditor()}
      >
        <SafeAreaView style={styles.modalSafe}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => void handleCloseEditor()} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={24} color="#94A3B8" />
              </TouchableOpacity>
              <View style={styles.modalTitleGroup}>
                <Text style={styles.modalHeading}>
                  {editingNote.id ? 'Edit Note' : 'New Note'}
                </Text>
                {saveStatus === 'saving' && (
                  <View style={styles.saveStatusPill}>
                    <ActivityIndicator size={10} color={theme.textMuted} />
                    <Text style={[styles.saveStatusText, { color: theme.textMuted }]}>Saving…</Text>
                  </View>
                )}
                {saveStatus === 'saved' && (
                  <View style={styles.saveStatusPill}>
                    <Ionicons name="checkmark-circle" size={12} color="#10B981" />
                    <Text style={[styles.saveStatusText, { color: '#10B981' }]}>
                      {lastSavedAt
                        ? `Saved ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : 'Saved'}
                    </Text>
                  </View>
                )}
                {saveStatus === 'error' && (
                  <TouchableOpacity style={styles.saveStatusPill} onPress={() => void flushSave()}>
                    <Ionicons name="alert-circle" size={12} color="#EF4444" />
                    <Text style={[styles.saveStatusText, { color: '#EF4444' }]}>Error · Retry</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => {
                    void handleCloseEditor().then(() => router.push('/lifeos/library' as any));
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: `${theme.primary}18`,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Ionicons name="book-outline" size={14} color={theme.primary} />
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.primary }}>Library</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: `${theme.primary}1E`,
                    borderWidth: 1,
                    borderColor: `${theme.primary}44`,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                  }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setDistilled(distillMobileNote(editingNote.content || editingNote.title || ''));
                  }}
                >
                  <Ionicons name="sparkles-outline" size={14} color={theme.primary} />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>Distill</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityLabel="Export note"
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 6,
                    borderRadius: 10,
                    backgroundColor: `${theme.primary}18`,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}
                  onPress={async () => {
                    const hasContent =
                      Boolean(editingNote.title?.trim()) || Boolean(editingNote.content?.trim());
                    if (!hasContent) {
                      showToast({
                        title: 'Nothing to Export',
                        message: 'Write a title or content first.',
                        type: 'warning',
                        icon: 'alert-circle',
                      });
                      return;
                    }
                    if (isDirtyRef.current && !deletedRef.current) {
                      await flushSave();
                    }
                    setIsExportOpen(true);
                  }}
                >
                  <Ionicons name="share-outline" size={16} color={theme.primary} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalSaveBtn} onPress={() => void handleSave()}>
                  <Text style={styles.modalSaveText}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 40 }}>
              {distilled ? (
                <View
                  style={{
                    borderRadius: 14,
                    padding: 12,
                    marginBottom: 12,
                    backgroundColor: theme.surface,
                    borderWidth: 1,
                    borderColor: `${theme.primary}44`,
                    gap: 8,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primary, letterSpacing: 0.6 }}>
                      CLEAN SUMMARY &amp; ACTIONS
                    </Text>
                    <TouchableOpacity onPress={() => setDistilled(null)}>
                      <Ionicons name="close" size={16} color={theme.textMuted} />
                    </TouchableOpacity>
                  </View>
                  <Text style={{ fontSize: 12.5, color: theme.textPrimary }}>{distilled.summary}</Text>
                  {distilled.actions.map((act, idx) => (
                    <View
                      key={idx}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        paddingTop: 4,
                      }}
                    >
                      <Text style={{ fontSize: 12, color: theme.textSecondary, flex: 1 }} numberOfLines={2}>
                        • {act}
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                          void createTask({ title: act, priority: 'normal', status: 'inbox' });
                          showToast({ title: 'Task Added', message: act, type: 'success' });
                        }}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: theme.primary,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primaryText }}>
                          + Task
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}
              {/* Category Selector in Modal */}
              <View style={styles.modalCategoryRow}>
                <Text style={styles.modalFieldLabel}>Category:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.modalCatChip,
                        editingNote.category === cat && styles.modalCatChipActive,
                      ]}
                      onPress={() => updateDraftNote((prev) => ({ ...prev, category: cat }))}
                    >
                      <Text
                        style={[
                          styles.modalCatChipText,
                          editingNote.category === cat && styles.modalCatChipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* Title Input */}
              <TextInput
                style={styles.modalTitleInput}
                placeholder="Note Title..."
                placeholderTextColor="#64748B"
                value={editingNote.title}
                onChangeText={(t) => updateDraftNote((prev) => ({ ...prev, title: t }))}
                onBlur={() => {
                  if (isDirtyRef.current && !deletedRef.current) void flushSave();
                }}
              />

              {/* Tags Input */}
              <TextInput
                style={styles.modalTagsInput}
                placeholder="Tags (e.g. neuro, ai, plan)..."
                placeholderTextColor="#475569"
                value={tagsInput}
                onChangeText={updateDraftTags}
                onBlur={() => {
                  if (isDirtyRef.current && !deletedRef.current) void flushSave();
                }}
              />

              {/* Content Body */}
              <TextInput
                style={styles.modalContentInput}
                placeholder="Write your note in Markdown or plain text..."
                placeholderTextColor="#475569"
                multiline
                textAlignVertical="top"
                value={editingNote.content}
                onChangeText={(t) => updateDraftNote((prev) => ({ ...prev, content: t }))}
                onBlur={() => {
                  if (isDirtyRef.current && !deletedRef.current) void flushSave();
                }}
              />

              {/* Actions Footer inside Modal */}
              {editingNote.id && (
                <View style={styles.modalActionRow}>
                  <TouchableOpacity
                    style={styles.modalPinBtn}
                    onPress={() =>
                      updateDraftNote((prev) => ({ ...prev, isPinned: !prev.isPinned }))
                    }
                  >
                    <MaterialCommunityIcons
                      name={editingNote.isPinned ? 'pin' : 'pin-outline'}
                      size={20}
                      color={editingNote.isPinned ? '#F59E0B' : '#94A3B8'}
                    />
                    <Text style={styles.modalPinBtnText}>
                      {editingNote.isPinned ? 'Pinned' : 'Pin Note'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.modalDeleteBtn}
                    onPress={() => handleDelete(editingNote.id)}
                  >
                    <Ionicons name="trash-outline" size={18} color="#EF4444" />
                    <Text style={styles.modalDeleteBtnText}>Delete Note</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
      <NoteExportSheet
        visible={isExportOpen}
        note={editingNote}
        tags={tagsInput
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t.length > 0)}
        onClose={() => setIsExportOpen(false)}
        onSuccess={(message) =>
          showToast({ title: 'Exported', message, type: 'success', icon: 'check-circle' })
        }
        onError={(message) =>
          showToast({ title: 'Export Failed', message, type: 'error', icon: 'close-circle' })
        }
      />
      <LifeOSMascotChatFab buddy="kage" domain="Notes & Ideas" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  headerSub: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 1,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  createBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.bg,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: theme.textPrimary,
    fontSize: 14,
    padding: 0,
  },
  categoriesWrapper: {
    marginTop: 12,
    paddingBottom: 4,
  },
  categoriesContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  categoryPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  categoryPillActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.textSecondary,
  },
  categoryPillTextActive: {
    color: theme.bg,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: theme.textMuted,
  },
  notesGrid: {
    gap: 12,
  },
  noteCard: {
    backgroundColor: '#0B111E',
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  noteCardPinned: {
    borderColor: '#F59E0B44',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  noteTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  categoryBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  noteTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.textPrimary,
    marginBottom: 4,
  },
  noteSnippet: {
    fontSize: 13,
    color: theme.textSecondary,
    lineHeight: 18,
    marginBottom: 10,
  },
  noteFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#1E293B44',
    paddingTop: 8,
  },
  noteDate: {
    fontSize: 11,
    color: theme.textMuted,
  },
  pendingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.warning,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.textPrimary,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: theme.textMuted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 18,
  },
  emptyBtn: {
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  emptyBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.primary,
  },
  modalSafe: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalTitleGroup: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  modalHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  saveStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  saveStatusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  modalSaveBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
  },
  modalSaveText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.bg,
  },
  modalBody: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  modalCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.textSecondary,
    marginRight: 8,
  },
  modalCatChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginRight: 8,
  },
  modalCatChipActive: {
    backgroundColor: '#00E69922',
    borderColor: theme.primary,
  },
  modalCatChipText: {
    fontSize: 11,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  modalCatChipTextActive: {
    color: theme.primary,
    fontWeight: '700',
  },
  modalTitleInput: {
    fontSize: 20,
    fontWeight: '700',
    color: theme.textPrimary,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
    paddingVertical: 8,
    marginBottom: 12,
  },
  modalTagsInput: {
    fontSize: 13,
    color: '#818CF8',
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
    paddingVertical: 8,
    marginBottom: 16,
  },
  modalContentInput: {
    fontSize: 15,
    color: theme.textSecondary,
    lineHeight: 22,
    minHeight: 220,
  },
  modalActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
  },
  modalPinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
  },
  modalPinBtnText: {
    fontSize: 13,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  modalDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
  },
  modalDeleteBtnText: {
    fontSize: 13,
    color: theme.danger,
    fontWeight: '600',
  },
});
