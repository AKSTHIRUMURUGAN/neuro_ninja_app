import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useNinjaTheme } from '@/context/theme-context';
import { LifeBalanceRings } from '@/components/review/LifeBalanceRings';
import { YearTreeScene } from '@/components/review/YearTreeScene';
import { YearWrappedModal } from '@/components/review/YearWrappedModal';
import type {
  LifeBalanceRing,
  ReviewMemoryItem,
  ReviewMonthBar,
  ReviewRecords,
  ReviewWeekdayBar,
} from '@/types/review';

interface YearEditorialViewProps {
  yearData: {
    year: number;
    isCurrentYear: boolean;
    daysActive: number;
    habitsCompleted: number;
    tasksFinished: number;
    daysJournaled: number;
    booksCompleted: number;
    monthlyBars: ReviewMonthBar[];
    weekdayBars: ReviewWeekdayBar[];
    wins: string[];
    records: ReviewRecords;
    memories: ReviewMemoryItem[];
    quotes: { text: string; date: string; source: string }[];
  };
  lifeBalance: LifeBalanceRing[];
  userBirthDate: string | null;
  initialTagline?: string;
  onSaveTagline: (tagline: string) => Promise<void>;
  onSaveBirthDate: (birthDate: string) => Promise<void>;
}

export function YearEditorialView({
  yearData,
  lifeBalance,
  userBirthDate,
  initialTagline = '',
  onSaveTagline,
  onSaveBirthDate,
}: YearEditorialViewProps) {
  const { theme } = useNinjaTheme();
  const [tagline, setTagline] = useState(initialTagline);
  const [birthInput, setBirthInput] = useState(userBirthDate ?? '');
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [hideLife, setHideLife] = useState(false);

  const lifeWeeks = useMemo(() => {
    if (!userBirthDate || !/^\d{4}-\d{2}-\d{2}$/.test(userBirthDate)) return null;
    const [by, bm, bd] = userBirthDate.split('-').map(Number);
    const now = new Date();
    const age = Math.max(
      0,
      Math.min(79, now.getFullYear() - by - (now.getMonth() + 1 < bm || (now.getMonth() + 1 === bm && now.getDate() < bd) ? 1 : 0))
    );
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const weekOfYear = Math.min(51, Math.floor((now.getTime() - startOfYear.getTime()) / (7 * 24 * 3600 * 1000)));
    return { birthYear: by, age, weekOfYear };
  }, [userBirthDate]);

  const handleShare = async () => {
    try {
      await Share.share({
        message: `My ${yearData.year} on NeuroNinja: ${yearData.daysActive} active days, ${yearData.habitsCompleted} habits completed, ${yearData.tasksFinished} tasks finished, ${yearData.daysJournaled} days journaled.`,
      });
    } catch {}
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Hero */}
      <View style={[styles.hero, { backgroundColor: `${theme.accent}18`, borderColor: theme.cardBorder }]}>
        <Text style={[styles.kicker, { color: theme.accent }]}>
          YEAR IN REVIEW{yearData.isCurrentYear ? ' · SO FAR' : ''}
        </Text>
        <Text style={[styles.heroTitle, { color: theme.textPrimary }]}>Your {yearData.year}</Text>
        <YearTreeScene
          activeMonthsCount={yearData.monthlyBars.filter((b) => b.daysActive > 0).length}
          milestonesCount={yearData.booksCompleted + yearData.wins.length}
        />
        <TextInput
          value={tagline}
          onChangeText={setTagline}
          onBlur={() => void onSaveTagline(tagline)}
          placeholder="Title your year (e.g. The year I slowed down)..."
          placeholderTextColor={theme.textMuted}
          style={[styles.taglineInput, { color: theme.textPrimary, borderBottomColor: theme.cardBorder }]}
        />
        <View style={styles.heroActions}>
          <Pressable onPress={() => setWrappedOpen(true)} style={[styles.shareBtn, { backgroundColor: theme.accent }]}>
            <Text style={styles.shareBtnText}>▷ Watch your year</Text>
          </Pressable>
          <Pressable
            onPress={() => void handleShare()}
            style={[styles.shareBtn, { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.cardBorder }]}
          >
            <Text style={[styles.shareBtnText, { color: theme.textPrimary }]}>Share ↑</Text>
          </Pressable>
        </View>
        <Text style={[styles.micro, { color: theme.textMuted }]}>Up to today. It grows as you go.</Text>
      </View>

      {/* At a glance */}
      <View style={styles.statGrid}>
        <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.statVal, { color: theme.textPrimary }]}>{yearData.daysActive}</Text>
          <Text style={[styles.statLbl, { color: theme.textMuted }]}>days active</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.statVal, { color: theme.textPrimary }]}>{yearData.habitsCompleted}</Text>
          <Text style={[styles.statLbl, { color: theme.textMuted }]}>habits completed</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.statVal, { color: theme.textPrimary }]}>{yearData.tasksFinished}</Text>
          <Text style={[styles.statLbl, { color: theme.textMuted }]}>tasks finished</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.statVal, { color: theme.textPrimary }]}>{yearData.daysJournaled}</Text>
          <Text style={[styles.statLbl, { color: theme.textMuted }]}>days journaled</Text>
        </View>
      </View>

      {/* How it went */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <Text style={[styles.secTitle, { color: theme.textPrimary }]}>How it went</Text>
        <View style={styles.barRow}>
          {yearData.monthlyBars.map((b) => (
            <View key={b.monthIndex} style={styles.barCol}>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${Math.max(b.daysActive > 0 ? 8 : 2, b.habitPct)}%`,
                      backgroundColor: theme.accent,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.barLabel, { color: theme.textMuted }]}>{b.label[0]}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Balance */}
      <LifeBalanceRings rings={lifeBalance} title="Balance" subtitle="Across your life areas" />

      {/* Records */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <Text style={[styles.secTitle, { color: theme.textPrimary }]}>Records and awards</Text>
        <View style={styles.statGrid}>
          <View style={[styles.recCard, { backgroundColor: theme.surfaceElevated }]}>
            <Text style={[styles.recLbl, { color: theme.textMuted }]}>Longest run</Text>
            <Text style={[styles.recVal, { color: theme.textPrimary }]}>{yearData.records.longestRunDays}d</Text>
            <Text style={[styles.recSub, { color: theme.textMuted }]}>{yearData.records.longestRunRange}</Text>
          </View>
          <View style={[styles.recCard, { backgroundColor: theme.surfaceElevated }]}>
            <Text style={[styles.recLbl, { color: theme.textMuted }]}>Most in a day</Text>
            <Text style={[styles.recVal, { color: theme.textPrimary }]}>{yearData.records.mostDoneInDayCount}</Text>
            <Text style={[styles.recSub, { color: theme.textMuted }]}>{yearData.records.mostDoneInDayDate}</Text>
          </View>
          <View style={[styles.recCard, { backgroundColor: theme.surfaceElevated }]}>
            <Text style={[styles.recLbl, { color: theme.textMuted }]}>Fullest week</Text>
            <Text style={[styles.recVal, { color: theme.textPrimary }]}>{yearData.records.fullestWeekCount}</Text>
            <Text style={[styles.recSub, { color: theme.textMuted }]}>{yearData.records.fullestWeekLabel}</Text>
          </View>
          <View style={[styles.recCard, { backgroundColor: theme.surfaceElevated }]}>
            <Text style={[styles.recLbl, { color: theme.textMuted }]}>Steadiest month</Text>
            <Text style={[styles.recVal, { color: theme.textPrimary }]}>{yearData.records.steadiestMonthPct}%</Text>
            <Text style={[styles.recSub, { color: theme.textMuted }]}>{yearData.records.steadiestMonthName}</Text>
          </View>
        </View>
      </View>

      {/* Memories */}
      {yearData.memories.length > 0 && (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.secTitle, { color: theme.textPrimary }]}>Memories</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {yearData.memories.map((mem) => (
              <View key={mem.id} style={[styles.memCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
                {mem.photoUri && (
                  <Image source={{ uri: mem.photoUri }} style={styles.memImg} />
                )}
                <Text style={[styles.memDate, { color: theme.textMuted }]}>{mem.date}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Your words */}
      {yearData.quotes.length > 0 && (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.secTitle, { color: theme.textPrimary }]}>Your words</Text>
          <View style={{ gap: 8 }}>
            {yearData.quotes.slice(0, 6).map((q, i) => (
              <View key={i} style={[styles.quoteBox, { backgroundColor: theme.surfaceElevated }]}>
                <Text style={[styles.quoteText, { color: theme.textPrimary }]}>“{q.text}”</Text>
                <Text style={[styles.quoteMeta, { color: theme.textMuted }]}>
                  {q.source} · {q.date}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Your life in weeks */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.secTitle, { color: theme.textPrimary }]}>Your life in weeks</Text>
          <Pressable onPress={() => setHideLife((v) => !v)}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textMuted }}>
              {hideLife ? 'Show' : 'Hide'}
            </Text>
          </Pressable>
        </View>
        <Text style={[styles.micro, { color: theme.textMuted, marginBottom: 10 }]}>
          A quiet visual perspective of lived weeks — never a lifespan estimate.
        </Text>

        {hideLife ? (
          <Text style={[styles.micro, { color: theme.textMuted }]}>Hidden by choice. Tap Show anytime.</Text>
        ) : !lifeWeeks ? (
          <View style={styles.birthRow}>
            <TextInput
              value={birthInput}
              onChangeText={setBirthInput}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.textMuted}
              style={[styles.birthInput, { color: theme.textPrimary, borderColor: theme.cardBorder, backgroundColor: theme.surfaceElevated }]}
            />
            <Pressable
              onPress={() => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(birthInput)) void onSaveBirthDate(birthInput);
              }}
              style={[styles.shareBtn, { backgroundColor: theme.accent }]}
            >
              <Text style={styles.shareBtnText}>Save</Text>
            </Pressable>
          </View>
        ) : (
          <Svg width="100%" height={220} viewBox="0 0 260 200">
            {Array.from({ length: 40 }, (_, yIdx) =>
              Array.from({ length: 52 }, (_, wIdx) => {
                const age = yIdx;
                const lived = age < lifeWeeks.age || (age === lifeWeeks.age && wIdx < lifeWeeks.weekOfYear);
                const thisYr = age === lifeWeeks.age;
                return (
                  <Rect
                    key={`${yIdx}_${wIdx}`}
                    x={wIdx * 5}
                    y={yIdx * 5}
                    width={3.6}
                    height={3.6}
                    rx={0.8}
                    fill={thisYr ? theme.accent : lived ? `${theme.textPrimary}55` : theme.surfaceElevated}
                  />
                );
              })
            )}
          </Svg>
        )}
      </View>

      <YearWrappedModal
        visible={wrappedOpen}
        onClose={() => setWrappedOpen(false)}
        year={yearData.year}
        tagline={tagline}
        daysActive={yearData.daysActive}
        habitsCompleted={yearData.habitsCompleted}
        tasksFinished={yearData.tasksFinished}
        daysJournaled={yearData.daysJournaled}
        records={yearData.records}
        topWin={yearData.wins[0]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 26, borderWidth: 1, padding: 20, gap: 10 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  heroTitle: { fontSize: 34, fontWeight: '800' },
  taglineInput: { borderBottomWidth: 1, paddingVertical: 6, fontSize: 15, fontStyle: 'italic' },
  heroActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  shareBtn: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  shareBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  micro: { fontSize: 11 },
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 10 },
  secTitle: { fontSize: 17, fontWeight: '700' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '48.3%', borderRadius: 18, borderWidth: 1, padding: 14 },
  statVal: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLbl: { fontSize: 11, marginTop: 2 },
  barRow: { flexDirection: 'row', height: 110, alignItems: 'flex-end', gap: 4 },
  barCol: { flex: 1, alignItems: 'center', height: '100%', gap: 4 },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  barFill: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barLabel: { fontSize: 10, fontWeight: '600' },
  recCard: { width: '48.3%', borderRadius: 14, padding: 12 },
  recLbl: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  recVal: { fontSize: 20, fontWeight: '800', marginTop: 4 },
  recSub: { fontSize: 11, marginTop: 2 },
  memCard: { width: 116, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  memImg: { width: '100%', height: 92 },
  memDate: { fontSize: 10, padding: 6, fontWeight: '600' },
  quoteBox: { borderRadius: 14, padding: 12 },
  quoteText: { fontSize: 13, fontStyle: 'italic' },
  quoteMeta: { fontSize: 10, marginTop: 4 },
  birthRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  birthInput: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
});
