import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { deepWorkEngine } from '../../services/focus/deep-work-engine';
import type { DeepWorkSession } from '../../services/focus/deep-work-types';

interface FocusStatsHistorySheetProps {
  visible: boolean;
  dailyGoalMinutes: number;
  onClose: () => void;
}

type StatsSummary = Awaited<ReturnType<typeof deepWorkEngine.getFocusStatsSummary>>;

function fmtMins(m: number): string {
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r > 0 ? `${h}h ${r}m` : `${h}h`;
  }
  return `${m}m`;
}

export function FocusStatsHistorySheet({
  visible,
  dailyGoalMinutes,
  onClose,
}: FocusStatsHistorySheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [tab, setTab] = useState<'stats' | 'history'>('stats');
  const [stats, setStats] = useState<StatsSummary | null>(null);
  const [history, setHistory] = useState<DeepWorkSession[]>([]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void Promise.all([
      deepWorkEngine.getFocusStatsSummary(),
      deepWorkEngine.getRecentSessions(40),
    ]).then(([s, h]) => {
      if (!active) return;
      setStats(s);
      setHistory(h);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const maxDayMin = Math.max(15, ...(stats?.last7DaysMinutes.map((d) => d.minutes) ?? [15]));
  const goalPct = stats
    ? Math.min(100, Math.round((stats.todayMinutes / Math.max(1, dailyGoalMinutes)) * 100))
    : 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>INSIGHTS &amp; LOGS</Text>
              <Text style={styles.title}>Focus Stats &amp; History</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.segment}>
            {(['stats', 'history'] as const).map((t) => {
              const active = tab === t;
              return (
                <TouchableOpacity
                  key={t}
                  style={[styles.segBtn, active && styles.segBtnActive]}
                  onPress={() => setTab(t)}
                >
                  <Text style={[styles.segText, active && styles.segTextActive]}>
                    {t === 'stats' ? 'Statistics & Streaks' : `History (${history.length})`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {tab === 'stats' ? (
            <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
              {/* Today Goal + Streak Banner */}
              <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                  <View>
                    <Text style={styles.heroVal}>{fmtMins(stats?.todayMinutes ?? 0)}</Text>
                    <Text style={styles.heroSub}>
                      Today · {goalPct}% of {fmtMins(dailyGoalMinutes)} goal
                    </Text>
                  </View>
                  <View style={styles.streakBadge}>
                    <Ionicons name="flame" size={16} color="#E09F3E" />
                    <Text style={styles.streakText}>{stats?.currentStreak ?? 0}d streak</Text>
                  </View>
                </View>
                <View style={styles.goalTrack}>
                  <View style={[styles.goalFill, { width: `${goalPct}%` }]} />
                </View>
                <Text style={styles.bestStreakNote}>
                  Best streak: {stats?.bestStreak ?? 0} days
                </Text>
              </View>

              {/* 2x2 Key Metrics */}
              <View style={styles.grid}>
                <View style={styles.tile}>
                  <Text style={styles.tileVal}>{fmtMins(stats?.totalMinutes ?? 0)}</Text>
                  <Text style={styles.tileLbl}>Total Focus</Text>
                </View>
                <View style={styles.tile}>
                  <Text style={styles.tileVal}>{fmtMins(stats?.avgMinutes ?? 0)}</Text>
                  <Text style={styles.tileLbl}>Avg Session</Text>
                </View>
                <View style={styles.tile}>
                  <Text style={styles.tileVal}>{fmtMins(stats?.longestMinutes ?? 0)}</Text>
                  <Text style={styles.tileLbl}>Longest</Text>
                </View>
                <View style={styles.tile}>
                  <Text style={styles.tileVal}>{stats?.completionRate ?? 100}%</Text>
                  <Text style={styles.tileLbl}>Completion</Text>
                </View>
              </View>

              {/* 7-Day Bar Strip */}
              <View style={styles.card}>
                <Text style={styles.sectionLbl}>LAST 7 DAYS</Text>
                <View style={styles.barRow}>
                  {(stats?.last7DaysMinutes ?? []).map((d, i) => {
                    const h = Math.max(6, Math.round((d.minutes / maxDayMin) * 68));
                    return (
                      <View key={i} style={styles.barCol}>
                        <View style={[styles.bar, { height: h, opacity: d.minutes > 0 ? 1 : 0.25 }]} />
                        <Text style={styles.barLbl}>{d.label}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Tag Breakdown */}
              {(stats?.tagBreakdown.length ?? 0) > 0 && (
                <View style={styles.card}>
                  <Text style={styles.sectionLbl}>BY TAG</Text>
                  {stats!.tagBreakdown.map((item) => (
                    <View key={item.tag} style={styles.tagRow}>
                      <Text style={styles.tagName} numberOfLines={1}>{item.tag}</Text>
                      <Text style={styles.tagMin}>{fmtMins(item.minutes)}</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          ) : (
            <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
              {history.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="hourglass-outline" size={32} color={theme.textMuted} />
                  <Text style={styles.emptyText}>No focus sessions yet.</Text>
                </View>
              ) : (
                history.map((s) => {
                  const ok = s.status === 'completed';
                  const mins = Math.max(1, Math.round((s.actualSeconds || s.plannedSeconds) / 60));
                  return (
                    <View key={s.id} style={styles.histRow}>
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: ok ? theme.primary : '#E15B64' },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.histTitle} numberOfLines={1}>
                          {s.intent || 'Deep Focus'}
                        </Text>
                        <Text style={styles.histSub}>
                          {ok ? 'Completed' : 'Interrupted'} · {mins}m ·{' '}
                          {new Date(s.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </Text>
                      </View>
                      {s.distractionsCount > 0 && (
                        <Text style={styles.distBadge}>{s.distractionsCount} distr.</Text>
                      )}
                    </View>
                  );
                })
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 24,
      maxHeight: '86%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segment: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      marginBottom: 12,
      gap: 4,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
    segBtnActive: { backgroundColor: theme.primary },
    segText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    segTextActive: { color: theme.primaryText, fontWeight: '800' },
    body: { gap: 12, paddingBottom: 20 },
    heroCard: {
      backgroundColor: theme.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 16,
      gap: 8,
    },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    heroVal: { fontSize: 28, fontWeight: '900', color: theme.textPrimary },
    heroSub: { fontSize: 12, color: theme.textSecondary, fontWeight: '600' },
    streakBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba('#E09F3E', 0.16),
    },
    streakText: { fontSize: 12, fontWeight: '800', color: '#E09F3E' },
    goalTrack: {
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    goalFill: { height: '100%', backgroundColor: theme.primary, borderRadius: 4 },
    bestStreakNote: { fontSize: 11, color: theme.textMuted, fontWeight: '600' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
    tile: {
      width: '48.2%',
      backgroundColor: theme.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      alignItems: 'center',
      gap: 2,
    },
    tileVal: { fontSize: 20, fontWeight: '900', color: theme.primary },
    tileLbl: { fontSize: 11.5, fontWeight: '700', color: theme.textMuted },
    card: {
      backgroundColor: theme.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 10,
    },
    sectionLbl: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    barRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 88 },
    barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
    bar: { width: 16, borderRadius: 6, backgroundColor: theme.primary },
    barLbl: { fontSize: 10.5, fontWeight: '700', color: theme.textMuted },
    tagRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
    },
    tagName: { fontSize: 13, fontWeight: '700', color: theme.textPrimary, flex: 1 },
    tagMin: { fontSize: 12.5, fontWeight: '800', color: theme.primary },
    histRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
    },
    statusDot: { width: 10, height: 10, borderRadius: 5 },
    histTitle: { fontSize: 13.5, fontWeight: '700', color: theme.textPrimary },
    histSub: { fontSize: 11.5, color: theme.textMuted, marginTop: 1 },
    distBadge: {
      fontSize: 10.5,
      fontWeight: '700',
      color: '#E09F3E',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: hexToRgba('#E09F3E', 0.14),
    },
    emptyBox: { alignItems: 'center', paddingVertical: 36, gap: 8 },
    emptyText: { fontSize: 13.5, color: theme.textMuted, fontWeight: '700' },
  });
