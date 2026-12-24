import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  deleteVitalReading,
  getVitalReadings,
  getWeeklyHealthTrends,
} from '../../services/health/vitals-service';
import type { VitalReading, VitalReadingKind } from '../../services/health/vitals-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const KIND_META: Record<VitalReadingKind, { label: string; color: string }> = {
  hr: { label: 'Heart Rate', color: '#F43F5E' },
  resting_hr: { label: 'Resting HR', color: '#FB7185' },
  bp: { label: 'Blood Pressure', color: '#F59E0B' },
  spo2: { label: 'SpO₂', color: '#10B981' },
  hrv: { label: 'HRV', color: '#06B6D4' },
  vo2_max: { label: 'VO₂ Max', color: '#8B5CF6' },
  temp_c: { label: 'Body Temp', color: '#F97316' },
  resp_rate: { label: 'Resp. Rate', color: '#38BDF8' },
  weight_extra: { label: 'Body Stat', color: '#8B5CF6' },
};

export function VitalsHistoryView() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [trends, setTrends] = useState<{ date: string; label: string; steps: number; workoutMin: number }[]>([]);
  const [readings, setReadings] = useState<VitalReading[]>([]);

  const load = async () => {
    const [tr, list] = await Promise.all([
      getWeeklyHealthTrends(7).catch(() => []),
      getVitalReadings().catch(() => []),
    ]);
    setTrends(tr);
    setReadings(list);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const maxSteps = Math.max(8000, ...trends.map((d) => d.steps));

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* 7-Day Steps Sparkline Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>7-Day Steps Trend</Text>
        <View style={styles.barsRow}>
          {trends.map((d) => {
            const pct = Math.max(6, Math.round((d.steps / maxSteps) * 100));
            return (
              <View key={d.date} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${pct}%`,
                        backgroundColor: d.steps >= 8000 ? '#10B981' : d.steps > 0 ? theme.primary : 'transparent',
                      },
                    ]}
                  />
                </View>
                <Text style={styles.barLabel}>{d.label}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Chronological Vital Readings Log */}
      <Text style={styles.sectionTitle}>Recent Readings ({readings.length})</Text>
      {readings.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="pulse-outline" size={32} color={theme.textMuted} />
          <Text style={styles.emptyTitle}>No vital logs yet</Text>
          <Text style={styles.emptySub}>
            Log Heart Rate, SpO₂, Blood Pressure, or HRV from the Live Vitals tab.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {readings.slice(0, 30).map((r) => {
            const meta = KIND_META[r.kind] ?? { label: r.kind, color: theme.primary };
            const valText =
              r.kind === 'bp'
                ? `${r.valuePrimary}/${r.valueSecondary ?? 80} ${r.unit}`
                : `${r.valuePrimary} ${r.unit}`;
            return (
              <View key={r.id} style={styles.logRow}>
                <View style={[styles.dot, { backgroundColor: meta.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.logTitle}>
                    {meta.label} · <Text style={{ color: meta.color }}>{valText}</Text>
                  </Text>
                  <Text style={styles.logMeta}>
                    {new Date(r.recordedAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · {r.source}
                  </Text>
                </View>
                <TouchableOpacity
                  hitSlop={8}
                  onPress={async () => {
                    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    await deleteVitalReading(r.id);
                    setReadings((prev) => prev.filter((item) => item.id !== r.id));
                  }}
                >
                  <Ionicons name="trash-outline" size={17} color={theme.danger} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
    card: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 12,
    },
    cardTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    barsRow: { flexDirection: 'row', alignItems: 'flex-end', height: 84, gap: 8 },
    barCol: { flex: 1, alignItems: 'center', height: '100%', gap: 5 },
    barTrack: {
      flex: 1,
      width: '68%',
      borderRadius: 8,
      backgroundColor: theme.surface,
      justifyContent: 'flex-end',
      overflow: 'hidden',
    },
    barFill: { width: '100%', borderRadius: 8 },
    barLabel: { fontSize: 10.5, fontWeight: '800', color: theme.textMuted },
    sectionTitle: { fontSize: 13.5, fontWeight: '900', color: theme.textPrimary, marginTop: 4 },
    emptyCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 28,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      gap: 6,
    },
    emptyTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    emptySub: { fontSize: 12, color: theme.textMuted, textAlign: 'center', lineHeight: 17 },
    logRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      paddingHorizontal: 13,
      paddingVertical: 11,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    dot: { width: 10, height: 10, borderRadius: 5 },
    logTitle: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
    logMeta: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
  });
