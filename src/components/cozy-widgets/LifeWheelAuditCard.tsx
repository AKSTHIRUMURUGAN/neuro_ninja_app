import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

const SPOKES = [
  { key: 'health', label: 'Health' },
  { key: 'career', label: 'Career' },
  { key: 'money', label: 'Money' },
  { key: 'mind', label: 'Mind' },
  { key: 'growth', label: 'Growth' },
  { key: 'relations', label: 'Relations' },
  { key: 'fun', label: 'Fun' },
  { key: 'space', label: 'Space' },
] as const;

type SpokeKey = (typeof SPOKES)[number]['key'];
type ScoreMap = Record<SpokeKey, number>;

const DEFAULT_SCORES: ScoreMap = {
  health: 7,
  career: 7,
  money: 6,
  mind: 7,
  growth: 8,
  relations: 6,
  fun: 5,
  space: 7,
};

const STORAGE_KEY = '@nn_mobile_life_wheel_v1';

export function LifeWheelAuditCard() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [scores, setScores] = useState<ScoreMap>(DEFAULT_SCORES);

  useEffect(() => {
    void AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (!raw) return;
      try {
        setScores((prev) => ({ ...prev, ...(JSON.parse(raw) as Partial<ScoreMap>) }));
      } catch {}
    });
  }, []);

  const stepScore = (key: SpokeKey, delta: number) => {
    void Haptics.selectionAsync();
    setScores((prev) => {
      const nextVal = Math.max(1, Math.min(10, prev[key] + delta));
      const next = { ...prev, [key]: nextVal };
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const weakest = useMemo(
    () => [...SPOKES].sort((a, b) => scores[a.key] - scores[b.key])[0],
    [scores]
  );

  const avg = useMemo(() => {
    const sum = SPOKES.reduce((acc, s) => acc + scores[s.key], 0);
    return (sum / SPOKES.length).toFixed(1);
  }, [scores]);

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.kicker}>MONTHLY LIFE AUDIT</Text>
          <Text style={styles.title}>Wheel of Life</Text>
        </View>
        <View style={styles.avgBadge}>
          <Text style={styles.avgText}>{avg} / 10</Text>
        </View>
      </View>

      {/* 8-Spoke SVG Radar Chart */}
      <View style={{ alignItems: 'center', paddingVertical: 4 }}>
        <Svg width={210} height={210} viewBox="0 0 210 210">
          {[2, 4, 6, 8, 10].map((ring) => (
            <Circle
              key={ring}
              cx={105}
              cy={105}
              r={(ring / 10) * 74}
              fill="none"
              stroke={theme.cardBorder}
              strokeWidth={1}
            />
          ))}
          {SPOKES.map((s, idx) => {
            const angle = (idx / SPOKES.length) * Math.PI * 2 - Math.PI / 2;
            const x2 = 105 + Math.cos(angle) * 74;
            const y2 = 105 + Math.sin(angle) * 74;
            const lx = 105 + Math.cos(angle) * 90;
            const ly = 105 + Math.sin(angle) * 90;
            return (
              <React.Fragment key={s.key}>
                <Line x1={105} y1={105} x2={x2} y2={y2} stroke={theme.cardBorder} strokeWidth={1} />
                <SvgText
                  x={lx}
                  y={ly + 3}
                  fontSize="9"
                  fontWeight="700"
                  fill={theme.textSecondary}
                  textAnchor="middle"
                >
                  {s.label}
                </SvgText>
              </React.Fragment>
            );
          })}
          <Polygon
            points={SPOKES.map((s, idx) => {
              const angle = (idx / SPOKES.length) * Math.PI * 2 - Math.PI / 2;
              const r = (scores[s.key] / 10) * 74;
              return `${(105 + Math.cos(angle) * r).toFixed(1)},${(105 + Math.sin(angle) * r).toFixed(1)}`;
            }).join(' ')}
            fill={`${theme.primary}38`}
            stroke={theme.primary}
            strokeWidth={2}
          />
        </Svg>
      </View>

      <View style={styles.grid}>
        {SPOKES.map((s) => {
          const val = scores[s.key];
          return (
            <View key={s.key} style={styles.spokeBox}>
              <View style={styles.spokeTop}>
                <Text style={styles.spokeLabel}>{s.label}</Text>
                <Text style={styles.spokeVal}>{val}/10</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${val * 10}%` }]} />
              </View>
              <View style={styles.stepperRow}>
                <TouchableOpacity onPress={() => stepScore(s.key, -1)} style={styles.stepBtn}>
                  <Ionicons name="remove" size={14} color={theme.textSecondary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => stepScore(s.key, 1)} style={styles.stepBtn}>
                  <Ionicons name="add" size={14} color={theme.primary} />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.focusBox}>
        <View style={{ flex: 1 }}>
          <Text style={styles.focusLabel}>
            LOWEST AREA: {weakest.label.toUpperCase()} ({scores[weakest.key]}/10)
          </Text>
          <Text style={styles.focusSub}>
            Add 1 tiny daily habit to lift your {weakest.label.toLowerCase()} balance.
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/habits' as any)}
          style={styles.focusBtn}
        >
          <Text style={styles.focusBtnText}>+ Habit</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 16, marginBottom: 14, gap: 12 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    title: { fontSize: 18, fontWeight: '900', color: theme.textPrimary, marginTop: 2 },
    avgBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: `${theme.primary}1E`,
    },
    avgText: { fontSize: 12, fontWeight: '800', color: theme.primary },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    spokeBox: {
      width: '48%',
      borderRadius: 12,
      padding: 10,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 6,
    },
    spokeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    spokeLabel: { fontSize: 12, fontWeight: '800', color: theme.textPrimary },
    spokeVal: { fontSize: 11.5, fontWeight: '800', color: theme.primary },
    barTrack: { height: 5, borderRadius: 999, backgroundColor: theme.bg, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: 999, backgroundColor: theme.primary },
    stepperRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
    stepBtn: {
      flex: 1,
      height: 24,
      borderRadius: 8,
      backgroundColor: theme.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    focusBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderRadius: 14,
      padding: 12,
      backgroundColor: `${theme.primary}14`,
      borderWidth: 1,
      borderColor: `${theme.primary}38`,
    },
    focusLabel: { fontSize: 10.5, fontWeight: '800', color: theme.primary },
    focusSub: { fontSize: 11.5, color: theme.textSecondary, marginTop: 2 },
    focusBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    focusBtnText: { fontSize: 11.5, fontWeight: '800', color: theme.primaryText },
  });
