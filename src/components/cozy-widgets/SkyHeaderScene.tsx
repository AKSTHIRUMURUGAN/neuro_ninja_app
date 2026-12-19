import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useNinjaTheme } from '../../context/theme-context';

interface SkyHeaderSceneProps {
  eyeShieldActive?: boolean;
  height?: number;
  children: React.ReactNode;
}

function getSkyPalette(hour: number, isDark: boolean) {
  if (hour >= 5 && hour < 10) {
    // Morning orange-gold
    return { top: '#F97316', mid: '#FDBA74', bottom: isDark ? '#1E293B' : '#FFF7ED', showStars: false };
  }
  if (hour >= 10 && hour < 17) {
    // Bright calm day
    return { top: isDark ? '#0EA5E9' : '#38BDF8', mid: isDark ? '#1E3A5F' : '#BAE6FD', bottom: isDark ? '#0F172A' : '#F0F9FF', showStars: false };
  }
  if (hour >= 17 && hour < 20) {
    // Sunset coral-violet
    return { top: '#7C3AED', mid: '#FB7185', bottom: isDark ? '#1E1B4B' : '#FFF1F2', showStars: true };
  }
  // Night dark stars
  return { top: '#0B1026', mid: '#1E1B4B', bottom: isDark ? '#0F172A' : '#312E81', showStars: true };
}

const STARS = [
  { x: '12%', y: '18%', r: 1.5 },
  { x: '26%', y: '10%', r: 1.1 },
  { x: '44%', y: '22%', r: 1.6 },
  { x: '63%', y: '12%', r: 1.3 },
  { x: '78%', y: '24%', r: 1.8 },
  { x: '89%', y: '14%', r: 1.2 },
  { x: '34%', y: '34%', r: 1.0 },
  { x: '71%', y: '36%', r: 1.1 },
];

export function SkyHeaderScene({
  eyeShieldActive = false,
  height = 172,
  children,
}: SkyHeaderSceneProps) {
  const { theme } = useNinjaTheme();
  const [twinkle] = useState(() => new Animated.Value(0.45));
  const [reduceMotion, setReduceMotion] = useState(false);

  const hour = new Date().getHours();
  const pal = getSkyPalette(hour, Boolean(theme.isDark));

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!pal.showStars || reduceMotion) {
      twinkle.setValue(0.8);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, { toValue: 1, duration: 1400, useNativeDriver: true }),
        Animated.timing(twinkle, { toValue: 0.35, duration: 1400, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pal.showStars, reduceMotion, twinkle]);

  return (
    <View style={[styles.container, { height }]}>
      <Svg width="100%" height="100%" style={styles.svgFill}>
        <Defs>
          <LinearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={pal.top} stopOpacity={theme.isDark ? 0.9 : 0.85} />
            <Stop offset="55%" stopColor={pal.mid} stopOpacity={0.65} />
            <Stop offset="100%" stopColor={pal.bottom} stopOpacity={0.95} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" rx={24} fill="url(#skyGrad)" />
        {pal.showStars &&
          STARS.map((s, idx) => (
            <Circle key={idx} cx={s.x} cy={s.y} r={s.r} fill="#FFFFFF" opacity={0.85} />
          ))}
        {pal.showStars && (
          <Path
            d="M276 26 A14 14 0 1 0 294 44 A11 11 0 1 1 276 26 Z"
            fill="#FFFFFF"
            opacity={0.78}
          />
        )}
        <Ellipse cx="78%" cy="94%" rx="26%" ry="24%" fill="#FFFFFF" opacity={theme.isDark ? 0.08 : 0.14} />
        <Ellipse cx="24%" cy="100%" rx="22%" ry="18%" fill="#FFFFFF" opacity={theme.isDark ? 0.06 : 0.12} />
      </Svg>

      {eyeShieldActive && (
        <View pointerEvents="none" style={[styles.eyeShieldOverlay, { borderRadius: 24 }]} />
      )}

      <Animated.View style={[styles.content, { opacity: 1 }]}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 10,
  },
  svgFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  eyeShieldOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(218, 124, 34, 0.22)',
  },
  content: {
    flex: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
});
