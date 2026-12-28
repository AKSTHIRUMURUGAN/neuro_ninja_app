import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

interface HabitPlantSpriteProps {
  habitId: string;
  /** 0..1 progress (daily habits: 0 or 1; numeric habits: current/target) */
  progress: number;
  size?: number;
}

const PETAL_COLORS = ['#F472B6', '#F59E0B', '#38BDF8', '#A78BFA', '#10B981', '#FB7185'];
const POT_COLORS = ['#C27D5E', '#8D7B68', '#7FA99B', '#B08968'];

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Seeded SVG living plant per habit (pot -> stem -> leaves -> bloomed flower).
 * Preserves plant on missed days; reverses smoothly on undo.
 */
export function HabitPlantSprite({ habitId, progress, size = 38 }: HabitPlantSpriteProps) {
  const seed = hashId(habitId);
  const petalColor = PETAL_COLORS[seed % PETAL_COLORS.length];
  const potColor = POT_COLORS[seed % POT_COLORS.length];

  const [sway] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  const clamped = Math.max(0, Math.min(1, progress));
  const isBloomed = clamped >= 1;

  useEffect(() => {
    if (!isBloomed || reduceMotion) {
      sway.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sway, {
          toValue: -1,
          duration: 2400,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isBloomed, reduceMotion, sway]);

  const rotateDeg = sway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-3deg', '3deg'],
  });

  const stemTopY = 30 - clamped * 16;

  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate: rotateDeg }] }}>
      <Svg width={size} height={size} viewBox="0 0 40 40">
        {/* Pot + Soil */}
        <Rect x="13" y="29" width="14" height="8" rx="2" fill={potColor} />
        <Rect x="11" y="27" width="18" height="3.5" rx="1.5" fill={potColor} />
        <Ellipse cx="20" cy="27.5" rx="7" ry="1.6" fill="#4A3528" />

        {/* Stem */}
        {clamped > 0.05 ? (
          <Path
            d={`M20 28 Q ${seed % 2 === 0 ? 18 : 22} ${(28 + stemTopY) / 2} 20 ${stemTopY}`}
            stroke="#22C55E"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        ) : (
          <Circle cx="20" cy="26" r="2" fill="#86EFAC" />
        )}

        {/* Leaves */}
        {clamped >= 0.3 ? (
          <Ellipse cx="15" cy={stemTopY + 6} rx="4" ry="2.2" transform={`rotate(-25 15 ${stemTopY + 6})`} fill="#4ADE80" />
        ) : null}
        {clamped >= 0.55 ? (
          <Ellipse cx="25" cy={stemTopY + 4} rx="4" ry="2.2" transform={`rotate(25 25 ${stemTopY + 4})`} fill="#22C55E" />
        ) : null}

        {/* Bud / Bloomed Flower */}
        {clamped >= 0.75 && !isBloomed ? (
          <Circle cx="20" cy={stemTopY} r="3" fill={petalColor} opacity={0.75} />
        ) : null}
        {isBloomed ? (
          <>
            {[0, 72, 144, 216, 288].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const px = 20 + Math.cos(rad) * 4.2;
              const py = stemTopY + Math.sin(rad) * 4.2;
              return <Circle key={deg} cx={px} cy={py} r="2.8" fill={petalColor} />;
            })}
            <Circle cx="20" cy={stemTopY} r="2.4" fill="#FDE047" />
          </>
        ) : null}
      </Svg>
    </Animated.View>
  );
}
