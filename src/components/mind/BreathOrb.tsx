import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { resolveMascotSource } from '../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export type BreathPhase = 'Ready' | 'Inhale' | 'Hold' | 'Exhale' | 'Rest';

interface BreathOrbProps {
  phase: BreathPhase;
  secondsLeft: number;
  phaseDurationSec: number;
  color: string;
  active: boolean;
  cycleCount: number;
  targetCycles: number;
}

export function BreathOrb({
  phase,
  secondsLeft,
  phaseDurationSec,
  color,
  active,
  cycleCount,
  targetCycles,
}: BreathOrbProps) {
  const styles = useThemedStyles(createStyles);
  const scale = useSharedValue(1);
  const haloScale = useSharedValue(1.08);
  const haloOpacity = useSharedValue(0.28);

  useEffect(() => {
    if (!active || phase === 'Ready') {
      scale.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.ease) });
      haloScale.value = withTiming(1.08, { duration: 450 });
      haloOpacity.value = withTiming(0.25, { duration: 450 });
      return;
    }

    const ms = Math.max(400, phaseDurationSec * 1000);
    if (phase === 'Inhale') {
      scale.value = withTiming(1.36, { duration: ms, easing: Easing.inOut(Easing.sin) });
      haloScale.value = withTiming(1.62, { duration: ms, easing: Easing.inOut(Easing.sin) });
      haloOpacity.value = withTiming(0.42, { duration: ms });
    } else if (phase === 'Exhale') {
      scale.value = withTiming(0.96, { duration: ms, easing: Easing.inOut(Easing.sin) });
      haloScale.value = withTiming(1.06, { duration: ms, easing: Easing.inOut(Easing.sin) });
      haloOpacity.value = withTiming(0.18, { duration: ms });
    } else {
      haloOpacity.value = withTiming(0.32, { duration: 300 });
    }
  }, [active, phase, phaseDurationSec, scale, haloScale, haloOpacity]);

  const orbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: haloScale.value }],
    opacity: haloOpacity.value,
  }));

  const phaseHint =
    phase === 'Inhale'
      ? 'Breathe in softly'
      : phase === 'Hold'
        ? 'Rest at the top'
        : phase === 'Exhale'
          ? 'Slow, unhurried exhale'
          : phase === 'Rest'
            ? 'Quiet stillness'
            : 'Tap Start when ready';

  return (
    <View style={styles.container}>
      <View style={styles.orbStage}>
        <Animated.View
          style={[
            styles.halo,
            { backgroundColor: hexToRgba(color, 0.35) },
            haloStyle,
          ]}
        />
        <Animated.View
          style={[
            styles.orb,
            {
              backgroundColor: hexToRgba(color, 0.2),
              borderColor: hexToRgba(color, 0.65),
            },
            orbStyle,
          ]}
        >
          <Image
            source={resolveMascotSource(active ? 'meditating' : 'amaidhi', 92)}
            style={styles.mascot}
            contentFit="contain"
          />
        </Animated.View>
      </View>

      <Text style={[styles.phaseTitle, { color }]}>
        {active ? `${phase} · ${secondsLeft}s` : 'Ready'}
      </Text>
      <Text style={styles.phaseHint}>{phaseHint}</Text>
      <View style={styles.cyclePill}>
        <Text style={styles.cycleText}>
          Cycle {Math.min(cycleCount, targetCycles)} of {targetCycles}
        </Text>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      paddingVertical: 18,
      gap: 8,
    },
    orbStage: {
      width: 210,
      height: 210,
      alignItems: 'center',
      justifyContent: 'center',
    },
    halo: {
      position: 'absolute',
      width: 148,
      height: 148,
      borderRadius: 74,
    },
    orb: {
      width: 142,
      height: 142,
      borderRadius: 71,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mascot: {
      width: 92,
      height: 92,
    },
    phaseTitle: {
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: -0.3,
    },
    phaseHint: {
      fontSize: 13.5,
      color: theme.textSecondary,
    },
    cyclePill: {
      marginTop: 4,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    cycleText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
  });
