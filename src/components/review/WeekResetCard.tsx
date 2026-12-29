import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme } from '@/context/theme-context';
import {
  REVIEW_MOOD_META,
  REVIEW_MOOD_ORDER,
  formatFullDate,
  type LooseEndTask,
  type ReviewDayPoint,
  type ReviewMood,
  type SavedReview,
} from '@/types/review';

const STEPS = ['Look back', 'Words', 'Loose ends', 'Ahead', 'Close'];

interface WeekResetCardProps {
  week: {
    days: ReviewDayPoint[];
    habitPct: number;
    prevHabitPct: number;
    tasksDone: number;
    prevTasksDone: number;
    wins: string[];
    looseEnds: LooseEndTask[];
  };
  existingReview: SavedReview | null;
  onSave: (payload: {
    mood?: ReviewMood;
    prompts: { proudOf: string; feltHeavy: string; doDifferently: string };
    intentions: string[];
    close?: boolean;
  }) => Promise<void>;
  onLooseEnd: (taskId: string, op: 'move_next_week' | 'done' | 'drop') => Promise<void>;
}

function deltaText(cur: number, prev: number, suffix = ''): string {
  if (cur === 0 && prev === 0) return 'no prior data';
  if (cur === prev) return 'same as before';
  return `${cur > prev ? '↑' : '↓'} was ${prev}${suffix}`;
}

export function WeekResetCard({
  week,
  existingReview,
  onSave,
  onLooseEnd,
}: WeekResetCardProps) {
  const { theme } = useNinjaTheme();
  const [step, setStep] = useState(0);
  const [selectedDay, setSelectedDay] = useState<ReviewDayPoint | null>(null);
  const [mood, setMood] = useState<ReviewMood>(existingReview?.mood ?? 'good');
  const [proudOf, setProudOf] = useState(existingReview?.prompts.proudOf ?? '');
  const [feltHeavy, setFeltHeavy] = useState(existingReview?.prompts.feltHeavy ?? '');
  const [doDifferently, setDoDifferently] = useState(existingReview?.prompts.doDifferently ?? '');
  const [intentions, setIntentions] = useState<string[]>(
    existingReview?.intentions?.length
      ? [...existingReview.intentions, '', '', ''].slice(0, 3)
      : ['', '', '']
  );
  const [closed, setClosed] = useState(Boolean(existingReview?.closedAt));

  const goStep = (idx: number) => {
    void Haptics.selectionAsync().catch(() => {});
    setStep(idx);
    if (idx >= 2) {
      void onSave({
        mood,
        prompts: { proudOf, feltHeavy, doDifferently },
        intentions: intentions.filter((s) => s.trim()),
      });
    }
  };

  const handleCloseWeek = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await onSave({
      mood,
      prompts: { proudOf, feltHeavy, doDifferently },
      intentions: intentions.filter((s) => s.trim()),
      close: true,
    });
    setClosed(true);
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
      {/* Stepper pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepper}>
        {STEPS.map((label, idx) => {
          const active = idx === step;
          const done = idx < step || (closed && idx === 4);
          return (
            <Pressable
              key={label}
              onPress={() => goStep(idx)}
              style={[
                styles.stepPill,
                {
                  backgroundColor: active
                    ? theme.accent
                    : done
                      ? `${theme.accent}22`
                      : theme.surfaceElevated,
                },
              ]}
            >
              <Text
                style={[
                  styles.stepNum,
                  { color: active ? '#ffffff' : done ? theme.accent : theme.textMuted },
                ]}
              >
                {done && !active ? '✓' : idx + 1}
              </Text>
              <Text
                style={[
                  styles.stepLabel,
                  { color: active ? '#ffffff' : theme.textPrimary },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Step 0: Look back */}
      {step === 0 && (
        <View style={styles.section}>
          <Text style={[styles.heading, { color: theme.textPrimary }]}>What the week held</Text>
          <Text style={[styles.sub, { color: theme.textMuted }]}>
            Tap any day ring to inspect habits and mood.
          </Text>

          {selectedDay && (
            <View style={[styles.tooltip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
              <Text style={[styles.tooltipText, { color: theme.textPrimary }]}>
                {formatFullDate(selectedDay.date)} · {selectedDay.habitPct}% of habits
                {selectedDay.mood ? ` · ${REVIEW_MOOD_META[selectedDay.mood].label}` : ''}
              </Text>
            </View>
          )}

          <View style={styles.ringRow}>
            {week.days.map((day) => {
              const r = 17;
              const c = 2 * Math.PI * r;
              const offset = c - (day.habitPct / 100) * c;
              const moodMeta = day.mood ? REVIEW_MOOD_META[day.mood] : null;
              return (
                <Pressable
                  key={day.date}
                  onPress={() => {
                    void Haptics.selectionAsync().catch(() => {});
                    setSelectedDay(day);
                  }}
                  style={styles.dayCol}
                >
                  <Text style={[styles.dayLabel, { color: theme.textMuted }]}>{day.label}</Text>
                  <View style={styles.ringWrap}>
                    <Svg width={42} height={42} viewBox="0 0 42 42">
                      <G rotation={-90} origin="21, 21">
                        <Circle cx={21} cy={21} r={r} fill="none" stroke={theme.cardBorder} strokeWidth={3.5} />
                        <Circle
                          cx={21}
                          cy={21}
                          r={r}
                          fill="none"
                          stroke={theme.accent}
                          strokeWidth={3.5}
                          strokeLinecap="round"
                          strokeDasharray={`${c} ${c}`}
                          strokeDashoffset={offset}
                        />
                      </G>
                    </Svg>
                    <Text style={[styles.ringInner, { color: theme.textPrimary }]}>
                      {moodMeta ? moodMeta.emoji : String(day.dayNum)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.kpiRow}>
            <View style={[styles.kpiBox, { backgroundColor: theme.surfaceElevated }]}>
              <Text style={[styles.kpiVal, { color: theme.textPrimary }]}>{week.habitPct}%</Text>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>of habits</Text>
              <Text style={[styles.kpiDelta, { color: theme.accent }]}>
                {deltaText(week.habitPct, week.prevHabitPct, '%')}
              </Text>
            </View>
            <View style={[styles.kpiBox, { backgroundColor: theme.surfaceElevated }]}>
              <Text style={[styles.kpiVal, { color: theme.textPrimary }]}>{week.tasksDone}</Text>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>tasks done</Text>
              <Text style={[styles.kpiDelta, { color: theme.accent }]}>
                {deltaText(week.tasksDone, week.prevTasksDone)}
              </Text>
            </View>
          </View>

          {week.wins.length > 0 && (
            <View style={styles.winsWrap}>
              {week.wins.map((w, i) => (
                <View key={i} style={[styles.winChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
                  <Text style={[styles.winText, { color: theme.textPrimary }]}>“{w}”</Text>
                </View>
              ))}
            </View>
          )}

          <Pressable onPress={() => goStep(1)} style={[styles.primaryBtn, { backgroundColor: theme.accent }]}>
            <Text style={styles.primaryBtnText}>Put it into words →</Text>
          </Pressable>
        </View>
      )}

      {/* Step 1: Prompts */}
      {step === 1 && (
        <View style={styles.section}>
          <Text style={[styles.heading, { color: theme.textPrimary }]}>Put it into words</Text>
          <Text style={[styles.promptLabel, { color: theme.textMuted }]}>What are you proud of?</Text>
          <TextInput
            multiline
            value={proudOf}
            onChangeText={setProudOf}
            placeholder="Even a small promise you kept..."
            placeholderTextColor={theme.textMuted}
            style={[styles.promptInput, { color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
          />
          <Text style={[styles.promptLabel, { color: theme.textMuted }]}>What felt heavy?</Text>
          <TextInput
            multiline
            value={feltHeavy}
            onChangeText={setFeltHeavy}
            placeholder="Anything that drained your energy..."
            placeholderTextColor={theme.textMuted}
            style={[styles.promptInput, { color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
          />
          <Text style={[styles.promptLabel, { color: theme.textMuted }]}>What will you do differently?</Text>
          <TextInput
            multiline
            value={doDifferently}
            onChangeText={setDoDifferently}
            placeholder="One gentle adjustment..."
            placeholderTextColor={theme.textMuted}
            style={[styles.promptInput, { color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
          />

          <View style={styles.navRow}>
            <Pressable onPress={() => goStep(0)} style={[styles.ghostBtn, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.ghostBtnText, { color: theme.textPrimary }]}>← Back</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable onPress={() => goStep(2)} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textMuted }}>Skip</Text>
              </Pressable>
              <Pressable onPress={() => goStep(2)} style={[styles.primaryBtnSmall, { backgroundColor: theme.accent }]}>
                <Text style={styles.primaryBtnText}>Loose ends →</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* Step 2: Loose ends */}
      {step === 2 && (
        <View style={styles.section}>
          <Text style={[styles.heading, { color: theme.textPrimary }]}>Loose ends</Text>
          {week.looseEnds.length === 0 ? (
            <Text style={[styles.sub, { color: theme.textMuted }]}>No open tasks left behind.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {week.looseEnds.map((task) => (
                <View key={task.id} style={[styles.taskRow, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
                  <Text style={[styles.taskTitle, { color: theme.textPrimary }]} numberOfLines={2}>
                    {task.title}
                  </Text>
                  <View style={styles.taskActions}>
                    <Pressable onPress={() => void onLooseEnd(task.id, 'move_next_week')} style={[styles.miniBtn, { borderColor: theme.cardBorder }]}>
                      <Text style={[styles.miniBtnText, { color: theme.textPrimary }]}>Next wk</Text>
                    </Pressable>
                    <Pressable onPress={() => void onLooseEnd(task.id, 'done')} style={[styles.miniBtn, { backgroundColor: 'rgba(16,185,129,0.18)', borderColor: '#10b981' }]}>
                      <Text style={[styles.miniBtnText, { color: '#10b981' }]}>Done</Text>
                    </Pressable>
                    <Pressable onPress={() => void onLooseEnd(task.id, 'drop')} style={[styles.miniBtn, { backgroundColor: 'rgba(239,68,68,0.14)', borderColor: '#ef4444' }]}>
                      <Ionicons name="trash-outline" size={13} color="#ef4444" />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          )}
          <View style={styles.navRow}>
            <Pressable onPress={() => goStep(1)} style={[styles.ghostBtn, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.ghostBtnText, { color: theme.textPrimary }]}>← Back</Text>
            </Pressable>
            <Pressable onPress={() => goStep(3)} style={[styles.primaryBtnSmall, { backgroundColor: theme.accent }]}>
              <Text style={styles.primaryBtnText}>Week ahead →</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Step 3: Week ahead */}
      {step === 3 && (
        <View style={styles.section}>
          <Text style={[styles.heading, { color: theme.textPrimary }]}>The week ahead</Text>
          {intentions.map((val, idx) => (
            <View key={idx} style={styles.intentionRow}>
              <Text style={[styles.intentionNum, { color: theme.accent }]}>{idx + 1}</Text>
              <TextInput
                value={val}
                onChangeText={(txt) => {
                  const next = [...intentions];
                  next[idx] = txt;
                  setIntentions(next);
                }}
                placeholder="A quiet intention..."
                placeholderTextColor={theme.textMuted}
                style={[styles.promptInput, { flex: 1, color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
              />
            </View>
          ))}
          <View style={styles.navRow}>
            <Pressable onPress={() => goStep(2)} style={[styles.ghostBtn, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.ghostBtnText, { color: theme.textPrimary }]}>← Back</Text>
            </Pressable>
            <Pressable onPress={() => goStep(4)} style={[styles.primaryBtnSmall, { backgroundColor: theme.accent }]}>
              <Text style={styles.primaryBtnText}>Close →</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Step 4: Close */}
      {step === 4 && (
        <View style={styles.section}>
          <Text style={[styles.heading, { color: theme.textPrimary }]}>
            {closed ? 'This week is closed' : 'Close this week'}
          </Text>
          <View style={styles.moodRow}>
            {REVIEW_MOOD_ORDER.map((m) => {
              const meta = REVIEW_MOOD_META[m];
              const active = mood === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMood(m)}
                  style={[
                    styles.moodChip,
                    {
                      backgroundColor: active ? meta.tint : theme.surfaceElevated,
                      borderColor: active ? meta.border : theme.cardBorder,
                    },
                  ]}
                >
                  <Text style={styles.moodEmoji}>{meta.emoji}</Text>
                  <Text style={[styles.moodLabel, { color: theme.textPrimary }]}>{meta.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.navRow}>
            <Pressable onPress={() => goStep(3)} style={[styles.ghostBtn, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.ghostBtnText, { color: theme.textPrimary }]}>← Back</Text>
            </Pressable>
            <Pressable onPress={() => void handleCloseWeek()} style={[styles.primaryBtnSmall, { backgroundColor: theme.accent }]}>
              <Text style={styles.primaryBtnText}>{closed ? 'Update closed' : 'Close week ✓'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 14 },
  stepper: { gap: 8, paddingBottom: 2 },
  stepPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
  stepNum: { fontSize: 11, fontWeight: '700' },
  stepLabel: { fontSize: 12, fontWeight: '600' },
  section: { gap: 12 },
  heading: { fontSize: 20, fontWeight: '700' },
  sub: { fontSize: 13 },
  tooltip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'center' },
  tooltipText: { fontSize: 12, fontWeight: '600' },
  ringRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  dayCol: { alignItems: 'center', gap: 4 },
  dayLabel: { fontSize: 10, fontWeight: '600' },
  ringWrap: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  ringInner: { position: 'absolute', fontSize: 13, fontWeight: '700' },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiBox: { flex: 1, borderRadius: 16, padding: 12 },
  kpiVal: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  kpiLabel: { fontSize: 11, marginTop: 2 },
  kpiDelta: { fontSize: 11, marginTop: 6, fontWeight: '600' },
  winsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  winChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  winText: { fontSize: 12, fontStyle: 'italic' },
  promptLabel: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', marginTop: 4 },
  promptInput: { borderBottomWidth: 1, paddingVertical: 8, fontSize: 14, minHeight: 38 },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  primaryBtn: { borderRadius: 999, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  primaryBtnSmall: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11 },
  primaryBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  ghostBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  ghostBtnText: { fontSize: 13, fontWeight: '600' },
  taskRow: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  taskTitle: { fontSize: 13, fontWeight: '600' },
  taskActions: { flexDirection: 'row', gap: 6 },
  miniBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  miniBtnText: { fontSize: 11, fontWeight: '600' },
  intentionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  intentionNum: { fontSize: 15, fontWeight: '800', width: 18 },
  moodRow: { flexDirection: 'row', gap: 6 },
  moodChip: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingVertical: 10, gap: 4 },
  moodEmoji: { fontSize: 20 },
  moodLabel: { fontSize: 10, fontWeight: '600' },
});
