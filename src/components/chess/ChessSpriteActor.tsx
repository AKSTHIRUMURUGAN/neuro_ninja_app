import React, { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  resolveChessAnim,
  type ChessAnimAction,
} from '../../constants/chess-anims';
import { resolveChessPieceSprite } from '../../constants/chess-pieces';

interface ChessSpriteActorProps {
  color: 'w' | 'b';
  piece: 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
  view: 'front' | 'back';
  action?: ChessAnimAction;
  size: number;
  loop?: boolean;
  fps?: number;
  /** Optional deterministic seed (e.g. square name) to stagger idle breathing */
  seed?: string;
  onComplete?: () => void;
}

const ACTION_FPS: Record<ChessAnimAction, number> = {
  idle: 6,
  walk: 10,
  run: 14,
  jump: 12,
  attack: 14,
  capture: 14,
  defend: 10,
  hurt: 12,
  die: 10,
  victory: 10,
};

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) % 1000;
  }
  return h;
}

export function ChessSpriteActor({
  color,
  piece,
  view,
  action = 'idle',
  size,
  loop = true,
  fps,
  seed,
  onComplete,
}: ChessSpriteActorProps) {
  const resolved =
    resolveChessAnim(color, piece, action, view) ??
    resolveChessAnim(color, piece, 'idle', view);
  const stripSource = resolved?.source;
  const frameCount = Math.max(1, resolved?.frameCount ?? 1);
  const staticFallback = resolveChessPieceSprite(color, piece, view);

  const effectiveFps = fps ?? ACTION_FPS[action] ?? 10;
  const cycleDurationMs = Math.max(180, Math.round((frameCount / effectiveFps) * 1000));
  const phaseDelayMs = useMemo(
    () => (action === 'idle' ? hashSeed(seed ?? `${color}${piece}${view}`) : 0),
    [action, seed, color, piece, view]
  );

  // UI-thread shared values (zero React re-renders per frame)
  const progress = useSharedValue(0);
  const bodyScaleX = useSharedValue(1);
  const bodyScaleY = useSharedValue(1);
  const bodyTranslateX = useSharedValue(0);
  const bodyTranslateY = useSharedValue(0);
  const bodyRotateDeg = useSharedValue(0);
  const bodyOpacity = useSharedValue(1);

  useEffect(() => {
    cancelAnimation(progress);
    cancelAnimation(bodyScaleX);
    cancelAnimation(bodyScaleY);
    cancelAnimation(bodyTranslateX);
    cancelAnimation(bodyTranslateY);
    cancelAnimation(bodyRotateDeg);
    cancelAnimation(bodyOpacity);

    bodyScaleX.value = 1;
    bodyScaleY.value = 1;
    bodyTranslateX.value = 0;
    bodyTranslateY.value = 0;
    bodyRotateDeg.value = 0;
    bodyOpacity.value = 1;

    // Frame strip playback on UI thread
    if (stripSource && frameCount > 1) {
      progress.value = 0;
      if (loop) {
        progress.value = withDelay(
          phaseDelayMs,
          withRepeat(
            withTiming(frameCount, {
              duration: cycleDurationMs,
              easing: Easing.linear,
            }),
            -1,
            false
          )
        );
      } else {
        progress.value = withTiming(
          frameCount - 0.001,
          {
            duration: cycleDurationMs,
            easing: Easing.linear,
          },
          (finished) => {
            if (finished && onComplete) {
              runOnJS(onComplete)();
            }
          }
        );
      }
    } else {
      progress.value = 0;
    }

    // Action-specific body motion / squash-and-stretch on UI thread
    switch (action) {
      case 'idle': {
        bodyScaleY.value = withDelay(
          phaseDelayMs,
          withRepeat(
            withSequence(
              withTiming(1.028, { duration: 950, easing: Easing.inOut(Easing.sin) }),
              withTiming(0.992, { duration: 950, easing: Easing.inOut(Easing.sin) })
            ),
            -1,
            true
          )
        );
        bodyScaleX.value = withDelay(
          phaseDelayMs,
          withRepeat(
            withSequence(
              withTiming(0.988, { duration: 950, easing: Easing.inOut(Easing.sin) }),
              withTiming(1.012, { duration: 950, easing: Easing.inOut(Easing.sin) })
            ),
            -1,
            true
          )
        );
        break;
      }
      case 'walk': {
        bodyTranslateY.value = withRepeat(
          withSequence(
            withTiming(-3, { duration: 150, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 150, easing: Easing.in(Easing.quad) })
          ),
          -1,
          true
        );
        break;
      }
      case 'run': {
        bodyRotateDeg.value = withTiming(view === 'back' ? 0 : 6, { duration: 120 });
        bodyTranslateY.value = withRepeat(
          withSequence(
            withTiming(-5, { duration: 110, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 110, easing: Easing.in(Easing.quad) })
          ),
          -1,
          true
        );
        break;
      }
      case 'jump': {
        bodyTranslateY.value = withSequence(
          withTiming(-size * 0.42, { duration: 220, easing: Easing.out(Easing.cubic) }),
          withTiming(0, { duration: 220, easing: Easing.in(Easing.cubic) }),
          withSpring(0, { damping: 9, stiffness: 260 })
        );
        bodyScaleY.value = withSequence(
          withTiming(0.88, { duration: 70 }),
          withTiming(1.12, { duration: 140 }),
          withTiming(1, { duration: 160 }),
          withTiming(0.86, { duration: 70 }),
          withSpring(1, { damping: 10, stiffness: 220 })
        );
        break;
      }
      case 'attack': {
        const lunge = view === 'back' ? -6 : 6;
        bodyTranslateY.value = withSequence(
          withTiming(-lunge * 0.5, { duration: 80 }),
          withTiming(lunge, { duration: 100, easing: Easing.out(Easing.cubic) }),
          withSpring(0, { damping: 12, stiffness: 220 })
        );
        bodyScaleX.value = withSequence(
          withTiming(1.08, { duration: 120 }),
          withSpring(1, { damping: 12, stiffness: 240 })
        );
        break;
      }
      case 'capture': {
        bodyScaleX.value = withSequence(
          withTiming(0.92, { duration: 60 }),
          withTiming(1.16, { duration: 110, easing: Easing.out(Easing.back(2)) }),
          withSpring(1, { damping: 10, stiffness: 240 })
        );
        bodyScaleY.value = withSequence(
          withTiming(0.9, { duration: 60 }),
          withTiming(1.16, { duration: 110, easing: Easing.out(Easing.back(2)) }),
          withSpring(1, { damping: 10, stiffness: 240 })
        );
        break;
      }
      case 'defend': {
        bodyScaleX.value = withSequence(
          withTiming(1.06, { duration: 140 }),
          withSpring(1, { damping: 14, stiffness: 200 })
        );
        bodyTranslateY.value = withSequence(
          withTiming(2, { duration: 120 }),
          withSpring(0, { damping: 12, stiffness: 200 })
        );
        break;
      }
      case 'hurt': {
        bodyTranslateX.value = withSequence(
          withTiming(-5, { duration: 55 }),
          withTiming(5, { duration: 65 }),
          withTiming(-3, { duration: 60 }),
          withTiming(3, { duration: 60 }),
          withTiming(0, { duration: 55 })
        );
        break;
      }
      case 'die': {
        bodyRotateDeg.value = withTiming(color === 'w' ? -24 : 24, {
          duration: 380,
          easing: Easing.out(Easing.cubic),
        });
        bodyTranslateY.value = withTiming(size * 0.14, { duration: 420 });
        bodyScaleX.value = withTiming(0.82, { duration: 520 });
        bodyScaleY.value = withTiming(0.82, { duration: 520 });
        bodyOpacity.value = withDelay(
          260,
          withTiming(0.28, { duration: 480, easing: Easing.out(Easing.quad) })
        );
        break;
      }
      case 'victory': {
        bodyTranslateY.value = withRepeat(
          withSequence(
            withTiming(-7, { duration: 220, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 220, easing: Easing.in(Easing.quad) })
          ),
          -1,
          true
        );
        break;
      }
    }
  }, [
    stripSource,
    frameCount,
    action,
    loop,
    cycleDurationMs,
    phaseDelayMs,
    size,
    view,
    color,
    onComplete,
    progress,
    bodyScaleX,
    bodyScaleY,
    bodyTranslateX,
    bodyTranslateY,
    bodyRotateDeg,
    bodyOpacity,
  ]);

  const stripAnimatedStyle = useAnimatedStyle(() => {
    const idx = Math.floor(progress.value) % frameCount;
    return {
      transform: [{ translateX: -idx * size }],
    };
  }, [frameCount, size]);

  const bodyAnimatedStyle = useAnimatedStyle(() => ({
    opacity: bodyOpacity.value,
    transform: [
      { translateX: bodyTranslateX.value },
      { translateY: bodyTranslateY.value },
      { rotate: `${bodyRotateDeg.value}deg` },
      { scaleX: bodyScaleX.value },
      { scaleY: bodyScaleY.value },
    ],
  }));

  if (!stripSource) {
    return (
      <Animated.View style={bodyAnimatedStyle}>
        <Image
          source={staticFallback}
          style={{ width: size, height: size }}
          contentFit="contain"
          transition={0}
          cachePolicy="memory-disk"
        />
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.viewport, { width: size, height: size }, bodyAnimatedStyle]}>
      <Animated.View
        style={[
          styles.strip,
          { width: size * frameCount, height: size },
          stripAnimatedStyle,
        ]}
      >
        <Image
          source={stripSource}
          style={{ width: size * frameCount, height: size }}
          contentFit="fill"
          transition={0}
          cachePolicy="memory-disk"
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    overflow: 'hidden',
  },
  strip: {
    flexDirection: 'row',
  },
});
