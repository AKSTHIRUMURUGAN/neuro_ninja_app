import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface HabitScoreGaugeProps {
  score: number; // 0 to 100
  title?: string;
  size?: number;
}

export default function HabitScoreGauge({
  score,
  title = 'Habit score',
  size = 170,
}: HabitScoreGaugeProps) {
  const styles = useThemedStyles(createStyles);
  const safeScore = Math.min(100, Math.max(0, Math.round(score)));
  const strokeWidth = 14;

  // Rotation angle for progress (0 - 360 deg)
  const angle = (safeScore / 100) * 360;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.dot} />
        <Text style={styles.title}>{title}</Text>
      </View>

      <View style={[styles.gaugeContainer, { width: size, height: size }]}>
        {/* Background full track ring */}
        <View
          style={[
            styles.baseRing,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: strokeWidth,
            },
          ]}
        />

        {/* Dynamic Rotational Arcs */}
        {safeScore > 0 && (
          <View
            style={[
              styles.arcLayer,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: strokeWidth,
                borderColor: 'transparent',
                borderTopColor: '#EC4899',
                borderRightColor: angle > 90 ? '#EC4899' : 'transparent',
                borderBottomColor: angle > 180 ? '#EC4899' : 'transparent',
                borderLeftColor: angle > 270 ? '#EC4899' : 'transparent',
                transform: [{ rotate: `${angle <= 90 ? angle : 0}deg` }],
              },
            ]}
          />
        )}

        {/* Center score typography */}
        <View style={styles.centerTextContainer}>
          <Text style={styles.scoreText}>{safeScore}</Text>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  card: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 16,
    alignItems: 'center',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EC4899',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.textPrimary,
    letterSpacing: 0.2,
  },
  gaugeContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginVertical: 6,
  },
  baseRing: {
    borderColor: theme.cardBorder,
    position: 'absolute',
  },
  arcLayer: {
    position: 'absolute',
  },
  centerTextContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreText: {
    fontSize: 42,
    fontWeight: '900',
    color: theme.textPrimary,
  },
});
