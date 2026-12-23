import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource } from '../../constants/mascots';
import type { BodyMetric } from '../../services/body/body-types';
import { useNinjaTheme } from '../../context/theme-context';

interface CozyAnthropometricLabCardProps {
  metric: BodyMetric | null | undefined;
  onLogVitals: () => void;
}

type PartKey = 'waist' | 'hips' | 'chest';

function getBmiZone(bmi?: number | null): { label: string; color: string; pct: number } {
  if (!bmi || !Number.isFinite(bmi)) return { label: 'Not logged', color: '#94A3B8', pct: 0 };
  if (bmi < 18.5) return { label: 'Underweight', color: '#60A5FA', pct: 0.18 };
  if (bmi < 25) return { label: 'Healthy', color: '#34D399', pct: 0.45 };
  if (bmi < 30) return { label: 'Overweight', color: '#FB923C', pct: 0.72 };
  return { label: 'Obese Zone', color: '#F87171', pct: 0.92 };
}

function getWhtrZone(whtr?: number | null): { label: string; color: string; pct: number } {
  if (!whtr || !Number.isFinite(whtr)) return { label: 'Not logged', color: '#94A3B8', pct: 0 };
  if (whtr < 0.4) return { label: 'Lean', color: '#34D399', pct: 0.3 };
  if (whtr <= 0.5) return { label: 'Healthy', color: '#FACC15', pct: 0.55 };
  if (whtr <= 0.6) return { label: 'Watch Zone', color: '#FB923C', pct: 0.78 };
  return { label: 'High Risk', color: '#F87171', pct: 0.95 };
}

export function CozyAnthropometricLabCard({
  metric,
  onLogVitals,
}: CozyAnthropometricLabCardProps) {
  const { theme } = useNinjaTheme();
  const isDark = theme.isDark;
  const cardBg = isDark ? theme.glassSurface ?? theme.card : '#FFFFFF';
  const subBg = isDark ? theme.surface : '#FFF8F0';
  const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
  const ink = isDark ? theme.textPrimary : '#4A3B52';
  const muted = isDark ? theme.textSecondary : '#6B5B73';

  const [activePart, setActivePart] = useState<PartKey | null>(null);
  const [beat, setBeat] = useState(0);
  const [gaugeT, setGaugeT] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const step = (now: number) => {
      const elapsed = (now - start) / 1000;
      setBeat(elapsed);
      setGaugeT(Math.min(1, elapsed / 0.8));
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [metric?.bmi]);

  // Real lub-dub heartbeat timing
  const phase = beat % 1.0;
  const heartScale =
    phase < 0.14
      ? 1 + Math.sin((phase / 0.14) * Math.PI) * 0.14
      : phase > 0.22 && phase < 0.34
        ? 1 + Math.sin(((phase - 0.22) / 0.12) * Math.PI) * 0.08
        : 1;

  const bmiZone = getBmiZone(metric?.bmi);
  const whtrZone = getWhtrZone(metric?.whtr);
  const isHealthy = bmiZone.label === 'Healthy';

  const ease = 1 - Math.pow(1 - gaugeT, 3);
  const needlePct = bmiZone.pct * ease;
  const gw = 112;
  const gh = 62;
  const gcx = gw / 2;
  const gcy = gh - 8;
  const gr = 42;
  const arcBg =
    Skia.Path.MakeFromSVGString(
      `M ${(gcx - gr).toFixed(1)} ${gcy.toFixed(1)} A ${gr} ${gr} 0 0 1 ${(gcx + gr).toFixed(1)} ${gcy.toFixed(1)}`
    ) ?? '';
  const needleAngle = Math.PI + needlePct * Math.PI;
  const nx = gcx + Math.cos(needleAngle) * (gr - 6);
  const ny = gcy + Math.sin(needleAngle) * (gr - 6);
  const needlePath =
    Skia.Path.MakeFromSVGString(`M ${gcx} ${gcy} L ${nx.toFixed(1)} ${ny.toFixed(1)}`) ?? '';

  const kageMood = isHealthy
    ? 'proud'
    : bmiZone.label === 'Overweight'
      ? 'waving'
      : 'curious';

  const kageLine = isHealthy
    ? 'Healthy Balance! Kage is proud'
    : bmiZone.label === 'Overweight'
      ? 'You got this — small steps win'
      : 'Log weight & height to unlock your gauge';

  const parts: { key: PartKey; label: string; value?: number; glow: string; bg: string }[] = [
    { key: 'waist', label: 'Waist', value: metric?.waistCm, glow: '#FB923C', bg: '#FFE8D1' },
    { key: 'hips', label: 'Hips', value: metric?.hipsCm, glow: '#A78BFA', bg: '#EFE9FE' },
    { key: 'chest', label: 'Chest', value: metric?.chestCm, glow: '#34D399', bg: '#E2F5E9' },
  ];

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: cardBg,
          borderColor: isHealthy ? '#34D399' : borderCol,
        },
      ]}
    >
      {/* Header Row (Exact Existing Layout) */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: ink }]}>Anthropometric Lab</Text>
            <View style={{ transform: [{ scale: heartScale }] }}>
              <Ionicons name="heart" size={16} color="#E15B64" />
            </View>
          </View>
          <Text style={[styles.sub, { color: ink }]}>
            Latest Weight:{' '}
            <Text style={{ color: '#059669', fontWeight: '900' }}>
              {metric?.weightKg ?? '--'} kg
            </Text>
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.86}
          style={styles.logBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onLogVitals();
          }}
        >
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.logBtnText}>Log Vitals</Text>
        </TouchableOpacity>
      </View>

      {/* Cozy Kage Companion Row */}
      <View style={[styles.kageRow, { backgroundColor: subBg, borderColor: borderCol }]}>
        <Image
          source={resolveMascotSource(kageMood, 100)}
          style={styles.kageImg}
          contentFit="contain"
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.kageTitle, { color: ink }]}>{kageLine}</Text>
          <Text style={[styles.kageSub, { color: muted }]}>
            {isHealthy ? 'Healthy Balance!' : 'Tap Waist, Hips, or Chest below'}
          </Text>
        </View>
      </View>

      {/* WHO BMI Index & WHtR Row (Exact Existing Layout) */}
      <View style={styles.badgesRow}>
        <View style={[styles.badgePill, { backgroundColor: subBg, borderColor: borderCol }]}>
          <Text style={[styles.badgeLbl, { color: ink }]}>WHO BMI Index</Text>
          <Canvas style={{ width: gw, height: gh }}>
            <Path
              path={arcBg}
              style="stroke"
              strokeWidth={8}
              strokeCap="round"
              color={isDark ? 'rgba(255,255,255,0.12)' : '#EFE7E0'}
            />
            <Path
              path={needlePath}
              style="stroke"
              strokeWidth={3}
              strokeCap="round"
              color={bmiZone.color}
            />
            <Circle cx={gcx} cy={gcy} r={4.5} color={bmiZone.color} />
          </Canvas>
          <Text style={[styles.badgeVal, { color: ink }]}>
            {metric?.bmi ?? '--'}
          </Text>
          <Text style={[styles.zoneText, { color: bmiZone.color }]}>{bmiZone.label}</Text>
        </View>

        <View style={[styles.badgePill, { backgroundColor: subBg, borderColor: borderCol }]}>
          <Text style={[styles.badgeLbl, { color: ink }]}>Waist-to-Height (WHtR)</Text>
          <View style={[styles.tapeTrack, { backgroundColor: isDark ? theme.cardBorder : '#EFE7E0' }]}>
            <View
              style={[
                styles.tapeFill,
                {
                  width: `${Math.round(whtrZone.pct * ease * 100)}%`,
                  backgroundColor: whtrZone.color,
                },
              ]}
            />
          </View>
          <Text style={[styles.badgeVal, { color: ink, marginTop: 10 }]}>
            {metric?.whtr ?? '--'}
          </Text>
          <Text style={[styles.zoneText, { color: whtrZone.color }]}>{whtrZone.label}</Text>
        </View>
      </View>

      {/* Tappable Waist / Hips / Chest Row */}
      <View style={styles.circRow}>
        {parts.map((p) => {
          const active = activePart === p.key;
          return (
            <TouchableOpacity
              key={p.key}
              activeOpacity={0.85}
              onPress={() => {
                void Haptics.selectionAsync();
                setActivePart(active ? null : p.key);
              }}
              style={[
                styles.circItem,
                {
                  backgroundColor: active ? (isDark ? `${p.glow}22` : p.bg) : subBg,
                  borderColor: active ? p.glow : borderCol,
                  transform: [{ scale: active ? 1.05 : 1 }],
                },
              ]}
            >
              <Text style={[styles.circLbl, { color: active ? p.glow : ink }]}>{p.label}</Text>
              <Text style={[styles.circVal, { color: ink }]}>
                {p.value ?? '--'} cm
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 16,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 18, fontWeight: '900' },
  sub: { fontSize: 13.5, fontWeight: '700' },
  logBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#10B981',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
  },
  logBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },
  kageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  kageImg: { width: 46, height: 46 },
  kageTitle: { fontSize: 12.5, fontWeight: '800' },
  kageSub: { fontSize: 11, fontWeight: '600' },
  badgesRow: { flexDirection: 'row', gap: 10 },
  badgePill: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    gap: 2,
  },
  badgeLbl: { fontSize: 11.5, fontWeight: '800', textAlign: 'center' },
  badgeVal: { fontSize: 26, fontWeight: '900' },
  zoneText: { fontSize: 10.5, fontWeight: '800' },
  tapeTrack: {
    width: '90%',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    marginTop: 22,
    marginBottom: 8,
  },
  tapeFill: { height: '100%', borderRadius: 5 },
  circRow: { flexDirection: 'row', gap: 8 },
  circItem: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1.5,
    paddingVertical: 10,
    gap: 2,
  },
  circLbl: { fontSize: 12.5, fontWeight: '800' },
  circVal: { fontSize: 14.5, fontWeight: '900' },
});
