import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '@/context/theme-context';
import {
  REVIEW_MOOD_META,
  REVIEW_MOOD_ORDER,
  formatFullDate,
  parseDateIso,
  type HeatmapMode,
  type ReviewDayPoint,
  type ReviewHabitBreakdown,
  type ReviewMood,
} from '@/types/review';

interface MonthColorCalendarProps {
  month: {
    days: ReviewDayPoint[];
    habitPct: number;
    prevHabitPct: number;
    elapsedDays: number;
    dominantMood: ReviewMood | null;
    tasksDone: number;
    prevTasksDone: number;
    wordsWritten: number;
    prevWordsWritten: number;
    habits: ReviewHabitBreakdown[];
    strongestHabit: ReviewHabitBreakdown | null;
    needsAttentionHabit: ReviewHabitBreakdown | null;
  };
  onOpenDaily?: (dateIso: string) => void;
}

const HEATMAP_MODES: { id: HeatmapMode; label: string }[] = [
  { id: 'mood', label: 'Mood' },
  { id: 'habits', label: 'Habits' },
  { id: 'activity', label: 'Activity' },
];

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function delta(cur: number, prev: number, suffix = ''): string {
  if (cur === 0 && prev === 0) return 'no prior data';
  if (cur === prev) return 'same as before';
  return `${cur > prev ? '↑' : '↓'} was ${prev}${suffix}`;
}

export function MonthColorCalendar({ month, onOpenDaily }: MonthColorCalendarProps) {
  const { theme } = useNinjaTheme();
  const [selectedDay, setSelectedDay] = useState<ReviewDayPoint | null>(null);
  const [hmMode, setHmMode] = useState<HeatmapMode>('mood');

  const firstDay = month.days[0] ? parseDateIso(month.days[0].date) : new Date();
  const leadingBlanks = (firstDay.getDay() + 6) % 7;

  const getBg = (day: ReviewDayPoint): string | undefined => {
    if (hmMode === 'mood') return day.mood ? REVIEW_MOOD_META[day.mood].tint : undefined;
    if (hmMode === 'habits') {
      if (day.habitPct <= 0) return undefined;
      return `rgba(16, 185, 129, ${Math.min(0.6, 0.14 + (day.habitPct / 100) * 0.46)})`;
    }
    const score = day.tasksDone + day.habitsDone + (day.hasJournal ? 1 : 0);
    if (score <= 0) return undefined;
    return `rgba(99, 102, 241, ${Math.min(0.6, 0.14 + score * 0.1)})`;
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <Text style={[styles.title, { color: theme.textPrimary }]}>The month in colour</Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>
          Tap a day for its Daily Review. First {month.elapsedDays} days vs. prior month.
        </Text>

        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
          {HEATMAP_MODES.map((hm) => {
            const active = hmMode === hm.id;
            return (
              <Pressable
                key={hm.id}
                onPress={() => setHmMode(hm.id)}
                style={{
                  borderRadius: 999,
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  backgroundColor: active ? theme.accent : theme.surfaceElevated,
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#fff' : theme.textMuted }}>
                  {hm.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {selectedDay && (
          <View style={[styles.tooltip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
            <Text style={[styles.tooltipText, { color: theme.textPrimary }]}>
              {formatFullDate(selectedDay.date)}
              {selectedDay.mood ? ` · ${REVIEW_MOOD_META[selectedDay.mood].label}` : ''} · {selectedDay.habitPct}% of habits
            </Text>
          </View>
        )}

        <View style={styles.weekHeader}>
          {WEEKDAYS.map((wd, i) => (
            <Text key={`${wd}_${i}`} style={[styles.wdText, { color: theme.textMuted }]}>
              {wd}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <View key={`b_${i}`} style={styles.cellWrap} />
          ))}
          {month.days.map((day) => {
            const moodMeta = day.mood ? REVIEW_MOOD_META[day.mood] : null;
            const bg = getBg(day);
            const active = selectedDay?.date === day.date;
            return (
              <View key={day.date} style={styles.cellWrap}>
                <Pressable
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => {});
                    setSelectedDay(day);
                    onOpenDaily?.(day.date);
                  }}
                  style={[
                    styles.cell,
                    {
                      backgroundColor: bg ?? theme.surfaceElevated,
                      borderColor: active ? theme.accent : bg ? 'transparent' : theme.cardBorder,
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.dayNum, { color: theme.textPrimary }]}>{day.dayNum}</Text>
                    {day.dailyReviewCompleted && (
                      <Text style={{ fontSize: 9, color: '#f59e0b' }}>★</Text>
                    )}
                  </View>
                  {day.habitPct > 0 && (
                    <View style={[styles.barTrack, { backgroundColor: `${theme.textPrimary}18` }]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${day.habitPct}%`,
                            backgroundColor: moodMeta?.border ?? theme.accent,
                          },
                        ]}
                      />
                    </View>
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>

        <View style={[styles.legend, { borderTopColor: theme.cardBorder }]}>
          {hmMode === 'mood' ? (
            REVIEW_MOOD_ORDER.map((m) => (
              <View key={m} style={styles.legendItem}>
                <View
                  style={[
                    styles.legendSwatch,
                    { backgroundColor: REVIEW_MOOD_META[m].tint, borderColor: REVIEW_MOOD_META[m].border },
                  ]}
                />
                <Text style={[styles.legendText, { color: theme.textMuted }]}>
                  {REVIEW_MOOD_META[m].label}
                </Text>
              </View>
            ))
          ) : (
            <Text style={[styles.legendText, { color: theme.textMuted }]}>
              Lighter → Darker ({hmMode})
            </Text>
          )}
          <Text style={[styles.legendText, { color: '#f59e0b' }]}>★ Daily closed</Text>
        </View>
      </View>

      {/* 2x2 KPI Grid */}
      <View style={styles.kpiGrid}>
        <View style={[styles.kpiCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.kpiVal, { color: theme.textPrimary }]}>{month.habitPct}%</Text>
          <Text style={[styles.kpiLbl, { color: theme.textMuted }]}>of habits</Text>
          <Text style={[styles.kpiDlt, { color: theme.accent }]}>{delta(month.habitPct, month.prevHabitPct, '%')}</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.kpiVal, { color: theme.textPrimary, fontSize: 18 }]}>
            {month.dominantMood
              ? `${REVIEW_MOOD_META[month.dominantMood].emoji} ${REVIEW_MOOD_META[month.dominantMood].label}`
              : '—'}
          </Text>
          <Text style={[styles.kpiLbl, { color: theme.textMuted }]}>most days</Text>
          <Text style={[styles.kpiDlt, { color: theme.textMuted }]}>logged mood</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.kpiVal, { color: theme.textPrimary }]}>{month.tasksDone}</Text>
          <Text style={[styles.kpiLbl, { color: theme.textMuted }]}>tasks done</Text>
          <Text style={[styles.kpiDlt, { color: theme.accent }]}>{delta(month.tasksDone, month.prevTasksDone)}</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.kpiVal, { color: theme.textPrimary }]}>{month.wordsWritten}</Text>
          <Text style={[styles.kpiLbl, { color: theme.textMuted }]}>words written</Text>
          <Text style={[styles.kpiDlt, { color: theme.accent }]}>{delta(month.wordsWritten, month.prevWordsWritten)}</Text>
        </View>
      </View>

      {/* Habits this month */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <Text style={[styles.title, { color: theme.textPrimary, marginBottom: 10 }]}>Habits this month</Text>
        {month.strongestHabit && (
          <Text style={[styles.sub, { color: theme.textMuted, marginBottom: 8 }]}>
            Strongest: {month.strongestHabit.title} ({month.strongestHabit.percent}%)
          </Text>
        )}
        {month.habits.length === 0 ? (
          <Text style={[styles.sub, { color: theme.textMuted }]}>No habits tracked yet.</Text>
        ) : (
          <View style={{ gap: 10 }}>
            {month.habits.slice(0, 8).map((h) => (
              <View key={h.id} style={{ gap: 4 }}>
                <View style={styles.habitHead}>
                  <Text style={[styles.habitTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                    {h.title}
                  </Text>
                  <Text style={[styles.habitPct, { color: theme.textMuted }]}>{h.percent}%</Text>
                </View>
                <View style={[styles.hTrack, { backgroundColor: theme.surfaceElevated }]}>
                  <View style={[styles.hFill, { width: `${h.percent}%`, backgroundColor: theme.accent }]} />
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 16 },
  title: { fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2, marginBottom: 10 },
  tooltip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 10, alignSelf: 'center' },
  tooltipText: { fontSize: 12, fontWeight: '600' },
  weekHeader: { flexDirection: 'row', marginBottom: 6 },
  wdText: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cellWrap: { width: '14.2857%', padding: 2.5 },
  cell: { aspectRatio: 1, borderRadius: 10, borderWidth: 1, padding: 5, justifyContent: 'space-between' },
  dayNum: { fontSize: 11, fontWeight: '700' },
  barTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSwatch: { width: 10, height: 10, borderRadius: 3, borderWidth: 1 },
  legendText: { fontSize: 11 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '48.3%', borderRadius: 18, borderWidth: 1, padding: 14 },
  kpiVal: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  kpiLbl: { fontSize: 11, marginTop: 2 },
  kpiDlt: { fontSize: 11, marginTop: 6, fontWeight: '600' },
  habitHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  habitTitle: { flex: 1, fontSize: 12, fontWeight: '600' },
  habitPct: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  hTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  hFill: { height: '100%', borderRadius: 4 },
});
