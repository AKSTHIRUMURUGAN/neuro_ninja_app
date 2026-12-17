import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export type DonutMetricMode = 'time' | 'opens' | 'unlocks';

interface DonutSegment {
  name: string;
  minutes: number;
  opens: number;
  color: string;
}

interface WellbeingDonutChartProps {
  totalMinutes: number;
  totalOpens: number;
  unlocksCount: number;
  dayLabel: string;
  topApps: DonutSegment[];
  metricMode?: DonutMetricMode;
  onPressRing?: () => void;
}

export function formatDigitalWellbeingDuration(mins: number, long = false): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (long) {
    if (h > 0 && m > 0) return `${h} hr${h > 1 ? 's' : ''}, ${m} min${m > 1 ? 's' : ''}`;
    if (h > 0) return `${h} hr${h > 1 ? 's' : ''}`;
    return `${m} min${m !== 1 ? 's' : ''}`;
  }
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

const SVG_W = 332;
const SVG_H = 264;
const CX = SVG_W / 2;
const CY = SVG_H / 2;
const RADIUS = 88;
const STROKE = 13;
const LABEL_R = RADIUS + 20;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const safeEnd = Math.min(endAngle, startAngle + 359.6);
  const start = polarToCartesian(cx, cy, r, safeEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = safeEnd - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function truncateLabel(label: string, maxLen = 13): string {
  if (label.length <= maxLen) return label;
  return `${label.slice(0, maxLen - 1)}…`;
}

export function WellbeingDonutChart({
  totalMinutes,
  totalOpens,
  unlocksCount,
  dayLabel,
  topApps,
  metricMode = 'time',
  onPressRing,
}: WellbeingDonutChartProps) {
  const styles = useThemedStyles(createStyles);
  const validTop = topApps.filter((a) => a.minutes > 0).slice(0, 5);
  const sumTop = validTop.reduce((acc, a) => acc + a.minutes, 0);
  const otherMinutes = Math.max(0, totalMinutes - sumTop);

  const segments: DonutSegment[] = [...validTop];
  if (otherMinutes > 0 && segments.length > 0) {
    segments.push({
      name: 'Other',
      minutes: otherMinutes,
      opens: 0,
      color: '#14B8A6',
    });
  }

  const totalForRing = Math.max(
    1,
    segments.reduce((acc, s) => acc + s.minutes, 0)
  );

  const gapDeg = segments.length > 1 ? 3.2 : 0;
  let currentAngle = 0;

  const arcs = segments.map((seg) => {
    const sweep = (seg.minutes / totalForRing) * 360;
    const startAngle = currentAngle + gapDeg / 2;
    const endAngle = Math.max(startAngle + 2, currentAngle + sweep - gapDeg / 2);
    const midAngle = (startAngle + endAngle) / 2;
    currentAngle += sweep;

    const pos = polarToCartesian(CX, CY, LABEL_R, midAngle);
    const rad = ((midAngle - 90) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const textAnchor: 'start' | 'middle' | 'end' =
      cos > 0.22 ? 'start' : cos < -0.22 ? 'end' : 'middle';

    return {
      ...seg,
      sweep,
      path: describeArc(CX, CY, RADIUS, startAngle, endAngle),
      labelX: pos.x,
      labelY: pos.y + 4,
      textAnchor,
    };
  });

  // Simple vertical de-overlap pass for adjacent labels on the same side
  for (let i = 1; i < arcs.length; i++) {
    const prev = arcs[i - 1];
    const curr = arcs[i];
    if (
      prev.textAnchor === curr.textAnchor &&
      Math.abs(prev.labelY - curr.labelY) < 15
    ) {
      curr.labelY = curr.labelY >= prev.labelY ? prev.labelY + 15 : prev.labelY - 15;
    }
  }

  const primaryDisplay =
    metricMode === 'time'
      ? formatDigitalWellbeingDuration(totalMinutes, true)
      : metricMode === 'opens'
      ? `${totalOpens} opens`
      : `${unlocksCount} unlocks`;

  return (
    <View style={styles.wrapper}>
      <TouchableOpacity
        style={styles.ringOuter}
        onPress={onPressRing}
        activeOpacity={0.85}
        accessibilityLabel="View app activity details"
      >
        <Svg width={SVG_W} height={SVG_H}>
          {arcs.length === 0 && (
            <Circle
              cx={CX}
              cy={CY}
              r={RADIUS}
              stroke="#1E293B"
              strokeWidth={STROKE}
              fill="none"
            />
          )}

          {arcs.map((arc) => (
            <Path
              key={`arc_${arc.name}`}
              d={arc.path}
              stroke={arc.color}
              strokeWidth={STROKE}
              strokeLinecap="round"
              fill="none"
            />
          ))}

          {arcs
            .filter((arc) => arc.sweep >= 10)
            .map((arc) => (
              <SvgText
                key={`lbl_${arc.name}`}
                x={arc.labelX}
                y={arc.labelY}
                fill="#CBD5E1"
                fontSize={12}
                fontWeight="600"
                textAnchor={arc.textAnchor}
              >
                {truncateLabel(arc.name)}
              </SvgText>
            ))}
        </Svg>

        <View style={styles.ringCenter} pointerEvents="none">
          <Text style={styles.dayTag}>{dayLabel.toUpperCase()}</Text>
          <Text style={styles.centerValue} adjustsFontSizeToFit numberOfLines={1}>
            {primaryDisplay}
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  ringOuter: {
    width: SVG_W,
    height: SVG_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    width: RADIUS * 1.65,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayTag: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: theme.textSecondary,
    marginBottom: 4,
  },
  centerValue: {
    fontSize: 21,
    fontWeight: '800',
    color: theme.textPrimary,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
});
