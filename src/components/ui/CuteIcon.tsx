import React, { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Stop } from 'react-native-svg';

export type CuteIconName =
  | 'flower'
  | 'sprout'
  | 'leaf'
  | 'water_drop'
  | 'sparkle'
  | 'moon'
  | 'sun'
  | 'flame'
  | 'heart'
  | 'star'
  | 'check'
  | 'close'
  | 'heart_pulse'
  | 'smartwatch'
  | 'tree';

export interface CuteIconProps {
  name: CuteIconName;
  size?: number;
  color?: string;
  accentColor?: string;
  animated?: boolean;
}

/**
 * Hand-drawn cute vector icons inspired by kamran.fyi/cute-icon.
 * Zero new native deps (built on react-native-svg + optional Reanimated micro-motion).
 */
export function CuteIcon({
  name,
  size = 18,
  color = '#E06478',
  accentColor,
  animated = false,
}: CuteIconProps) {
  const motion = useSharedValue(0);

  useEffect(() => {
    if (!animated) {
      motion.value = 0;
      return;
    }
    motion.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [animated, motion]);

  const animStyle = useAnimatedStyle(() => {
    if (!animated) return {};
    if (name === 'flower' || name === 'sprout' || name === 'leaf') {
      return { transform: [{ rotate: `${(motion.value - 0.5) * 10}deg` }] };
    }
    if (name === 'sparkle' || name === 'star' || name === 'flame' || name === 'heart_pulse') {
      return { transform: [{ scale: 0.94 + motion.value * 0.14 }] };
    }
    return { transform: [{ translateY: -motion.value * 1.6 }] };
  });

  const renderGlyph = () => {
    switch (name) {
      case 'flower':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id="fl_g0" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#6DBD5B" />
                <Stop offset="1" stopColor="#4E9A3E" />
              </LinearGradient>
              <LinearGradient id="fl_g1" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#88D272" />
                <Stop offset="1" stopColor="#5DC242" />
              </LinearGradient>
              <LinearGradient id="fl_g2" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FFC0D4" />
                <Stop offset="1" stopColor="#FF80AB" />
              </LinearGradient>
              <LinearGradient id="fl_g3" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FFE461" />
                <Stop offset="1" stopColor="#FFB121" />
              </LinearGradient>
              <LinearGradient id="fl_g4" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FFA58F" />
                <Stop offset="1" stopColor="#FF524F" />
              </LinearGradient>
              <LinearGradient id="fl_g5" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#EF9A45" />
                <Stop offset="1" stopColor="#E05413" />
              </LinearGradient>
              <LinearGradient id="fl_g6" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FFBC60" />
                <Stop offset="1" stopColor="#FF7920" />
              </LinearGradient>
            </Defs>
            {/* Stem & Leaves */}
            <Path d="M32 53V30" stroke="url(#fl_g0)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M32 48C24 48.5 18.5 45 17 38.5C25 37.5 31 41 32 48Z" fill="url(#fl_g1)" />
            <Path d="M32 48C40 48.5 45.5 45 47 38.5C39 37.5 33 41 32 48Z" fill="url(#fl_g1)" />
            {/* 5 Pink Petals */}
            <Circle cx="32" cy="9.2" r="7.4" fill="url(#fl_g2)" />
            <Circle cx="41.32" cy="15.97" r="7.4" fill="url(#fl_g2)" />
            <Circle cx="37.76" cy="26.93" r="7.4" fill="url(#fl_g2)" />
            <Circle cx="26.24" cy="26.93" r="7.4" fill="url(#fl_g2)" />
            <Circle cx="22.68" cy="15.97" r="7.4" fill="url(#fl_g2)" />
            {/* Golden Face Center */}
            <Circle cx="32" cy="19" r="9" fill="url(#fl_g3)" />
            {/* Rosy Cheeks */}
            <G opacity="0.55">
              <Ellipse cx="26.1" cy="21.44" rx="2.38" ry="1.56" fill="url(#fl_g4)" />
              <Ellipse cx="37.9" cy="21.44" rx="2.38" ry="1.56" fill="url(#fl_g4)" />
            </G>
            {/* Sparkling Eyes & Smile */}
            <Ellipse cx="27.7" cy="18" rx="2.01" ry="2.54" fill="#2A2140" />
            <Circle cx="28.36" cy="17.06" r="0.78" fill="#FFFFFF" />
            <Circle cx="27" cy="19.11" r="0.37" fill="#FFFFFF" />
            <Ellipse cx="36.3" cy="18" rx="2.01" ry="2.54" fill="#2A2140" />
            <Circle cx="36.96" cy="17.06" r="0.78" fill="#FFFFFF" />
            <Circle cx="35.6" cy="19.11" r="0.37" fill="#FFFFFF" />
            <Path d="M29.87 21.77q2.13 2.46 4.26 0" fill="none" stroke="#2A2140" strokeWidth="1.64" strokeLinecap="round" strokeLinejoin="round" />
            {/* Terracotta Pot */}
            <Path d="M20 53H44L41.5 59Q40.5 61.5 37.5 61.5H26.5Q23.5 61.5 22.5 59Z" fill="url(#fl_g5)" />
            <Path d="M20.2 49.5H43.8C45.74 49.5 47 50.76 47 52.7V52.7C47 54.64 45.74 55.9 43.8 55.9H20.2C18.26 55.9 17 54.64 17 52.7V52.7C17 50.76 18.26 49.5 20.2 49.5Z" fill="url(#fl_g6)" />
          </Svg>
        );

      case 'sprout': {
        const soil = accentColor ?? '#A16207';
        return (
          <G>
            {/* Stem */}
            <Path
              d="M12 19.5V10.5"
              stroke={color}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            {/* Left & Right rounded leaves */}
            <Path
              d="M12 12.2C8.2 12.2 5.5 9.8 5.5 6.4c3.4 0 6.5 2.3 6.5 5.8Z"
              fill={color}
              fillOpacity="0.88"
              stroke={color}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <Path
              d="M12 11.2c3.8 0 6.5-2.4 6.5-5.8-3.4 0-6.5 2.3-6.5 5.8Z"
              fill={color}
              stroke={color}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Cute soil mound */}
            <Ellipse cx="12" cy="20" rx="5.2" ry="1.8" fill={soil} fillOpacity="0.72" />
          </G>
        );
      }

      case 'leaf':
        return (
          <G>
            <Path
              d="M6 18.5C5.5 11.2 10.6 5.5 18.8 5.2c.2 8.2-4.9 13.7-12.8 13.3Z"
              fill={color}
              fillOpacity="0.85"
              stroke={color}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <Path
              d="M5.5 19c3.8-3.8 7.5-7.4 12.5-12.8"
              stroke="#FFFFFF"
              strokeOpacity="0.7"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </G>
        );

      case 'water_drop':
        return (
          <G>
            <Path
              d="M12 3.2C12 3.2 5.6 10.6 5.6 14.8a6.4 6.4 0 0 0 12.8 0C18.4 10.6 12 3.2 12 3.2Z"
              fill={color}
              fillOpacity="0.92"
              stroke={color}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Glossy cute shine */}
            <Path
              d="M9.1 13.9c0-1.6.9-3.4 1.8-4.8"
              stroke="#FFFFFF"
              strokeOpacity="0.82"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
            />
            <Circle cx="9.2" cy="16.4" r="0.9" fill="#FFFFFF" fillOpacity="0.75" />
          </G>
        );

      case 'sparkle': {
        const sub = accentColor ?? color;
        return (
          <G>
            <Path
              d="M11 3.5l1.6 5.1 5.1 1.6-5.1 1.6L11 16.9l-1.6-5.1-5.1-1.6 5.1-1.6L11 3.5Z"
              fill={color}
              stroke={color}
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <Path
              d="M18.2 14.2l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1Z"
              fill={sub}
              fillOpacity="0.82"
            />
          </G>
        );
      }

      case 'moon': {
        const star = accentColor ?? '#FDE047';
        return (
          <G>
            <Path
              d="M15.8 14.9A7.2 7.2 0 0 1 9.1 4.6a7.6 7.6 0 1 0 9.6 9.9 7 7 0 0 1-2.9.4Z"
              fill={color}
              stroke={color}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <Path
              d="M17.8 4.4l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6.6-1.7Z"
              fill={star}
            />
          </G>
        );
      }

      case 'sun': {
        const core = accentColor ?? '#FDE047';
        return (
          <G>
            <Circle cx="12" cy="12" r="5.2" fill={core} stroke={color} strokeWidth="1.4" />
            <Path
              d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"
              stroke={color}
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <Circle cx="10.4" cy="11.4" r="0.65" fill="#78350F" />
            <Circle cx="13.6" cy="11.4" r="0.65" fill="#78350F" />
            <Path
              d="M10.6 13.3c.5.6 2.3.6 2.8 0"
              stroke="#78350F"
              strokeWidth="1"
              strokeLinecap="round"
              fill="none"
            />
          </G>
        );
      }

      case 'flame': {
        const inner = accentColor ?? '#FDE047';
        return (
          <G>
            <Path
              d="M12.2 3c.5 3.1 3.6 4.7 4.5 7.9a5.8 5.8 0 0 1-11.2 1.8c-.4-1.6.1-3.4 1.3-4.6.2 1.2.9 1.8 1.6 1.9C8.2 7.3 9.8 4.9 12.2 3Z"
              fill={color}
              stroke={color}
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <Path
              d="M12 11.4c.5 1.4 2 2.2 2.2 3.8a2.5 2.5 0 0 1-4.8.7c-.2-1 .3-2 .9-2.5.1.5.5.8.8.8.2-.9.5-1.9.9-2.8Z"
              fill={inner}
            />
          </G>
        );
      }

      case 'heart':
        return (
          <G>
            <Path
              d="M12 20.1s-7.4-4.5-7.4-10.1a4.3 4.3 0 0 1 7.4-2.9A4.3 4.3 0 0 1 19.4 10c0 5.6-7.4 10.1-7.4 10.1Z"
              fill={color}
              stroke={color}
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <Path
              d="M7.6 9.6c.2-1.1 1-1.9 2.1-2.1"
              stroke="#FFFFFF"
              strokeOpacity="0.78"
              strokeWidth="1.4"
              strokeLinecap="round"
              fill="none"
            />
          </G>
        );

      case 'star':
        return (
          <G>
            <Path
              d="M12 3.4l2.45 4.96 5.47.8-3.96 3.86.94 5.45L12 15.9l-4.9 2.57.94-5.45-3.96-3.86 5.47-.8L12 3.4Z"
              fill={color}
              stroke={color}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <Circle cx="10.2" cy="10.3" r="0.9" fill="#FFFFFF" fillOpacity="0.55" />
          </G>
        );

      case 'check':
        return (
          <G>
            <Path
              d="M5.5 12.6l4.2 4.3 8.8-9.2"
              stroke={color}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </G>
        );

      case 'close':
        return (
          <G>
            <Path
              d="M7 7l10 10M17 7L7 17"
              stroke={color}
              strokeWidth="2.9"
              strokeLinecap="round"
              fill="none"
            />
          </G>
        );

      case 'heart_pulse':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id="hp_g0" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FFDFE4" />
                <Stop offset="1" stopColor="#FFB9CB" />
              </LinearGradient>
              <LinearGradient id="hp_g1" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FF9882" />
                <Stop offset="1" stopColor="#FF4242" />
              </LinearGradient>
              <LinearGradient id="hp_g2" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#76A8FF" />
                <Stop offset="1" stopColor="#365BFF" />
              </LinearGradient>
              <LinearGradient id="hp_g3" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FFE461" />
                <Stop offset="1" stopColor="#FFB121" />
              </LinearGradient>
            </Defs>
            <G transform="translate(4.5 5) scale(0.86)">
              <Path
                d="M35.5 56.5Q32 59.5 28.5 56.5C17.5 47.5 3.5 37 3.5 22.5C3.5 12.5 11 6 19.5 6C25 6 29.5 9 32 13C34.5 9 39 6 44.5 6C53 6 60.5 12.5 60.5 22.5C60.5 37 46.5 47.5 35.5 56.5Z"
                fill="url(#hp_g0)"
                stroke="url(#hp_g1)"
                strokeWidth="7"
                strokeLinejoin="round"
              />
            </G>
            <Path
              d="M3 34H18L23.5 19L33 46L39 34H61"
              fill="none"
              stroke="url(#hp_g2)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle cx="23.5" cy="19" r="3.6" fill="url(#hp_g3)" />
          </Svg>
        );

      case 'smartwatch': {
        const dial = accentColor ?? '#10B981';
        return (
          <G>
            {/* Top & bottom strap tabs */}
            <Path
              d="M9.2 3h5.6l.6 3H8.6l.6-3ZM8.6 18h6.8l-.6 3H9.2l-.6-3Z"
              fill={color}
              fillOpacity="0.62"
            />
            {/* Watch body */}
            <Path
              d="M8.5 6h7a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z"
              fill={color}
              stroke={color}
              strokeWidth="1.1"
            />
            {/* Side crown */}
            <Path d="M19.2 10.2v3.6" stroke={color} strokeWidth="2" strokeLinecap="round" />
            {/* Inner dial screen + tiny pulse */}
            <Path
              d="M8.9 7.8h6.2a1.4 1.4 0 0 1 1.4 1.4v5.6a1.4 1.4 0 0 1-1.4 1.4H8.9a1.4 1.4 0 0 1-1.4-1.4V9.2a1.4 1.4 0 0 1 1.4-1.4Z"
              fill="#0F172A"
              fillOpacity="0.88"
            />
            <Path
              d="M8.7 12h1.6l1-2 1.4 3.6 1-1.6h1.6"
              stroke={dial}
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </G>
        );
      }

      case 'tree': {
        const trunk = accentColor ?? '#A16207';
        return (
          <G>
            {/* Trunk */}
            <Path
              d="M10.5 16.5h3v4.2h-3z"
              fill={trunk}
            />
            {/* Rounded layered cozy canopy */}
            <Circle cx="12" cy="8.5" r="5" fill={color} />
            <Circle cx="8.3" cy="12.6" r="4.1" fill={color} fillOpacity="0.92" />
            <Circle cx="15.7" cy="12.6" r="4.1" fill={color} fillOpacity="0.92" />
            <Circle cx="10.4" cy="7" r="1.2" fill="#FFFFFF" fillOpacity="0.32" />
            <Ellipse cx="12" cy="20.7" rx="4.5" ry="1.2" fill={trunk} fillOpacity="0.45" />
          </G>
        );
      }
    }
  };

  const svg =
    name === 'heart_pulse' || name === 'flower' ? (
      (renderGlyph() as React.ReactElement)
    ) : (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {renderGlyph()}
      </Svg>
    );

  if (!animated) return svg;
  return <Animated.View style={animStyle}>{svg}</Animated.View>;
}
