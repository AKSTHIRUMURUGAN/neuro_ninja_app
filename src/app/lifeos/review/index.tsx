import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useNinjaTheme } from '@/context/theme-context';
import { reviewService } from '@/services/review/review-service';
import { DailyReviewCard } from '@/components/review/DailyReviewCard';
import { WeekResetCard } from '@/components/review/WeekResetCard';
import { LifeBalanceRings } from '@/components/review/LifeBalanceRings';
import { MonthColorCalendar } from '@/components/review/MonthColorCalendar';
import { YearEditorialView } from '@/components/review/YearEditorialView';
import {
  REVIEW_MOOD_META,
  addDays,
  formatShortDayMonth,
  getMondayOfWeek,
  getWeekNumber,
  pad2,
  parseDateIso,
  toDateIso,
  type MobileReviewData,
  type ReviewMode,
  type ReviewMood,
  type ReviewStatus,
} from '@/types/review';

const MODES: { id: ReviewMode; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

export default function ReviewScreen() {
  const { theme } = useNinjaTheme();
  const today = useMemo(() => new Date(), []);
  const [mode, setMode] = useState<ReviewMode>('week');
  const [dayKey, setDayKey] = useState(() => toDateIso(today));
  const [weekStart, setWeekStart] = useState(() => toDateIso(getMondayOfWeek(today)));
  const [monthKey, setMonthKey] = useState(() => `${today.getFullYear()}-${pad2(today.getMonth() + 1)}`);
  const [yearNum, setYearNum] = useState(() => today.getFullYear());
  const [data, setData] = useState<MobileReviewData | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshData = useCallback(async () => {
    const next = await reviewService.loadReviewData(mode, dayKey, weekStart, monthKey, yearNum);
    setData(next);
    setLoading(false);
  }, [mode, dayKey, weekStart, monthKey, yearNum]);

  useEffect(() => {
    let active = true;
    reviewService
      .loadReviewData(mode, dayKey, weekStart, monthKey, yearNum)
      .then((next) => {
        if (!active) return;
        setData(next);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, dayKey, weekStart, monthKey, yearNum]);

  const shiftPeriod = (dir: -1 | 1) => {
    if (mode === 'daily') {
      setDayKey(toDateIso(addDays(parseDateIso(dayKey), dir)));
    } else if (mode === 'week') {
      setWeekStart(toDateIso(addDays(parseDateIso(weekStart), dir * 7)));
    } else if (mode === 'month') {
      const [y, m] = monthKey.split('-').map(Number);
      const next = new Date(y, m - 1 + dir, 1);
      setMonthKey(`${next.getFullYear()}-${pad2(next.getMonth() + 1)}`);
    } else {
      setYearNum((y) => y + dir);
    }
  };

  const title =
    mode === 'daily'
      ? 'Daily check-in'
      : mode === 'week'
        ? 'Sunday reset'
        : mode === 'month'
          ? 'The month in colour'
          : `Your ${yearNum}`;

  const rangeLabel = useMemo(() => {
    if (mode === 'daily') {
      return parseDateIso(dayKey).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    }
    if (mode === 'week') {
      const s = parseDateIso(weekStart);
      const e = addDays(s, 6);
      return `${formatShortDayMonth(toDateIso(s))} to ${formatShortDayMonth(toDateIso(e))}`;
    }
    if (mode === 'month') {
      const [y, m] = monthKey.split('-').map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
    return String(yearNum);
  }, [mode, dayKey, weekStart, monthKey, yearNum]);

  const handleSaveDaily = async (payload: {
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
  }) => {
    await reviewService.saveReview({
      type: 'daily',
      periodKey: dayKey,
      ...payload,
    });
    await refreshData();
  };

  const handleSaveWeek = async (payload: {
    mood?: ReviewMood;
    prompts: { proudOf: string; feltHeavy: string; doDifferently: string };
    intentions: string[];
    close?: boolean;
  }) => {
    await reviewService.saveReview({
      type: 'week',
      periodKey: weekStart,
      ...payload,
    });
    if (payload.close) await refreshData();
  };

  const handleLooseEnd = async (
    taskId: string,
    op: 'move_tomorrow' | 'move_next_week' | 'done' | 'drop'
  ) => {
    await reviewService.handleLooseEnd(taskId, op);
    await refreshData();
  };

  const handleSaveYearTagline = async (tagline: string) => {
    await reviewService.saveReview({
      type: 'year',
      periodKey: String(yearNum),
      prompts: { proudOf: '', feltHeavy: '', doDifferently: '' },
      intentions: [],
      tagline,
    });
  };

  const handleSaveBirthDate = async (birthDate: string) => {
    await reviewService.saveBirthDate(birthDate);
    await refreshData();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top']}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
        >
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: theme.accent }]}>REVIEW & REFLECT</Text>
          <Text style={[styles.screenTitle, { color: theme.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Week | Month | Year Switcher */}
        <View style={[styles.switcher, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => setMode(m.id)}
                style={[styles.switchBtn, active && { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.switchText, { color: active ? '#fff' : theme.textMuted }]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Period Navigator */}
        <View style={[styles.navCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <View style={styles.navLeft}>
            <Pressable
              onPress={() => shiftPeriod(-1)}
              style={[styles.chevBtn, { backgroundColor: theme.surfaceElevated }]}
            >
              <Ionicons name="chevron-back" size={16} color={theme.textPrimary} />
            </Pressable>
            <Text style={[styles.rangeText, { color: theme.textPrimary }]}>{rangeLabel}</Text>
            <Pressable
              onPress={() => shiftPeriod(1)}
              style={[styles.chevBtn, { backgroundColor: theme.surfaceElevated }]}
            >
              <Ionicons name="chevron-forward" size={16} color={theme.textPrimary} />
            </Pressable>
          </View>
          {mode === 'week' && (
            <View style={[styles.wkBadge, { backgroundColor: theme.surfaceElevated }]}>
              <Text style={[styles.wkBadgeText, { color: theme.textMuted }]}>
                Week {getWeekNumber(parseDateIso(weekStart))}
              </Text>
            </View>
          )}
        </View>

        {loading && !data ? (
          <View style={styles.loader}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : null}

        {data && mode === 'daily' && (
          <DailyReviewCard
            key={`${dayKey}_${data.currentReview?.updatedAt ?? 'new'}`}
            daily={data.daily}
            existingReview={data.currentReview}
            onSave={handleSaveDaily}
            onLooseEnd={handleLooseEnd}
          />
        )}

        {data && mode === 'week' && (
          <View style={{ gap: 14 }}>
            <WeekResetCard
              key={`${weekStart}_${data.currentReview?.updatedAt ?? 'new'}`}
              week={data.week}
              existingReview={data.currentReview}
              onSave={handleSaveWeek}
              onLooseEnd={handleLooseEnd}
            />
            <LifeBalanceRings rings={data.lifeBalance} />

            {/* Weeks you closed */}
            <View style={[styles.closedCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
              <Text style={[styles.closedTitle, { color: theme.textPrimary }]}>Weeks you closed</Text>
              {data.closedReviews.filter((r) => r.type === 'week').length === 0 ? (
                <Text style={[styles.closedEmpty, { color: theme.textMuted }]}>
                  Close your first weekly reset to start keeping a record.
                </Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {data.closedReviews
                    .filter((r) => r.type === 'week')
                    .slice(0, 6)
                    .map((rev) => {
                      const moodMeta = rev.mood ? REVIEW_MOOD_META[rev.mood] : null;
                      return (
                        <View
                          key={rev.id}
                          style={[styles.closedRow, { backgroundColor: theme.surfaceElevated }]}
                        >
                          <Text style={styles.closedEmoji}>{moodMeta?.emoji ?? '•'}</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.closedDate, { color: theme.textPrimary }]}>
                              {formatShortDayMonth(rev.periodKey)}
                            </Text>
                            <Text style={[styles.closedNote, { color: theme.textMuted }]} numberOfLines={1}>
                              {rev.prompts.proudOf || 'Closed week'}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                </View>
              )}
            </View>
          </View>
        )}

        {data && mode === 'month' && (
          <MonthColorCalendar
            month={data.month}
            onOpenDaily={(dateIso) => {
              setDayKey(dateIso);
              setMode('daily');
            }}
          />
        )}

        {data && mode === 'year' && (
          <YearEditorialView
            key={`${yearNum}_${data.currentReview?.updatedAt ?? 'new'}`}
            yearData={data.year}
            lifeBalance={data.lifeBalance}
            userBirthDate={data.userBirthDate}
            initialTagline={data.currentReview?.tagline ?? ''}
            onSaveTagline={handleSaveYearTagline}
            onSaveBirthDate={handleSaveBirthDate}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  screenTitle: { fontSize: 22, fontWeight: '800' },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  switcher: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  switchBtn: { flex: 1, alignItems: 'center', borderRadius: 999, paddingVertical: 8 },
  switchText: { fontSize: 13, fontWeight: '700' },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  navLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chevBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rangeText: { fontSize: 13, fontWeight: '700', minWidth: 112, textAlign: 'center' },
  wkBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  wkBadgeText: { fontSize: 11, fontWeight: '600' },
  loader: { paddingVertical: 60, alignItems: 'center' },
  closedCard: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 10 },
  closedTitle: { fontSize: 16, fontWeight: '700' },
  closedEmpty: { fontSize: 12 },
  closedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 10 },
  closedEmoji: { fontSize: 18 },
  closedDate: { fontSize: 12, fontWeight: '700' },
  closedNote: { fontSize: 11 },
});
