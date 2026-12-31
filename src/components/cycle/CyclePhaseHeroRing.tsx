import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import {
  Canvas,
  Circle,
  Path,
  Skia,
} from '@shopify/react-native-skia';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme } from '../../context/theme-context';
import {
  COZY_CYCLE_PHASES,
  getCyclePalette,
  type CozyCyclePhase,
} from './cycle-theme';

interface CyclePhaseHeroRingProps {
  phase: CozyCyclePhase;
  currentDay: number;
  totalDays: number;
  daysUntilNext: number;
  isLate?: boolean;
  daysLate?: number;
  hasConfirmedHistory?: boolean;
  activeReaction?: string | null;
  onOpenMode: () => void;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function CyclePhaseHeroRing({
  phase,
  currentDay,
  totalDays,
  daysUntilNext,
  isLate = false,
  daysLate = 0,
  hasConfirmedHistory = true,
  activeReaction,
  onOpenMode,
}: CyclePhaseHeroRingProps) {
  const { theme } = useNinjaTheme();
  const c = getCyclePalette(theme);
  const meta = COZY_CYCLE_PHASES[phase];
  const targetPct = hasConfirmedHistory
    ? Math.max(0.02, Math.min(1, currentDay / Math.max(1, totalDays)))
    : 0.02;

  const [progress, setProgress] = useState(0);
  const [pulse, setPulse] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const anim = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / 800);
      setProgress(targetPct * easeInOutCubic(t));
      setPulse(elapsed / 1000);
      if (t < 1 || true) rafId = requestAnimationFrame(anim);
    };
    rafId = requestAnimationFrame(anim);
    return () => cancelAnimationFrame(rafId);
  }, [targetPct]);

  const size = 220;
  const stroke = 14;
  const r = (size - stroke - 16) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const sweepDeg = Math.max(2, progress * 359.2);
  const rad = ((sweepDeg - 90) * Math.PI) / 180;
  const dotX = cx + Math.cos(rad) * r;
  const dotY = cy + Math.sin(rad) * r;

  const arcD = describeArc(cx, cy, r, 0, sweepDeg);
  const arcPath = Skia.Path.MakeFromSVGString(arcD) ?? arcD;

  const reactionLabel =
    activeReaction === 'cramps'
      ? 'Kage brought a warm hot water bag'
      : activeReaction === 'headache'
        ? 'Kage is keeping things quiet & calm'
        : activeReaction === 'bloating'
          ? 'Breathe slow — gentle tea helps'
          : activeReaction === 'fatigue'
            ? 'Blanket mode — rest is productive'
            : activeReaction === 'happy'
              ? 'Yay! Glowing with good vibes!'
              : activeReaction === 'anxious'
                ? 'Big soft hug — you are safe'
                : activeReaction === 'low'
                  ? 'Kage is curled up right beside you'
                  : `${meta.modeTitle} · Day ${currentDay} of ${totalDays}`;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.isDark ? meta.bgDark : meta.bgLight,
          borderColor: theme.isDark ? theme.cardBorder : meta.borderLight,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.countdownPill, { backgroundColor: c.card, borderColor: c.border }]}>
          <Ionicons name="sparkles" size={12} color={meta.accent} />
          <Text style={[styles.countdownText, { color: c.ink }]}>
            {!hasConfirmedHistory
              ? 'Log Period Start'
              : isLate
                ? `Period ${daysLate}d late`
                : `Next Period in ${daysUntilNext}d`}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.modeBtn, { backgroundColor: c.card, borderColor: c.border }]}
          onPress={onOpenMode}
        >
          <Ionicons name="options-outline" size={15} color={c.ink} />
        </TouchableOpacity>
      </View>

      <View style={styles.ringStage}>
        <Canvas style={{ width: size, height: size }}>
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            style="stroke"
            strokeWidth={stroke}
            color={theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.68)'}
          />
          <Path
            path={arcPath}
            style="stroke"
            strokeWidth={stroke}
            strokeCap="round"
            color={meta.ringColor}
          />
          {/* Glowing sliding day dot */}
          <Circle
            cx={dotX}
            cy={dotY}
            r={11 + Math.sin(pulse * 2.5) * 1.5}
            color={`${meta.ringColor}44`}
          />
          <Circle cx={dotX} cy={dotY} r={7} color="#FFFFFF" />
          <Circle cx={dotX} cy={dotY} r={4.5} color={meta.accent} />
        </Canvas>

        {/* Center Phase & Kage Companion */}
        <View style={styles.centerContent}>
          <Image
            source={resolveMascotSource(meta.mood, 100)}
            style={styles.kageImg}
            contentFit="contain"
          />
          <Text style={[styles.phaseName, { color: c.ink }]}>
            {hasConfirmedHistory ? meta.label : 'Ready to Track'}
          </Text>
          <Text style={[styles.daySub, { color: meta.accent }]}>
            {hasConfirmedHistory ? `Day ${currentDay} / ${totalDays}` : 'Tap Calendar'}
          </Text>
        </View>
      </View>

      <View style={[styles.kageNote, { backgroundColor: c.card, borderColor: c.border }]}>
        <Ionicons name={meta.icon} size={14} color={meta.accent} />
        <Text style={[styles.kageNoteText, { color: c.ink }]} numberOfLines={1}>
          {reactionLabel}
        </Text>
      </View>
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
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },
  topRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  countdownText: { fontSize: 11.5, fontWeight: '800' },
  modeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringStage: {
    width: 220,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContent: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  kageImg: { width: 68, height: 68 },
  phaseName: { fontSize: 18, fontWeight: '900' },
  daySub: { fontSize: 12, fontWeight: '800' },
  kageNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  kageNoteText: { fontSize: 11.5, fontWeight: '700' },
});
