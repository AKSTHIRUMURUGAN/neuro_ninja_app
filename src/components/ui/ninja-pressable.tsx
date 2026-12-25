import * as Haptics from 'expo-haptics';
import React from 'react';
import { Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { COZY_EASE, COZY_MS } from '../../constants/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface NinjaPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  haptic?: 'light' | 'selection' | 'none';
  scaleTo?: number;
  rippleColor?: string;
}

/**
 * Native Android-first Pressable with UI-thread Reanimated scale spring,
 * Android Material ripple, and optional tactile haptic feedback.
 */
export function NinjaPressable({
  style,
  haptic = 'selection',
  scaleTo = 0.97,
  rippleColor = 'rgba(255, 255, 255, 0.08)',
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  children,
  ...rest
}: NinjaPressableProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      android_ripple={
        Platform.OS === 'android' && !disabled
          ? { color: rippleColor, borderless: false }
          : undefined
      }
      style={[animatedStyle, style]}
      onPressIn={(e) => {
        scale.set(withTiming(scaleTo, { duration: COZY_MS.micro, easing: COZY_EASE }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withTiming(1, { duration: COZY_MS.micro, easing: COZY_EASE }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic === 'selection') {
          void Haptics.selectionAsync();
        } else if (haptic === 'light') {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        onPress?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}
