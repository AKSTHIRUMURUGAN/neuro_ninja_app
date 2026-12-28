import React, { useEffect, useState } from 'react';
import {
  Animated as RNAnimated,
  Easing as RNEasing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  COZY_EASE,
  COZY_MS,
  COZY_REWARD_GOLD,
  COZY_SQUASH_SCALE,
  getCozyStaggerDelay,
} from '../../constants/motion';

interface CozyPressScaleProps {
  children: React.ReactNode;
  onPress?: (e: GestureResponderEvent) => void;
  onLongPress?: (e: GestureResponderEvent) => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  squashScale?: number;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'link' | 'none';
}

/**
 * Law 10 (Soft Squash & Stretch) + Law 14 (Timing 150ms) + Law 15 (Interruptible).
 */
export function CozyPressScale({
  children,
  onPress,
  onLongPress,
  disabled,
  style,
  squashScale = COZY_SQUASH_SCALE,
  accessibilityLabel,
  accessibilityRole = 'button',
}: CozyPressScaleProps) {
  const [scale] = useState(() => new RNAnimated.Value(1));

  const animateTo = (toValue: number) => {
    RNAnimated.timing(scale, {
      toValue,
      duration: COZY_MS.micro,
      easing: RNEasing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      onPressIn={() => animateTo(squashScale)}
      onPressOut={() => animateTo(1)}
    >
      <RNAnimated.View style={[style, { transform: [{ scale }] }]}>{children}</RNAnimated.View>
    </Pressable>
  );
}

interface CozyStaggerItemProps {
  index: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  offsetY?: number;
}

/**
 * Law 3 (Staggering 80ms) + Law 14 (Timing 250ms) + Law 9 (Slow In, Slow Out).
 */
export function CozyStaggerItem({
  index,
  children,
  style,
  offsetY = 14,
}: CozyStaggerItemProps) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(offsetY);

  useEffect(() => {
    const delay = getCozyStaggerDelay(index);
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: COZY_MS.card, easing: COZY_EASE })
    );
    translateY.value = withDelay(
      delay,
      withTiming(0, { duration: COZY_MS.card, easing: COZY_EASE })
    );
  }, [index, opacity, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

interface CozyGoldXpPopProps {
  label: string;
  triggerKey: number;
}

/**
 * Law 6 (Doherty <400ms) + Law 12 (Arcs) + Law 13 (Von Restorff Gold) + Law 11 (Follow-Through).
 */
export function CozyGoldXpPop({ label, triggerKey }: CozyGoldXpPopProps) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(0);
  const translateX = useSharedValue(0);
  const scale = useSharedValue(0.85);

  useEffect(() => {
    if (triggerKey <= 0) return;
    opacity.value = 0;
    translateY.value = 6;
    translateX.value = 0;
    scale.value = 0.85;

    opacity.value = withSequence(
      withTiming(1, { duration: 120, easing: COZY_EASE }),
      withDelay(320, withTiming(0, { duration: COZY_MS.exit, easing: COZY_EASE }))
    );
    translateY.value = withTiming(-28, {
      duration: 520,
      easing: COZY_EASE,
    });
    translateX.value = withSequence(
      withTiming(8, { duration: 240, easing: COZY_EASE }),
      withTiming(2, { duration: 280, easing: COZY_EASE })
    );
    scale.value = withSequence(
      withTiming(1.06, { duration: 160, easing: COZY_EASE }),
      withTiming(1, { duration: COZY_MS.followThrough, easing: COZY_EASE })
    );
  }, [triggerKey, opacity, scale, translateX, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  if (triggerKey <= 0) return null;

  return (
    <Animated.View pointerEvents="none" style={[styles.xpPop, animStyle]}>
      <View style={styles.xpBadge}>
        <Text style={styles.xpText}>{label}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  xpPop: {
    position: 'absolute',
    top: -8,
    right: 12,
    zIndex: 30,
  },
  xpBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: COZY_REWARD_GOLD,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 4,
  },
  xpText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#1F1600',
  },
});
