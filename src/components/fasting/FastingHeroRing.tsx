import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme } from '../../context/theme-context';
import {
  getActiveAutophagyStage,
  getFastingPalette,
  type FastingModeMeta,
} from './fasting-theme';

interface FastingHeroRingProps {
  elapsedHours: number;
  startTimeIso?: string;
  lastEndedFastIso?: string;
  targetHours: number;
  isActive: boolean;
  protocolLabel?: string;
  selectedMode: FastingModeMeta;
  onStartFast: () => void;
  onBreakFast: () => void;
  onShiftStart?: (deltaMinutes: number) => void;
}

function formatHms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function FastingHeroRing({
  elapsedHours,
  startTimeIso,
  lastEndedFastIso,
  targetHours,
  isActive,
  protocolLabel,
  selectedMode,
  onStartFast,
  onBreakFast,
  onShiftStart,
}: FastingHeroRingProps) {
  const { theme } = useNinjaTheme();
  const c = getFastingPalette(theme);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const liveSeconds =
    isActive && startTimeIso
      ? Math.max(0, (nowMs - new Date(startTimeIso).getTime()) / 1000)
      : elapsedHours * 3600;
  const liveHours = liveSeconds / 3600;
  const stage = getActiveAutophagyStage(liveHours);
  const pct = Math.max(0.01, Math.min(1, liveHours / Math.max(1, targetHours)));

  // Eating Window countdown when NOT fasting (24 - targetHours)
  const eatingWindowHours = Math.max(1, 24 - targetHours);
  const eatingRemainingSec =
    !isActive && lastEndedFastIso
      ? eatingWindowHours * 3600 -
        Math.max(0, (nowMs - new Date(lastEndedFastIso).getTime()) / 1000)
      : 0;

  const [animPct, setAnimPct] = useState(pct);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const from = animPct;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimPct(from + (pct - from) * eased);
      if (t < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pct]);

  const size = 216;
  const stroke = 14;
  const r = (size - stroke - 16) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const sweepDeg = Math.max(2, animPct * 359.2);
  const rad = ((sweepDeg - 90) * Math.PI) / 180;
  const dotX = cx + Math.cos(rad) * r;
  const dotY = cy + Math.sin(rad) * r;
  const arcD = describeArc(cx, cy, r, 0, sweepDeg);
  const arcPath = Skia.Path.MakeFromSVGString(arcD) ?? arcD;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.isDark ? selectedMode.bgDark : selectedMode.bgLight,
          borderColor: theme.isDark ? theme.cardBorder : `${selectedMode.accent}44`,
        },
      ]}
    >
      {/* Top Stage Header */}
      <View style={styles.topRow}>
        <View style={[styles.stageIcon, { backgroundColor: `${stage.accent}22` }]}>
          <Ionicons name={stage.icon} size={18} color={stage.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.stageTitle, { color: c.ink }]}>{stage.title}</Text>
          <Text style={[styles.stageSub, { color: c.muted }]} numberOfLines={1}>
            {stage.kageNote}
          </Text>
        </View>
      </View>

      {/* 216px Skia Fasting Progress Ring */}
      <View style={styles.ringStage}>
        <Canvas style={{ width: size, height: size }}>
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            style="stroke"
            strokeWidth={stroke}
            color={theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.72)'}
          />
          <Path
            path={arcPath}
            style="stroke"
            strokeWidth={stroke}
            strokeCap="round"
            color={stage.accent}
          />
          <Circle cx={dotX} cy={dotY} r={10} color={`${stage.accent}44`} />
          <Circle cx={dotX} cy={dotY} r={6} color="#FFFFFF" />
          <Circle cx={dotX} cy={dotY} r={3.8} color={stage.accent} />
        </Canvas>

        <View style={styles.center}>
          <Text style={[styles.timerBig, { color: c.ink }]}>
            {isActive ? formatHms(liveSeconds) : elapsedHours.toFixed(1)}
          </Text>
          <Text style={[styles.timerUnit, { color: c.muted }]}>
            {isActive ? `${liveHours.toFixed(1)} / ${targetHours}h` : 'hrs'}
          </Text>
          <Text style={[styles.statusSub, { color: stage.accent }]}>
            {isActive
              ? `${protocolLabel ?? selectedMode.label} Active`
              : eatingRemainingSec > 60
                ? `Eating Window · ${formatHms(eatingRemainingSec)}`
                : 'Ready to Fast'}
          </Text>
        </View>

        <Image
          source={resolveMascotSource(stage.kageMood, 100)}
          style={styles.kage}
          contentFit="contain"
        />
      </View>

      {/* Edit Start Time Quick Adjusters (Zero Parity) */}
      {isActive && onShiftStart && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            style={[styles.shiftPill, { borderColor: c.border, backgroundColor: c.card }]}
            onPress={() => onShiftStart(-30)}
          >
            <Text style={[styles.shiftText, { color: c.ink }]}>Started -30m</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.shiftPill, { borderColor: c.border, backgroundColor: c.card }]}
            onPress={() => onShiftStart(-60)}
          >
            <Text style={[styles.shiftText, { color: c.ink }]}>Started -1h</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Bold Mint-Teal Start / Break CTA */}
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          if (isActive) onBreakFast();
          else onStartFast();
        }}
        style={[
          styles.ctaBtn,
          { backgroundColor: isActive ? '#F97316' : '#14B8A6' },
        ]}
      >
        <Ionicons
          name={isActive ? 'stop-circle-outline' : 'play-circle-outline'}
          size={19}
          color="#FFFFFF"
        />
        <Text style={styles.ctaText}>
          {isActive ? 'Break Fast & View Summary' : '+ Start Intermittent Fast'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },
  topRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  stageIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageTitle: { fontSize: 15, fontWeight: '900' },
  stageSub: { fontSize: 11.5, fontWeight: '600' },
  ringStage: {
    width: 216,
    height: 216,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerBig: { fontSize: 34, fontWeight: '900', lineHeight: 38 },
  timerUnit: { fontSize: 12, fontWeight: '800', marginTop: 1 },
  statusSub: { fontSize: 10.5, fontWeight: '800', marginTop: 3 },
  shiftPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  shiftText: { fontSize: 11, fontWeight: '800' },
  kage: {
    position: 'absolute',
    right: -4,
    bottom: 2,
    width: 54,
    height: 54,
  },
  ctaBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 999,
    paddingVertical: 14,
    shadowColor: '#14B8A6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  ctaText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
});
