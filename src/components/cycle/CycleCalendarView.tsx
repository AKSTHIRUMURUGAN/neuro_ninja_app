import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { CuteIcon } from '../ui/CuteIcon';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme } from '../../context/theme-context';
import {
  diffLocalDays,
  formatLocalDate,
  womensHealthEngine,
} from '../../services/body/womens-health-engine';
import type {
  ConfirmedPeriodEpisode,
  FlowLevel,
  WomensHealthLog,
} from '../../services/body/body-types';
import { getCyclePalette } from './cycle-theme';

interface CycleCalendarViewProps {
  currentCycleDay: number;
  totalCycleDays: number;
  daysUntilNextPeriod: number;
  averagePeriodLength?: number;
  lastPeriodStartDate?: string;
  hasConfirmedHistory?: boolean;
  isLate?: boolean;
  daysLate?: number;
  onCycleUpdated?: () => void;
}

const WEEK_DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const FLOW_OPTIONS: { id: FlowLevel; label: string }[] = [
  { id: 'spotting', label: 'Spotting' },
  { id: 'light', label: 'Light' },
  { id: 'medium', label: 'Medium' },
  { id: 'heavy', label: 'Heavy' },
];

type DayKind = 'period' | 'predicted' | 'ovulation' | 'fertile' | 'normal';

export function CycleCalendarView({
  totalCycleDays,
  daysUntilNextPeriod,
  averagePeriodLength = 5,
  lastPeriodStartDate,
  hasConfirmedHistory = false,
  isLate = false,
  daysLate = 0,
  onCycleUpdated,
}: CycleCalendarViewProps) {
  const { theme } = useNinjaTheme();
  const c = getCyclePalette(theme);
  const [monthOffset, setMonthOffset] = useState(0);
  const [logsMap, setLogsMap] = useState<Record<string, WomensHealthLog>>({});
  const [episodes, setEpisodes] = useState<ConfirmedPeriodEpisode[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [draftPeriodSet, setDraftPeriodSet] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [selectedDay, setSelectedDay] = useState<{
    day: number;
    dateStr: string;
    label: string;
    kind: DayKind;
    log?: WomensHealthLog;
    isConfirmed: boolean;
  } | null>(null);

  const now = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => formatLocalDate(now), [now]);
  const viewDate = useMemo(
    () => new Date(now.getFullYear(), now.getMonth() + monthOffset, 1),
    [now, monthOffset]
  );
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = viewDate.getDay();

  const loadCalendarData = useCallback(async () => {
    const start = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const end = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
    const [rangeLogs, allEpisodes] = await Promise.all([
      womensHealthEngine.getLogsInRange(start, end),
      womensHealthEngine.getConfirmedPeriodEpisodes(),
    ]);
    setLogsMap(rangeLogs);
    setEpisodes(allEpisodes);
  }, [year, month, daysInMonth]);

  useEffect(() => {
    let active = true;
    const start = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const end = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
    void Promise.all([
      womensHealthEngine.getLogsInRange(start, end),
      womensHealthEngine.getConfirmedPeriodEpisodes(),
    ]).then(([rangeLogs, allEpisodes]) => {
      if (!active) return;
      setLogsMap(rangeLogs);
      setEpisodes(allEpisodes);
    });
    return () => {
      active = false;
    };
  }, [year, month, daysInMonth]);

  const confirmedDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const ep of episodes) {
      for (const d of ep.days) set.add(d);
    }
    return set;
  }, [episodes]);

  const dateStrFor = (dayNum: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

  const effectiveLastStart =
    episodes.length > 0
      ? episodes[episodes.length - 1].startDate
      : hasConfirmedHistory
        ? lastPeriodStartDate
        : undefined;

  const hasHistory = Boolean(effectiveLastStart);
  const cycleLen = Math.max(15, totalCycleDays || 28);
  const periodLen = Math.max(2, Math.min(10, averagePeriodLength || 5));

  /**
   * Strict confirmed-vs-predicted classification:
   * - 'period': ONLY if user explicitly confirmed the date (or inside a logged start→end span).
   * - 'predicted' / 'ovulation' / 'fertile': ONLY if user has confirmed history, and NEVER turns
   *   past unlogged dates into confirmed 'period'.
   */
  const getDayKind = (dateStr: string): DayKind => {
    if (confirmedDateSet.has(dateStr)) return 'period';
    if (!effectiveLastStart) return 'normal';

    const daysSinceStart = diffLocalDays(effectiveLastStart, dateStr);
    // Only project current/upcoming cycles forward from the latest confirmed period start
    if (daysSinceStart < 0) return 'normal';

    const cycleOffset = Math.floor(daysSinceStart / cycleLen);
    const dayInCycle = (daysSinceStart % cycleLen) + 1;
    const ovulDay = Math.round(cycleLen - 14);

    // Cycle 0 (current cycle): don't mark past unlogged period-window days as confirmed
    if (cycleOffset >= 1 && dayInCycle <= periodLen) return 'predicted';
    if (cycleOffset === 0 && dayInCycle <= periodLen && dateStr > todayStr) return 'predicted';

    if (dayInCycle === ovulDay) return 'ovulation';
    if (dayInCycle >= ovulDay - 5 && dayInCycle <= ovulDay + 1) return 'fertile';
    return 'normal';
  };

  const enterEditMode = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDraftPeriodSet(new Set(confirmedDateSet));
    setEditMode(true);
  };

  const cancelEditMode = () => {
    void Haptics.selectionAsync();
    setEditMode(false);
    setDraftPeriodSet(new Set());
  };

  const toggleDraftDate = (dateStr: string) => {
    void Haptics.selectionAsync();
    setDraftPeriodSet((prev) => {
      const next = new Set(prev);
      if (next.has(dateStr)) next.delete(dateStr);
      else next.add(dateStr);
      return next;
    });
  };

  const saveEditMode = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await womensHealthEngine.applyManualPeriodDates(
        Array.from(draftPeriodSet),
        Array.from(confirmedDateSet)
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setEditMode(false);
      await loadCalendarData();
      onCycleUpdated?.();
    } finally {
      setSaving(false);
    }
  };

  const runDayAction = async (fn: () => Promise<unknown>) => {
    if (!selectedDay || saving) return;
    setSaving(true);
    try {
      await fn();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await loadCalendarData();
      onCycleUpdated?.();
      setSelectedDay(null);
    } finally {
      setSaving(false);
    }
  };

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const statusPillText = !hasHistory
    ? 'Log period start to unlock estimates'
    : isLate
      ? `Period ${daysLate}d late · Tap a date to confirm`
      : `Est. Next Period in ${daysUntilNextPeriod} Days`;

  const statusLabelFor = (kind: DayKind, isConfirmed: boolean) => {
    if (isConfirmed) return 'CONFIRMED PERIOD DAY';
    if (kind === 'predicted') return 'ESTIMATED PERIOD (NOT CONFIRMED)';
    if (kind === 'ovulation') return 'ESTIMATED OVULATION';
    if (kind === 'fertile') return 'ESTIMATED FERTILE WINDOW';
    return 'NO PERIOD LOGGED';
  };

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      {/* Top Status Pill + Manual Edit Toggle */}
      <View style={styles.summaryRow}>
        <View style={[styles.pill, { backgroundColor: theme.isDark ? theme.surface : '#FFE3E6' }]}>
          {!hasHistory ? (
            <Ionicons name="calendar-outline" size={12} color="#E06478" />
          ) : isLate ? (
            <Ionicons name="alert-circle-outline" size={12} color="#E06478" />
          ) : (
            <CuteIcon name="sparkle" size={13} color="#E06478" accentColor="#FDE047" />
          )}
          <Text style={[styles.pillText, { color: c.ink }]}>{statusPillText}</Text>
        </View>

        {!editMode ? (
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.editToggleBtn, { backgroundColor: '#FF7E87' }]}
            onPress={enterEditMode}
          >
            <Ionicons name="create-outline" size={13} color="#FFFFFF" />
            <Text style={styles.editToggleText}>Log / Edit Period</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.editActionsRow}>
            <TouchableOpacity
              style={[styles.editCancelBtn, { borderColor: c.border }]}
              onPress={cancelEditMode}
            >
              <Text style={[styles.editCancelText, { color: c.muted }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={saving}
              style={[styles.editSaveBtn, { opacity: saving ? 0.65 : 1 }]}
              onPress={() => void saveEditMode()}
            >
              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
              <Text style={styles.editSaveText}>
                {saving ? 'Saving…' : `Save (${draftPeriodSet.size})`}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {editMode && (
        <View style={[styles.editHintBanner, { backgroundColor: theme.isDark ? theme.surface : '#FFF5F6', borderColor: '#F9A8B8' }]}>
          <Ionicons name="hand-left-outline" size={14} color="#E06478" />
          <Text style={[styles.editHintText, { color: c.ink }]}>
            Tap dates to mark or remove actual period days, then tap Save.
          </Text>
        </View>
      )}

      {!hasHistory && !editMode && (
        <View style={[styles.emptyBanner, { backgroundColor: theme.isDark ? theme.surface : '#FFF8F0', borderColor: c.border }]}>
          <Text style={[styles.emptyBannerText, { color: c.muted }]}>
            No period dates confirmed yet. Tap <Text style={{ fontWeight: '800', color: '#E06478' }}>Log / Edit Period</Text> or tap any date below to record your real period dates.
          </Text>
        </View>
      )}

      {/* Month header */}
      <View style={styles.monthRow}>
        <TouchableOpacity
          style={[styles.navBtn, { backgroundColor: theme.isDark ? theme.surface : '#FFF8F0', borderColor: c.border }]}
          onPress={() => {
            void Haptics.selectionAsync();
            setMonthOffset((m) => m - 1);
          }}
        >
          <Ionicons name="chevron-back" size={18} color={c.ink} />
        </TouchableOpacity>
        <Text style={[styles.monthTitle, { color: c.ink }]}>
          {MONTH_NAMES[month]} {year}
        </Text>
        <TouchableOpacity
          style={[styles.navBtn, { backgroundColor: theme.isDark ? theme.surface : '#FFF8F0', borderColor: c.border }]}
          onPress={() => {
            void Haptics.selectionAsync();
            setMonthOffset((m) => m + 1);
          }}
        >
          <Ionicons name="chevron-forward" size={18} color={c.ink} />
        </TouchableOpacity>
      </View>

      {/* Weekday labels */}
      <View style={styles.weekRow}>
        {WEEK_DAYS.map((wd, idx) => (
          <Text key={`${wd}_${idx}`} style={[styles.weekLbl, { color: c.muted }]}>
            {wd}
          </Text>
        ))}
      </View>

      {/* 7-col Grid */}
      <View style={styles.grid}>
        {cells.map((dayNum, idx) => {
          if (dayNum === null) {
            return <View key={`empty_${idx}`} style={styles.cellEmpty} />;
          }
          const dateStr = dateStrFor(dayNum);
          const isToday = monthOffset === 0 && dayNum === now.getDate();
          const isDraftSelected = editMode && draftPeriodSet.has(dateStr);
          const kind: DayKind = editMode
            ? isDraftSelected
              ? 'period'
              : 'normal'
            : getDayKind(dateStr);
          const isConfirmed = editMode ? isDraftSelected : confirmedDateSet.has(dateStr);

          const bg =
            kind === 'period'
              ? '#E06478'
              : kind === 'predicted'
                ? theme.isDark
                  ? 'rgba(224,100,120,0.16)'
                  : '#FFF0F2'
                : kind === 'fertile'
                  ? '#FFF3C4'
                  : kind === 'ovulation'
                    ? '#FFE8A0'
                    : theme.isDark
                      ? theme.surface
                      : '#FFFBF6';

          return (
            <TouchableOpacity
              key={`d_${dayNum}`}
              activeOpacity={0.8}
              onPress={() => {
                if (editMode) {
                  toggleDraftDate(dateStr);
                  return;
                }
                void Haptics.selectionAsync();
                setSelectedDay({
                  day: dayNum,
                  dateStr,
                  label: `${MONTH_NAMES[month]} ${dayNum}, ${year}`,
                  kind,
                  log: logsMap[dateStr],
                  isConfirmed,
                });
              }}
              style={[
                styles.cell,
                {
                  backgroundColor: bg,
                  borderColor:
                    kind === 'period'
                      ? '#C2465C'
                      : isToday
                        ? '#FF7E87'
                        : kind === 'predicted'
                          ? '#E06478'
                          : c.border,
                  borderWidth: isToday ? 2 : kind === 'predicted' ? 1.5 : 1,
                  borderStyle: kind === 'predicted' ? 'dashed' : 'solid',
                },
              ]}
            >
              <Text
                style={[
                  styles.cellNum,
                  {
                    color:
                      kind === 'period'
                        ? '#FFFFFF'
                        : kind === 'fertile' || kind === 'ovulation'
                          ? '#4A3B52'
                          : c.ink,
                  },
                ]}
              >
                {dayNum}
              </Text>
              {isConfirmed && <View style={[styles.dot, { backgroundColor: '#FFFFFF' }]} />}
              {!isConfirmed && kind === 'predicted' && (
                <View style={styles.hollowDot} />
              )}
              {!editMode && kind === 'ovulation' && (
                <CuteIcon name="flower" size={13} color="#F4A261" accentColor="#FDE047" />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Accessible Legend (Color + Shape) */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDotSolid, { backgroundColor: '#E06478' }]} />
          <Text style={[styles.legendText, { color: c.muted }]}>Confirmed</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={styles.legendDotDashed} />
          <Text style={[styles.legendText, { color: c.muted }]}>Predicted (Est.)</Text>
        </View>
        <View style={styles.legendItem}>
          <CuteIcon name="flower" size={13} color="#F4A261" accentColor="#FDE047" />
          <Text style={[styles.legendText, { color: c.muted }]}>Ovulation</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDotSolid, { backgroundColor: '#FACC15' }]} />
          <Text style={[styles.legendText, { color: c.muted }]}>Fertile</Text>
        </View>
      </View>

      <Text style={[styles.disclaimerText, { color: c.muted }]}>
        Solid dates are manually confirmed by you. Dashed dates are estimates calculated from your recorded cycle history.
      </Text>

      {/* Interactive Day Log / Edit Bottom Sheet */}
      {selectedDay && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedDay(null)}
        >
          <View style={styles.overlay}>
            <TouchableOpacity
              style={styles.backdrop}
              activeOpacity={1}
              onPress={() => setSelectedDay(null)}
            />
            <View style={[styles.sheet, { backgroundColor: c.canvas, borderColor: c.border }]}>
              <View style={styles.handle} />
              <View style={styles.sheetRow}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.sheetKicker,
                      { color: selectedDay.isConfirmed ? '#C2465C' : '#E06478' },
                    ]}
                  >
                    {statusLabelFor(selectedDay.kind, selectedDay.isConfirmed)}
                  </Text>
                  <Text style={[styles.sheetTitle, { color: c.ink }]}>
                    {selectedDay.label}
                  </Text>
                  <Text style={[styles.sheetSub, { color: c.muted }]}>
                    {selectedDay.log
                      ? [
                          selectedDay.log.isPeriodStart ? 'Period Start' : null,
                          selectedDay.log.isPeriodEnd ? 'Period End' : null,
                          selectedDay.log.flowLevel ? `Flow: ${selectedDay.log.flowLevel}` : null,
                          selectedDay.log.symptoms?.length
                            ? `Symptoms: ${selectedDay.log.symptoms.join(', ')}`
                            : null,
                          selectedDay.log.moods?.length
                            ? `Mood: ${selectedDay.log.moods.join(', ')}`
                            : null,
                          selectedDay.log.bbtCelsius
                            ? `BBT: ${selectedDay.log.bbtCelsius.toFixed(1)}°C`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Wellness check-in saved.'
                      : selectedDay.isConfirmed
                        ? 'Confirmed period day from your recorded start–end range.'
                        : selectedDay.kind === 'predicted'
                          ? 'Estimated period day only. Confirm below if your period actually occurred.'
                          : selectedDay.kind === 'ovulation'
                            ? 'Estimated ovulation day based on your cycle history.'
                            : selectedDay.kind === 'fertile'
                              ? 'Estimated fertile window day.'
                              : 'Tap an option below to log this day as part of your period.'}
                  </Text>
                </View>
                <Image
                  source={resolveMascotSource(selectedDay.isConfirmed ? 'sad' : 'proud', 100)}
                  style={{ width: 60, height: 60 }}
                  contentFit="contain"
                />
              </View>

              {/* Quick Period Start / End Actions */}
              <View style={styles.sheetActionsRow}>
                <TouchableOpacity
                  disabled={saving}
                  style={[styles.actionBtn, { backgroundColor: '#E06478', borderColor: '#C2465C' }]}
                  onPress={() =>
                    void runDayAction(() =>
                      womensHealthEngine.setPeriodStart(
                        selectedDay.dateStr,
                        selectedDay.log?.flowLevel ?? 'medium'
                      )
                    )
                  }
                >
                  <CuteIcon name="water_drop" size={15} color="#FFFFFF" />
                  <Text style={styles.actionBtnTextLight}>
                    {selectedDay.kind === 'predicted' ? 'Confirm Start' : 'Mark Start'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={saving}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: theme.isDark ? theme.surface : '#FFE3E6',
                      borderColor: '#FF7E87',
                    },
                  ]}
                  onPress={() =>
                    void runDayAction(() => womensHealthEngine.setPeriodEnd(selectedDay.dateStr))
                  }
                >
                  <Ionicons name="checkmark-circle-outline" size={15} color="#C2465C" />
                  <Text style={[styles.actionBtnTextDark, { color: '#C2465C' }]}>Mark End</Text>
                </TouchableOpacity>
              </View>

              {/* Quick Flow Selector */}
              <Text style={[styles.flowLabel, { color: c.muted }]}>
                LOG FLOW (CONFIRMS THIS DAY)
              </Text>
              <View style={styles.flowRow}>
                {FLOW_OPTIONS.map((f) => {
                  const active = selectedDay.log?.flowLevel === f.id;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      disabled={saving}
                      onPress={() =>
                        void runDayAction(() =>
                          womensHealthEngine.saveTodayLog({ flowLevel: f.id }, selectedDay.dateStr)
                        )
                      }
                      style={[
                        styles.flowChip,
                        {
                          backgroundColor: active
                            ? '#E06478'
                            : theme.isDark
                              ? theme.surface
                              : '#FFF8F0',
                          borderColor: active ? '#C2465C' : c.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.flowChipText,
                          { color: active ? '#FFFFFF' : c.ink },
                        ]}
                      >
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Remove Period Mark (if confirmed) */}
              {selectedDay.isConfirmed && (
                <TouchableOpacity
                  disabled={saving}
                  style={[styles.removeBtn, { borderColor: c.border }]}
                  onPress={() =>
                    void runDayAction(() => womensHealthEngine.clearPeriodMark(selectedDay.dateStr))
                  }
                >
                  <Ionicons name="trash-outline" size={15} color="#E06478" />
                  <Text style={styles.removeBtnText}>Remove Period Mark</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.doneBtn}
                onPress={() => setSelectedDay(null)}
              >
                <Text style={styles.doneText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 15,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    flexShrink: 1,
  },
  pillText: { fontSize: 11, fontWeight: '800' },
  editToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  editToggleText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  editActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  editCancelBtn: {
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  editCancelText: { fontSize: 11, fontWeight: '800' },
  editSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E06478',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  editSaveText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  editHintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  editHintText: { flex: 1, fontSize: 11.5, fontWeight: '700' },
  emptyBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  emptyBannerText: { fontSize: 11.5, lineHeight: 16, fontWeight: '600' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { fontSize: 16, fontWeight: '900' },
  weekRow: { flexDirection: 'row' },
  weekLbl: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cellEmpty: { width: '12.5%', aspectRatio: 1 },
  cell: {
    width: '12.5%',
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  cellNum: { fontSize: 12, fontWeight: '800' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  hollowDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    borderWidth: 1,
    borderColor: '#E06478',
  },
  legendRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDotSolid: { width: 8, height: 8, borderRadius: 4 },
  legendDotDashed: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#E06478',
  },
  legendText: { fontSize: 10.5, fontWeight: '700' },
  disclaimerText: { fontSize: 10, lineHeight: 14, textAlign: 'center', marginTop: 2 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.36)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    padding: 20,
    gap: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5D5C5',
  },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetKicker: { fontSize: 10, fontWeight: '900', letterSpacing: 0.9 },
  sheetTitle: { fontSize: 18, fontWeight: '900', marginTop: 2 },
  sheetSub: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  sheetActionsRow: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
  },
  actionBtnTextLight: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  actionBtnTextDark: { fontSize: 13, fontWeight: '900' },
  flowLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginTop: 2 },
  flowRow: { flexDirection: 'row', gap: 6 },
  flowChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  flowChipText: { fontSize: 11.5, fontWeight: '800' },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
  },
  removeBtnText: { color: '#E06478', fontSize: 12.5, fontWeight: '800' },
  doneBtn: {
    backgroundColor: '#FF7E87',
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
  },
  doneText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
