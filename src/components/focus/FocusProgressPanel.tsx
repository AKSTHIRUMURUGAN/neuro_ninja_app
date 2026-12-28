import React, { useMemo, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';
import { FocusForestModal } from './FocusForestModal';

interface DaySummaryItem {
  dateKey: string;
  label: string;
  focusMin: number;
}

interface Props {
  todayFocusMins: number;
  weeklyData: DaySummaryItem[];
}

const WEEK_DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const GOAL_RING_SIZE = 132;
const GOAL_STROKE = 10;
const GOAL_R = (GOAL_RING_SIZE - GOAL_STROKE * 2) / 2;
const GOAL_CIRC = 2 * Math.PI * GOAL_R;

function fmtHoursMins(mins: number): string {
  if (mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function FocusProgressPanel({ todayFocusMins, weeklyData }: Props) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [tab, setTab] = useState<'day' | 'week' | 'month'>('day');
  const [dailyGoalHours, setDailyGoalHours] = useState(2);
  const [editGoalOpen, setEditGoalOpen] = useState(false);
  const [forestOpen, setForestOpen] = useState(false);

  const now = useMemo(() => new Date(), []);
  const todayDayIndex = (now.getDay() + 6) % 7; // Mon=0..Sun=6
  const weekTotalMins = useMemo(
    () => weeklyData.reduce((sum, d) => sum + d.focusMin, 0),
    [weeklyData]
  );
  const weekAvgMins = weeklyData.length > 0 ? Math.round(weekTotalMins / weeklyData.length) : 0;

  const targetMins = tab === 'day' ? dailyGoalHours * 60 : dailyGoalHours * 5 * 60;
  const activeMins = tab === 'day' ? todayFocusMins : weekTotalMins;
  const pct = Math.min(1, targetMins > 0 ? activeMins / targetMins : 0);
  const offset = GOAL_CIRC * (1 - pct);

  const daysInMonth = useMemo(() => {
    const count = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [now]);

  const monthTitle = useMemo(
    () =>
      now.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [now]
  );

  return (
    <View style={styles.card}>
      {/* Day | Week | Month Segmented Control + Forest Shortcut */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={[styles.segmentWrap, { flex: 1 }]}>
          {(['day', 'week', 'month'] as const).map((t) => {
            const active = tab === t;
            return (
              <TouchableOpacity
                key={t}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                onPress={() => setTab(t)}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TouchableOpacity
          onPress={() => setForestOpen(true)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 10,
            paddingVertical: 8,
            borderRadius: 12,
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
          }}
        >
          <MaterialCommunityIcons name="tree-outline" size={15} color="#10B981" />
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#10B981' }}>Forest</Text>
        </TouchableOpacity>
      </View>

      {/* DAY VIEW */}
      {tab === 'day' && (
        <View style={styles.tabBody}>
          <View style={styles.weekRingStrip}>
            {WEEK_DAY_LABELS.map((lbl, idx) => {
              const isToday = idx === todayDayIndex;
              return (
                <View key={`${lbl}_${idx}`} style={[styles.dayCol, isToday && styles.dayColActive]}>
                  <Text style={[styles.dayLbl, isToday && styles.dayLblActive]}>{lbl}</Text>
                  <View style={[styles.miniRing, isToday && styles.miniRingActive]} />
                </View>
              );
            })}
          </View>

          <View style={styles.goalRingWrap}>
            <Svg width={GOAL_RING_SIZE} height={GOAL_RING_SIZE} style={styles.svgPos}>
              <Circle
                cx={GOAL_RING_SIZE / 2}
                cy={GOAL_RING_SIZE / 2}
                r={GOAL_R}
                stroke="#1E293B"
                strokeWidth={GOAL_STROKE}
                fill="none"
              />
              <Circle
                cx={GOAL_RING_SIZE / 2}
                cy={GOAL_RING_SIZE / 2}
                r={GOAL_R}
                stroke="#00E699"
                strokeWidth={GOAL_STROKE}
                fill="none"
                strokeDasharray={`${GOAL_CIRC} ${GOAL_CIRC}`}
                strokeDashoffset={offset}
                strokeLinecap="round"
                rotation="-90"
                origin={`${GOAL_RING_SIZE / 2}, ${GOAL_RING_SIZE / 2}`}
              />
            </Svg>
            <TouchableOpacity
              style={styles.quickGoBtn}
              onPress={() => router.push('/focus/pomodoro' as any)}
            >
              <Ionicons name="arrow-forward" size={14} color="#070A11" />
            </TouchableOpacity>
            <Text style={styles.goalBigVal}>{fmtHoursMins(todayFocusMins)}</Text>
            <View style={styles.goalSubPill}>
              <Text style={styles.goalSubText}>Focus goal {dailyGoalHours}h</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.editGoalBtn} onPress={() => setEditGoalOpen(true)}>
            <Ionicons name="pencil" size={13} color="#CBD5E1" />
            <Text style={styles.editGoalText}>Edit Goal</Text>
          </TouchableOpacity>

          <View style={styles.subCard}>
            <Text style={styles.subCardTitle}>Today&apos;s summary</Text>
            <View style={styles.timelineBar}>
              {todayFocusMins > 0 && (
                <View
                  style={[
                    styles.timelineFill,
                    { width: `${Math.min(100, Math.max(8, (todayFocusMins / 180) * 100))}%` },
                  ]}
                />
              )}
            </View>
            <View style={styles.timelineLabels}>
              {['12am', '6am', '12pm', '6pm', '12am'].map((hr, i) => (
                <Text key={`${hr}_${i}`} style={styles.timelineLabel}>{hr}</Text>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* WEEK VIEW */}
      {tab === 'week' && (
        <View style={styles.tabBody}>
          <Text style={styles.rangeHeading}>This week</Text>
          <View style={styles.weekRingStrip}>
            {WEEK_DAY_LABELS.map((lbl, idx) => {
              const hasFocus = (weeklyData[idx]?.focusMin ?? 0) > 0;
              return (
                <View key={`wk_${lbl}_${idx}`} style={styles.dayCol}>
                  <Text style={[styles.dayLbl, idx === todayDayIndex && styles.dayLblActive]}>{lbl}</Text>
                  <View
                    style={[
                      styles.miniRing,
                      hasFocus && { borderColor: '#00E699' },
                    ]}
                  />
                </View>
              );
            })}
          </View>

          <View style={styles.goalRingWrap}>
            <Svg width={GOAL_RING_SIZE} height={GOAL_RING_SIZE} style={styles.svgPos}>
              <Circle
                cx={GOAL_RING_SIZE / 2}
                cy={GOAL_RING_SIZE / 2}
                r={GOAL_R}
                stroke="#1E293B"
                strokeWidth={GOAL_STROKE}
                fill="none"
              />
              <Circle
                cx={GOAL_RING_SIZE / 2}
                cy={GOAL_RING_SIZE / 2}
                r={GOAL_R}
                stroke="#00E699"
                strokeWidth={GOAL_STROKE}
                fill="none"
                strokeDasharray={`${GOAL_CIRC} ${GOAL_CIRC}`}
                strokeDashoffset={offset}
                strokeLinecap="round"
                rotation="-90"
                origin={`${GOAL_RING_SIZE / 2}, ${GOAL_RING_SIZE / 2}`}
              />
            </Svg>
            <Text style={styles.goalBigVal}>{fmtHoursMins(weekTotalMins)}</Text>
            <View style={styles.goalSubPill}>
              <Text style={styles.goalSubText}>Week goal {dailyGoalHours * 5}h</Text>
            </View>
          </View>

          <Text style={styles.dailyAvgVal}>{fmtHoursMins(weekAvgMins)}</Text>
          <Text style={styles.dailyAvgSub}>Daily avg</Text>
        </View>
      )}

      {/* MONTH VIEW */}
      {tab === 'month' && (
        <View style={styles.tabBody}>
          <Text style={styles.rangeHeading}>{monthTitle}</Text>
          <View style={styles.monthCard}>
            <View style={styles.monthWeekHeader}>
              {WEEK_DAY_LABELS.map((lbl, i) => (
                <Text key={`mh_${i}`} style={styles.monthWeekLbl}>{lbl}</Text>
              ))}
            </View>
            <View style={styles.monthGrid}>
              {daysInMonth.map((dayNum) => {
                const isToday = dayNum === now.getDate();
                return (
                  <View key={dayNum} style={styles.monthCell}>
                    <View style={[styles.monthDayCircle, isToday && styles.monthDayCircleToday]}>
                      <Text style={[styles.monthDayText, isToday && styles.monthDayTextToday]}>
                        {dayNum}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
          <Text style={styles.dailyAvgVal}>{fmtHoursMins(weekTotalMins)}</Text>
          <Text style={styles.dailyAvgSub}>Total focus</Text>
        </View>
      )}

      {/* Edit Goal Modal */}
      <Modal
        visible={editGoalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditGoalOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setEditGoalOpen(false)}
        >
          <View style={styles.goalModal}>
            <Text style={styles.goalModalTitle}>Daily Focus Goal</Text>
            <View style={styles.goalOptionsRow}>
              {[1, 2, 4, 6, 8].map((h) => (
                <TouchableOpacity
                  key={h}
                  style={[styles.goalOptPill, dailyGoalHours === h && styles.goalOptPillActive]}
                  onPress={() => {
                    setDailyGoalHours(h);
                    setEditGoalOpen(false);
                  }}
                >
                  <Text
                    style={[styles.goalOptText, dailyGoalHours === h && { color: '#070A11' }]}
                  >
                    {h}h
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
      <FocusForestModal
        visible={forestOpen}
        initialTab="forest"
        onClose={() => setForestOpen(false)}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  card: {
    backgroundColor: theme.tabBarBg,
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 10,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: theme.bg,
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 999,
  },
  segmentBtnActive: { backgroundColor: theme.cardBorder },
  segmentText: { color: theme.textMuted, fontSize: 13, fontWeight: '700' },
  segmentTextActive: { color: theme.textPrimary, fontWeight: '900' },
  tabBody: { alignItems: 'center', gap: 14 },
  weekRingStrip: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  dayCol: { alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12 },
  dayColActive: { backgroundColor: theme.primarySoft },
  dayLbl: { color: theme.textMuted, fontSize: 11.5, fontWeight: '800' },
  dayLblActive: { color: theme.primary },
  miniRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: theme.cardBorder,
  },
  miniRingActive: { borderColor: theme.primary },
  goalRingWrap: {
    width: GOAL_RING_SIZE,
    height: GOAL_RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  svgPos: { position: 'absolute', inset: 0 },
  quickGoBtn: {
    position: 'absolute',
    top: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalBigVal: { color: theme.textPrimary, fontSize: 26, fontWeight: '900' },
  goalSubPill: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 4,
  },
  goalSubText: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  editGoalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  editGoalText: { color: theme.textPrimary, fontSize: 12.5, fontWeight: '700' },
  subCard: {
    width: '100%',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  subCardTitle: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' },
  timelineBar: {
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.cardBorder,
    overflow: 'hidden',
  },
  timelineFill: { height: '100%', backgroundColor: theme.primary, borderRadius: 5 },
  timelineLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  timelineLabel: { color: theme.textMuted, fontSize: 10.5 },
  rangeHeading: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  dailyAvgVal: { color: theme.textPrimary, fontSize: 22, fontWeight: '900' },
  dailyAvgSub: { color: theme.textMuted, fontSize: 12, marginTop: -10 },
  monthCard: {
    width: '100%',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  monthWeekHeader: { flexDirection: 'row', justifyContent: 'space-around' },
  monthWeekLbl: { color: theme.textMuted, fontSize: 11, fontWeight: '800', width: '14%', textAlign: 'center' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  monthCell: { width: '14.28%', alignItems: 'center' },
  monthDayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthDayCircleToday: { backgroundColor: '#14532D', borderColor: theme.primary },
  monthDayText: { color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' },
  monthDayTextToday: { color: '#86EFAC', fontWeight: '900' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'center',
    padding: 24,
  },
  goalModal: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 14,
  },
  goalModalTitle: { color: theme.textPrimary, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  goalOptionsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  goalOptPill: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: theme.bg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  goalOptPillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  goalOptText: { color: theme.textPrimary, fontSize: 14, fontWeight: '900' },
});
