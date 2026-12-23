import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme } from '../../context/theme-context';

interface MacroTrendStatsCardProps {
  stats: {
    avgCalories: number;
    avgProtein: number;
    daysOnTarget: number;
    last7Days: { label: string; calories: number; protein: number }[];
  };
  calorieGoal: number;
  onApplyGoals: (goals: { calorieGoal: number; proteinGoal: number }) => void;
}

export function MacroTrendStatsCard({
  stats,
  calorieGoal,
  onApplyGoals,
}: MacroTrendStatsCardProps) {
  const { theme } = useNinjaTheme();
  const isDark = theme.isDark;
  const cardBg = isDark ? theme.glassSurface ?? theme.card : '#FFFFFF';
  const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
  const ink = isDark ? theme.textPrimary : '#4A3B52';
  const muted = isDark ? theme.textSecondary : '#6B5B73';

  const [calcOpen, setCalcOpen] = useState(false);
  const [weightKg, setWeightKg] = useState('68');
  const [heightCm, setHeightCm] = useState('172');
  const [age, setAge] = useState('25');
  const [goalType, setGoalType] = useState<'lose' | 'maintain' | 'gain'>('maintain');

  // Mifflin-St Jeor balanced baseline * 1.45 moderate activity
  const w = Math.max(35, parseFloat(weightKg) || 68);
  const h = Math.max(120, parseFloat(heightCm) || 172);
  const a = Math.max(14, parseFloat(age) || 25);
  const bmr = 10 * w + 6.25 * h - 5 * a + 5;
  const tdee = bmr * 1.45;
  const adj = goalType === 'lose' ? -400 : goalType === 'gain' ? 300 : 0;
  const recCal = Math.max(1200, Math.round((tdee + adj) / 50) * 50);
  const recPro = Math.round(w * (goalType === 'maintain' ? 1.6 : 1.9));

  const maxBar = Math.max(calorieGoal || 2000, ...stats.last7Days.map((d) => d.calories));

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
      <View style={styles.headRow}>
        <Text style={[styles.title, { color: ink }]}>7-Day Fuel Trend</Text>
        <TouchableOpacity
          style={[styles.calcPill, { backgroundColor: isDark ? theme.surface : '#FFF3E6' }]}
          onPress={() => setCalcOpen(true)}
        >
          <Ionicons name="calculator-outline" size={13} color="#C2410C" />
          <Text style={styles.calcText}>TDEE Calc</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statRow}>
        {[
          { label: 'Avg kcal', val: `${stats.avgCalories}` },
          { label: 'Avg Protein', val: `${stats.avgProtein}g` },
          { label: 'On Target', val: `${stats.daysOnTarget}/7d` },
        ].map((st) => (
          <View
            key={st.label}
            style={[
              styles.statBox,
              { backgroundColor: isDark ? theme.surface : '#FFF8F0', borderColor: borderCol },
            ]}
          >
            <Text style={[styles.statVal, { color: ink }]}>{st.val}</Text>
            <Text style={[styles.statLbl, { color: muted }]}>{st.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.barsRow}>
        {stats.last7Days.map((d, idx) => {
          const hPct = Math.max(6, Math.round((d.calories / maxBar) * 100));
          const over = d.calories > (calorieGoal || 2000) * 1.1;
          return (
            <View key={`${d.label}_${idx}`} style={styles.barCol}>
              <View style={[styles.barTrack, { backgroundColor: isDark ? theme.surface : '#FFF3E6' }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${hPct}%`,
                      backgroundColor: over ? '#F59E0B' : d.calories > 0 ? '#FF7E87' : 'transparent',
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
              <Text style={[styles.sheetTitle, { color: ink }]}>TDEE &amp; Macro Calculator</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                  value={weightKg}
                  onChangeText={setWeightKg}
                  keyboardType="numeric"
                  placeholder="Weight kg"
                  placeholderTextColor={muted}
                />
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                  value={heightCm}
                  onChangeText={setHeightCm}
                  keyboardType="numeric"
                  placeholder="Height cm"
                  placeholderTextColor={muted}
                />
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                  value={age}
                  onChangeText={setAge}
                  keyboardType="numeric"
                  placeholder="Age"
                  placeholderTextColor={muted}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 7 }}>
                {(['lose', 'maintain', 'gain'] as const).map((g) => {
                  const active = goalType === g;
                  return (
                    <TouchableOpacity
                      key={g}
                      onPress={() => setGoalType(g)}
                      style={[
                        styles.goalChip,
                        {
                          backgroundColor: active ? '#F97316' : cardBg,
                          borderColor: active ? '#F97316' : borderCol,
                        },
                      ]}
                    >
                      <Text style={[styles.goalText, { color: active ? '#FFFFFF' : ink }]}>
                        {g.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.result}>
                {recCal} kcal / day · {recPro}g Protein
              </Text>

              <TouchableOpacity
                style={styles.applyBtn}
                onPress={() => {
                  onApplyGoals({ calorieGoal: recCal, proteinGoal: recPro });
                  setCalcOpen(false);
                }}
              >
                <Text style={styles.applyText}>Apply Macro Goals</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 11 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 15.5, fontWeight: '800' },
  calcPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  calcText: { fontSize: 11, fontWeight: '800', color: '#C2410C' },
  statRow: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, borderRadius: 15, borderWidth: 1, paddingVertical: 9, alignItems: 'center', gap: 1 },
  statVal: { fontSize: 15.5, fontWeight: '900' },
  statLbl: { fontSize: 10, fontWeight: '700' },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 60, gap: 6 },
  barCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  barTrack: { flex: 1, width: '68%', borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 6 },
  barDay: { fontSize: 10, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.38)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, padding: 20, gap: 11 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D8CFC5' },
  sheetTitle: { fontSize: 18, fontWeight: '900' },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 10, fontSize: 13.5, fontWeight: '700', textAlign: 'center' },
  goalChip: { flex: 1, paddingVertical: 8, borderRadius: 999, borderWidth: 1, alignItems: 'center' },
  goalText: { fontSize: 11.5, fontWeight: '800' },
  result: { fontSize: 16, fontWeight: '900', color: '#C2410C', textAlign: 'center' },
  applyBtn: { backgroundColor: '#F97316', borderRadius: 999, paddingVertical: 13, alignItems: 'center' },
  applyText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
});
