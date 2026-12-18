import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import {
  getAlarmStatsAndCalendar,
  type AlarmHistoryStats,
} from '../../services/alarms/alarm-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export default function AlarmHistoryScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/alarms' });
  const [stats, setStats] = useState<AlarmHistoryStats | null>(null);

  useEffect(() => {
    let active = true;
    void getAlarmStatsAndCalendar().then((res) => {
      if (active) setStats(res);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Wake-Up Report &amp; Streaks</Text>
          <Text style={styles.sub}>Real alarm history • No mock metrics</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {stats && (
          <>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>WAKE STREAK</Text>
                <Text style={styles.kpiValue}>🔥 {stats.currentStreak}d</Text>
                <Text style={styles.kpiSub}>Best: {stats.bestStreak}d</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>ON-TIME RATE</Text>
                <Text style={[styles.kpiValue, { color: '#10B981' }]}>{stats.onTimePct}%</Text>
                <Text style={styles.kpiSub}>{stats.completedCount} completed</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>SNOOZES</Text>
                <Text style={[styles.kpiValue, { color: '#F59E0B' }]}>{stats.snoozedCount}</Text>
                <Text style={styles.kpiSub}>Emergency: {stats.emergencyCount}</Text>
              </View>
            </View>

            <View style={styles.calendarCard}>
              <Text style={styles.sectionTitle}>{stats.monthLabel} Consistency</Text>
              <View style={styles.weekRow}>
                {WEEKDAYS.map((d) => (
                  <Text key={d} style={styles.weekHead}>
                    {d}
                  </Text>
                ))}
              </View>
              <View style={styles.daysGrid}>
                {stats.calendarCells.map((cell, idx) => {
                  if (!cell) {
                    return <View key={`empty_${idx}`} style={styles.dayCell} />;
                  }
                  const bg =
                    cell.status === 'completed'
                      ? '#064E3B'
                      : cell.status === 'snoozed'
                        ? '#451A03'
                        : '#0B1220';
                  const border =
                    cell.status === 'completed'
                      ? '#10B981'
                      : cell.status === 'snoozed'
                        ? '#F59E0B'
                        : '#1E293B';
                  return (
                    <View
                      key={cell.dateKey}
                      style={[styles.dayCell, { backgroundColor: bg, borderColor: border, borderWidth: 1 }]}
                    >
                      <Text style={styles.dayNum}>{cell.dayNumber}</Text>
                    </View>
                  );
                })}
              </View>
              <View style={styles.legendRow}>
                <Text style={styles.legendItem}>🟢 Mission Completed</Text>
                <Text style={styles.legendItem}>🟠 Snoozed / Fallback</Text>
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  body: { padding: 16, gap: 14 },
  kpiGrid: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 22,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 4,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  kpiLabel: { color: theme.textSecondary, fontSize: 10, fontWeight: '800' },
  kpiValue: { color: theme.textPrimary, fontSize: 20, fontWeight: '900' },
  kpiSub: { color: theme.textMuted, fontSize: 11 },
  calendarCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  sectionTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  weekRow: { flexDirection: 'row' },
  weekHead: { flex: 1, textAlign: 'center', color: theme.textMuted, fontSize: 11, fontWeight: '700' },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayCell: {
    width: '12.6%',
    aspectRatio: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  legendRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 6 },
  legendItem: { color: theme.textSecondary, fontSize: 11, fontWeight: '600' },
});
