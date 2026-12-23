import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme } from '../../context/theme-context';

interface HydrationStatsCardProps {
  stats: {
    streak: number;
    avgMl: number;
    bestDayMl: number;
    last7Days: { label: string; totalMl: number; targetMl: number }[];
  };
  currentTargetMl: number;
  onApplyTarget: (nextTargetMl: number) => void;
}

export function HydrationStatsCard({
  stats,
  currentTargetMl,
  onApplyTarget,
}: HydrationStatsCardProps) {
  const { theme } = useNinjaTheme();
  const isDark = theme.isDark;
  const cardBg = isDark ? theme.glassSurface ?? theme.card : '#FFFFFF';
  const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
  const ink = isDark ? theme.textPrimary : '#4A3B52';
  const muted = isDark ? theme.textSecondary : '#6B5B73';

  const [calcOpen, setCalcOpen] = useState(false);
  const [weightKg, setWeightKg] = useState('65');
  const [workout, setWorkout] = useState(false);
  const [hotWeather, setHotWeather] = useState(false);

  const computedGoal =
    Math.round((Math.max(30, parseFloat(weightKg) || 65) * 35 + (workout ? 500 : 0) + (hotWeather ? 300 : 0)) / 50) *
    50;

  const maxBar = Math.max(
    currentTargetMl,
    ...stats.last7Days.map((d) => d.totalMl),
    2000
  );

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
      <View style={styles.headRow}>
        <Text style={[styles.title, { color: ink }]}>7-Day Hydration Trend</Text>
        <TouchableOpacity
          style={[styles.calcPill, { backgroundColor: isDark ? theme.primarySoft : '#E0F2FE' }]}
          onPress={() => setCalcOpen(true)}
        >
          <Ionicons name="calculator-outline" size={13} color="#0369A1" />
          <Text style={[styles.calcText, { color: isDark ? '#7DD3FC' : '#0369A1' }]}>
            Goal Calc
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statRow}>
        {[
          { label: 'Streak', val: `${stats.streak}d` },
          { label: '7d Avg', val: `${(stats.avgMl / 1000).toFixed(1)}L` },
          { label: 'Best', val: `${(stats.bestDayMl / 1000).toFixed(1)}L` },
        ].map((s) => (
          <View
            key={s.label}
            style={[
              styles.statBox,
              { backgroundColor: isDark ? theme.surface : '#FFF8F0', borderColor: borderCol },
            ]}
          >
            <Text style={[styles.statVal, { color: ink }]}>{s.val}</Text>
            <Text style={[styles.statLbl, { color: muted }]}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.barsRow}>
        {stats.last7Days.map((d, idx) => {
          const hPct = Math.max(6, Math.round((d.totalMl / maxBar) * 100));
          const hit = d.totalMl >= d.targetMl && d.targetMl > 0;
          return (
            <View key={`${d.label}_${idx}`} style={styles.barCol}>
              <View style={[styles.barTrack, { backgroundColor: isDark ? theme.surface : '#EFE7FA' }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${hPct}%`,
                      backgroundColor: hit ? '#F59E0B' : d.totalMl > 0 ? '#60A5FA' : 'transparent',
                    },
                  ]}
                />
              </View>
              <Text style={[styles.barDay, { color: muted }]}>{d.label}</Text>
            </View>
          );
        })}
      </View>

      {calcOpen && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setCalcOpen(false)}>
          <View style={styles.overlay}>
            <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setCalcOpen(false)} />
            <View style={[styles.sheet, { backgroundColor: isDark ? theme.bg : '#FFF8F0', borderColor: borderCol }]}>
              <View style={styles.handle} />
              <Text style={[styles.sheetTitle, { color: ink }]}>Daily Water Goal Calculator</Text>
              <Text style={[styles.sheetSub, { color: muted }]}>Weight (kg) × 35ml + activity &amp; climate</Text>

              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: cardBg, borderColor: borderCol, color: ink },
                ]}
                value={weightKg}
                onChangeText={setWeightKg}
                keyboardType="numeric"
                placeholder="Body weight in kg"
                placeholderTextColor={muted}
              />

              <View style={[styles.toggleRow, { backgroundColor: cardBg, borderColor: borderCol }]}>
                <Text style={[styles.toggleLbl, { color: ink }]}>Workout Day (+500ml)</Text>
                <Switch value={workout} onValueChange={setWorkout} />
              </View>
              <View style={[styles.toggleRow, { backgroundColor: cardBg, borderColor: borderCol }]}>
                <Text style={[styles.toggleLbl, { color: ink }]}>Hot Weather (+300ml)</Text>
                <Switch value={hotWeather} onValueChange={setHotWeather} />
              </View>

              <Text style={[styles.result, { color: '#0284C7' }]}>
                Recommended: {computedGoal} ml / day
              </Text>

              <TouchableOpacity
                style={styles.applyBtn}
                onPress={() => {
                  onApplyTarget(computedGoal);
                  setCalcOpen(false);
                }}
              >
                <Text style={styles.applyText}>Apply {computedGoal} ml Goal</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 11,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 15.5, fontWeight: '800' },
  calcPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  calcText: { fontSize: 11, fontWeight: '800' },
  statRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    borderRadius: 15,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: 'center',
    gap: 1,
  },
  statVal: { fontSize: 16, fontWeight: '900' },
  statLbl: { fontSize: 10, fontWeight: '700' },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 60,
    gap: 6,
  },
  barCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  barTrack: { flex: 1, width: '68%', borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 6 },
  barDay: { fontSize: 10, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    padding: 20,
    gap: 10,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D8CFC5' },
  sheetTitle: { fontSize: 18, fontWeight: '900' },
  sheetSub: { fontSize: 12 },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '700',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  toggleLbl: { fontSize: 13.5, fontWeight: '700' },
  result: { fontSize: 16, fontWeight: '900', textAlign: 'center', marginTop: 4 },
  applyBtn: {
    backgroundColor: '#0EA5E9',
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
  },
  applyText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
});
