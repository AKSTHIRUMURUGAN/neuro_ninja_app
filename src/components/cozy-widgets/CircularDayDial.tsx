import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';

export interface DialBlock {
  label: string;
  startHour: number; // 0..24
  endHour: number;
  isCurrent?: boolean;
  color?: string;
}

interface CircularDayDialProps {
  size?: number;
  currentTitle: string;
  remainingText: string;
  blocks?: DialBlock[];
  onPress?: () => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

const DEFAULT_BLOCKS: DialBlock[] = [
  { label: 'Morning', startHour: 6, endHour: 8 },
  { label: 'Deep work', startHour: 9, endHour: 12, isCurrent: true },
  { label: 'Study', startHour: 14, endHour: 16 },
  { label: 'Wind down', startHour: 21, endHour: 22.5 },
];

export function CircularDayDial({
  size = 168,
  currentTitle,
  remainingText,
  blocks = DEFAULT_BLOCKS,
  onPress,
}: CircularDayDialProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const stroke = size >= 140 ? 14 : 9;
  const radius = (size - stroke - 8) / 2;
  const cx = size / 2;
  const cy = size / 2;

  const content = (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Circle
          cx={cx}
          cy={cy}
          r={radius}
          stroke={`${theme.textMuted}28`}
          strokeWidth={stroke}
          fill="none"
        />
        {blocks.map((b, idx) => {
          const startA = (b.startHour / 24) * 360;
          const endA = (b.endHour / 24) * 360;
          const col = b.isCurrent ? theme.primary : b.color || `${theme.accent}99`;
          return (
            <Path
              key={`${b.label}_${idx}`}
              d={describeArc(cx, cy, radius, startA, endA)}
              stroke={col}
              strokeWidth={b.isCurrent ? stroke + 2 : stroke}
              strokeLinecap="round"
              fill="none"
            />
          );
        })}
      </Svg>
      <View style={styles.center}>
        <Text style={[styles.nowLabel, size < 120 && { fontSize: 9 }]}>NOW</Text>
        <Text
          style={[styles.title, size < 120 && { fontSize: 11 }]}
          numberOfLines={1}
        >
          {currentTitle}
        </Text>
        <Text style={[styles.sub, size < 120 && { fontSize: 9.5 }]} numberOfLines={1}>
          {remainingText}
        </Text>
      </View>
    </View>
  );

  if (!onPress) return content;
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
      {content}
    </TouchableOpacity>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    center: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
    },
    nowLabel: {
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1,
      color: theme.primary,
    },
    title: {
      fontSize: 14,
      fontWeight: '800',
      color: theme.textPrimary,
      marginTop: 2,
      textAlign: 'center',
    },
    sub: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.textSecondary,
      marginTop: 1,
    },
  });
