import React, { useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useNinjaTheme } from '@/context/theme-context';
import {
  LIFE_MOODS,
  type DayActivitySummary,
  type LifeLogMemory,
} from '@/types/life-log';

interface LifeLogDayDetailModalProps {
  visible: boolean;
  date: string;
  memories: LifeLogMemory[];
  activity?: DayActivitySummary;
  onClose: () => void;
  onAddMemory: (prefillText?: string) => void;
  onEditMemory: (memory: LifeLogMemory) => void;
  onDeleteMemory: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onReorderMemory: (id: string, direction: 'up' | 'down') => void;
  onOpenPhoto: (memory: LifeLogMemory) => void;
}

function formatReadableDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function LifeLogDayDetailModal({
  visible,
  date,
  memories,
  activity,
  onClose,
  onAddMemory,
  onEditMemory,
  onDeleteMemory,
  onToggleFavorite,
  onReorderMemory,
  onOpenPhoto,
}: LifeLogDayDetailModalProps) {
  const { theme } = useNinjaTheme();
  const [showSuggestions, setShowSuggestions] = useState(false);

  const coverMemory = memories.find((m) => Boolean(m.photoUri));
  const paperBg = theme.isDark ? theme.bg : '#FAF6EE';
  const cardBg = theme.isDark ? theme.card : '#FFFDF8';

  const confirmDelete = (id: string) => {
    Alert.alert('Delete memory?', 'This will remove the memory from your timeline.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => onDeleteMemory(id),
      },
    ]);
  };

  const navigateToSource = (path: string) => {
    onClose();
    router.push(path as never);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: paperBg }]}>
        {/* Top Bar */}
        <View style={[styles.topBar, { borderBottomColor: theme.cardBorder }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Back to Life Log"
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
            <Text style={[styles.backText, { color: theme.textPrimary }]}>Back</Text>
          </Pressable>
          <Pressable
            onPress={() => onAddMemory()}
            style={[styles.addBtn, { backgroundColor: theme.primary }]}
          >
            <Ionicons name="add" size={18} color={theme.primaryText || '#FFFFFF'} />
            <Text style={[styles.addBtnText, { color: theme.primaryText || '#FFFFFF' }]}>
              Add Memory
            </Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <Text style={[styles.dateTitle, { color: theme.textPrimary }]}>
            {formatReadableDate(date)}
          </Text>

          {coverMemory?.photoUri && (
            <Pressable onPress={() => onOpenPhoto(coverMemory)} style={styles.coverWrap}>
              <Image source={{ uri: coverMemory.photoUri }} style={styles.coverImg} resizeMode="cover" />
              <View style={styles.washiTape} />
            </Pressable>
          )}

          {/* Read-only Activity Chips (No Duplication) */}
          {activity &&
            (activity.tasksCompleted > 0 ||
              activity.habitsDone > 0 ||
              activity.journalCount > 0 ||
              activity.booksReading > 0) && (
              <View style={styles.chipsSection}>
                <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
                  Activity from your other modules
                </Text>
                <View style={styles.chipsRow}>
                  {activity.tasksCompleted > 0 && (
                    <Pressable
                      onPress={() => navigateToSource('/lifeos/tasks')}
                      style={[styles.activityChip, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}
                    >
                      <Ionicons name="checkmark-circle-outline" size={15} color="#10B981" />
                      <Text style={[styles.chipText, { color: theme.textPrimary }]}>
                        {activity.tasksCompleted} tasks
                      </Text>
                    </Pressable>
                  )}
                  {activity.habitsDone > 0 && (
                    <Pressable
                      onPress={() => navigateToSource('/habits')}
                      style={[styles.activityChip, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}
                    >
                      <Ionicons name="flame-outline" size={15} color="#F59E0B" />
                      <Text style={[styles.chipText, { color: theme.textPrimary }]}>
                        {activity.habitsDone} habits
                      </Text>
                    </Pressable>
                  )}
                  {activity.journalCount > 0 && (
                    <Pressable
                      onPress={() => navigateToSource('/lifeos/journal')}
                      style={[styles.activityChip, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}
                    >
                      <Ionicons name="book-outline" size={15} color="#8B5CF6" />
                      <Text style={[styles.chipText, { color: theme.textPrimary }]}>
                        {activity.journalCount} journal
                      </Text>
                    </Pressable>
                  )}
                  {activity.booksReading > 0 && (
                    <Pressable
                      onPress={() => navigateToSource('/lifeos/library')}
                      style={[styles.activityChip, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}
                    >
                      <Ionicons name="library-outline" size={15} color="#0EA5E9" />
                      <Text style={[styles.chipText, { color: theme.textPrimary }]}>
                        {activity.booksReading} reading
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}

          {/* Opt-in Source Suggestions */}
          {activity && activity.sourceSnippets.length > 0 && (
            <View style={[styles.suggestionsBox, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}>
              <Pressable
                onPress={() => setShowSuggestions((s) => !s)}
                style={styles.suggestionsHeader}
              >
                <Text style={[styles.suggestionsTitle, { color: theme.textPrimary }]}>
                  Opt-in highlights from this day ({activity.sourceSnippets.length})
                </Text>
                <Ionicons
                  name={showSuggestions ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={theme.textSecondary}
                />
              </Pressable>
              {showSuggestions && (
                <View style={styles.suggestionsList}>
                  {activity.sourceSnippets.map((snip) => (
                    <View
                      key={snip.id}
                      style={[styles.snippetRow, { borderTopColor: theme.cardBorder }]}
                    >
                      <Text style={[styles.snippetText, { color: theme.textSecondary }]} numberOfLines={2}>
                        {snip.label}
                      </Text>
                      <Pressable
                        onPress={() => onAddMemory(snip.label)}
                        style={[styles.includeBtn, { backgroundColor: theme.primarySoft }]}
                      >
                        <Text style={[styles.includeText, { color: theme.primary }]}>+ Include</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* Chronological Memories */}
          <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 14 }]}>
            Memories ({memories.length})
          </Text>
          {memories.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                Quiet page for {date}
              </Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                Jot down a small detail, photo, or mood whenever you want.
              </Text>
              <Pressable
                onPress={() => onAddMemory()}
                style={[styles.emptyBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.addBtnText, { color: theme.primaryText || '#FFFFFF' }]}>
                  Write first memory
                </Text>
              </Pressable>
            </View>
          ) : (
            memories.map((mem, idx) => {
              const moodMeta = LIFE_MOODS.find((m) => m.id === mem.mood);
              return (
                <View
                  key={mem.id}
                  style={[styles.memoryCard, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}
                >
                  <View style={styles.memoryHeader}>
                    <View style={styles.timeMoodRow}>
                      <Text style={[styles.timeText, { color: theme.textMuted }]}>{mem.timeLabel}</Text>
                      {moodMeta && (
                        <View style={[styles.moodPill, { backgroundColor: `${moodMeta.color}20` }]}>
                          <Text style={[styles.moodPillText, { color: moodMeta.color }]}>
                            {moodMeta.label}
                          </Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.iconActions}>
                      {idx > 0 && (
                        <Pressable
                          onPress={() => onReorderMemory(mem.id, 'up')}
                          accessibilityLabel="Move memory up"
                          style={styles.iconBtn}
                        >
                          <Ionicons name="arrow-up" size={16} color={theme.textMuted} />
                        </Pressable>
                      )}
                      {idx < memories.length - 1 && (
                        <Pressable
                          onPress={() => onReorderMemory(mem.id, 'down')}
                          accessibilityLabel="Move memory down"
                          style={styles.iconBtn}
                        >
                          <Ionicons name="arrow-down" size={16} color={theme.textMuted} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => {
                          void Haptics.selectionAsync();
                          onToggleFavorite(mem.id);
                        }}
                        accessibilityLabel="Toggle favorite"
                        style={styles.iconBtn}
                      >
                        <Ionicons
                          name={mem.favorite ? 'heart' : 'heart-outline'}
                          size={18}
                          color={mem.favorite ? '#EF4444' : theme.textMuted}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => onEditMemory(mem)}
                        accessibilityLabel="Edit memory"
                        style={styles.iconBtn}
                      >
                        <Ionicons name="create-outline" size={18} color={theme.textSecondary} />
                      </Pressable>
                      <Pressable
                        onPress={() => confirmDelete(mem.id)}
                        accessibilityLabel="Delete memory"
                        style={styles.iconBtn}
                      >
                        <Ionicons name="trash-outline" size={18} color={theme.danger} />
                      </Pressable>
                    </View>
                  </View>

                  {Boolean(mem.prompt) && (
                    <Text style={[styles.promptTag, { color: theme.primary }]}>{mem.prompt}</Text>
                  )}

                  {Boolean(mem.text) && (
                    <Text style={[styles.memoryBody, { color: theme.textPrimary }]}>{mem.text}</Text>
                  )}

                  {Boolean(mem.photoUri) && (
                    <Pressable onPress={() => onOpenPhoto(mem)} style={styles.memPhotoWrap}>
                      <Image source={{ uri: mem.photoUri }} style={styles.memPhoto} resizeMode="cover" />
                    </Pressable>
                  )}

                  {mem.tags.length > 0 && (
                    <View style={styles.tagsRow}>
                      {mem.tags.map((t) => (
                        <View
                          key={t}
                          style={[styles.tagPill, { backgroundColor: theme.primarySoft }]}
                        >
                          <Text style={[styles.tagText, { color: theme.primary }]}>#{t}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  backText: { fontSize: 15, fontWeight: '600' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
  },
  addBtnText: { fontSize: 13, fontWeight: '700' },
  scrollContent: { padding: 16, paddingBottom: 40 },
  dateTitle: { fontSize: 22, fontWeight: '800', marginBottom: 14 },
  coverWrap: {
    position: 'relative',
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
  },
  coverImg: { width: '100%', height: 190, borderRadius: 16 },
  washiTape: {
    position: 'absolute',
    top: -4,
    alignSelf: 'center',
    width: 72,
    height: 18,
    backgroundColor: 'rgba(245, 158, 11, 0.55)',
    borderRadius: 4,
  },
  chipsSection: { marginBottom: 12 },
  sectionLabel: { fontSize: 12, fontWeight: '700', marginBottom: 8, textTransform: 'uppercase' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  activityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  suggestionsBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 6,
  },
  suggestionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  suggestionsTitle: { fontSize: 13, fontWeight: '700' },
  suggestionsList: { marginTop: 8 },
  snippetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 8,
    marginTop: 8,
    borderTopWidth: 1,
  },
  snippetText: { flex: 1, fontSize: 13 },
  includeBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99 },
  includeText: { fontSize: 12, fontWeight: '700' },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  emptySub: { fontSize: 13, textAlign: 'center', marginBottom: 14 },
  emptyBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 99 },
  memoryCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  memoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  timeMoodRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeText: { fontSize: 12, fontWeight: '600' },
  moodPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  moodPillText: { fontSize: 11, fontWeight: '700' },
  iconActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { padding: 4 },
  promptTag: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  memoryBody: { fontSize: 15, lineHeight: 22 },
  memPhotoWrap: { marginTop: 10, borderRadius: 12, overflow: 'hidden' },
  memPhoto: { width: '100%', height: 170, borderRadius: 12 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  tagPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  tagText: { fontSize: 11, fontWeight: '600' },
});
