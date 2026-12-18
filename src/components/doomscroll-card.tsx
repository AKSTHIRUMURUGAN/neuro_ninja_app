import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { NinjaPalette } from '../constants/theme';
import { doomscrollEngine, type DoomscrollDayReport } from '../services/doomscroll/doomscroll-engine';
import { blockerEngine } from '../services/blocker/blocker-engine';
import type { NinjaThemeTokens } from '../constants/theme';
import { useThemedStyles } from '../context/theme-context';

export function DoomscrollCard() {
  const styles = useThemedStyles(createStyles);
  const [report, setReport] = useState<DoomscrollDayReport | null>(null);
  const [breakdown, setBreakdown] = useState<{ instagramReels: number; youtubeShorts: number; total: number }>({
    instagramReels: 0,
    youtubeShorts: 0,
    total: 0,
  });
  const [brainScore, setBrainScore] = useState<number>(100);

  useEffect(() => {
    void (async () => {
      const dayReport = await doomscrollEngine.getDayReport();
      setReport(dayReport);
      if (Platform.OS === 'android') {
        const bd = blockerEngine.getShortFormBreakdown();
        setBreakdown(bd);
        setBrainScore(blockerEngine.getBrainStateScore());
      }
    })();
  }, []);

  if (!report) return null;

  const formatHours = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
  };

  const maxHeatmap = Math.max(1, ...report.hourlyHeatmap);

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.iconBox}>
            <MaterialCommunityIcons name="cellphone-nfc" size={20} color="#F43F5E" />
          </View>
          <View>
            <Text style={styles.badge}>Doomscroll Intelligence</Text>
            <Text style={styles.title}>Dopamine Loops</Text>
          </View>
        </View>

        {report.scrollDebtMinutes > 0 && (
          <View style={styles.debtPill}>
            <MaterialCommunityIcons name="alert-octagon" size={12} color="#F43F5E" />
            <Text style={styles.debtPillText}>+{report.scrollDebtMinutes}m Debt</Text>
          </View>
        )}
      </View>

      <Text style={styles.subtext}>
        Measures excessive feeds, rapid reopening loops, and late-night scrolling.
      </Text>

      {/* Live Reels & Shorts Segregated Breakdown Strip (BrainPal & Doomy Parity) */}
      <View style={styles.reelsStrip}>
        <View style={styles.reelsCol}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="flame" size={16} color="#F43F5E" />
            <Text style={styles.reelsNum}>{breakdown.total}</Text>
          </View>
          <Text style={styles.reelsLabel}>Total Short-Videos</Text>
          <View style={styles.platformBadgeRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons name="logo-instagram" size={12} color="#94A3B8" />
              <Text style={styles.platformBadgeText}>{breakdown.instagramReels} Reels</Text>
            </View>
            <Text style={styles.platformBadgeDivider}>•</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons name="logo-youtube" size={12} color="#94A3B8" />
              <Text style={styles.platformBadgeText}>{breakdown.youtubeShorts} Shorts</Text>
            </View>
          </View>
        </View>
        <View style={styles.stripDivider} />
        <View style={styles.reelsCol}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="speedometer-outline" size={16} color={brainScore < 60 ? '#EF4444' : '#38BDF8'} />
            <Text style={[styles.reelsNum, { color: brainScore < 60 ? '#EF4444' : '#38BDF8' }]}>
              {brainScore}%
            </Text>
          </View>
          <Text style={styles.reelsLabel}>Brain State Reserve</Text>
          <Text style={styles.platformBadgeSubText}>
            {brainScore >= 80 ? 'Zen Mind' : brainScore >= 50 ? 'Dopamine Strain' : 'Brainrot Hazard'}
          </Text>
        </View>
      </View>

      {/* 4-Stat Metric Grid */}
      <View style={styles.grid}>
        {/* Metric 1: Doomscroll Sessions */}
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>{report.doomscrollSessionsCount}</Text>
          <Text style={styles.statLabel}>Doomscrolls</Text>
          <Text style={styles.statSub}>Sessions &gt; 5 mins</Text>
        </View>

        {/* Metric 2: Total Scrolling Time */}
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#F43F5E' }]}>
            {formatHours(report.totalScrollMinutes)}
          </Text>
          <Text style={styles.statLabel}>Feed Time</Text>
          <Text style={styles.statSub}>Social & video</Text>
        </View>

        {/* Metric 3: Rapid Reopens */}
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#FB923C' }]}>
            {report.rapidReopensCount}
          </Text>
          <Text style={styles.statLabel}>Rapid Reopens</Text>
          <Text style={styles.statSub}>Within 60s of exit</Text>
        </View>

        {/* Metric 4: Late Night Sessions */}
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#818CF8' }]}>
            {report.lateNightSessionsCount}
          </Text>
          <Text style={styles.statLabel}>Late-Night</Text>
          <Text style={styles.statSub}>10 PM - 6 AM</Text>
        </View>
      </View>

      {/* Hourly Doomscroll Heatmap */}
      <View style={styles.heatmapSection}>
        <View style={styles.heatmapHeader}>
          <Text style={styles.heatmapTitle}>24-HOUR SCROLL DENSITY</Text>
          <Text style={styles.heatmapLegend}>Peak hours in coral</Text>
        </View>
        <View style={styles.barsContainer}>
          {report.hourlyHeatmap.map((value, hour) => {
            const heightPercent = Math.min(100, (value / maxHeatmap) * 100);
            const isLate = hour >= 22 || hour < 6;
            const isHigh = value > 15;
            return (
              <View key={hour} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { height: `${Math.max(8, heightPercent)}%` },
                      isHigh
                        ? styles.barFillHigh
                        : isLate
                        ? styles.barFillLate
                        : styles.barFillNormal,
                    ]}
                  />
                </View>
                {hour % 6 === 0 && (
                  <Text style={styles.hourLabel}>{hour}h</Text>
                )}
              </View>
            );
          })}
        </View>
      </View>

      {/* Today's Dopamine Loop Insights */}
      <View style={styles.insightsBox}>
        <View style={styles.insightRow}>
          <MaterialCommunityIcons name="check-circle-outline" size={14} color="#00E699" />
          <Text style={styles.insightText}>
            {report.excessiveSessionsCount} sessions exceeded 15 minutes continuous reading.
          </Text>
        </View>
        <View style={styles.insightRow}>
          <MaterialCommunityIcons name="repeat-variant" size={14} color="#FB923C" />
          <Text style={styles.insightText}>
            {report.rapidReopensCount} reopens occurred under muscle-memory autopilot.
          </Text>
        </View>
        <View style={styles.insightRow}>
          <MaterialCommunityIcons name="weather-night" size={14} color="#818CF8" />
          <Text style={styles.insightText}>
            Highest scroll intensity detected between 10:00 PM and midnight.
          </Text>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.2)',
    padding: 20,
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    color: '#F43F5E',
    fontSize: 11,
    fontWeight: '700',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.textPrimary,
  },
  debtPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
  },
  debtPillText: {
    color: '#F43F5E',
    fontSize: 11,
    fontWeight: '700',
  },
  subtext: {
    fontSize: 12,
    color: theme.textSecondary,
    marginBottom: 16,
    lineHeight: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  statBox: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '900',
    color: theme.textPrimary,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textPrimary,
    marginTop: 2,
  },
  statSub: {
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 1,
  },
  heatmapSection: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  heatmapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  heatmapTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textSecondary,
    letterSpacing: 1,
  },
  heatmapLegend: {
    fontSize: 10,
    color: '#F43F5E',
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 56,
    gap: 3,
  },
  barCol: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  barTrack: {
    width: '100%',
    height: 44,
    justifyContent: 'flex-end',
    backgroundColor: theme.surfaceElevated,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 3,
  },
  barFillNormal: {
    backgroundColor: theme.primary,
  },
  barFillHigh: {
    backgroundColor: '#F43F5E',
  },
  barFillLate: {
    backgroundColor: '#818CF8',
  },
  hourLabel: {
    fontSize: 8,
    color: theme.textMuted,
    marginTop: 3,
  },
  insightsBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  insightText: {
    fontSize: 11,
    color: theme.textSecondary,
    flex: 1,
    lineHeight: 15,
  },
  reelsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    justifyContent: 'space-around',
  },
  reelsCol: {
    alignItems: 'center',
    flex: 1,
  },
  reelsNum: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.warning,
    marginBottom: 2,
  },
  reelsLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  stripDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  platformBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  platformBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  platformBadgeDivider: {
    fontSize: 9,
    color: theme.textMuted,
  },
  platformBadgeSubText: {
    fontSize: 9,
    fontWeight: '600',
    color: theme.info,
    marginTop: 3,
  },
});
