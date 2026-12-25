import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { COZY_EASE, COZY_MS } from '../../constants/motion';
import { hexToRgba } from '../../constants/theme';
import { useNinjaTheme } from '../../context/theme-context';

interface CozyScreenBackdropProps {
  /** Optional module-specific accent color (e.g. water, sleep, habits) for LifeOS detail screens */
  moduleColor?: string;
}

/**
 * Static ambient backdrop: theme.bg + 3 large soft color blobs in corners.
 * Never scrolls with content and crossfades smoothly in 400ms on theme change.
 */
export const CozyScreenBackdrop = memo(function CozyScreenBackdrop({
  moduleColor,
}: CozyScreenBackdropProps) {
  const { theme } = useNinjaTheme();
  const fade = useSharedValue(1);

  useEffect(() => {
    fade.set(0.65);
    fade.set(withTiming(1, { duration: COZY_MS.themeCrossfade, easing: COZY_EASE }));
  }, [fade, theme.id, theme.primary, moduleColor]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
  }));

  const isDark = Boolean(theme.isDark);
  const blob1 = moduleColor
    ? hexToRgba(moduleColor, isDark ? 0.12 : 0.18)
    : theme.blobColors?.[0] ?? hexToRgba(theme.primary, isDark ? 0.10 : 0.16);
  const blob2 = theme.blobColors?.[1] ?? hexToRgba(theme.secondary ?? theme.accent, isDark ? 0.09 : 0.14);
  const blob3 = theme.blobColors?.[2] ?? hexToRgba(theme.accent, isDark ? 0.08 : 0.12);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg }]}>
      <Animated.View style={[StyleSheet.absoluteFill, animStyle]}>
        <View style={[styles.blobTopRight, { backgroundColor: blob1 }]} />
        <View style={[styles.blobBottomLeft, { backgroundColor: blob2 }]} />
        <View style={[styles.blobMidLeft, { backgroundColor: blob3 }]} />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  blobTopRight: {
    position: 'absolute',
    top: -110,
    right: -95,
    width: 310,
    height: 310,
    borderRadius: 155,
  },
  blobBottomLeft: {
    position: 'absolute',
    bottom: -90,
    left: -100,
    width: 320,
    height: 320,
    borderRadius: 160,
  },
  blobMidLeft: {
    position: 'absolute',
    top: '36%',
    left: -130,
    width: 240,
    height: 240,
    borderRadius: 120,
  },
});
