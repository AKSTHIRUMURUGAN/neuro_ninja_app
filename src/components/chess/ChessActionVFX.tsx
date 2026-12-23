import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { ChessAnimAction } from '../../constants/chess-anims';

interface ChessActionVFXProps {
  action: ChessAnimAction;
  size: number;
}

const SPARK_ANGLES = [0, 60, 120, 180, 240, 300];

export function ChessActionVFX({ action, size }: ChessActionVFXProps) {
  const ringScale = useSharedValue(0.4);
  const ringOpacity = useSharedValue(0);
  const flashOpacity = useSharedValue(0);
  const sparkProgress = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(ringScale);
    cancelAnimation(ringOpacity);
    cancelAnimation(flashOpacity);
    cancelAnimation(sparkProgress);

    ringScale.value = 0.4;
    ringOpacity.value = 0;
    flashOpacity.value = 0;
    sparkProgress.value = 0;

    if (action === 'attack' || action === 'capture') {
      ringScale.value = withTiming(action === 'capture' ? 1.45 : 1.25, {
        duration: action === 'capture' ? 380 : 320,
        easing: Easing.out(Easing.cubic),
      });
      ringOpacity.value = withSequence(
        withTiming(0.95, { duration: 60 }),
        withTiming(0, { duration: action === 'capture' ? 320 : 260 })
      );
      flashOpacity.value = withSequence(
        withTiming(0.55, { duration: 45 }),
        withTiming(0, { duration: 160 })
      );
      sparkProgress.value = withTiming(1, {
        duration: action === 'capture' ? 420 : 320,
        easing: Easing.out(Easing.quad),
      });
    } else if (action === 'defend') {
      ringScale.value = withSequence(
        withTiming(1.12, { duration: 240, easing: Easing.out(Easing.cubic) }),
        withTiming(1.04, { duration: 220 })
      );
      ringOpacity.value = withSequence(
        withTiming(0.85, { duration: 120 }),
        withTiming(0.35, { duration: 260 }),
        withTiming(0, { duration: 240 })
      );
    } else if (action === 'hurt') {
      flashOpacity.value = withSequence(
        withTiming(0.6, { duration: 60 }),
        withTiming(0.15, { duration: 80 }),
        withTiming(0.45, { duration: 60 }),
        withTiming(0, { duration: 180 })
      );
      ringScale.value = withTiming(1.2, { duration: 280 });
      ringOpacity.value = withSequence(
        withTiming(0.8, { duration: 60 }),
        withTiming(0, { duration: 220 })
      );
    } else if (action === 'jump') {
      ringScale.value = withDelay(
        340,
        withTiming(1.18, { duration: 240, easing: Easing.out(Easing.quad) })
      );
      ringOpacity.value = withDelay(
        340,
        withSequence(
          withTiming(0.65, { duration: 50 }),
          withTiming(0, { duration: 200 })
        )
      );
    } else if (action === 'die') {
      ringScale.value = withTiming(1.3, { duration: 480 });
      ringOpacity.value = withSequence(
        withTiming(0.5, { duration: 80 }),
        withTiming(0, { duration: 400 })
      );
    } else if (action === 'victory') {
      ringScale.value = withRepeat(
        withSequence(
          withTiming(1.18, { duration: 480, easing: Easing.out(Easing.sin) }),
          withTiming(0.92, { duration: 480, easing: Easing.in(Easing.sin) })
        ),
        -1,
        true
      );
      ringOpacity.value = withRepeat(
        withSequence(
          withTiming(0.75, { duration: 480 }),
          withTiming(0.28, { duration: 480 })
        ),
        -1,
        true
      );
      sparkProgress.value = withRepeat(
        withTiming(1, { duration: 850, easing: Easing.out(Easing.quad) }),
        -1,
        false
      );
    }
  }, [action, ringScale, ringOpacity, flashOpacity, sparkProgress]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  const flashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value,
  }));

  if (action === 'idle' || action === 'walk' || action === 'run') {
    return null;
  }

  const ringColor =
    action === 'defend'
      ? '#38BDF8'
      : action === 'hurt'
        ? '#EF4444'
        : action === 'die'
          ? '#94A3B8'
          : action === 'victory'
            ? '#FBBF24'
            : action === 'jump'
              ? '#E2D4BA'
              : '#F59E0B';

  const flashColor =
    action === 'hurt'
      ? 'rgba(239,68,68,0.6)'
      : action === 'capture'
        ? 'rgba(255,245,200,0.75)'
        : 'rgba(251,191,36,0.45)';

  return (
    <View pointerEvents="none" style={[styles.overlay, { width: size, height: size }]}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: size * 0.88,
            height: size * 0.88,
            borderRadius: size * 0.44,
            borderColor: ringColor,
          },
          ringStyle,
        ]}
      />
      {(action === 'attack' || action === 'capture' || action === 'hurt') && (
        <Animated.View
          style={[
            styles.flash,
            {
              width: size,
              height: size,
              borderRadius: size * 0.16,
              backgroundColor: flashColor,
            },
            flashStyle,
          ]}
        />
      )}
      {(action === 'attack' || action === 'capture' || action === 'victory') &&
        SPARK_ANGLES.map((deg) => (
          <SparkParticle
            key={deg}
            angleDeg={deg}
            radius={size * 0.52}
            color={action === 'victory' ? '#FDE047' : '#FBBF24'}
            progress={sparkProgress}
          />
        ))}
    </View>
  );
}

interface SparkParticleProps {
  angleDeg: number;
  radius: number;
  color: string;
  progress: { value: number };
}

function SparkParticle({ angleDeg, radius, color, progress }: SparkParticleProps) {
  const rad = (angleDeg * Math.PI) / 180;
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    const dist = radius * (0.25 + p * 0.85);
    return {
      opacity: p < 0.05 ? 0 : (1 - p) * 0.95,
      transform: [
        { translateX: Math.cos(rad) * dist },
        { translateY: Math.sin(rad) * dist },
        { scale: 1.15 - p * 0.65 },
      ],
    };
  });

  return <Animated.View style={[styles.spark, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2.5,
  },
  flash: {
    position: 'absolute',
  },
  spark: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
