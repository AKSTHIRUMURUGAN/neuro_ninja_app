import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia';
import { Ionicons } from '@expo/vector-icons';
import type { BodyMetric } from '../../services/body/body-types';
import { useNinjaTheme } from '../../context/theme-context';

const GOAL_WEIGHT_KEY = '@neuroninja_goal_weight_kg_v1';

interface WeightTrendHistoryCardProps {
  history: BodyMetric[];
  trend: {
    movingAvgKg: number | null;
    deltaKg: number | null;
    weeklyRateKg: number | null;
    whr: number | null;
    points: { date: string; raw: number; ema: number }[];
  };
  onDeleteMetric: (metricId: string) => void;
}

export function WeightTrendHistoryCard({
  history,
  trend,
  onDeleteMetric,
}: WeightTrendHistoryCardProps) {
  const { theme } = useNinjaTheme();
  const isDark = theme.isDark;
  const cardBg = isDark ? theme.glassSurface ?? theme.card : '#FFFFFF';
  const subBg = isDark ? theme.surface : '#FFF8F0';
  const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
  const ink = isDark ? theme.textPrimary : '#4A3B52';
  const muted = isDark ? theme.textSecondary : '#6B5B73';

  const [goalWeight, setGoalWeight] = useState<number | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [draftGoal, setDraftGoal] = useState('68');

  useEffect(() => {
    void AsyncStorage.getItem(GOAL_WEIGHT_KEY).then((val) => {
      if (!val) return;
      const num = parseFloat(val);
      if (Number.isFinite(num) && num > 25 && num < 250) {
        setGoalWeight(num);
        setDraftGoal(String(num));
      }
    });
  }, []);

  const saveGoal = () => {
    const num = parseFloat(draftGoal);
    if (Number.isFinite(num) && num > 25 && num < 250) {
      setGoalWeight(num);
      void AsyncStorage.setItem(GOAL_WEIGHT_KEY, String(num));
    }
    setEditingGoal(false);
  };

  // Dual Skia Chart (raw + EMA moving average)
  const w = 290;
  const h = 78;
  const pts = trend.points;
  const allVals = pts.flatMap((p) => [p.raw, p.ema]);
  const minV = allVals.length ? Math.min(...allVals) - 0.8 : 50;
  const maxV = allVals.length ? Math.max(...allVals) + 0.8 : 80;
  const span = Math.max(1, maxV - minV);

  const rawCoords = pts.map((p, i) => ({
    x: 12 + (pts.length > 1 ? (i / (pts.length - 1)) * (w - 24) : (w - 24) / 2),
    y: h - 12 - ((p.raw - minV) / span) * (h - 24),
  }));
  const emaCoords = pts.map((p, i) => ({
    x: 12 + (pts.length > 1 ? (i / (pts.length - 1)) * (w - 24) : (w - 24) / 2),
    y: h - 12 - ((p.ema - minV) / span) * (h - 24),
  }));

  let emaD = '';
  if (emaCoords.length >= 2) {
    emaD = `M ${emaCoords[0].x.toFixed(1)} ${emaCoords[0].y.toFixed(1)}`;
    for (let i = 1; i < emaCoords.length; i += 1) {
      emaD += ` L ${emaCoords[i].x.toFixed(1)} ${emaCoords[i].y.toFixed(1)}`;
    }
  }
  const emaPath = emaD ? Skia.Path.MakeFromSVGString(emaD) : null;
  const latestKg = history[0]?.weightKg;
  const remaining =
    goalWeight !== null && latestKg !== undefined
      ? Math.round((latestKg - goalWeight) * 10) / 10
      : null;

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
      <View style={styles.headRow}>
        <Text style={[styles.title, { color: ink }]}>Weight Trend &amp; History</Text>
        <TouchableOpacity
          style={[styles.goalPill, { backgroundColor: subBg, borderColor: borderCol }]}
          onPress={() => setEditingGoal((p) => !p)}
        >
          <Ionicons name="flag-outline" size={12} color="#059669" />
          <Text style={styles.goalText}>
            {goalWeight ? `Goal ${goalWeight} kg` : 'Set Goal'}
          </Text>
        </TouchableOpacity>
      </View>

      {editingGoal && (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput
            style={[styles.input, { flex: 1, backgroundColor: subBg, borderColor: borderCol, color: ink }]}
            value={draftGoal}
            onChangeText={setDraftGoal}
            keyboardType="numeric"
            placeholder="Target weight (kg)"
            placeholderTextColor={muted}
          />
          <TouchableOpacity style={styles.saveBtn} onPress={saveGoal}>
            <Text style={styles.saveText}>Save</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Happy Scale Style Trend Pills */}
      <View style={styles.statRow}>
        <View style={[styles.statBox, { backgroundColor: subBg, borderColor: borderCol }]}>
          <Text style={[styles.statVal, { color: ink }]}>
            {trend.movingAvgKg !== null ? `${trend.movingAvgKg} kg` : '--'}
          </Text>
          <Text style={[styles.statLbl, { color: muted }]}>Moving Avg</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: subBg, borderColor: borderCol }]}>
          <Text style={[styles.statVal, { color: ink }]}>
            {trend.deltaKg !== null
              ? `${trend.deltaKg > 0 ? '+' : ''}${trend.deltaKg} kg`
              : '--'}
          </Text>
          <Text style={[styles.statLbl, { color: muted }]}>Last Delta</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: subBg, borderColor: borderCol }]}>
          <Text style={[styles.statVal, { color: ink }]}>
            {trend.whr !== null
              ? `${trend.whr}`
              : trend.weeklyRateKg !== null
                ? `${trend.weeklyRateKg > 0 ? '+' : ''}${trend.weeklyRateKg}/wk`
                : '--'}
          </Text>
          <Text style={[styles.statLbl, { color: muted }]}>
            {trend.whr !== null ? 'WHR Ratio' : 'Rate / wk'}
          </Text>
        </View>
      </View>

      {remaining !== null && (
        <Text style={[styles.remainNote, { color: muted }]}>
          {Math.abs(remaining) <= 0.2
            ? 'Goal weight reached!'
            : `${Math.abs(remaining)} kg ${remaining > 0 ? 'above' : 'below'} goal`}
        </Text>
      )}

      {/* Dual Skia Moving-Average Chart */}
      {pts.length >= 2 && (
        <View style={[styles.chartBox, { backgroundColor: subBg, borderColor: borderCol }]}>
          <Canvas style={{ width: w, height: h }}>
            {rawCoords.map((p, i) => (
              <Circle key={i} cx={p.x} cy={p.y} r={3} color="rgba(148, 163, 184, 0.7)" />
            ))}
            {emaPath && (
              <Path
                path={emaPath}
                style="stroke"
                strokeWidth={2.5}
                strokeCap="round"
                color="#10B981"
              />
            )}
          </Canvas>
        </View>
      )}

      {/* Recent Weigh-Ins */}
      {history.length === 0 ? (
        <Text style={[styles.empty, { color: muted }]}>
          Log your first weigh-in above to unlock Happy Scale moving-average trends.
        </Text>
      ) : (
        <View style={{ gap: 7 }}>
          {history.slice(0, 6).map((m) => (
            <View
              key={m.metricId}
              style={[styles.histRow, { backgroundColor: subBg, borderColor: borderCol }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.histTitle, { color: ink }]}>
                  {m.weightKg} kg{m.bmi ? ` · BMI ${m.bmi}` : ''}
                </Text>
                <Text style={[styles.histSub, { color: muted }]}>
                  {m.date}
                  {m.waistCm ? ` · Waist ${m.waistCm}cm` : ''}
                </Text>
              </View>
              <TouchableOpacity
                hitSlop={8}
                onPress={() => onDeleteMetric(m.metricId)}
                style={{ padding: 4 }}
              >
                <Ionicons name="trash-outline" size={16} color="#E15B64" />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 11 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 16, fontWeight: '800' },
  goalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  goalText: { fontSize: 11, fontWeight: '800', color: '#059669' },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
    fontWeight: '700',
  },
  saveBtn: { backgroundColor: '#10B981', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  saveText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12.5 },
  statRow: { flexDirection: 'row', gap: 7 },
  statBox: { flex: 1, borderRadius: 15, borderWidth: 1, paddingVertical: 9, alignItems: 'center', gap: 2 },
  statVal: { fontSize: 14, fontWeight: '900' },
  statLbl: { fontSize: 9.5, fontWeight: '700' },
  remainNote: { fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  chartBox: { borderRadius: 16, borderWidth: 1, alignItems: 'center', paddingVertical: 6 },
  empty: { fontSize: 12, fontStyle: 'italic' },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  histTitle: { fontSize: 13, fontWeight: '800' },
  histSub: { fontSize: 11 },
});
