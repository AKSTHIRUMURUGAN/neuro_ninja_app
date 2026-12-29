import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '@/context/theme-context';
import {
  REVIEW_MOOD_META,
  REVIEW_MOOD_ORDER,
  formatFullDate,
  type LooseEndTask,
  type ReviewMood,
  type ReviewStatus,
  type SavedReview,
} from '@/types/review';

interface DailyReviewCardProps {
  daily: {
    date: string;
    tasksDone: number;
    habitsDone: number;
    habitsTotal: number;
    habitPct: number;
    mood?: ReviewMood;
    journalCount: number;
    looseEnds: LooseEndTask[];
  };
  existingReview: SavedReview | null;
  onSave: (payload: {
    mood?: ReviewMood;
    dayRating: number;
    energyRating: number;
    prompts: {
      proudOf: string;
      wentWell: string;
      feltHeavy: string;
      learned: string;
      doDifferently: string;
    };
    intentions: string[];
    status: ReviewStatus;
  }) => Promise<void>;
  onLooseEnd: (taskId: string, op: 'move_tomorrow' | 'done' | 'drop') => Promise<void>;
}

export function DailyReviewCard({
  daily,
  existingReview,
  onSave,
  onLooseEnd,
}: DailyReviewCardProps) {
  const { theme } = useNinjaTheme();
  const [mood, setMood] = useState<ReviewMood>(existingReview?.mood ?? daily.mood ?? 'good');
  const [dayRating, setDayRating] = useState(existingReview?.dayRating ?? 3);
  const [energyRating, setEnergyRating] = useState(existingReview?.energyRating ?? 3);
  const [wentWell, setWentWell] = useState(existingReview?.prompts.wentWell ?? '');
  const [feltHeavy, setFeltHeavy] = useState(existingReview?.prompts.feltHeavy ?? '');
  const [learned, setLearned] = useState(existingReview?.prompts.learned ?? '');
  const [tomorrowMain, setTomorrowMain] = useState(existingReview?.intentions?.[0] ?? '');
  const [status, setStatus] = useState<ReviewStatus>(
    existingReview?.status ?? (existingReview?.closedAt ? 'completed' : 'draft')
  );

  const filled = [wentWell, feltHeavy, learned, tomorrowMain].filter((s) => s.trim()).length;
  const sunP = status === 'completed' ? 1 : Math.min(0.9, 0.15 + filled * 0.18);
  const sunX = 16 + sunP * 148;
  const sunY = 46 - Math.sin(sunP * Math.PI) * 28;

  const submit = async (next: ReviewStatus) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await onSave({
      mood,
      dayRating,
      energyRating,
      prompts: { proudOf: wentWell, wentWell, feltHeavy, learned, doDifferently: tomorrowMain },
      intentions: tomorrowMain.trim() ? [tomorrowMain.trim()] : [],
      status: next,
    });
    setStatus(next);
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.hero, { backgroundColor: `${theme.accent}14`, borderColor: theme.cardBorder }]}>
        <Text style={[styles.kicker, { color: theme.accent }]}>
          {status === 'completed' ? 'CLOSED' : 'QUICK CHECK-IN'} · {formatFullDate(daily.date)}
        </Text>
        <Text style={[styles.title, { color: theme.textPrimary }]}>Let’s close the day.</Text>

        <Svg width={180} height={54} viewBox="0 0 180 54">
          <Path d="M 16 46 Q 90 -8 164 46" fill="none" stroke={theme.cardBorder} strokeWidth={2} strokeDasharray="4 4" />
          <Line x1={8} y1={46} x2={172} y2={46} stroke={theme.cardBorder} strokeWidth={1.5} />
          <Circle cx={sunX} cy={sunY} r={8} fill="#f59e0b" />
        </Svg>

        <View style={styles.chipRow}>
          <View style={[styles.chip, { backgroundColor: theme.surface }]}>
            <Text style={[styles.chipVal, { color: theme.textPrimary }]}>{daily.tasksDone}</Text>
            <Text style={[styles.chipLbl, { color: theme.textMuted }]}>tasks</Text>
          </View>
          <View style={[styles.chip, { backgroundColor: theme.surface }]}>
            <Text style={[styles.chipVal, { color: theme.textPrimary }]}>
              {daily.habitsDone}/{daily.habitsTotal}
            </Text>
            <Text style={[styles.chipLbl, { color: theme.textMuted }]}>habits</Text>
          </View>
          <View style={[styles.chip, { backgroundColor: theme.surface }]}>
            <Text style={[styles.chipVal, { color: theme.textPrimary }]}>{daily.journalCount}</Text>
            <Text style={[styles.chipLbl, { color: theme.textMuted }]}>journal</Text>
          </View>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <Text style={[styles.label, { color: theme.textMuted }]}>How did today feel?</Text>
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
                <Text style={{ fontSize: 18 }}>{meta.emoji}</Text>
                <Text style={[styles.moodTxt, { color: theme.textPrimary }]}>{meta.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.ratingRow}>
          <Text style={[styles.ratingLbl, { color: theme.textMuted }]}>Day</Text>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={`d_${n}`}
              onPress={() => setDayRating(n)}
              style={[
                styles.dotBtn,
                { backgroundColor: n <= dayRating ? theme.accent : theme.surfaceElevated },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: n <= dayRating ? '#fff' : theme.textMuted }}>
                {n}
              </Text>
            </Pressable>
          ))}
          <Text style={[styles.ratingLbl, { color: theme.textMuted, marginLeft: 10 }]}>Energy</Text>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={`e_${n}`}
              onPress={() => setEnergyRating(n)}
              style={[
                styles.dotBtn,
                { backgroundColor: n <= energyRating ? '#f59e0b' : theme.surfaceElevated },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: n <= energyRating ? '#fff' : theme.textMuted }}>
                {n}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: theme.textMuted }]}>What went well?</Text>
        <TextInput
          multiline
          value={wentWell}
          onChangeText={setWentWell}
          placeholder="Optional..."
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
        />

        <Text style={[styles.label, { color: theme.textMuted }]}>What felt difficult?</Text>
        <TextInput
          multiline
          value={feltHeavy}
          onChangeText={setFeltHeavy}
          placeholder="Optional..."
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
        />

        <Text style={[styles.label, { color: theme.textMuted }]}>What did I learn?</Text>
        <TextInput
          multiline
          value={learned}
          onChangeText={setLearned}
          placeholder="Optional..."
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
        />

        <Text style={[styles.label, { color: theme.textMuted }]}>One thing for tomorrow</Text>
        <TextInput
          value={tomorrowMain}
          onChangeText={setTomorrowMain}
          placeholder="Your clearest focus tomorrow..."
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
        />

        <View style={styles.actions}>
          {status === 'completed' && (
            <Pressable
              onPress={() => void submit('reopened')}
              style={[styles.ghostBtn, { borderColor: theme.cardBorder }]}
            >
              <Text style={[styles.ghostTxt, { color: theme.textPrimary }]}>Reopen</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => void submit('draft')}
            style={[styles.ghostBtn, { borderColor: theme.cardBorder }]}
          >
            <Text style={[styles.ghostTxt, { color: theme.textPrimary }]}>Save draft</Text>
          </Pressable>
          <Pressable
            onPress={() => void submit('completed')}
            style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
          >
            <Text style={styles.primaryTxt}>
              {status === 'completed' ? 'Update day ✓' : 'Complete day ✓'}
            </Text>
          </Pressable>
        </View>
      </View>

      {daily.looseEnds.length > 0 && (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.subTitle, { color: theme.textPrimary }]}>Loose ends</Text>
          {daily.looseEnds.slice(0, 6).map((t) => (
            <View key={t.id} style={[styles.taskRow, { backgroundColor: theme.surfaceElevated }]}>
              <Text style={[styles.taskTxt, { color: theme.textPrimary }]} numberOfLines={1}>
                {t.title}
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable onPress={() => void onLooseEnd(t.id, 'move_tomorrow')} style={[styles.miniBtn, { borderColor: theme.cardBorder }]}>
                  <Text style={[styles.miniTxt, { color: theme.textPrimary }]}>Tmrw</Text>
                </Pressable>
                <Pressable onPress={() => void onLooseEnd(t.id, 'done')} style={[styles.miniBtn, { backgroundColor: 'rgba(16,185,129,0.18)', borderColor: '#10b981' }]}>
                  <Text style={[styles.miniTxt, { color: '#10b981' }]}>Done</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 8 },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 26, fontWeight: '800' },
  chipRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  chip: { flex: 1, borderRadius: 14, paddingVertical: 8, alignItems: 'center' },
  chipVal: { fontSize: 16, fontWeight: '800' },
  chipLbl: { fontSize: 10 },
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 10 },
  subTitle: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginTop: 4 },
  moodRow: { flexDirection: 'row', gap: 6 },
  moodChip: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 8, alignItems: 'center', gap: 2 },
  moodTxt: { fontSize: 10, fontWeight: '600' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  ratingLbl: { fontSize: 11, fontWeight: '600' },
  dotBtn: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  input: { borderBottomWidth: 1, paddingVertical: 7, fontSize: 14, minHeight: 36 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  ghostBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  ghostTxt: { fontSize: 12, fontWeight: '600' },
  primaryBtn: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 },
  primaryTxt: { color: '#fff', fontSize: 12, fontWeight: '700' },
  taskRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, padding: 10, gap: 8 },
  taskTxt: { flex: 1, fontSize: 12, fontWeight: '600' },
  miniBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  miniTxt: { fontSize: 10, fontWeight: '600' },
});
