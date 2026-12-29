import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { useNinjaTheme } from '@/context/theme-context';

interface YearTreeSceneProps {
  activeMonthsCount: number;
  milestonesCount: number;
}

const FOLIAGE = [
  { cx: 110, cy: 102, r: 22 },
  { cx: 88, cy: 112, r: 19 },
  { cx: 132, cy: 112, r: 19 },
  { cx: 74, cy: 96, r: 18 },
  { cx: 146, cy: 96, r: 18 },
  { cx: 95, cy: 84, r: 20 },
  { cx: 125, cy: 84, r: 20 },
  { cx: 110, cy: 66, r: 22 },
  { cx: 66, cy: 114, r: 15 },
  { cx: 154, cy: 114, r: 15 },
  { cx: 84, cy: 68, r: 16 },
  { cx: 136, cy: 68, r: 16 },
];

const BLOSSOMS = [
  { cx: 102, cy: 76 },
  { cx: 122, cy: 92 },
  { cx: 82, cy: 98 },
  { cx: 138, cy: 82 },
  { cx: 112, cy: 56 },
  { cx: 94, cy: 114 },
];

export function YearTreeScene({ activeMonthsCount, milestonesCount }: YearTreeSceneProps) {
  const { theme } = useNinjaTheme();
  const clampedMonths = Math.max(0, Math.min(12, activeMonthsCount));
  const clampedBlossoms = Math.max(0, Math.min(BLOSSOMS.length, milestonesCount));

  return (
    <View style={styles.wrap}>
      <Svg width={180} height={150} viewBox="0 0 220 190">
        <Ellipse cx={110} cy={176} rx={72} ry={10} fill={theme.accent} opacity={0.16} />
        <Path
          d="M 103 176 Q 106 138 105 104 L 115 104 Q 114 138 117 176 Z"
          fill="#92400e"
          opacity={0.55}
        />
        {FOLIAGE.slice(0, clampedMonths).map((c, idx) => (
          <Circle
            key={idx}
            cx={c.cx}
            cy={c.cy}
            r={c.r}
            fill={theme.accent}
            opacity={idx % 2 === 0 ? 0.65 : 0.42}
          />
        ))}
        {clampedMonths === 0 && (
          <G>
            <Ellipse cx={102} cy={100} rx={8} ry={4} rotation={-28} origin="102, 100" fill={theme.accent} />
            <Ellipse cx={118} cy={100} rx={8} ry={4} rotation={28} origin="118, 100" fill={theme.accent} />
          </G>
        )}
        {BLOSSOMS.slice(0, clampedBlossoms).map((b, idx) => (
          <Circle key={idx} cx={b.cx} cy={b.cy} r={4.2} fill="#fbbf24" />
        ))}
      </Svg>
      <Text style={[styles.caption, { color: theme.textMuted }]}>
        {clampedMonths} active mo · {milestonesCount} blossoms
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', marginTop: 4 },
  caption: { fontSize: 11, fontWeight: '600' },
});
