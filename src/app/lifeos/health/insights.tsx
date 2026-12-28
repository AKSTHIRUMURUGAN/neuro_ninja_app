import React, { useCallback, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../../components/ui/CozyGlassKit';
import { YearInPixelsCard } from '../../../components/cozy-widgets/YearInPixelsCard';
import { LifeWheelAuditCard } from '../../../components/cozy-widgets/LifeWheelAuditCard';
import {
  MOOD_QUADRANTS,
  QUADRANT_ORDER,
} from '../../../services/health/mind-catalog';
import {
  getMindInsightsSummary,
  resetAllMindData,
  type MindInsightsSummary,
} from '../../../services/health/mind-engine';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function MindInsightsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [summary, setSummary] = useState<MindInsightsSummary | null>(null);
  const [selectedPixelNote, setSelectedPixelNote] = useState<string | null>(null);

  const loadInsights = useCallback(() => {
    void getMindInsightsSummary(84).then(setSummary);
  }, []);

  useFocusEffect(loadInsights);

  const totalQuadrants = summary
    ? QUADRANT_ORDER.reduce((sum, q) => sum + (summary.quadrantCounts[q] ?? 0), 0)
    : 0;

  const handleReset = () => {
    Alert.alert(
      'Reset Mind Data?',
      'Removes local Mood Meter check-ins, calm sessions, CBT reframes, and course progress. Your legacy journal remains untouched.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            void resetAllMindData().then(() => {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              loadInsights();
            });
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor="#38BDF8" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>MIND PATTERNS</Text>
          <Text style={styles.headerTitle}>Insights & Pixels</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* KPI Strip */}
        <View style={styles.statsRow}>
          <CozyGlassCard style={styles.statCard}>
            <Text style={styles.statVal}>{summary?.gentleStreakDays ?? 0}d</Text>
            <Text style={styles.statLbl}>Gentle Rhythm</Text>
          </CozyGlassCard>
          <CozyGlassCard style={styles.statCard}>
            <Text style={styles.statVal}>{summary?.calmMinutes7d ?? 0}m</Text>
            <Text style={styles.statLbl}>Calm · 7d</Text>
          </CozyGlassCard>
          <CozyGlassCard style={styles.statCard}>
            <Text style={styles.statVal}>{summary?.totalSessions7d ?? 0}</Text>
            <Text style={styles.statLbl}>Sessions</Text>
          </CozyGlassCard>
        </View>

        {/* Real Year in Pixels */}
        <YearInPixelsCard
          moods={summary?.pixelMoods.map((p) => p.mood)}
          onTapPixel={(idx) => {
            const cell = summary?.pixelMoods[idx];
            if (!cell) return;
            setSelectedPixelNote(
              cell.score !== null
                ? `${cell.date} · Avg mood ${cell.score.toFixed(1)}/5`
                : `${cell.date} · Rest day (no check-in)`
            );
          }}
        />
        {selectedPixelNote && (
          <View style={styles.pixelNote}>
            <Ionicons name="calendar-outline" size={14} color={theme.primary} />
            <Text style={styles.pixelNoteText}>{selectedPixelNote}</Text>
          </View>
        )}

        {/* Quadrant Balance */}
        <CozyGlassCard style={styles.card}>
          <Text style={styles.cardTitle}>Mood Quadrant Balance</Text>
          <Text style={styles.cardSub}>
            {totalQuadrants > 0
              ? `Across ${totalQuadrants} Mood Meter check-ins`
              : 'Complete a Mood Meter check-in to see your balance.'}
          </Text>
          {totalQuadrants > 0 && (
            <>
              <View style={styles.balanceBar}>
                {QUADRANT_ORDER.map((q) => {
                  const count = summary?.quadrantCounts[q] ?? 0;
                  if (count === 0) return null;
                  return (
                    <View
                      key={q}
                      style={{
                        flex: count,
                        height: '100%',
                        backgroundColor: MOOD_QUADRANTS[q].color,
                      }}
                    />
                  );
                })}
              </View>
              <View style={styles.legendWrap}>
                {QUADRANT_ORDER.map((q) => {
                  const meta = MOOD_QUADRANTS[q];
                  const count = summary?.quadrantCounts[q] ?? 0;
                  const pct = totalQuadrants > 0 ? Math.round((count / totalQuadrants) * 100) : 0;
                  return (
                    <View key={q} style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: meta.color }]} />
                      <Text style={styles.legendText}>
                        {meta.title} {pct}%
                      </Text>
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </CozyGlassCard>

        {/* Wheel of Life + Monthly Life Audit */}
        <LifeWheelAuditCard />

        {/* Factor Correlations */}
        <CozyGlassCard style={styles.card}>
          <Text style={styles.cardTitle}>What Shapes Your Mood</Text>
          <Text style={styles.cardSub}>
            Computed 100% locally on your device from tagged check-ins.
          </Text>
          {summary && summary.correlations.length > 0 ? (
            <View style={styles.corrList}>
              {summary.correlations.map((c) => {
                const pos = c.delta >= 0;
                const badgeColor = pos ? theme.primary : '#E57373';
                return (
                  <View key={c.factorId} style={styles.corrRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.corrLabel}>{c.label}</Text>
                      <Text style={styles.corrSub}>
                        Avg {c.avgMoodWith}/5 · {c.count} log{c.count === 1 ? '' : 's'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.deltaPill,
                        { backgroundColor: hexToRgba(badgeColor, 0.16) },
                      ]}
                    >
                      <Text style={[styles.deltaText, { color: badgeColor }]}>
                        {pos ? '+' : ''}{c.delta}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={styles.emptyText}>
              Tag factors like Good Sleep, Movement, or Friends on a few check-ins to unlock insights.
            </Text>
          )}
        </CozyGlassCard>

        {/* Privacy & Reset */}
        <CozyGlassCard style={styles.card}>
          <Text style={styles.cardTitle}>Private & Gentle Notice</Text>
          <Text style={styles.cardSub}>
            Amaidhi Sanctuary is a self-care and wellness companion, not a medical diagnosis tool. All check-ins stay local on your device.
          </Text>
          <TouchableOpacity style={styles.resetBtn} onPress={handleReset}>
            <Ionicons name="trash-outline" size={16} color="#E57373" />
            <Text style={styles.resetText}>Reset Mind Data</Text>
          </TouchableOpacity>
        </CozyGlassCard>
      </ScrollView>
      <LifeOSMascotChatFab buddy="uyir" domain="Health Insights" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 10,
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: theme.textMuted },
    headerTitle: { fontSize: 20, fontWeight: '800', color: theme.textPrimary },
    scroll: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
    statsRow: { flexDirection: 'row', gap: 10 },
    statCard: { flex: 1, padding: 14, alignItems: 'center', borderRadius: 20, gap: 2 },
    statVal: { fontSize: 20, fontWeight: '800', color: theme.textPrimary },
    statLbl: { fontSize: 11, fontWeight: '600', color: theme.textSecondary },
    pixelNote: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: -12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    pixelNoteText: { fontSize: 12, fontWeight: '700', color: theme.textPrimary },
    card: { padding: 16, gap: 10 },
    cardTitle: { fontSize: 15.5, fontWeight: '800', color: theme.textPrimary },
    cardSub: { fontSize: 12.5, lineHeight: 18, color: theme.textSecondary },
    balanceBar: {
      flexDirection: 'row',
      height: 14,
      borderRadius: 999,
      overflow: 'hidden',
      backgroundColor: theme.cardBorder,
      gap: 2,
    },
    legendWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendDot: { width: 9, height: 9, borderRadius: 5 },
    legendText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    corrList: { gap: 8 },
    corrRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 10,
      borderRadius: 14,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    corrLabel: { fontSize: 13.5, fontWeight: '700', color: theme.textPrimary },
    corrSub: { fontSize: 11.5, color: theme.textSecondary },
    deltaPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    deltaText: { fontSize: 12.5, fontWeight: '800' },
    emptyText: { fontSize: 12.5, lineHeight: 18, color: theme.textMuted },
    resetBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: 'rgba(229, 115, 115, 0.35)',
      backgroundColor: 'rgba(229, 115, 115, 0.1)',
    },
    resetText: { fontSize: 13, fontWeight: '700', color: '#E57373' },
  });
