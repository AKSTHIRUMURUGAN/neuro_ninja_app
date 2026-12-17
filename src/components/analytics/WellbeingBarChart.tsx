import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export interface WellbeingBarPoint {
  key: string;
  label: string;
  value: number;
}

interface WellbeingBarChartProps {
  data: WellbeingBarPoint[];
  selectedIndex?: number;
  onSelectIndex?: (index: number) => void;
  unit?: 'minutes' | 'count';
  hourly?: boolean;
}

function formatAxisLabel(val: number, unit: 'minutes' | 'count'): string {
  if (unit === 'count') return `${val}`;
  if (val >= 60) {
    const h = Math.round((val / 60) * 10) / 10;
    return `${h}h`;
  }
  return `${val}m`;
}

export function WellbeingBarChart({
  data,
  selectedIndex = data.length - 1,
  onSelectIndex,
  unit = 'minutes',
  hourly = false,
}: WellbeingBarChartProps) {
  const styles = useThemedStyles(createStyles);
  const rawMax = Math.max(1, ...data.map((d) => d.value));
  const yMax =
    unit === 'minutes'
      ? Math.max(60, Math.ceil(rawMax / 60) * 60)
      : Math.max(4, Math.ceil(rawMax / 4) * 4);

  const ticks = [yMax, Math.round(yMax * 0.66), Math.round(yMax * 0.33), 0];

  return (
    <View style={styles.container}>
      <View style={styles.chartRow}>
        {/* Bars */}
        <View style={styles.barsArea}>
          {data.map((point, idx) => {
            const isSelected = !hourly && idx === selectedIndex;
            const barH = point.value > 0 ? Math.max(5, Math.round((point.value / yMax) * 96)) : 2;
            const showHourLabel = !hourly || idx % 4 === 0 || idx === 23;
            const displayHour =
              idx === 0 || idx === 12 ? '12' : idx > 12 ? `${idx - 12}` : `${idx}`;
            return (
              <TouchableOpacity
                key={point.key}
                disabled={!onSelectIndex}
                onPress={() => onSelectIndex?.(idx)}
                activeOpacity={0.75}
                style={[styles.barCol, hourly && styles.barColHourly]}
              >
                <View
                  style={[
                    styles.barFill,
                    hourly ? styles.barFillHourly : styles.barFillDaily,
                    {
                      height: barH,
                      backgroundColor:
                        point.value === 0
                          ? '#1E293B'
                          : isSelected || hourly
                          ? '#10B981'
                          : 'rgba(16, 185, 129, 0.35)',
                    },
                  ]}
                />
                <Text style={[styles.barLabel, isSelected && styles.barLabelActive]}>
                  {hourly ? (showHourLabel ? displayHour : '·') : point.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Right Y-Axis Ticks (Digital Wellbeing style) */}
        <View style={styles.yAxis}>
          {ticks.map((t, i) => (
            <Text key={i} style={styles.yTick}>
              {formatAxisLabel(t, unit)}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: 6,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 124,
  },
  barsArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 120,
    paddingRight: 8,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  barColHourly: {
    flex: 1,
  },
  barFill: {
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  barFillDaily: {
    width: 24,
  },
  barFillHourly: {
    width: 7,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  barLabel: {
    color: theme.textMuted,
    fontSize: 10.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    marginTop: 6,
  },
  barLabelActive: {
    color: theme.primary,
    fontWeight: '800',
  },
  yAxis: {
    width: 34,
    height: 104,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingBottom: 18,
  },
  yTick: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
