import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface ReadinessScoreCardProps {
  steps: number;
  goalSteps: number;
  waterMl: number;
  restingHr?: number;
  sleepMinutes?: number;
  sourceLabel: string;
  onPressDevices: () => void;
}

export function ReadinessScoreCard({
  steps,
  goalSteps,
  waterMl,
  restingHr,
  sleepMinutes,
  sourceLabel,
  onPressDevices,
}: ReadinessScoreCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  // Calm weighted score (0-100) using available signals
  const stepPart = Math.min(1, steps / Math.max(1, goalSteps)) * 35;
  const waterPart = Math.min(1, waterMl / 2500) * 25;
  const sleepPart =
    sleepMinutes !== undefined ? Math.min(1, sleepMinutes / 450) * 25 : 15;
  const hrPart =
    restingHr !== undefined
      ? restingHr <= 65
        ? 15
        : restingHr <= 78
          ? 11
          : 7
      : 10;
  const score = Math.round(stepPart + waterPart + sleepPart + hrPart);

  const label =
    score >= 80 ? 'Peak Readiness' : score >= 55 ? 'Balanced' : 'Gentle Recovery';
  const accent =
    score >= 80 ? '#10B981' : score >= 55 ? '#0EA5E9' : '#F59E0B';

  return (
    <View style={styles.card}>
      <View
        style={[
          styles.ring,
          {
            borderColor: accent,
            backgroundColor: hexToRgba(accent, theme.isDark ? 0.16 : 0.1),
          },
        ]}
      >
        <Text style={[styles.scoreNum, { color: accent }]}>{score}</Text>
        <Text style={styles.scoreCap}>READY</Text>
      </View>

      <View style={styles.infoCol}>
        <View style={styles.topRow}>
          <Text style={styles.title}>{label}</Text>
          <TouchableOpacity style={styles.srcPill} onPress={onPressDevices}>
            <Ionicons name="watch-outline" size={11} color={theme.primary} />
            <Text style={styles.srcText}>{sourceLabel}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.sub}>
          {restingHr ? `${restingHr} bpm resting · ` : ''}
          {sleepMinutes ? `${Math.round((sleepMinutes / 60) * 10) / 10}h sleep · ` : ''}
          {Math.round((waterMl / 1000) * 10) / 10}L water
        </Text>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
      marginBottom: 8,
    },
    ring: {
      width: 56,
      height: 56,
      borderRadius: 28,
      borderWidth: 3,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scoreNum: { fontSize: 18, fontWeight: '900', lineHeight: 20 },
    scoreCap: { fontSize: 7.5, fontWeight: '800', letterSpacing: 0.7, color: theme.textMuted },
    infoCol: { flex: 1, gap: 3 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    title: { fontSize: 14.5, fontWeight: '800', color: theme.textPrimary },
    sub: { fontSize: 11.5, color: theme.textMuted, fontWeight: '600' },
    srcPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.2 : 0.1),
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.3),
    },
    srcText: { fontSize: 9.5, fontWeight: '800', color: theme.primary },
  });
