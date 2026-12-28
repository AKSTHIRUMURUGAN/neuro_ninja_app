import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useNinjaTheme } from '@/context/theme-context';
import { lifeLogService } from '@/services/life-log/life-log-service';
import {
  LIFE_MOODS,
  formatTimeLabel,
  toLocalDateIso,
  type DayActivitySummary,
  type LifeLogMemory,
  type LifeLogSyncStatus,
  type LifeMood,
} from '@/types/life-log';
import { AddMemorySheet } from '@/components/life-log/AddMemorySheet';
import { LifeLogDayDetailModal } from '@/components/life-log/LifeLogDayDetailModal';
import {
  LifeLogPhotoViewerModal,
  LifeLogRecapModal,
} from '@/components/life-log/LifeLogExtrasModals';

type ViewMode = 'timeline' | 'calendar' | 'gallery';

interface DayGroup {
  date: string;
  items: LifeLogMemory[];
}

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return toLocalDateIso(dt);
}

function getWeekDays(anchorIso: string): { iso: string; dayShort: string; dayNum: string }[] {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const anchor = new Date(y, m - 1, d);
  const result: { iso: string; dayShort: string; dayNum: string }[] = [];
  for (let i = -6; i <= 0; i++) {
    const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + i);
    result.push({
      iso: toLocalDateIso(dt),
      dayShort: dt.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2),
      dayNum: String(dt.getDate()),
    });
  }
  return result;
}

function getMonthCells(monthPrefix: string): (string | null)[] {
  const [y, m] = monthPrefix.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const startPad = first.getDay();
  const cells: (string | null)[] = Array(startPad).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${monthPrefix}-${String(d).padStart(2, '0')}`);
  }
  return cells;
}

export default function LifeLogScreen() {
  const { theme } = useNinjaTheme();
  const reducedMotion = useReducedMotion();

  const [todayIso] = useState(() => toLocalDateIso());
  const [memories, setMemories] = useState<LifeLogMemory[]>([]);
  const [activityByDate, setActivityByDate] = useState<Record<string, DayActivitySummary>>({});
  const [syncStatus, setSyncStatus] = useState<LifeLogSyncStatus>('saved');

  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [weekAnchor, setWeekAnchor] = useState(todayIso);
  const [calendarMonth, setCalendarMonth] = useState(todayIso.slice(0, 7));

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMood, setFilterMood] = useState<LifeMood | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [showAddSheet, setShowAddSheet] = useState(false);
  const [editingMemory, setEditingMemory] = useState<LifeLogMemory | null>(null);
  const [prefillText, setPrefillText] = useState<string | undefined>(undefined);
  const [detailDate, setDetailDate] = useState<string | null>(null);
  const [viewerPhotoId, setViewerPhotoId] = useState<string | null>(null);
  const [showRecap, setShowRecap] = useState(false);

  useEffect(() => {
    const unsub = lifeLogService.subscribeStatus(setSyncStatus);
    void lifeLogService.loadMergedMemories().then(setMemories);
    void lifeLogService.loadActivityByDate().then(setActivityByDate);
    return unsub;
  }, []);

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return memories.filter((m) => {
      if (favoritesOnly && !m.favorite) return false;
      if (filterMood && m.mood !== filterMood) return false;
      if (q) {
        const hay = `${m.text} ${m.tags.join(' ')} ${m.prompt || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [memories, favoritesOnly, filterMood, searchQuery]);

  const dayGroups = useMemo<DayGroup[]>(() => {
    const map = new Map<string, LifeLogMemory[]>();
    for (const m of filteredMemories) {
      const list = map.get(m.date) || [];
      list.push(m);
      map.set(m.date, list);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, items]) => ({
        date,
        items: [...items].sort((a, b) => a.orderIndex - b.orderIndex || a.timeLabel.localeCompare(b.timeLabel)),
      }));
  }, [filteredMemories]);

  const onThisDayMemories = useMemo(() => {
    const mmdd = todayIso.slice(5);
    const currentYear = todayIso.slice(0, 4);
    return memories.filter((m) => m.date.slice(5) === mmdd && m.date.slice(0, 4) !== currentYear);
  }, [memories, todayIso]);

  const photoMemories = useMemo(
    () => filteredMemories.filter((m) => Boolean(m.photoUri)),
    [filteredMemories]
  );

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);
  const monthCells = useMemo(() => getMonthCells(calendarMonth), [calendarMonth]);

  const handleSaveMemory = useCallback(
    async (draft: {
      id?: string;
      date: string;
      timeLabel: string;
      text: string;
      photoUri?: string;
      mood?: LifeMood;
      tags: string[];
      prompt?: string;
    }) => {
      const now = new Date().toISOString();
      const existing = draft.id ? memories.find((m) => m.id === draft.id) : undefined;
      const item: LifeLogMemory = existing
        ? {
            ...existing,
            date: draft.date,
            timeLabel: draft.timeLabel,
            text: draft.text,
            photoUri: draft.photoUri,
            mood: draft.mood,
            tags: draft.tags,
            prompt: draft.prompt,
            updatedAt: now,
          }
        : {
            id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            date: draft.date,
            timeLabel: draft.timeLabel,
            text: draft.text,
            photoUri: draft.photoUri,
            mood: draft.mood,
            tags: draft.tags,
            favorite: false,
            prompt: draft.prompt,
            orderIndex: memories.filter((m) => m.date === draft.date).length,
            createdAt: now,
            updatedAt: now,
          };

      const next = existing
        ? memories.map((m) => (m.id === item.id ? item : m))
        : [item, ...memories];
      setMemories(next);
      setSelectedDate(item.date);
      await lifeLogService.saveMemory(next, item);
    },
    [memories]
  );

  const handleDeleteMemory = useCallback(
    async (id: string) => {
      const next = memories.filter((m) => m.id !== id);
      setMemories(next);
      await lifeLogService.deleteMemory(next, id);
    },
    [memories]
  );

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      const target = memories.find((m) => m.id === id);
      if (!target) return;
      const updated: LifeLogMemory = {
        ...target,
        favorite: !target.favorite,
        updatedAt: new Date().toISOString(),
      };
      const next = memories.map((m) => (m.id === id ? updated : m));
      setMemories(next);
      await lifeLogService.saveMemory(next, updated);
    },
    [memories]
  );

  const handleReorderMemory = useCallback(
    async (id: string, direction: 'up' | 'down') => {
      const target = memories.find((m) => m.id === id);
      if (!target) return;
      const dayItems = memories
        .filter((m) => m.date === target.date)
        .sort((a, b) => a.orderIndex - b.orderIndex || a.timeLabel.localeCompare(b.timeLabel));
      const idx = dayItems.findIndex((m) => m.id === id);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || swapIdx < 0 || swapIdx >= dayItems.length) return;
      const a = dayItems[idx];
      const b = dayItems[swapIdx];
      const now = new Date().toISOString();
      const updatedA = { ...a, orderIndex: swapIdx, updatedAt: now };
      const updatedB = { ...b, orderIndex: idx, updatedAt: now };
      const next = memories.map((m) => (m.id === a.id ? updatedA : m.id === b.id ? updatedB : m));
      setMemories(next);
      await lifeLogService.saveMemory(next, updatedA);
      await lifeLogService.saveMemory(next, updatedB);
    },
    [memories]
  );

  const shiftCalendarMonth = (delta: number) => {
    const [y, m] = calendarMonth.split('-').map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    setCalendarMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  };

  const paperBg = theme.isDark ? theme.bg : '#FBF7EE';
  const cardBg = theme.isDark ? theme.card : '#FFFDF8';
  const woodAccent = theme.isDark ? theme.surfaceElevated : '#F1E6D2';

  const detailMemories = useMemo(
    () =>
      detailDate
        ? memories
            .filter((m) => m.date === detailDate)
            .sort((a, b) => a.orderIndex - b.orderIndex || a.timeLabel.localeCompare(b.timeLabel))
        : [],
    [detailDate, memories]
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: paperBg }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.cardBorder }]}>
        <Pressable onPress={() => router.back()} style={styles.backIconBtn} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Life Log</Text>
          <Text style={[styles.syncText, { color: theme.textMuted }]}>
            {syncStatus === 'saving'
              ? 'Syncing...'
              : syncStatus === 'offline'
              ? 'Saved offline'
              : syncStatus === 'retry'
              ? 'Retry pending'
              : 'Synced'}
          </Text>
        </View>
        <Pressable
          onPress={() => setShowRecap(true)}
          style={[styles.recapPill, { backgroundColor: woodAccent }]}
        >
          <Ionicons name="sparkles-outline" size={14} color={theme.textPrimary} />
          <Text style={[styles.recapPillText, { color: theme.textPrimary }]}>Recap</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setEditingMemory(null);
            setPrefillText(undefined);
            setShowAddSheet(true);
          }}
          style={[styles.addTopBtn, { backgroundColor: theme.primary }]}
        >
          <Ionicons name="add" size={18} color={theme.primaryText || '#FFFFFF'} />
          <Text style={[styles.addTopText, { color: theme.primaryText || '#FFFFFF' }]}>Add</Text>
        </Pressable>
      </View>

      {/* Week Strip */}
      <View style={[styles.weekStrip, { backgroundColor: woodAccent, borderBottomColor: theme.cardBorder }]}>
        <Pressable onPress={() => setWeekAnchor((w) => addDays(w, -7))} style={styles.weekArrow}>
          <Ionicons name="chevron-back" size={16} color={theme.textSecondary} />
        </Pressable>
        {weekDays.map((wd) => {
          const active = wd.iso === selectedDate;
          const hasEntry = memories.some((m) => m.date === wd.iso);
          return (
            <Pressable
              key={wd.iso}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelectedDate(wd.iso);
                setDetailDate(wd.iso);
              }}
              style={[
                styles.weekDayCell,
                active && { backgroundColor: theme.primary },
              ]}
            >
              <Text
                style={[
                  styles.weekDayLabel,
                  { color: active ? theme.primaryText || '#FFFFFF' : theme.textMuted },
                ]}
              >
                {wd.dayShort}
              </Text>
              <Text
                style={[
                  styles.weekDayNum,
                  { color: active ? theme.primaryText || '#FFFFFF' : theme.textPrimary },
                ]}
              >
                {wd.dayNum}
              </Text>
              {hasEntry && (
                <View
                  style={[
                    styles.weekDot,
                    { backgroundColor: active ? '#FFFFFF' : theme.primary },
                  ]}
                />
              )}
            </Pressable>
          );
        })}
        <Pressable onPress={() => setWeekAnchor((w) => addDays(w, 7))} style={styles.weekArrow}>
          <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
        </Pressable>
      </View>

      {/* View Switcher & Search */}
      <View style={styles.controlsWrap}>
        <View style={[styles.segmentRow, { backgroundColor: woodAccent }]}>
          {(['timeline', 'calendar', 'gallery'] as ViewMode[]).map((mode) => {
            const active = viewMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setViewMode(mode)}
                style={[styles.segmentBtn, active && { backgroundColor: cardBg }]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? theme.textPrimary : theme.textSecondary },
                  ]}
                >
                  {mode[0].toUpperCase() + mode.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.searchBox, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}>
          <Ionicons name="search" size={16} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search memories or #tags..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
          <Pressable
            onPress={() => setFavoritesOnly((f) => !f)}
            accessibilityLabel="Filter favorites"
            style={styles.favFilterBtn}
          >
            <Ionicons
              name={favoritesOnly ? 'heart' : 'heart-outline'}
              size={18}
              color={favoritesOnly ? '#EF4444' : theme.textMuted}
            />
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.moodFilterRow}>
          {LIFE_MOODS.map((m) => {
            const active = filterMood === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => setFilterMood(active ? null : m.id)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? `${m.color}22` : cardBg,
                    borderColor: active ? m.color : theme.cardBorder,
                  },
                ]}
              >
                <View style={[styles.dotSmall, { backgroundColor: m.color }]} />
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? m.color : theme.textSecondary },
                  ]}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* On This Day Banner (hidden if none) */}
      {onThisDayMemories.length > 0 && viewMode === 'timeline' && (
        <Pressable
          onPress={() => setDetailDate(onThisDayMemories[0].date)}
          style={[styles.onThisDayBanner, { backgroundColor: woodAccent, borderColor: theme.cardBorder }]}
        >
          <Ionicons name="time-outline" size={18} color={theme.primary} />
          <View style={styles.flexOne}>
            <Text style={[styles.onThisDayTitle, { color: theme.textPrimary }]}>
              On This Day ({onThisDayMemories[0].date.slice(0, 4)})
            </Text>
            <Text style={[styles.onThisDaySub, { color: theme.textSecondary }]} numberOfLines={1}>
              {onThisDayMemories[0].text || 'Tap to revisit your past memory'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
        </Pressable>
      )}

      {/* Main Content */}
      {viewMode === 'timeline' && (
        <FlatList
          data={dayGroups}
          keyExtractor={(g) => g.date}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}>
              <Ionicons name="book-outline" size={32} color={theme.primary} />
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                Your quiet memory book
              </Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                Capture a small moment, photo, or thought from today — no pressure to write a lot.
              </Text>
              <Pressable
                onPress={() => {
                  setEditingMemory(null);
                  setPrefillText(undefined);
                  setShowAddSheet(true);
                }}
                style={[styles.emptyCta, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.addTopText, { color: theme.primaryText || '#FFFFFF' }]}>
                  Add first memory
                </Text>
              </Pressable>
            </View>
          }
          renderItem={({ item: group }) => {
            const lead = group.items[0];
            const photoItem = group.items.find((x) => Boolean(x.photoUri));
            const moodMeta = LIFE_MOODS.find((m) => m.id === lead.mood);
            const act = activityByDate[group.date];

            return (
              <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(220)}>
                <Pressable
                  onPress={() => {
                    setSelectedDate(group.date);
                    setDetailDate(group.date);
                  }}
                  style={[styles.dayCard, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}
                >
                  <View style={styles.dayCardTop}>
                    <View style={[styles.dateTab, { backgroundColor: woodAccent }]}>
                      <Text style={[styles.dateTabText, { color: theme.textPrimary }]}>
                        {group.date}
                      </Text>
                    </View>
                    <View style={styles.dayCardMeta}>
                      {moodMeta && (
                        <View style={[styles.moodPill, { backgroundColor: `${moodMeta.color}20` }]}>
                          <Text style={[styles.moodPillText, { color: moodMeta.color }]}>
                            {moodMeta.label}
                          </Text>
                        </View>
                      )}
                      <Text style={[styles.countLabel, { color: theme.textMuted }]}>
                        {group.items.length} {group.items.length === 1 ? 'entry' : 'entries'}
                      </Text>
                    </View>
                  </View>

                  {photoItem?.photoUri && (
                    <View style={styles.cardPhotoWrap}>
                      <Image
                        source={{ uri: photoItem.photoUri }}
                        style={styles.cardPhoto}
                        resizeMode="cover"
                      />
                      <View style={styles.photoCorner} />
                    </View>
                  )}

                  {Boolean(lead.text) && (
                    <Text style={[styles.cardExcerpt, { color: theme.textPrimary }]} numberOfLines={3}>
                      {lead.text}
                    </Text>
                  )}

                  {act &&
                    (act.tasksCompleted > 0 || act.habitsDone > 0 || act.journalCount > 0) && (
                      <View style={styles.compactActRow}>
                        {act.tasksCompleted > 0 && (
                          <Text style={[styles.actBadge, { color: theme.textMuted }]}>
                            ✓ {act.tasksCompleted} tasks
                          </Text>
                        )}
                        {act.habitsDone > 0 && (
                          <Text style={[styles.actBadge, { color: theme.textMuted }]}>
                            🔥 {act.habitsDone} habits
                          </Text>
                        )}
                        {act.journalCount > 0 && (
                          <Text style={[styles.actBadge, { color: theme.textMuted }]}>
                            ✎ {act.journalCount} journal
                          </Text>
                        )}
                      </View>
                    )}
                </Pressable>
              </Animated.View>
            );
          }}
        />
      )}

      {viewMode === 'calendar' && (
        <ScrollView contentContainerStyle={styles.listContent}>
          <View style={[styles.calCard, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}>
            <View style={styles.calHeader}>
              <Pressable onPress={() => shiftCalendarMonth(-1)} style={styles.weekArrow}>
                <Ionicons name="chevron-back" size={18} color={theme.textPrimary} />
              </Pressable>
              <Text style={[styles.calTitle, { color: theme.textPrimary }]}>{calendarMonth}</Text>
              <Pressable onPress={() => shiftCalendarMonth(1)} style={styles.weekArrow}>
                <Ionicons name="chevron-forward" size={18} color={theme.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.calWeekRow}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <Text key={d} style={[styles.calWeekLbl, { color: theme.textMuted }]}>
                  {d}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {monthCells.map((cell, idx) => {
                if (!cell) return <View key={`pad_${idx}`} style={styles.calCell} />;
                const dayMems = filteredMemories.filter((m) => m.date === cell);
                const moodColor = dayMems[0]?.mood
                  ? LIFE_MOODS.find((x) => x.id === dayMems[0].mood)?.color
                  : theme.primary;
                const active = cell === selectedDate;
                return (
                  <Pressable
                    key={cell}
                    onPress={() => setSelectedDate(cell)}
                    style={[
                      styles.calCell,
                      active && { backgroundColor: theme.primarySoft, borderRadius: 10 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.calDayNum,
                        { color: active ? theme.primary : theme.textPrimary },
                      ]}
                    >
                      {Number(cell.slice(8))}
                    </Text>
                    {dayMems.length > 0 && (
                      <View style={[styles.calDot, { backgroundColor: moodColor || theme.primary }]} />
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Legend */}
            <View style={[styles.legendRow, { borderTopColor: theme.cardBorder }]}>
              {LIFE_MOODS.map((m) => (
                <View key={m.id} style={styles.legendItem}>
                  <View style={[styles.dotSmall, { backgroundColor: m.color }]} />
                  <Text style={[styles.legendText, { color: theme.textMuted }]}>{m.label}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={[styles.calExpandCard, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}>
            <Text style={[styles.calExpandTitle, { color: theme.textPrimary }]}>
              {selectedDate}
            </Text>
            <Text style={[styles.calExpandSub, { color: theme.textSecondary }]}>
              {memories.filter((m) => m.date === selectedDate).length} memories recorded
            </Text>
            <View style={styles.calExpandBtns}>
              <Pressable
                onPress={() => setDetailDate(selectedDate)}
                style={[styles.calActionBtn, { backgroundColor: woodAccent }]}
              >
                <Text style={[styles.calActionText, { color: theme.textPrimary }]}>Open Day</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setEditingMemory(null);
                  setPrefillText(undefined);
                  setShowAddSheet(true);
                }}
                style={[styles.calActionBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.calActionText, { color: theme.primaryText || '#FFFFFF' }]}>
                  + Add Memory
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      )}

      {viewMode === 'gallery' && (
        <FlatList
          data={photoMemories}
          numColumns={3}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.galleryRow}
          ListEmptyComponent={
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: theme.cardBorder }]}>
              <Ionicons name="images-outline" size={30} color={theme.textMuted} />
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>No photos yet</Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                Photos you attach to memories appear here.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setViewerPhotoId(item.id)}
              style={[styles.galleryTile, { borderColor: theme.cardBorder }]}
            >
              <Image source={{ uri: item.photoUri }} style={styles.galleryImg} resizeMode="cover" />
            </Pressable>
          )}
        />
      )}

      {/* Modals */}
      <AddMemorySheet
        visible={showAddSheet}
        initialDate={detailDate || selectedDate}
        editingMemory={editingMemory}
        prefillText={prefillText}
        onClose={() => setShowAddSheet(false)}
        onSave={handleSaveMemory}
      />

      <LifeLogDayDetailModal
        visible={Boolean(detailDate)}
        date={detailDate || selectedDate}
        memories={detailMemories}
        activity={detailDate ? activityByDate[detailDate] : undefined}
        onClose={() => setDetailDate(null)}
        onAddMemory={(prefill) => {
          setEditingMemory(null);
          setPrefillText(prefill);
          setShowAddSheet(true);
        }}
        onEditMemory={(mem) => {
          setEditingMemory(mem);
          setPrefillText(undefined);
          setShowAddSheet(true);
        }}
        onDeleteMemory={handleDeleteMemory}
        onToggleFavorite={handleToggleFavorite}
        onReorderMemory={handleReorderMemory}
        onOpenPhoto={(mem) => setViewerPhotoId(mem.id)}
      />

      <LifeLogPhotoViewerModal
        visible={Boolean(viewerPhotoId)}
        photos={photoMemories}
        initialId={viewerPhotoId || undefined}
        onClose={() => setViewerPhotoId(null)}
      />

      <LifeLogRecapModal
        visible={showRecap}
        monthPrefix={calendarMonth}
        memories={memories}
        onClose={() => setShowRecap(false)}
        onSaveAsMemory={async (summaryText) => {
          await handleSaveMemory({
            date: todayIso,
            timeLabel: formatTimeLabel(),
            text: summaryText,
            mood: 'grateful',
            tags: ['recap'],
          });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  backIconBtn: { padding: 4 },
  headerTitleWrap: { flex: 1 },
  headerTitle: { fontSize: 19, fontWeight: '800' },
  syncText: { fontSize: 11, fontWeight: '600' },
  recapPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 99,
  },
  recapPillText: { fontSize: 12, fontWeight: '700' },
  addTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  addTopText: { fontSize: 13, fontWeight: '700' },
  weekStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
  },
  weekArrow: { padding: 6 },
  weekDayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 12,
  },
  weekDayLabel: { fontSize: 10, fontWeight: '600' },
  weekDayNum: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  weekDot: { width: 5, height: 5, borderRadius: 3, marginTop: 3 },
  controlsWrap: { paddingHorizontal: 14, paddingTop: 10, gap: 8 },
  segmentRow: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '700' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 14 },
  favFilterBtn: { padding: 4 },
  moodFilterRow: { marginBottom: 4 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    marginRight: 6,
  },
  dotSmall: { width: 7, height: 7, borderRadius: 4 },
  filterChipText: { fontSize: 12, fontWeight: '600' },
  onThisDayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 14,
    marginTop: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  flexOne: { flex: 1 },
  onThisDayTitle: { fontSize: 13, fontWeight: '700' },
  onThisDaySub: { fontSize: 12, marginTop: 2 },
  listContent: { padding: 14, paddingBottom: 40 },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyCta: { marginTop: 6, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 99 },
  dayCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  dayCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  dateTab: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  dateTabText: { fontSize: 12, fontWeight: '800' },
  dayCardMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  moodPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  moodPillText: { fontSize: 11, fontWeight: '700' },
  countLabel: { fontSize: 11, fontWeight: '600' },
  cardPhotoWrap: { position: 'relative', marginBottom: 10, borderRadius: 12, overflow: 'hidden' },
  cardPhoto: { width: '100%', height: 150, borderRadius: 12 },
  photoCorner: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.65)',
    borderRadius: 2,
  },
  cardExcerpt: { fontSize: 14, lineHeight: 20 },
  compactActRow: { flexDirection: 'row', gap: 12, marginTop: 10 },
  actBadge: { fontSize: 11, fontWeight: '600' },
  calCard: { borderRadius: 18, borderWidth: 1, padding: 14, marginBottom: 12 },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  calTitle: { fontSize: 16, fontWeight: '800' },
  calWeekRow: { flexDirection: 'row', marginBottom: 6 },
  calWeekLbl: { width: '14.28%', textAlign: 'center', fontSize: 11, fontWeight: '700' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: '14.28%', height: 42, alignItems: 'center', justifyContent: 'center' },
  calDayNum: { fontSize: 13, fontWeight: '700' },
  calDot: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendText: { fontSize: 11, fontWeight: '600' },
  calExpandCard: { borderRadius: 16, borderWidth: 1, padding: 14 },
  calExpandTitle: { fontSize: 16, fontWeight: '800' },
  calExpandSub: { fontSize: 13, marginTop: 2, marginBottom: 12 },
  calExpandBtns: { flexDirection: 'row', gap: 10 },
  calActionBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  calActionText: { fontSize: 13, fontWeight: '700' },
  galleryRow: { gap: 8, marginBottom: 8 },
  galleryTile: {
    flex: 1,
    maxWidth: '32%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
  },
  galleryImg: { width: '100%', height: '100%' },
});
