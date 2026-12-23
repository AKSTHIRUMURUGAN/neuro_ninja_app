import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme } from '../../context/theme-context';

interface CozyMacroFuelCardProps {
  totalCalories: number;
  calorieGoal: number;
  totalProtein: number;
  proteinGoal: number;
  totalCarbs: number;
  carbsGoal?: number;
  totalFats: number;
  fatsGoal?: number;
  onLogMeal: () => void;
}

export function CozyMacroFuelCard({
  totalCalories,
  calorieGoal,
  totalProtein,
  proteinGoal,
  totalCarbs,
  carbsGoal = 220,
  totalFats,
  fatsGoal = 70,
  onLogMeal,
}: CozyMacroFuelCardProps) {
  const { theme } = useNinjaTheme();
  const isDark = theme.isDark;
  const cardBg = isDark ? theme.glassSurface ?? theme.card : '#FFFFFF';
  const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
  const ink = isDark ? theme.textPrimary : '#4A3B52';
  const muted = isDark ? theme.textSecondary : '#6B5B73';

  const calGoal = Math.max(1, calorieGoal || 2150);
  const calPct = totalCalories / calGoal;
  const isFull = calPct >= 1 && calPct <= 1.1;
  const isOver = calPct > 1.1;
  const remaining = Math.max(0, Math.round(calGoal - totalCalories));

  const [shimmer, setShimmer] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setShimmer((s) => (s + 0.08) % 1.4);
    }, 80);
    return () => clearInterval(id);
  }, []);

  const kageMood = isOver
    ? 'waving'
    : isFull
      ? 'proud'
      : totalCalories > 0
        ? 'cheering'
        : 'curious';

  const kageLine = isOver
    ? 'Over Fuel — slow down & hydrate'
    : isFull
      ? 'Fuel Complete! Happy full belly'
      : totalCalories > 0
        ? `${remaining} kcal left today`
        : 'Kage is hungry — log your first meal!';

  const bars = [
    {
      label: 'Protein',
      icon: 'flame-outline' as const,
      current: totalProtein,
      goal: Math.max(1, proteinGoal || 120),
      color: isOver ? '#F59E0B' : '#FF6B6B',
      track: isDark ? theme.cardBorder : '#FFEAEA',
    },
    {
      label: 'Carbohydrates',
      icon: 'sunny-outline' as const,
      current: totalCarbs,
      goal: Math.max(1, carbsGoal),
      color: isOver ? '#F59E0B' : '#FFC107',
      track: isDark ? theme.cardBorder : '#FFF6DC',
    },
    {
      label: 'Healthy Fats',
      icon: 'leaf-outline' as const,
      current: totalFats,
      goal: Math.max(1, fatsGoal),
      color: isOver ? '#F59E0B' : '#66BB6A',
      track: isDark ? theme.cardBorder : '#E8F6EA',
    },
  ];

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, { color: ink }]}>MacroFueling Matrix</Text>
          <Text style={[styles.kcal, { color: isDark ? '#FDBA74' : '#C2410C' }]}>
            {Math.round(totalCalories)} / {calGoal} kcal
          </Text>
          <View style={styles.pillRow}>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: isOver
                    ? '#FEF3C7'
                    : isFull
                      ? '#DCFCE7'
                      : isDark
                        ? theme.surface
                        : '#FFF3E6',
                  borderColor: isOver ? '#F59E0B' : isFull ? '#22C55E' : '#FDBA74',
                },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  { color: isOver ? '#B45309' : isFull ? '#15803D' : '#C2410C' },
                ]}
              >
                {isOver ? 'Over Fuel' : isFull ? 'Fuel Complete!' : `${remaining} kcal left`}
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.86}
          style={styles.logBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onLogMeal();
          }}
        >
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.logBtnText}>Log Meal</Text>
        </TouchableOpacity>
      </View>

      {/* Cozy Kage Companion Row */}
      <View
        style={[
          styles.kageRow,
          { backgroundColor: isDark ? theme.surface : '#FFF8F0', borderColor: borderCol },
        ]}
      >
        <Image
          source={resolveMascotSource(kageMood, 100)}
          style={styles.kageImg}
          contentFit="contain"
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.kageNote, { color: ink }]}>{kageLine}</Text>
          <Text style={[styles.kageSub, { color: muted }]}>
            {Math.round(Math.min(200, calPct * 100))}% of daily fuel goal
          </Text>
        </View>
      </View>

      {/* Animated Macro Bars (Exact Layout Preserved) */}
      <View style={styles.barsWrap}>
        {bars.map((b) => {
          const pct = Math.min(100, (b.current / b.goal) * 100);
          return (
            <View key={b.label} style={styles.barItem}>
              <View style={styles.barLabelRow}>
                <View style={styles.nameRow}>
                  <Ionicons name={b.icon} size={14} color={b.color} />
                  <Text style={[styles.barLabel, { color: ink }]}>{b.label}</Text>
                </View>
                <Text style={[styles.barVal, { color: muted }]}>
                  {Math.round(b.current)} / {Math.round(b.goal)}g
                </Text>
              </View>

              <View style={[styles.track, { backgroundColor: b.track }]}>
                <View
                  style={[
                    styles.fill,
                    { width: `${pct}%`, backgroundColor: b.color },
                  ]}
                />
                {pct === 0 && (
                  <View
                    style={[
                      styles.shimmer,
                      { left: `${Math.min(100, shimmer * 100)}%` },
                    ]}
                  />
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 18, fontWeight: '900' },
  kcal: { fontSize: 15.5, fontWeight: '900' },
  pillRow: { flexDirection: 'row', marginTop: 4 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: { fontSize: 10.5, fontWeight: '900' },
  logBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F97316',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
  },
  logBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },
  kageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  kageImg: { width: 46, height: 46 },
  kageNote: { fontSize: 12.5, fontWeight: '800' },
  kageSub: { fontSize: 11, fontWeight: '600' },
  barsWrap: { gap: 11 },
  barItem: { gap: 5 },
  barLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  barLabel: { fontSize: 13.5, fontWeight: '800' },
  barVal: { fontSize: 12, fontWeight: '700' },
  track: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    position: 'relative',
  },
  fill: { height: '100%', borderRadius: 5 },
  shimmer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 38,
    backgroundColor: 'rgba(255,255,255,0.45)',
    borderRadius: 5,
  },
});
