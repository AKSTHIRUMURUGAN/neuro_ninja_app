import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useNinjaTheme } from '@/context/theme-context';
import type { LifeBalanceRing } from '@/types/review';

interface LifeBalanceRingsProps {
  rings: LifeBalanceRing[];
  title?: string;
  subtitle?: string;
}

export function LifeBalanceRings({
  rings,
  title = 'Life balance',
  subtitle = 'The last two weeks',
}: LifeBalanceRingsProps) {
  const { theme } = useNinjaTheme();
  const size = 152;
  const cx = size / 2;
  const cy = size / 2;
  const strokeWidth = 7;
  const gap = 3.5;

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
      <Text style={[styles.title, { color: theme.textPrimary }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: theme.textMuted }]}>{subtitle}</Text>

      <View style={styles.row}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <G rotation={-90} origin={`${cx}, ${cy}`}>
            {rings.map((ring, idx) => {
              const r = size / 2 - strokeWidth / 2 - idx * (strokeWidth + gap) - 2;
              if (r <= 6) return null;
              const circ = 2 * Math.PI * r;
              const pct = Math.max(0, Math.min(100, ring.percent));
              const dashOffset = circ - (pct / 100) * circ;
              return (
                <React.Fragment key={ring.key}>
                  <Circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke={theme.cardBorder}
                    strokeWidth={strokeWidth}
                    opacity={0.45}
                  />
                  <Circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke={ring.color}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={`${circ} ${circ}`}
                    strokeDashoffset={dashOffset}
                  />
                </React.Fragment>
              );
            })}
          </G>
        </Svg>

        <View style={styles.legend}>
          {rings.map((ring) => (
            <View key={ring.key} style={styles.legendRow}>
              <View style={[styles.dot, { backgroundColor: ring.color }]} />
              <Text style={[styles.legendLabel, { color: theme.textPrimary }]} numberOfLines={1}>
                {ring.label}
              </Text>
              <Text style={[styles.legendPct, { color: theme.textMuted }]}>{ring.percent}%</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  legend: {
    flex: 1,
    gap: 8,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
  },
  legendPct: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
