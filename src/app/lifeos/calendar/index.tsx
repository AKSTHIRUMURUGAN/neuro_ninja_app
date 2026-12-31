import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';

import {
  connectReadOnlyExternalCalendar,
  createCalendarBlock,
  deleteCalendarBlock,
  disconnectExternalCalendar,
  exportBlockToExternalCalendar,
  findFreeGapsForDay,
  generatePlanMyDayProposals,
  getBlocksForDay,
  getBlocksInRange,
  getDailyCapacitySummary,
  getExternalCalendarState,
  toggleCalendarBlockComplete,
  updateCalendarBlock,
  updateCalendarBlockTime,
  type CalendarBlock,
  type DailyCapacitySummary,
  type ExternalCalendarState,
  type FreeTimeGap,
  type ProposedScheduleBlock,
} from '../../../services/calendar/calendar-engine';
import { getLocalTimezoneId } from '../../../services/database/database';
import { getAllTasks, updateTask, type LifeOSTask } from '../../../services/tasks/task-engine';
import { useNinja } from '../../../context/ninja-context';
import { TimeBlockEditorModal } from '../../../components/calendar/TimeBlockEditorModal';
import { AvailabilitySlotsSheet } from '../../../components/calendar/AvailabilitySlotsSheet';
import { CalendarKageChatFab } from '../../../components/calendar/CalendarKageChatFab';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

type CalendarView = 'day' | 'week' | 'month' | 'agenda';

type TimelineSlot =
  | { kind: 'block'; key: string; startMs: number; block: CalendarBlock }
  | { kind: 'gap'; key: string; startMs: number; gap: FreeTimeGap };

function formatDurationBadge(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function formatHHMM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function CalendarScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();
  const { notifyLifeOSChanged } = useNinja();

  const [view, setView] = useState<CalendarView>('day');
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [todayKey, setTodayKey] = useState<string>(() => new Date().toDateString());
  const [nowStr, setNowStr] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [dayBlocks, setDayBlocks] = useState<CalendarBlock[]>([]);
  const [freeGaps, setFreeGaps] = useState<FreeTimeGap[]>([]);
  const [capacity, setCapacity] = useState<DailyCapacitySummary>({
    plannedMinutes: 0,
    completedMinutes: 0,
    totalBlocks: 0,
    completedBlocks: 0,
    freeMinutes: 0,
  });
  const [rangeBlocks, setRangeBlocks] = useState<CalendarBlock[]>([]);
  const [pendingTasks, setPendingTasks] = useState<LifeOSTask[]>([]);
  const [extState, setExtState] = useState<ExternalCalendarState | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTime, setEditorTime] = useState('09:00');
  const [editorDur, setEditorDur] = useState(60);
  const [editingBlock, setEditingBlock] = useState<CalendarBlock | null>(null);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [proposals, setProposals] = useState<ProposedScheduleBlock[]>([]);

  const [eodOpen, setEodOpen] = useState(false);
  const [slotsSheetOpen, setSlotsSheetOpen] = useState(false);
  const [eodTasks, setEodTasks] = useState<{ done: LifeOSTask[]; pending: LifeOSTask[] }>({
    done: [],
    pending: [],
  });

  const refresh = useCallback(() => {
    void (async () => {
      const now = new Date();
      setTodayKey(now.toDateString());
      setNowStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      setNowMs(now.getTime());

      const startMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      const endMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 7);
      const [dBlocks, gaps, cap, rBlocks, ext, tasks] = await Promise.all([
        getBlocksForDay(selectedDate),
        findFreeGapsForDay(selectedDate, 6, 23),
        getDailyCapacitySummary(selectedDate),
        getBlocksInRange(startMonth.toISOString(), endMonth.toISOString()),
        getExternalCalendarState(),
        getAllTasks(),
      ]);
      setDayBlocks(dBlocks);
      setFreeGaps(gaps);
      setCapacity(cap);
      setRangeBlocks(rBlocks);
      setExtState(ext);
      setPendingTasks(tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled'));
    })();
  }, [selectedDate]);

  useFocusEffect(refresh);

  const shiftDay = (deltaDays: number) => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + deltaDays);
    setSelectedDate(next);
  };

  const openCreator = (timeHHMM = '09:00', durationMin = 60) => {
    setEditingBlock(null);
    setEditorTime(timeHHMM);
    setEditorDur(durationMin);
    setEditorOpen(true);
  };

  const openEditor = (block: CalendarBlock) => {
    if (block.source === 'external_readonly') return;
    setEditingBlock(block);
    setEditorOpen(true);
  };

  const handleSaveBlock = async (payload: {
    blockId?: string;
    title: string;
    notes: string;
    startDate: Date;
    endDate: Date;
    color: string;
    icon: string;
    category: string;
    taskId: string | null;
    mascotAlertMinutes: number;
    focusShieldEnabled: boolean;
  }) => {
    if (payload.blockId) {
      await updateCalendarBlock(payload.blockId, {
        title: payload.title,
        notes: payload.notes || null,
        startDate: payload.startDate,
        endDate: payload.endDate,
        color: payload.color,
        icon: payload.icon,
        category: payload.category,
        taskId: payload.taskId,
        mascotAlertMinutes: payload.mascotAlertMinutes,
        focusShieldEnabled: payload.focusShieldEnabled,
      });
    } else {
      await createCalendarBlock({
        title: payload.title,
        notes: payload.notes || undefined,
        startDate: payload.startDate,
        endDate: payload.endDate,
        color: payload.color,
        icon: payload.icon,
        category: payload.category,
        taskId: payload.taskId,
        mascotAlertMinutes: payload.mascotAlertMinutes,
        focusShieldEnabled: payload.focusShieldEnabled,
        source: payload.taskId ? 'task_link' : 'manual',
      });
    }
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: payload.blockId ? 'Block updated!' : 'Block scheduled!',
      message: payload.title,
      mood: 'celebrate',
    });
    notifyLifeOSChanged();
    refresh();
  };

  const handleToggleComplete = async (b: CalendarBlock) => {
    await Haptics.selectionAsync();
    const status = await toggleCalendarBlockComplete(b.blockId);
    if (status === 'completed' && b.taskId) {
      await updateTask(b.taskId, { status: 'completed', completedAt: new Date().toISOString() }).catch(
        () => {}
      );
    }
    notifyLifeOSChanged();
    refresh();
  };

  const handleDuplicateTomorrow = async (b: CalendarBlock) => {
    const s = new Date(b.startAtUtc);
    const e = new Date(b.endAtUtc);
    s.setDate(s.getDate() + 1);
    e.setDate(e.getDate() + 1);
    await createCalendarBlock({
      title: b.title,
      notes: b.notes ?? undefined,
      startDate: s,
      endDate: e,
      color: b.color,
      icon: b.icon,
      category: b.category,
      mascotAlertMinutes: b.mascotAlertMinutes,
      focusShieldEnabled: b.focusShieldEnabled,
      source: 'manual',
    });
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: 'Copied to tomorrow!',
      message: `"${b.title}" at ${formatHHMM(s)}`,
      mood: 'happy',
    });
    refresh();
  };

  const handleOpenPlanMyDay = async () => {
    const drafts = await generatePlanMyDayProposals(selectedDate);
    setProposals(drafts);
    setPlanModalOpen(true);
  };

  const handleApproveProposal = async (prop: ProposedScheduleBlock) => {
    await createCalendarBlock({
      title: prop.title,
      taskId: prop.taskId,
      startDate: new Date(prop.startAtUtc),
      endDate: new Date(prop.endAtUtc),
      color: theme.accent,
      icon: 'sparkles-outline',
      mascotAlertMinutes: 5,
      source: 'ai_approved',
    });
    setProposals((prev) => prev.filter((p) => p.proposalId !== prop.proposalId));
    notifyLifeOSChanged();
    refresh();
  };

  const handleConnectExternal = async () => {
    if (extState?.connected) {
      await disconnectExternalCalendar();
      Alert.alert('Disconnected', 'External read-only calendar events cleared.');
      refresh();
      return;
    }
    Alert.alert(
      'Read-Only Calendar Access',
      'NeuroNinja requests read-only calendar access to show existing events and detect schedule conflicts. External events are never edited automatically.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Connect Read-Only',
          onPress: () => {
            void connectReadOnlyExternalCalendar().then(({ state, importedCount }) => {
              if (!state.readGranted) {
                Alert.alert('Permission Denied', 'OS Calendar permission was not granted.');
              } else {
                Alert.alert('Synced', `Imported ${importedCount} read-only external events.`);
              }
              refresh();
            });
          },
        },
      ]
    );
  };

  const handleOpenEodReview = async () => {
    const all = await getAllTasks();
    const todayStart = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate()
    ).getTime();
    const done = all.filter(
      (t) => t.status === 'completed' && t.completedAt && new Date(t.completedAt).getTime() >= todayStart
    );
    const pending = all.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');
    setEodTasks({ done, pending });
    setEodOpen(true);
  };

  const deferPendingToTomorrow = async () => {
    const tomorrow = new Date(selectedDate);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    const local = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')} 09:00`;

    for (const t of eodTasks.pending.slice(0, 10)) {
      await updateTask(t.taskId, {
        dueAtUtc: tomorrow.toISOString(),
        dueLocal: local,
        status: 'planned',
      });
    }
    setEodOpen(false);
    notifyLifeOSChanged();
    Alert.alert('Carried Over', 'Pending tasks rescheduled for tomorrow at 09:00.');
  };

  const weekDays = useMemo(() => {
    const base = new Date(selectedDate);
    const dow = base.getDay();
    base.setDate(base.getDate() - dow);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return d;
    });
  }, [selectedDate]);

  const monthCells = useMemo(() => {
    const first = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    const daysInMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0).getDate();
    const offset = first.getDay();
    const cells: (number | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [selectedDate]);

  const timelineSlots = useMemo<TimelineSlot[]>(() => {
    const items: TimelineSlot[] = [
      ...dayBlocks.map((b) => ({
        kind: 'block' as const,
        key: `blk_${b.blockId}`,
        startMs: new Date(b.startAtUtc).getTime(),
        block: b,
      })),
      ...freeGaps.map((g, idx) => ({
        kind: 'gap' as const,
        key: `gap_${idx}_${g.startAtUtc}`,
        startMs: new Date(g.startAtUtc).getTime(),
        gap: g,
      })),
    ];
    return items.sort((a, b) => a.startMs - b.startMs);
  }, [dayBlocks, freeGaps]);

  const isSelectedToday = selectedDate.toDateString() === todayKey;
  const capacityPct = Math.min(100, Math.round((capacity.plannedMinutes / 480) * 100));

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.focus} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.kicker}>TIME BLOCKING · {getLocalTimezoneId()}</Text>
          <Text style={styles.headerTitle}>
            {selectedDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', weekday: 'short' })}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <TouchableOpacity
            style={styles.iconPill}
            onPress={() => setSlotsSheetOpen(true)}
            accessibilityLabel="Availability and open slots"
          >
            <Ionicons name="calendar-outline" size={18} color={theme.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconPill} onPress={() => void handleConnectExternal()}>
            <Ionicons
              name={extState?.connected ? 'cloud-done-outline' : 'cloud-outline'}
              size={18}
              color={extState?.connected ? theme.primary : theme.textSecondary}
            />
          </TouchableOpacity>
          <TouchableOpacity style={styles.addBlockBtn} onPress={() => openCreator('09:00', 60)}>
            <Ionicons name="add" size={20} color={theme.primaryText} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Week Strip Selector with Load Dots */}
      <View style={styles.weekStrip}>
        {weekDays.map((d) => {
          const isSel = d.toDateString() === selectedDate.toDateString();
          const dayCount = rangeBlocks.filter(
            (b) => new Date(b.startAtUtc).toDateString() === d.toDateString()
          ).length;
          const dotCount = Math.min(3, dayCount);
          return (
            <TouchableOpacity
              key={d.toDateString()}
              style={[styles.weekStripDay, isSel && styles.weekStripDayActive]}
              onPress={() => setSelectedDate(d)}
            >
              <Text style={[styles.weekStripDow, isSel && { color: theme.primaryText }]}>
                {d.toLocaleDateString(undefined, { weekday: 'narrow' })}
              </Text>
              <Text style={[styles.weekStripNum, isSel && { color: theme.primaryText }]}>{d.getDate()}</Text>
              {dotCount > 0 && (
                <View style={{ flexDirection: 'row', gap: 2, marginTop: 2 }}>
                  {Array.from({ length: dotCount }, (_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.weekStripDot,
                        {
                          marginTop: 0,
                          backgroundColor: isSel
                            ? theme.primaryText
                            : dotCount >= 3
                              ? theme.warning
                              : theme.primary,
                        },
                      ]}
                    />
                  ))}
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Date Navigation + Plan My Day + Slots + EOD Review */}
      <View style={styles.actionStrip}>
        <TouchableOpacity onPress={() => shiftDay(-1)} style={styles.navArrow}>
          <Ionicons name="chevron-back" size={16} color={theme.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setSelectedDate(new Date())} style={styles.todayChip}>
          <Text style={styles.todayText}>Today</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => shiftDay(1)} style={styles.navArrow}>
          <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.aiPlanBtn} onPress={() => void handleOpenPlanMyDay()}>
          <Ionicons name="sparkles-outline" size={14} color={theme.primaryText} />
          <Text style={styles.aiPlanText}>Plan</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.eodBtn,
            {
              backgroundColor: theme.primarySoft,
              borderColor: hexToRgba(theme.primary, 0.35),
            },
          ]}
          onPress={() => setSlotsSheetOpen(true)}
        >
          <Text style={[styles.eodText, { color: theme.primary }]}>Slots</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.eodBtn} onPress={() => void handleOpenEodReview()}>
          <Text style={styles.eodText}>EOD</Text>
        </TouchableOpacity>
      </View>

      {/* Daily Capacity Meter */}
      <View style={styles.capacityCard}>
        <View style={styles.capacityTop}>
          <Text style={styles.capacityText}>
            {formatDurationBadge(capacity.plannedMinutes)} planned · {capacity.completedBlocks}/
            {capacity.totalBlocks} done
          </Text>
          <Text style={styles.capacityFree}>{formatDurationBadge(capacity.freeMinutes)} open</Text>
        </View>
        <View style={styles.capacityBarBg}>
          <View style={[styles.capacityBarFill, { width: `${capacityPct}%` }]} />
        </View>
      </View>

      {/* View Mode Tabs */}
      <View style={styles.viewTabs}>
        {(['day', 'week', 'month', 'agenda'] as CalendarView[]).map((v) => {
          const active = view === v;
          return (
            <TouchableOpacity
              key={v}
              style={[styles.viewTab, active && styles.viewTabActive]}
              onPress={() => setView(v)}
            >
              <Text style={[styles.viewTabText, active && styles.viewTabTextActive]}>
                {v.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {view === 'day' && (
        <ScrollView contentContainerStyle={styles.timelineScroll}>
          {/* Buffer-Style Daily Queue Slots */}
          {(() => {
            const mCount = dayBlocks.filter((b) => new Date(b.startAtUtc).getHours() < 12).length;
            const aCount = dayBlocks.filter((b) => {
              const h = new Date(b.startAtUtc).getHours();
              return h >= 12 && h < 18;
            }).length;
            const eCount = dayBlocks.filter((b) => new Date(b.startAtUtc).getHours() >= 18).length;
            const nextOpen = mCount === 0 ? '09:00' : aCount === 0 ? '14:00' : '19:00';
            return (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginBottom: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderRadius: 14,
                  backgroundColor: theme.surface,
                  borderWidth: 1,
                  borderColor: theme.cardBorder,
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.textSecondary }}>
                  Queue · AM {mCount} · PM {aCount} · Eve {eCount}
                </Text>
                <TouchableOpacity
                  onPress={() => openCreator(nextOpen, 45)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: hexToRgba(theme.primary, 0.16),
                  }}
                >
                  <Ionicons name="add" size={13} color={theme.primary} />
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.primary }}>
                    Slot {nextOpen}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })()}

          {isSelectedToday && (
            <View style={styles.nowBanner}>
              <View style={styles.nowDot} />
              <Text style={styles.nowText}>NOW · {nowStr}</Text>
              <View style={styles.nowLine} />
            </View>
          )}

          {timelineSlots.map((slot) => {
            if (slot.kind === 'gap') {
              const gs = new Date(slot.gap.startAtUtc);
              const ge = new Date(slot.gap.endAtUtc);
              const suggestDur = Math.min(60, Math.max(15, Math.floor(slot.gap.durationMinutes / 15) * 15));
              return (
                <TouchableOpacity
                  key={slot.key}
                  style={styles.gapRow}
                  onPress={() => openCreator(formatHHMM(gs), suggestDur)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.gapTime}>{formatHHMM(gs)}</Text>
                  <View style={styles.gapPill}>
                    <Ionicons name="add-circle-outline" size={15} color={theme.success} />
                    <Text style={styles.gapText}>
                      {formatDurationBadge(slot.gap.durationMinutes)} open ({formatHHMM(gs)}–{formatHHMM(ge)}) · Tap to block
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }

            const b = slot.block;
            const s = new Date(b.startAtUtc);
            const e = new Date(b.endAtUtc);
            const mins = Math.max(15, Math.round((e.getTime() - s.getTime()) / 60_000));
            const isExternal = b.source === 'external_readonly';
            const isDone = b.status === 'completed';
            const isPast = isSelectedToday && e.getTime() < nowMs && !isDone;
            const minHeight = Math.max(64, Math.min(156, Math.round(mins * 1.1)));

            return (
              <View key={slot.key} style={styles.blockRow}>
                <View style={styles.timeCol}>
                  <Text style={styles.timeColText}>{formatHHMM(s)}</Text>
                  <Text style={styles.timeColSub}>{mins}m</Text>
                </View>

                <TouchableOpacity
                  style={[
                    styles.blockCard,
                    { borderLeftColor: b.color || theme.success, minHeight },
                    isDone && { opacity: 0.55 },
                    isPast && { borderColor: hexToRgba(theme.warning, 0.35) },
                  ]}
                  onPress={() => openEditor(b)}
                  activeOpacity={0.85}
                >
                  <View style={styles.blockTopRow}>
                    {!isExternal && (
                      <TouchableOpacity
                        style={[
                          styles.checkCircle,
                          isDone && { backgroundColor: b.color || theme.success, borderColor: b.color || theme.success },
                        ]}
                        onPress={() => void handleToggleComplete(b)}
                      >
                        {isDone && <Ionicons name="checkmark" size={13} color={theme.primaryText} />}
                      </TouchableOpacity>
                    )}

                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons
                          name={(b.icon || 'flash-outline') as any}
                          size={14}
                          color={b.color || theme.success}
                        />
                        <Text
                          style={[
                            styles.blockTitle,
                            isDone && { textDecorationLine: 'line-through', color: theme.textMuted },
                          ]}
                          numberOfLines={1}
                        >
                          {b.title}
                        </Text>
                      </View>
                      <Text style={styles.blockMeta}>
                        {formatHHMM(s)} – {formatHHMM(e)} ({mins}m)
                        {isExternal ? ' · External' : ''}
                        {(b.mascotAlertMinutes ?? -1) >= 0 ? ` · 🥷 -${b.mascotAlertMinutes}m` : ''}
                      </Text>
                    </View>
                  </View>

                  {!isExternal && (
                    <View style={styles.blockQuickRow}>
                      <TouchableOpacity
                        style={styles.shiftBtn}
                        onPress={() =>
                          router.push(
                            `/focus/pomodoro?minutes=${Math.max(5, mins)}&label=${encodeURIComponent(b.title)}` as any
                          )
                        }
                      >
                        <Ionicons name="timer-outline" size={13} color={theme.success} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.shiftBtn}
                        onPress={() => {
                          const ns = new Date(s.getTime() + 15 * 60_000);
                          const ne = new Date(e.getTime() + 15 * 60_000);
                          void updateCalendarBlockTime(b.blockId, ns, ne).then(refresh);
                        }}
                      >
                        <Text style={styles.shiftText}>+15m</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.shiftBtn}
                        onPress={() => void handleDuplicateTomorrow(b)}
                      >
                        <Ionicons name="copy-outline" size={13} color={theme.info} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.shiftBtn}
                        onPress={() => {
                          Alert.alert(
                            'Export to Device Calendar?',
                            `Grant write access and export "${b.title}" to your OS calendar?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Export',
                                onPress: () =>
                                  void exportBlockToExternalCalendar(b).then((r) =>
                                    Alert.alert('Calendar Export', r.message)
                                  ),
                              },
                            ]
                          );
                        }}
                      >
                        <Ionicons name="share-outline" size={13} color={theme.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.shiftBtn}
                        onPress={() =>
                          void deleteCalendarBlock(b.blockId).then(() => {
                            notifyLifeOSChanged();
                            refresh();
                          })
                        }
                      >
                        <Ionicons name="trash-outline" size={13} color={theme.danger} />
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
      )}

      {view === 'week' && (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
          {weekDays.map((d) => {
            const dStr = d.toDateString();
            const blocks = rangeBlocks.filter(
              (b) => new Date(b.startAtUtc).toDateString() === dStr
            );
            const isSelected = dStr === selectedDate.toDateString();
            return (
              <TouchableOpacity
                key={dStr}
                style={[styles.weekCard, isSelected && { borderColor: theme.success }]}
                onPress={() => {
                  setSelectedDate(d);
                  setView('day');
                }}
              >
                <View style={styles.weekHeader}>
                  <Text style={styles.weekDayText}>
                    {d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  </Text>
                  <Text style={styles.weekCount}>{blocks.length} blocks</Text>
                </View>
                {blocks.slice(0, 3).map((b) => (
                  <Text key={b.blockId} style={styles.weekBlockLine} numberOfLines={1}>
                    • {new Date(b.startAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {b.title}
                  </Text>
                ))}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {view === 'month' && (
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <View style={styles.monthGrid}>
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((lbl) => (
              <Text key={lbl} style={styles.monthDow}>
                {lbl}
              </Text>
            ))}
            {monthCells.map((dayNum, idx) => {
              if (!dayNum) return <View key={`empty_${idx}`} style={styles.monthCell} />;
              const cellDate = new Date(
                selectedDate.getFullYear(),
                selectedDate.getMonth(),
                dayNum
              );
              const count = rangeBlocks.filter(
                (b) => new Date(b.startAtUtc).toDateString() === cellDate.toDateString()
              ).length;
              const isSelected = dayNum === selectedDate.getDate();
              return (
                <TouchableOpacity
                  key={dayNum}
                  style={[styles.monthCell, isSelected && styles.monthCellActive]}
                  onPress={() => {
                    setSelectedDate(cellDate);
                    setView('day');
                  }}
                >
                  <Text style={[styles.monthNum, isSelected && { color: theme.primaryText }]}>{dayNum}</Text>
                  {count > 0 && <View style={styles.monthDot} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      )}

      {view === 'agenda' && (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
          {rangeBlocks.length === 0 ? (
            <Text style={styles.emptyText}>No scheduled blocks this month yet.</Text>
          ) : (
            rangeBlocks.map((b) => (
              <TouchableOpacity
                key={b.blockId}
                style={styles.agendaRow}
                onPress={() => openEditor(b)}
              >
                <View style={[styles.agendaBar, { backgroundColor: b.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.blockTitle}>{b.title}</Text>
                  <Text style={styles.blockMeta}>
                    {new Date(b.startAtUtc).toLocaleDateString()} ·{' '}
                    {new Date(b.startAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}

      {editorOpen && (
        <TimeBlockEditorModal
          visible={editorOpen}
          selectedDate={selectedDate}
          initialTime={editorTime}
          initialDurationMin={editorDur}
          editingBlock={editingBlock}
          pendingTasks={pendingTasks}
          onClose={() => setEditorOpen(false)}
          onSave={handleSaveBlock}
        />
      )}

      {/* AI Plan My Day Review Modal (Explicit Approval Required) */}
      <Modal visible={planModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Proposed Daily Schedule</Text>
            <Text style={styles.modalSub}>
              Review suggested time blocks for unscheduled tasks. Nothing is added until you approve each block.
            </Text>
            <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 8 }}>
              {proposals.length === 0 ? (
                <Text style={styles.emptyText}>No unscheduled tasks fit today&apos;s remaining open slots.</Text>
              ) : (
                proposals.map((p) => (
                  <View key={p.proposalId} style={styles.proposalCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.blockTitle}>{p.title}</Text>
                      <Text style={styles.blockMeta}>
                        {new Date(p.startAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                        {new Date(p.endAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {p.rationale}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.approveMini}
                      onPress={() => void handleApproveProposal(p)}
                    >
                      <Text style={styles.approveMiniText}>Approve</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
            <TouchableOpacity onPress={() => setPlanModalOpen(false)} style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* End-of-Day Review Modal */}
      <Modal visible={eodOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>End-of-Day Review</Text>
            <Text style={styles.modalSub}>
              Completed today: {eodTasks.done.length} · Carrying over: {eodTasks.pending.length}
            </Text>
            {eodTasks.pending.length > 0 && (
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={() => void deferPendingToTomorrow()}
              >
                <Text style={styles.confirmBtnText}>Carry Over Pending to Tomorrow</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => setEodOpen(false)} style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <AvailabilitySlotsSheet
        visible={slotsSheetOpen}
        onClose={() => setSlotsSheetOpen(false)}
        onBooked={() => {
          notifyLifeOSChanged();
          refresh();
        }}
      />

      <CalendarKageChatFab
        selectedDate={selectedDate}
        dayBlocks={dayBlocks}
        onCalendarChanged={() => {
          notifyLifeOSChanged();
          refresh();
        }}
        onOpenPlanModal={() => void handleOpenPlanMyDay()}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  iconBtn: { padding: 4 },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBlockBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: { fontSize: 10, fontWeight: '800', color: theme.primary, letterSpacing: 1.4 },
  headerTitle: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
  weekStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 6,
  },
  weekStripDay: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 2,
  },
  weekStripDayActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  weekStripDow: { fontSize: 10, fontWeight: '700', color: theme.textSecondary },
  weekStripNum: { fontSize: 13.5, fontWeight: '900', color: theme.textPrimary },
  weekStripDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: theme.primary },
  actionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  navArrow: { padding: 6, backgroundColor: theme.surface, borderRadius: 8 },
  todayChip: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: theme.surface, borderRadius: 8 },
  todayText: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  aiPlanBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  aiPlanText: { color: theme.bg, fontSize: 11, fontWeight: '900' },
  eodBtn: {
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  eodText: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  capacityCard: {
    marginHorizontal: 14,
    marginTop: 10,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 6,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  capacityTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  capacityText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
  capacityFree: { fontSize: 11.5, fontWeight: '800', color: theme.primary },
  capacityBarBg: { height: 5, backgroundColor: theme.cardBorder, borderRadius: 99, overflow: 'hidden' },
  capacityBarFill: { height: '100%', backgroundColor: theme.primary, borderRadius: 99 },
  viewTabs: { flexDirection: 'row', gap: 6, padding: 14 },
  viewTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: theme.surface,
    alignItems: 'center',
  },
  viewTabActive: { backgroundColor: theme.primary },
  viewTabText: { color: theme.textSecondary, fontSize: 11, fontWeight: '800' },
  viewTabTextActive: { color: theme.bg },
  timelineScroll: { paddingHorizontal: 14, paddingBottom: 40, gap: 8 },
  nowBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  nowDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.danger },
  nowText: { fontSize: 10.5, fontWeight: '900', color: theme.danger, letterSpacing: 0.8 },
  nowLine: { flex: 1, height: 1, backgroundColor: hexToRgba(theme.danger, 0.45) },
  gapRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  gapTime: { width: 46, fontSize: 10.5, fontWeight: '700', color: theme.textMuted },
  gapPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: theme.cardBorder,
    backgroundColor: hexToRgba(theme.success, 0.08),
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  gapText: { fontSize: 11, fontWeight: '700', color: theme.textMuted },
  blockRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  timeCol: { width: 46, paddingTop: 6 },
  timeColText: { fontSize: 11.5, fontWeight: '800', color: theme.textSecondary },
  timeColSub: { fontSize: 10, color: theme.textMuted, marginTop: 1 },
  blockCard: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 11,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    borderLeftWidth: 4,
    justifyContent: 'space-between',
    gap: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  blockTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: theme.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockTitle: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '800', flexShrink: 1 },
  blockMeta: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  blockQuickRow: { flexDirection: 'row', gap: 6, justifyContent: 'flex-end' },
  shiftBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: theme.cardBorder,
    borderRadius: 7,
  },
  shiftText: { color: theme.primary, fontSize: 10, fontWeight: '800' },
  weekCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 4,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  weekHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDayText: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  weekCount: { color: theme.primary, fontSize: 12, fontWeight: '700' },
  weekBlockLine: { color: theme.textSecondary, fontSize: 12 },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  monthDow: {
    width: '14.28%',
    textAlign: 'center',
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 8,
  },
  monthCell: {
    width: '14.28%',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  monthCellActive: { backgroundColor: theme.primary },
  monthNum: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  monthDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: theme.primary, marginTop: 2 },
  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 12,
  },
  agendaBar: { width: 4, height: 32, borderRadius: 2 },
  emptyText: { color: theme.textMuted, textAlign: 'center', marginTop: 24, fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 10,
  },
  modalTitle: { color: theme.textPrimary, fontSize: 18, fontWeight: '900' },
  modalSub: { color: theme.textSecondary, fontSize: 12 },
  confirmBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  confirmBtnText: { color: theme.bg, fontWeight: '900' },
  cancelLink: { alignItems: 'center', paddingVertical: 6 },
  cancelLinkText: { color: theme.textSecondary, fontWeight: '700' },
  proposalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 10,
  },
  approveMini: {
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  approveMiniText: { color: theme.bg, fontSize: 11, fontWeight: '900' },
});
