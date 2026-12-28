import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import type { CozyBook } from './types';
import { BookCoverPatternSvg } from './BookCoverPatternSvg';

interface LibraryAnalyticsSectionsProps {
  books: CozyBook[];
  onStartBook: (book: CozyBook) => void;
  onOpenBook: (book: CozyBook) => void;
}

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function LibraryAnalyticsSections({
  books,
  onStartBook,
  onOpenBook,
}: LibraryAnalyticsSectionsProps) {
  const styles = useThemedStyles(createStyles);
  const [yearlyGoal, setYearlyGoal] = useState(12);

  const nextUpBooks = useMemo(
    () => books.filter((b) => b.status === 'want'),
    [books]
  );

  const lovedBooks = useMemo(
    () => books.filter((b) => b.status === 'finished' || b.rating >= 4),
    [books]
  );

  const featuredHighlight = (() => {
    for (const b of books) {
      const list = b.highlights ?? [];
      const pinned = list.find((h) => h.pinned) ?? list[0];
      if (pinned) return { book: b, highlight: pinned };
    }
    return null;
  })();

  const currentMonthIdx = new Date().getMonth();
  const monthlyCounts = useMemo(() => {
    const counts = Array(12).fill(0) as number[];
    const finished = books.filter((b) => b.status === 'finished');
    finished.forEach((b, idx) => {
      const m = b.finishBy ? new Date(b.finishBy).getMonth() : idx % 12;
      const safeM = Number.isNaN(m) ? currentMonthIdx : m;
      counts[safeM] = (counts[safeM] || 0) + 1;
    });
    return counts;
  }, [books, currentMonthIdx]);

  const maxCount = Math.max(1, ...monthlyCounts);

  return (
    <View style={styles.wrap}>
      {/* Finished Each Month */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Finished each month</Text>
          <View style={styles.goalStepper}>
            <TouchableOpacity
              onPress={() => {
                void Haptics.selectionAsync();
                setYearlyGoal((g) => Math.max(1, g - 1));
              }}
              hitSlop={6}
            >
              <Ionicons name="remove" size={14} color="#6D4B55" />
            </TouchableOpacity>
            <Text style={styles.goalText}>{yearlyGoal} a year</Text>
            <TouchableOpacity
              onPress={() => {
                void Haptics.selectionAsync();
                setYearlyGoal((g) => Math.min(100, g + 1));
              }}
              hitSlop={6}
            >
              <Ionicons name="add" size={14} color="#6D4B55" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.chartRow}>
          {MONTHS.map((m, idx) => {
            const count = monthlyCounts[idx] ?? 0;
            const barH = count > 0 ? Math.max(14, Math.round((count / maxCount) * 72)) : 6;
            const isCurrent = idx === currentMonthIdx;
            return (
              <View key={m} style={styles.barCol}>
                {count > 0 ? <Text style={styles.barNum}>{count}</Text> : <View style={{ height: 12 }} />}
                <View
                  style={[
                    styles.bar,
                    {
                      height: barH,
                      backgroundColor: count > 0 ? (isCurrent ? '#B07052' : '#D2AF9A') : '#EFE5D8',
                    },
                  ]}
                />
                <Text style={styles.barLabel}>{m}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Next Up */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Next up</Text>
        {nextUpBooks.length === 0 ? (
          <Text style={styles.emptyText}>No queued books. Add one with + above!</Text>
        ) : (
          <View style={styles.nextList}>
            {nextUpBooks.map((b) => (
              <View key={b.id} style={styles.nextRow}>
                <View style={[styles.miniCover, { backgroundColor: b.coverColor }]}>
                  <BookCoverPatternSvg pattern={b.coverPattern} imageUrl={b.coverImageUrl} />
                  <View style={styles.miniSpine} />
                </View>
                <View style={styles.nextMeta}>
                  <Text style={styles.nextTitle} numberOfLines={1}>
                    {b.title}
                  </Text>
                  <Text style={styles.nextAuthor} numberOfLines={1}>
                    {b.author}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onStartBook(b);
                  }}
                  style={styles.startBtn}
                >
                  <Text style={styles.startBtnText}>Start</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Loved Most */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Loved most</Text>
        {lovedBooks.length === 0 ? (
          <Text style={styles.emptyText}>Rate or finish a book to see your favorites here.</Text>
        ) : (
          <View style={styles.lovedGrid}>
            {lovedBooks.map((b) => (
              <TouchableOpacity
                key={b.id}
                activeOpacity={0.88}
                onPress={() => onOpenBook(b)}
                style={styles.lovedItem}
              >
                <View style={[styles.lovedCover, { backgroundColor: b.coverColor, overflow: 'hidden' }]}>
                  <BookCoverPatternSvg pattern={b.coverPattern} imageUrl={b.coverImageUrl} />
                  <Text style={styles.lovedCoverTitle} numberOfLines={3}>
                    {b.title}
                  </Text>
                </View>
                <View style={styles.lovedMeta}>
                  <Text style={styles.lovedTitle} numberOfLines={2}>
                    {b.title}
                  </Text>
                  <View style={styles.starsRow}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Ionicons
                        key={s}
                        name={s <= b.rating ? 'star' : 'star-outline'}
                        size={11}
                        color={s <= b.rating ? '#B07052' : '#D5C6B8'}
                      />
                    ))}
                  </View>
                  {(() => {
                    const topHl = (b.highlights ?? []).find((h) => h.pinned) ?? b.highlights?.[0];
                    const quote = topHl ? `p. ${topHl.page} · ${topHl.text}` : b.notes;
                    return quote ? (
                      <Text style={styles.lovedQuote} numberOfLines={2}>
                        {quote}
                      </Text>
                    ) : null;
                  })()}
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Remember From Your Shelf (Readwise Daily Resurface) */}
      {featuredHighlight ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => onOpenBook(featuredHighlight.book)}
          style={styles.card}
        >
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Remember from your shelf</Text>
            <View style={styles.pagePill}>
              <Text style={styles.pagePillText}>p. {featuredHighlight.highlight.page}</Text>
            </View>
          </View>
          <Text style={styles.resurfaceQuote}>“{featuredHighlight.highlight.text}”</Text>
          <Text style={styles.nextAuthor}>
            {featuredHighlight.book.title} · {featuredHighlight.book.author}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: { gap: 14, marginTop: 14 },
    card: {
      borderRadius: 20,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 16,
      gap: 12,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    cardTitle: {
      fontFamily: SERIF_FONT,
      fontSize: 16,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    goalStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    goalText: { fontSize: 11.5, fontWeight: '700', color: theme.textPrimary },
    chartRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      height: 106,
      paddingTop: 8,
    },
    barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
    barNum: { fontSize: 9.5, fontWeight: '700', color: theme.textSecondary },
    bar: { width: 12, borderRadius: 4 },
    barLabel: { fontSize: 9, fontWeight: '600', color: theme.textMuted },
    emptyText: { fontSize: 12.5, color: theme.textMuted },
    nextList: { gap: 10 },
    nextRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    miniCover: {
      width: 34,
      height: 46,
      borderRadius: 5,
      overflow: 'hidden',
      position: 'relative',
    },
    miniSpine: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: 4,
      backgroundColor: 'rgba(0,0,0,0.2)',
    },
    nextMeta: { flex: 1, minWidth: 0 },
    nextTitle: { fontFamily: SERIF_FONT, fontSize: 14, fontWeight: '700', color: theme.textPrimary },
    nextAuthor: { fontSize: 11.5, color: theme.textMuted },
    startBtn: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    startBtnText: { fontSize: 12, fontWeight: '700', color: theme.textPrimary },
    lovedGrid: { gap: 12 },
    lovedItem: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'center',
    },
    lovedCover: {
      width: 52,
      height: 72,
      borderRadius: 6,
      padding: 6,
      justifyContent: 'center',
    },
    lovedCoverTitle: {
      fontFamily: SERIF_FONT,
      fontSize: 8.5,
      fontWeight: '700',
      color: '#FAF4EA',
      textAlign: 'center',
    },
    lovedMeta: { flex: 1, gap: 3 },
    lovedTitle: {
      fontFamily: SERIF_FONT,
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    starsRow: { flexDirection: 'row', gap: 2 },
    lovedQuote: {
      fontFamily: SERIF_FONT,
      fontSize: 12,
      fontStyle: 'italic',
      color: theme.textMuted,
    },
    pagePill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    pagePillText: { fontSize: 10.5, fontWeight: '800', color: theme.primary },
    resurfaceQuote: {
      fontFamily: SERIF_FONT,
      fontSize: 14.5,
      fontStyle: 'italic',
      lineHeight: 21,
      color: theme.textPrimary,
    },
  });
