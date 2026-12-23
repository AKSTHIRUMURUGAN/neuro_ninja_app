import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia';
import { useNinjaTheme } from '../../context/theme-context';
import { getCyclePalette } from './cycle-theme';

interface BBTAnimatedChartProps {
  currentTemp: number;
  currentDay: number;
  historyTemps?: number[];
}

export function BBTAnimatedChart({
  currentTemp,
  currentDay,
  historyTemps = [],
}: BBTAnimatedChartProps) {
  const { theme } = useNinjaTheme();
  const c = getCyclePalette(theme);
  const [drawT, setDrawT] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 800);
      setDrawT(1 - Math.pow(1 - p, 3));
      if (p < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [currentTemp, currentDay]);

  const w = 280;
  const h = 76;
  const safeCur = Number.isFinite(currentTemp) ? currentTemp : 36.6;
  const points =
    historyTemps.length >= 2
      ? [...historyTemps.slice(-13), safeCur]
      : [safeCur, safeCur];
  const minT = Math.min(...points) - 0.15;
  const maxT = Math.max(...points) + 0.15;

  const coords = points.map((temp, i) => ({
    x: 12 + (i / (points.length - 1)) * (w - 24),
    y: h - 14 - Math.max(0, Math.min(1, (temp - minT) / (maxT - minT))) * (h - 28),
  }));

  const count = Math.max(2, Math.round(coords.length * Math.max(0.25, drawT)));
  let lineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < count; i += 1) {
    lineD += ` L ${coords[i].x.toFixed(1)} ${coords[i].y.toFixed(1)}`;
  }
  const linePath = Skia.Path.MakeFromSVGString(lineD) ?? lineD;
  const last = coords[count - 1];
  const shifted = currentTemp >= 36.6;

  return (
    <View style={[styles.wrap, { backgroundColor: theme.isDark ? theme.surface : '#FFFBF6', borderColor: c.border }]}>
      <View style={styles.row}>
        <Text style={[styles.lbl, { color: c.muted }]}>7-DAY BBT TREND</Text>
        <Text style={[styles.val, { color: shifted ? '#D46E2A' : '#2B9B64' }]}>
          {(Number.isFinite(currentTemp) ? currentTemp : 36.6).toFixed(1)} °C
        </Text>
      </View>
      <Canvas style={{ width: w, height: h }}>
        <Path
          path={linePath}
          style="stroke"
          strokeWidth={2.5}
          strokeCap="round"
          color={shifted ? '#FB923C' : '#4ADE80'}
        />
        <Circle cx={last.x} cy={last.y} r={6} color={shifted ? 'rgba(251,146,60,0.28)' : 'rgba(74,222,128,0.28)'} />
        <Circle cx={last.x} cy={last.y} r={3.5} color={shifted ? '#D46E2A' : '#2B9B64'} />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    alignItems: 'center',
  },
  row: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  lbl: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.9 },
  val: { fontSize: 12, fontWeight: '900' },
});
