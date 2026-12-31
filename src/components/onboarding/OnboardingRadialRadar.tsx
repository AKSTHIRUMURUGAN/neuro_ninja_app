import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { CozyIcon } from '../ui/CozyIcon';
import type { CozyIconName } from '../../constants/cozy-icons';
import { MASCOT_SM, type MascotPose } from '../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const NEURONINJA_LOGO = require('../../../assets/images/logo.png');

interface RadarAppSpec {
  icon: CozyIconName;
  name: string;
}

interface RadarCategorySpec {
  id: 'daily' | 'focus' | 'health' | 'finance' | 'mind' | 'realm';
  label: string;
  sub: string;
  mascot: MascotPose;
  angleDeg: number; // -90 = top, 0 = right, 90 = bottom, 180 = left
  apps: [RadarAppSpec, RadarAppSpec, RadarAppSpec];
}

// Mirrors web RadialRadarHero.tsx categories, buddies, and corresponding features
const RADAR_CATEGORIES: RadarCategorySpec[] = [
  {
    id: 'daily',
    label: 'Kage · Daily',
    sub: 'Tasks & Habits',
    mascot: 'idle',
    angleDeg: -90,
    apps: [
      { icon: 'task', name: 'Tasks' },
      { icon: 'habit', name: 'Habits' },
      { icon: 'ai', name: 'Kage AI' },
    ],
  },
  {
    id: 'focus',
    label: 'Kaval · Focus',
    sub: 'Scroll Shield',
    mascot: 'kaval',
    angleDeg: -30,
    apps: [
      { icon: 'scroll_guard', name: 'Scroll Guard' },
      { icon: 'focus', name: 'Focus' },
      { icon: 'guardian', name: 'Limits' },
    ],
  },
  {
    id: 'health',
    label: 'Uyir · Health',
    sub: 'Body & Vitals',
    mascot: 'uyir',
    angleDeg: 30,
    apps: [
      { icon: 'body', name: 'Vitality' },
      { icon: 'vitals', name: 'Vitals' },
      { icon: 'medicine', name: 'Meds' },
    ],
  },
  {
    id: 'finance',
    label: 'Kani · Money',
    sub: 'Calm Budgets',
    mascot: 'kani',
    angleDeg: 90,
    apps: [
      { icon: 'finance', name: 'Budget' },
      { icon: 'wallet', name: 'Wallet' },
      { icon: 'shopping', name: 'Shopping' },
    ],
  },
  {
    id: 'mind',
    label: 'Amaidhi · Mind',
    sub: 'Breath & Sleep',
    mascot: 'amaidhi',
    angleDeg: 150,
    apps: [
      { icon: 'mind', name: 'Mind' },
      { icon: 'sleep', name: 'Sleep' },
      { icon: 'journal', name: 'Journal' },
    ],
  },
  {
    id: 'realm',
    label: 'Padippu · Realm',
    sub: 'Study & Arena',
    mascot: 'padippu',
    angleDeg: 210,
    apps: [
      { icon: 'calendar', name: 'Schedule' },
      { icon: 'alarm', name: 'Alarms' },
      { icon: 'arena', name: 'Arena' },
    ],
  },
];

const VIEWBOX = 340;
const CENTER = VIEWBOX / 2;
const CATEGORY_RADIUS = 92;
const APP_RADIUS = 144;
const SWEEP_RADIUS = 152;
const SPREAD_DEGREES = [-17, 0, 17] as const;

function polar(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: CENTER + Math.cos(rad) * radius,
    y: CENTER + Math.sin(rad) * radius,
  };
}

interface OnboardingRadialRadarProps {
  active?: boolean;
}

export function OnboardingRadialRadar({ active = true }: OnboardingRadialRadarProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { width } = useWindowDimensions();

  const radarSize = Math.min(Math.max(width - 24, 292), 344);
  const scale = radarSize / VIEWBOX;

  const [activeId, setActiveId] = useState<RadarCategorySpec['id']>('daily');
  const [sweepAngle] = useState(() => new Animated.Value(0));
  const currentAngleDegRef = useRef<number>(0);
  const pausedRef = useRef<boolean>(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const activeCategory = useMemo(
    () => RADAR_CATEGORIES.find((c) => c.id === activeId) ?? RADAR_CATEGORIES[0],
    [activeId]
  );

  // Smoothly rotate radar sweep wedge to point directly at the selected Ninja node
  useEffect(() => {
    const desired = activeCategory.angleDeg + 90; // 0deg = straight up (-90deg polar)
    const prev = currentAngleDegRef.current;
    const normalizedPrev = ((prev % 360) + 360) % 360;
    const normalizedDesired = ((desired % 360) + 360) % 360;
    let delta = normalizedDesired - normalizedPrev;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const target = prev + delta;
    currentAngleDegRef.current = target;

    Animated.spring(sweepAngle, {
      toValue: target,
      stiffness: 110,
      damping: 16,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  }, [activeCategory.angleDeg, sweepAngle]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (pausedRef.current) return;
      setActiveId((prev) => {
        const idx = RADAR_CATEGORIES.findIndex((c) => c.id === prev);
        const next = RADAR_CATEGORIES[(idx + 1) % RADAR_CATEGORIES.length];
        return next.id;
      });
    }, 2800);
    return () => clearInterval(timer);
  }, [active]);

  const sweepRotate = sweepAngle.interpolate({
    inputRange: [-3600, 3600],
    outputRange: ['-3600deg', '3600deg'],
  });

  const outerIcons = useMemo(
    () =>
      RADAR_CATEGORIES.flatMap((cat) =>
        cat.apps.map((app, i) => {
          const angle = cat.angleDeg + SPREAD_DEGREES[i];
          const p = polar(angle, APP_RADIUS);
          return { ...app, catId: cat.id, x: p.x, y: p.y };
        })
      ),
    []
  );

  // Wedge centered straight UP (-90° ± 24°) so rotating by (angleDeg + 90) aims dead-on at the selected Ninja & its 3 features
  const wedgeStart = polar(-90 - 24, SWEEP_RADIUS);
  const wedgeEnd = polar(-90 + 24, SWEEP_RADIUS);
  const sweepPath = `M ${CENTER} ${CENTER} L ${wedgeStart.x} ${wedgeStart.y} A ${SWEEP_RADIUS} ${SWEEP_RADIUS} 0 0 1 ${wedgeEnd.x} ${wedgeEnd.y} Z`;

  const ninjaSize = Math.round(48 * scale);
  const appSize = Math.round(30 * scale);
  const hubSize = Math.round(68 * scale);

  const handleSelect = useCallback((id: RadarCategorySpec['id']) => {
    void Haptics.selectionAsync();
    pausedRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      pausedRef.current = false;
    }, 6500);
    setActiveId(id);
  }, []);

  return (
    <View style={styles.wrapper}>
      <View style={[styles.radarBox, { width: radarSize, height: radarSize }]}>
        {/* Rotating Radar Sweep Wedge */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { transform: [{ rotate: sweepRotate }] },
          ]}
        >
          <Svg width={radarSize} height={radarSize} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
            <Path d={sweepPath} fill={hexToRgba(theme.primary, 0.16)} />
            <Line
              x1={CENTER}
              y1={CENTER}
              x2={CENTER}
              y2={CENTER - SWEEP_RADIUS}
              stroke={hexToRgba(theme.primary, 0.72)}
              strokeWidth={1.8}
            />
          </Svg>
        </Animated.View>

        {/* Static Rings, Quadrant Axes, Spokes & Active Branch Lines */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width={radarSize} height={radarSize} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
            <Circle
              cx={CENTER}
              cy={CENTER}
              r={APP_RADIUS}
              fill="none"
              stroke={hexToRgba(theme.cardBorder, 0.9)}
              strokeWidth={1.2}
              strokeDasharray="4 6"
            />
            <Circle
              cx={CENTER}
              cy={CENTER}
              r={CATEGORY_RADIUS}
              fill="none"
              stroke={hexToRgba(theme.primary, 0.28)}
              strokeWidth={1.2}
            />
            <Line
              x1={CENTER}
              y1={16}
              x2={CENTER}
              y2={VIEWBOX - 16}
              stroke={hexToRgba(theme.cardBorder, 0.7)}
              strokeWidth={1}
              strokeDasharray="3 6"
            />
            <Line
              x1={16}
              y1={CENTER}
              x2={VIEWBOX - 16}
              y2={CENTER}
              stroke={hexToRgba(theme.cardBorder, 0.7)}
              strokeWidth={1}
              strokeDasharray="3 6"
            />

            {RADAR_CATEGORIES.map((cat) => {
              const p = polar(cat.angleDeg, CATEGORY_RADIUS);
              const isHot = cat.id === activeId;
              return (
                <Line
                  key={`spoke-${cat.id}`}
                  x1={CENTER}
                  y1={CENTER}
                  x2={p.x}
                  y2={p.y}
                  stroke={isHot ? theme.primary : hexToRgba(theme.primary, 0.24)}
                  strokeWidth={isHot ? 2.4 : 1.2}
                />
              );
            })}

            {outerIcons
              .filter((o) => o.catId === activeId)
              .map((o) => {
                const parent = polar(activeCategory.angleDeg, CATEGORY_RADIUS);
                return (
                  <Line
                    key={`branch-${o.name}`}
                    x1={parent.x}
                    y1={parent.y}
                    x2={o.x}
                    y2={o.y}
                    stroke={hexToRgba(theme.primary, 0.52)}
                    strokeWidth={1.4}
                  />
                );
              })}
          </Svg>
        </View>

        {/* Outer Orbit — Corresponding Feature Icons */}
        {outerIcons.map((app) => {
          const isHot = app.catId === activeId;
          return (
            <View
              key={`${app.catId}-${app.name}`}
              pointerEvents="none"
              style={[
                styles.outerIcon,
                {
                  width: appSize,
                  height: appSize,
                  borderRadius: appSize / 2,
                  left: app.x * scale - appSize / 2,
                  top: app.y * scale - appSize / 2,
                  opacity: isHot ? 1 : 0.48,
                  borderColor: isHot ? theme.primary : theme.cardBorder,
                  transform: [{ scale: isHot ? 1.12 : 0.96 }],
                },
              ]}
            >
              <CozyIcon name={app.icon} size={Math.round(appSize * 0.66)} />
            </View>
          );
        })}

        {/* Inner Orbit — 6 Ninja Mascot Nodes */}
        {RADAR_CATEGORIES.map((cat) => {
          const p = polar(cat.angleDeg, CATEGORY_RADIUS);
          const isHot = cat.id === activeId;
          return (
            <TouchableOpacity
              key={cat.id}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`${cat.label}: ${cat.sub}`}
              onPress={() => handleSelect(cat.id)}
              style={[
                styles.ninjaNode,
                {
                  width: ninjaSize,
                  height: ninjaSize,
                  borderRadius: ninjaSize / 2,
                  left: p.x * scale - ninjaSize / 2,
                  top: p.y * scale - ninjaSize / 2,
                  borderColor: isHot ? theme.primary : theme.cardBorder,
                  borderWidth: isHot ? 2 : 1.2,
                  transform: [{ scale: isHot ? 1.14 : 1 }],
                },
                isHot && styles.ninjaNodeActive,
              ]}
            >
              <Image
                source={MASCOT_SM[cat.mascot]}
                style={styles.ninjaImg}
                resizeMode="contain"
              />
            </TouchableOpacity>
          );
        })}

        {/* Center Dead-Center NeuroNinja Emblem */}
        <View
          pointerEvents="none"
          style={[
            styles.centerHub,
            {
              width: hubSize,
              height: hubSize,
              borderRadius: hubSize / 2,
            },
          ]}
        >
          <Image
            source={NEURONINJA_LOGO}
            style={styles.centerHubImg}
            resizeMode="contain"
          />
        </View>
      </View>

      {/* Active Ninja & Corresponding Features Pill */}
      <View style={styles.captionCard}>
        <Text style={styles.captionTitle}>
          {activeCategory.label}{' '}
          <Text style={styles.captionSub}>· {activeCategory.sub}</Text>
        </Text>
        <View style={styles.featureRow}>
          {activeCategory.apps.map((app) => (
            <View key={app.name} style={styles.featureChip}>
              <CozyIcon name={app.icon} size={14} />
              <Text style={styles.featureChipText}>{app.name}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrapper: {
      alignItems: 'center',
      gap: 10,
      width: '100%',
    },
    radarBox: {
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    outerIcon: {
      position: 'absolute',
      backgroundColor: theme.surface,
      borderWidth: 1.2,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOpacity: 0.08,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    ninjaNode: {
      position: 'absolute',
      backgroundColor: theme.surfaceElevated ?? theme.card,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 4,
      shadowColor: '#000',
      shadowOpacity: 0.1,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 3,
    },
    ninjaNodeActive: {
      shadowColor: theme.primary,
      shadowOpacity: 0.35,
      shadowRadius: 10,
      elevation: 6,
    },
    ninjaImg: {
      width: '100%',
      height: '100%',
    },
    centerHub: {
      backgroundColor: theme.surface,
      borderWidth: 2,
      borderColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 8,
      shadowColor: theme.primary,
      shadowOpacity: 0.28,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
    },
    centerHubImg: {
      width: '100%',
      height: '100%',
    },
    captionCard: {
      alignItems: 'center',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 6,
      maxWidth: 340,
    },
    captionTitle: {
      fontSize: 13.5,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    captionSub: {
      fontSize: 12.5,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    featureRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 6,
    },
    featureChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.bgAlt,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    featureChipText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textPrimary,
    },
  });
