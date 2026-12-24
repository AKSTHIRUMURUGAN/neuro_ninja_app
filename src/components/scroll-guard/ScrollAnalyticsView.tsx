import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyGlassCard } from '../ui/CozyGlassKit';
import type {
  ScrollRange,
  ScrollRangeStats,
} from '../../services/doomscroll/scroll-analytics-service';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface ScrollAnalyticsViewProps {
  range: ScrollRange;
  stats: ScrollRangeStats | null;
  onChangeRange: (r: ScrollRange) => void;
}

export function ScrollAnalyticsView({
  range,
  stats,
  onChangeRange,
}: ScrollAnalyticsViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const maxVal = stats
    ? Math.max(stats.avgBudget || 30, ...stats.series.map((s) => s.value), 10)
    : 30;
  const igPct =
    stats && stats.totalReels > 0
      ? Math.round((stats.igTotal / stats.totalReels) * 100)
      : 0;
  const ytPct = stats && stats.totalReels > 0 ? 100 - igPct : 0;

  return (
    <View style={styles.wrap}>
      {/* Segmented Range Selector */}
      <View style={styles.segRow}>
        {(['day', 'week', 'month'] as const).map((r) => {
          const active = range === r;
          return (
            <TouchableOpacity
              key={r}
              style={[
                styles.segBtn,
                active && {
                  backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.28 : 0.2),
                  borderColor: theme.primary,
                },
              ]}
              onPress={() => {
                void Haptics.selectionAsync();
                onChangeRange(r);
              }}
            >
              <Text style={[styles.segText, active && { color: theme.primary }]}>
                {r === 'day' ? 'Day' : r === 'week' ? 'Week' : 'Month'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* KPI Row */}
      <View style={styles.kpiRow}>
        <CozyGlassCard style={styles.kpiCard}>
          <Text style={styles.kpiVal}>{stats?.totalReels ?? 0}</Text>
          <Text style={styles.kpiLbl}>Reels/Shorts</Text>
        </CozyGlassCard>
        <CozyGlassCard style={styles.kpiCard}>
          <Text style={[styles.kpiVal, { color: theme.primary }]}>
            {stats?.timeReclaimedMinutes ?? 0}m
          </Text>
          <Text style={styles.kpiLbl}>Reclaimed</Text>
        </CozyGlassCard>
        <CozyGlassCard style={styles.kpiCard}>
          <Text style={styles.kpiVal}>{stats?.calmStreakDays ?? 0}d</Text>
          <Text style={styles.kpiLbl}>Calm Streak</Text>
        </CozyGlassCard>
      </View>

      {/* Chart Card */}
      <CozyGlassCard style={styles.chartCard}>
        <View style={styles.chartHeader}>
          <Text style={styles.cardTitle}>
            {range === 'day'
              ? 'Today vs Budget'
              : range === 'week'
                ? '7-Day Scroll Rhythm'
                : '30-Day Calm Heatmap'}
          </Text>
          <Text style={styles.budgetTag}>Goal ≤ {stats?.avgBudget ?? 30}/day</Text>
        </View>

        {range === 'month' && stats ? (
          <View style={styles.heatmap}>
            {stats.series.map((s) => {
              const ratio = s.value / Math.max(1, s.budget);
              const color =
                s.value === 0
                  ? hexToRgba(theme.primary, 0.25)
                  : ratio <= 0.6
                    ? theme.primary
                    : ratio <= 1
                      ? '#F2B84B'
                      : '#E57373';
              return (
                <View key={s.date} style={[styles.heatCell, { backgroundColor: color }]}>
                  <Text style={styles.heatText}>{s.label}</Text>
                </View>
              );
            })}
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.barsRow}
          >
            {(stats?.series ?? []).map((s) => {
              const hPct = Math.max(6, Math.round((s.value / maxVal) * 100));
              const over = s.value > s.budget;
              return (
                <View key={s.date} style={styles.barCol}>
                  <Text style={styles.barVal}>{s.value}</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${hPct}%`,
                          backgroundColor: over ? '#E57373' : theme.primary,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.barLbl}>{s.label}</Text>
                </View>
              );
            })}
          </ScrollView>
        )}
      </CozyGlassCard>

      {/* Platform Split */}
      <CozyGlassCard style={styles.chartCard}>
        <Text style={styles.cardTitle}>Platform Split</Text>
        <View style={styles.splitBar}>
          <View style={{ flex: Math.max(1, stats?.igTotal ?? 0), backgroundColor: '#E58FA8' }} />
          <View style={{ flex: Math.max(1, stats?.ytTotal ?? 0), backgroundColor: '#E57373' }} />
        </View>
        <View style={styles.splitLegend}>
          <Text style={styles.splitText}>
            IG Reels: {stats?.igTotal ?? 0} ({igPct}%)
          </Text>
          <Text style={styles.splitText}>
            YT Shorts: {stats?.ytTotal ?? 0} ({ytPct}%)
          </Text>
        </View>
      </CozyGlassCard>

      {/* Gentle Insight */}
      <CozyGlassCard moduleColor={theme.primary} style={styles.insightCard}>
        <Ionicons name="sparkles-outline" size={18} color={theme.primary} />
        <Text style={styles.insightText}>
          {stats?.insightText ?? 'Keep Scroll Guard active to unlock daily insights.'}
        </Text>
      </CozyGlassCard>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: { gap: 12 },
    segRow: { flexDirection: 'row', gap: 8 },
    segBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 16,
      alignItems: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    segText: { fontSize: 13, fontWeight: '800', color: theme.textSecondary },
    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiCard: { flex: 1, padding: 12, alignItems: 'center', borderRadius: 20, gap: 2 },
    kpiVal: { fontSize: 20, fontWeight: '800', color: theme.textPrimary },
    kpiLbl: { fontSize: 11, fontWeight: '600', color: theme.textSecondary },
    chartCard: { padding: 16, gap: 12 },
    chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardTitle: { fontSize: 14.5, fontWeight: '800', color: theme.textPrimary },
    budgetTag: { fontSize: 11.5, fontWeight: '700', color: theme.textMuted },
    barsRow: { gap: 16, paddingVertical: 6, minWidth: '100%', justifyContent: 'space-around' },
    barCol: { alignItems: 'center', gap: 6, width: 34 },
    barVal: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
    barTrack: {
      width: 18,
      height: 110,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      justifyContent: 'flex-end',
      overflow: 'hidden',
    },
    barFill: { width: '100%', borderRadius: 999 },
    barLbl: { fontSize: 11, fontWeight: '700', color: theme.textMuted },
    heatmap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    heatCell: {
      width: '12.5%',
      aspectRatio: 1,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heatText: { fontSize: 10, fontWeight: '800', color: '#0B1215' },
    splitBar: {
      flexDirection: 'row',
      height: 12,
      borderRadius: 999,
      overflow: 'hidden',
      gap: 2,
      backgroundColor: theme.cardBorder,
    },
    splitLegend: { flexDirection: 'row', justifyContent: 'space-between' },
    splitText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    insightCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
    insightText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: theme.textPrimary },
  });
