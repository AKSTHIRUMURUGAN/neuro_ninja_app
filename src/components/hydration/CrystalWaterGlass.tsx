import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import {
  Canvas,
  Circle,
  Group,
  LinearGradient,
  Oval,
  Path,
  RadialGradient,
  RoundedRect,
  Skia,
  rect,
  rrect,
  vec,
} from '@shopify/react-native-skia';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { COZY_TIMING_MICRO } from '../../constants/motion';
import {
  BUBBLE_SEEDS,
  CONDENSATION_SEEDS,
  HYDRATION_VARIANTS,
  SPARKLE_SEEDS,
  easeOutCubic,
  sloshOffset,
  type HydrationVariant,
} from './water-physics';

export interface CrystalWaterGlassProps {
  /** Real water level 0..1 */
  level: number;
  variant?: HydrationVariant;
  width?: number;
  height?: number;
  /** Increment to trigger a pour animation + sparkle burst + floating text */
  pourTrigger?: number;
  /** Increment to trigger a drink tilt animation */
  drinkTrigger?: number;
  /** Plays the seamless 6s showcase loop (Idle -> Pour -> Settle -> Drink -> Glow) */
  autoLoop?: boolean;
  /** Optional pop label on pour/glow */
  popLabel?: string;
  goalReached?: boolean;
  /** Optional beverage liquid colors inside the same glass */
  liquidColorOverride?: { top: string; mid: string; deep: string };
}

export function CrystalWaterGlass({
  level,
  variant = 'morning',
  width = 112,
  height = 148,
  pourTrigger = 0,
  drinkTrigger = 0,
  autoLoop = false,
  popLabel = '+250ml',
  goalReached = false,
  liquidColorOverride,
}: CrystalWaterGlassProps) {
  const basePalette = HYDRATION_VARIANTS[variant];
  const palette = liquidColorOverride
    ? {
        ...basePalette,
        waterTop: liquidColorOverride.top,
        waterMid: liquidColorOverride.mid,
        waterDeep: liquidColorOverride.deep,
      }
    : basePalette;
  const [tick, setTick] = useState(0);
  const [displayLevel, setDisplayLevel] = useState(level);
  const [pourActive, setPourActive] = useState(false);
  const [burstAlpha, setBurstAlpha] = useState(0);
  const [glowAlpha, setGlowAlpha] = useState(0);
  const [popAlpha, setPopAlpha] = useState(0);
  const [popY, setPopY] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);
  const [sloshAmp, setSloshAmp] = useState(1.2);
  const [drinkPhase, setDrinkPhase] = useState(0);

  const glassTranslateY = useSharedValue(0);
  const glassRotate = useSharedValue(0);
  const glassScale = useSharedValue(1);

  // Continuous lightweight 30-60fps visual clock for ripples, bubbles, caustics & autoLoop
  useEffect(() => {
    let rafId = 0;
    let start = performance.now();
    let pourStart = -1;
    let drinkStart = -1;
    let prevPourTrigger = pourTrigger;
    let prevDrinkTrigger = drinkTrigger;
    let baseLevel = level;
    let targetLevel = level;

    const step = (now: number) => {
      const elapsedSec = (now - start) / 1000;
      setTick(elapsedSec);

      if (autoLoop) {
        const lt = elapsedSec % 6;
        if (lt < 1.0) {
          setDisplayLevel(0.4);
          setPourActive(false);
          setSloshAmp(1.3);
          setDrinkPhase(0);
          setGlowAlpha(0);
          setBurstAlpha(0);
          setPopAlpha(0);
          glassTranslateY.value = 0;
          glassRotate.value = 0;
        } else if (lt < 2.5) {
          const p = (lt - 1.0) / 1.5;
          setDisplayLevel(0.4 + easeOutCubic(p) * 0.45);
          setPourActive(true);
          setSloshAmp(1.4 + Math.sin(p * Math.PI) * 5.2);
          setBurstAlpha(Math.max(0, 1 - Math.abs(p - 0.5) * 2.2) * 0.65);
          setDrinkPhase(0);
          setGlowAlpha(0);
          setPopAlpha(0);
          glassTranslateY.value = Math.sin(p * 28) * 0.8;
          glassRotate.value = 0;
        } else if (lt < 3.5) {
          const s = lt - 2.5;
          setDisplayLevel(0.85);
          setPourActive(false);
          setSloshAmp(Math.exp(-3.1 * s) * 6.0);
          setBurstAlpha(0);
          setDrinkPhase(0);
          setGlowAlpha(0);
          setPopAlpha(0);
          glassTranslateY.value = 0;
          glassRotate.value = 0;
        } else if (lt < 5.0) {
          const d = (lt - 3.5) / 1.5;
          const arc = Math.sin(d * Math.PI);
          setDrinkPhase(arc);
          setDisplayLevel(0.85 - Math.min(1, d * 1.15) * 0.3);
          setPourActive(false);
          setSloshAmp(1.8 + arc * 3.5);
          setGlowAlpha(0);
          setPopAlpha(0);
          glassTranslateY.value = -arc * 18;
          glassRotate.value = arc * 22;
        } else {
          const g = lt - 5.0;
          setDrinkPhase(0);
          setDisplayLevel(0.55);
          setPourActive(false);
          setSloshAmp(Math.exp(-3 * g) * 2.5);
          setGlowAlpha(Math.sin(g * Math.PI) * 0.65);
          setBurstAlpha(Math.sin(g * Math.PI) * 0.9);
          setPopAlpha(Math.sin(g * Math.PI));
          setPopY(-g * 26);
          glassTranslateY.value = 0;
          glassRotate.value = 0;
        }
      } else {
        // Triggered interactive mode
        if (pourTrigger !== prevPourTrigger) {
          prevPourTrigger = pourTrigger;
          pourStart = elapsedSec;
          baseLevel = Math.max(0.06, level - 0.14);
          targetLevel = level;
        }
        if (drinkTrigger !== prevDrinkTrigger) {
          prevDrinkTrigger = drinkTrigger;
          drinkStart = elapsedSec;
        }

        if (pourStart >= 0) {
          const p = elapsedSec - pourStart;
          if (reduceMotion) {
            pourStart = -1;
            setDisplayLevel(level);
            setPourActive(false);
            setSloshAmp(0);
            setBurstAlpha(0);
            setGlowAlpha(0);
            setPopAlpha(0);
          } else if (p < 0.75) {
            const frac = easeOutCubic(p / 0.75);
            setDisplayLevel(baseLevel + (targetLevel - baseLevel) * frac);
            setPourActive(p < 0.45);
            setSloshAmp(1.4 + Math.sin((p / 0.75) * Math.PI) * 5.0);
            setBurstAlpha(Math.max(0, 1 - p / 0.75));
            setGlowAlpha(Math.sin((p / 0.75) * Math.PI) * 0.45);
            setPopAlpha(Math.max(0, 1 - p / 0.95));
            setPopY(-p * 30);
          } else if (p < 1.75) {
            const s = p - 0.75;
            setDisplayLevel(level);
            setPourActive(false);
            setSloshAmp(1.2 + Math.exp(-3.2 * s) * 4.6);
            setBurstAlpha(0);
            setGlowAlpha(0);
            setPopAlpha(0);
          } else {
            pourStart = -1;
            setDisplayLevel(level);
            setSloshAmp(1.2);
          }
        } else {
          setDisplayLevel((prev) => prev + (level - prev) * 0.12);
          setPourActive(false);
        }

        if (drinkStart >= 0) {
          const d = elapsedSec - drinkStart;
          if (d < 1.2) {
            const arc = Math.sin((d / 1.2) * Math.PI);
            setDrinkPhase(arc);
            glassTranslateY.value = -arc * 14;
            glassRotate.value = arc * 20;
            setSloshAmp(1.5 + arc * 3.5);
          } else {
            drinkStart = -1;
            setDrinkPhase(0);
            glassTranslateY.value = 0;
            glassRotate.value = 0;
          }
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoLoop, level, pourTrigger, drinkTrigger, glassRotate, glassTranslateY, reduceMotion]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: glassTranslateY.value },
      { rotate: `${glassRotate.value}deg` },
      { scale: withTiming(goalReached ? 1.02 : glassScale.value, COZY_TIMING_MICRO) },
    ],
  }));

  // Glass geometry (single base shape for 100% consistency)
  const gX = width * 0.22;
  const gW = width * 0.56;
  const gTop = height * (palette.isSportsBottle ? 0.22 : 0.14);
  const gBot = height * 0.84;
  const gH = gBot - gTop;
  const radius = palette.isSportsBottle ? gW * 0.26 : gW * 0.18;

  const clampedLvl = Math.max(0.03, Math.min(0.96, displayLevel));
  const innerPad = 3;
  const innerTop = gTop + innerPad;
  const innerBot = gBot - 10;
  const innerH = innerBot - innerTop;
  const surfaceY = innerBot - innerH * clampedLvl;

  const slosh = sloshOffset(tick, sloshAmp);
  const counterTiltOffset = drinkPhase * -14;

  // Inner rounded-rect clip (Skia v2.14 compatible)
  const clipRect = rrect(
    rect(gX + innerPad, innerTop, gW - innerPad * 2, innerH + 6),
    radius - 2,
    radius - 2
  );

  // Build wave SVG paths (Skia v2.14 immutable Path API)
  const steps = 12;
  let frontD = `M ${gX - 8} ${gBot + 8} L ${gX - 8} ${surfaceY + counterTiltOffset * 0.35}`;
  let backD = `M ${gX - 8} ${gBot + 8} L ${gX - 8} ${surfaceY - 2 + counterTiltOffset * 0.35}`;
  for (let i = 0; i <= steps; i += 1) {
    const frac = i / steps;
    const x = gX + frac * gW;
    const tiltShift = (frac - 0.5) * counterTiltOffset;
    const fWave =
      Math.sin(frac * Math.PI * 2.1 + tick * 3.4) * (1.1 + sloshAmp * 0.36) +
      (frac - 0.5) * slosh * 0.7;
    const bWave =
      Math.sin(frac * Math.PI * 2.1 + tick * 3.4 + Math.PI * 0.65) *
        (1.0 + sloshAmp * 0.28) -
      (frac - 0.5) * slosh * 0.5;
    frontD += ` L ${x.toFixed(1)} ${(surfaceY + tiltShift + fWave).toFixed(1)}`;
    backD += ` L ${x.toFixed(1)} ${(surfaceY - 2 + tiltShift + bWave).toFixed(1)}`;
  }
  frontD += ` L ${gX + gW + 8} ${gBot + 8} Z`;
  backD += ` L ${gX + gW + 8} ${gBot + 8} Z`;

  const frontWave = Skia.Path.MakeFromSVGString(frontD) ?? frontD;
  const backWave = Skia.Path.MakeFromSVGString(backD) ?? backD;

  const totalGlow = Math.max(glowAlpha, goalReached ? 0.52 + Math.sin(tick * 2.5) * 0.12 : 0);

  return (
    <View style={[styles.wrap, { width, height }]}>
      <Animated.View style={[StyleSheet.absoluteFill, animStyle]}>
        <Canvas style={{ width, height }}>
          {/* Ambient Goal / Pour Glow */}
          {totalGlow > 0.02 && (
            <Circle
              cx={width / 2}
              cy={gTop + gH * 0.52}
              r={width * 0.48}
              opacity={totalGlow}
            >
              <RadialGradient
                c={vec(width / 2, gTop + gH * 0.52)}
                r={width * 0.48}
                colors={[palette.glowColor, 'rgba(56,189,248,0)']}
              />
            </Circle>
          )}

          {/* Table Contact Shadow */}
          <Oval
            x={gX - 6}
            y={gBot + 2}
            width={gW + 12}
            height={11}
            color="rgba(15, 23, 42, 0.22)"
          />

          {/* Animated Caustics Light Projection on Table */}
          <Oval
            x={gX + 4 + slosh * 1.4}
            y={gBot + 3}
            width={gW - 8}
            height={9}
            color={palette.causticColor}
            opacity={0.45 + Math.sin(tick * 2.8) * 0.18}
          />

          {/* Workout Sports Bottle Cap & Neck */}
          {palette.isSportsBottle && (
            <>
              <RoundedRect
                x={width * 0.36}
                y={height * 0.12}
                width={width * 0.28}
                height={height * 0.1}
                r={6}
                color="#334155"
              />
              <RoundedRect
                x={width * 0.39}
                y={height * 0.07}
                width={width * 0.22}
                height={height * 0.06}
                r={4}
                color="#0EA5E9"
              />
            </>
          )}

          {/* Glass Back Cavity */}
          <RoundedRect
            x={gX}
            y={gTop}
            width={gW}
            height={gH}
            r={radius}
            color="rgba(226, 242, 255, 0.16)"
          />

          {/* Pour Stream from top */}
          {pourActive && (
            <RoundedRect
              x={width / 2 - 2.5}
              y={0}
              width={5}
              height={Math.max(8, surfaceY + 4)}
              r={2.5}
              color="rgba(204, 242, 255, 0.85)"
            />
          )}

          {/* Clipped Water Body + Props + Rising Bubbles */}
          <Group clip={clipRect}>
            <Path path={backWave} color={palette.waterTop} opacity={0.48} />
            <Path path={frontWave}>
              <LinearGradient
                start={vec(gX, surfaceY)}
                end={vec(gX, innerBot)}
                colors={[palette.waterTop, palette.waterMid, palette.waterDeep]}
              />
            </Path>

            {/* Floating Translucent Ice Cubes (bob + gentle rotation with water) */}
            {clampedLvl > 0.14 && (
              <>
                <Group
                  origin={vec(gX + gW * 0.34, surfaceY + 10)}
                  transform={[
                    { rotate: (reduceMotion ? 0.08 : Math.sin(tick * 1.9) * 0.12 + slosh * 0.02) },
                  ]}
                >
                  <RoundedRect
                    x={gX + gW * 0.22}
                    y={surfaceY + 2 + (reduceMotion ? 0 : Math.sin(tick * 2.1) * 2)}
                    width={gW * 0.22}
                    height={gW * 0.2}
                    r={5}
                    color="rgba(255, 255, 255, 0.44)"
                  />
                  <RoundedRect
                    x={gX + gW * 0.24}
                    y={surfaceY + 4 + (reduceMotion ? 0 : Math.sin(tick * 2.1) * 2)}
                    width={gW * 0.1}
                    height={3}
                    r={1.5}
                    color="rgba(255, 255, 255, 0.72)"
                  />
                </Group>

                <Group
                  origin={vec(gX + gW * 0.66, surfaceY + 12)}
                  transform={[
                    { rotate: (reduceMotion ? -0.1 : Math.cos(tick * 1.7) * 0.14 - slosh * 0.02) },
                  ]}
                >
                  <RoundedRect
                    x={gX + gW * 0.56}
                    y={surfaceY + 4 + (reduceMotion ? 0 : Math.cos(tick * 1.8) * 2)}
                    width={gW * 0.2}
                    height={gW * 0.18}
                    r={4}
                    color="rgba(255, 255, 255, 0.38)"
                  />
                </Group>
              </>
            )}

            {/* Surface Ripple Oval + Splash Droplets on Pour */}
            {burstAlpha > 0.02 && (
              <>
                <Oval
                  x={width / 2 - (12 + (1 - burstAlpha) * 24)}
                  y={surfaceY - 3}
                  width={(12 + (1 - burstAlpha) * 24) * 2}
                  height={6}
                  style="stroke"
                  strokeWidth={1.6}
                  color={`rgba(255, 255, 255, ${Math.min(0.85, burstAlpha)})`}
                />
                <Circle
                  cx={width / 2 - 14 * (1 - burstAlpha)}
                  cy={surfaceY - 12 * Math.sin(burstAlpha * Math.PI)}
                  r={2.4}
                  color={`rgba(255, 255, 255, ${burstAlpha})`}
                />
                <Circle
                  cx={width / 2 + 16 * (1 - burstAlpha)}
                  cy={surfaceY - 10 * Math.sin(burstAlpha * Math.PI)}
                  r={2}
                  color={`rgba(255, 255, 255, ${burstAlpha})`}
                />
              </>
            )}

            {/* Morning Lemon Slice */}
            {palette.showLemonIce && clampedLvl > 0.22 && (
              <>
                <Circle
                  cx={gX + gW * 0.32}
                  cy={surfaceY + 12 + Math.sin(tick * 2.1) * 2}
                  r={gW * 0.18}
                  color="rgba(250, 204, 21, 0.72)"
                />
                <Circle
                  cx={gX + gW * 0.32}
                  cy={surfaceY + 12 + Math.sin(tick * 2.1) * 2}
                  r={gW * 0.14}
                  color="rgba(254, 249, 195, 0.82)"
                />
              </>
            )}

            {/* 20 Rising Bubbles */}
            {BUBBLE_SEEDS.map((b) => {
              const travel = (b.phase + tick * b.speed) % 1;
              const bx =
                gX +
                b.xRatio * gW +
                Math.sin(tick * 2.6 + b.id) * b.wobbleAmp;
              const by = innerBot - travel * Math.max(8, innerBot - surfaceY - 3);
              if (by < surfaceY + 2) return null;
              return (
                <Circle
                  key={b.id}
                  cx={bx}
                  cy={by}
                  r={b.radius}
                  color="rgba(255, 255, 255, 0.58)"
                />
              );
            })}

            {/* Surface Meniscus Specular Line */}
            <RoundedRect
              x={gX + 4}
              y={surfaceY - 1 + slosh * 0.15}
              width={gW - 8}
              height={2.2}
              r={1.1}
              color="rgba(255, 255, 255, 0.72)"
            />
          </Group>

          {/* Thick Glass Base (IOR 1.52 band) */}
          <RoundedRect
            x={gX + 2}
            y={gBot - 10}
            width={gW - 4}
            height={10}
            r={radius * 0.6}
            color="rgba(224, 242, 254, 0.55)"
          />

          {/* Measurement Tick Marks (25%, 50%, 75%, 100%) */}
          {[0.25, 0.5, 0.75, 1].map((mark) => {
            const markY = innerBot - innerH * mark;
            return (
              <RoundedRect
                key={mark}
                x={gX + gW - 12}
                y={markY}
                width={mark === 0.5 || mark === 1 ? 9 : 6}
                height={1.6}
                r={0.8}
                color="rgba(255, 255, 255, 0.55)"
              />
            );
          })}

          {/* Outer Glass Rim & Dual Reflections */}
          <RoundedRect
            x={gX}
            y={gTop}
            width={gW}
            height={gH}
            r={radius}
            style="stroke"
            strokeWidth={2}
            color={palette.edgeTint}
          />
          <RoundedRect
            x={gX + 6}
            y={gTop + 10}
            width={5}
            height={gH - 26}
            r={2.5}
            color={palette.rimHighlight}
            opacity={0.42}
          />
          <RoundedRect
            x={gX + gW - 7}
            y={gTop + 14}
            width={2}
            height={gH - 34}
            r={1}
            color={palette.rimHighlight}
            opacity={0.55}
          />

          {/* 30 Outer Condensation Droplets + Wet Trails */}
          {CONDENSATION_SEEDS.map((d) => {
            const slide = d.slides ? (d.phase + tick * d.speed) % 1 : d.yRatio;
            const cy = gTop + 14 + slide * (gH - 26);
            const cx = gX + d.xRatio * gW;
            return (
              <Group key={d.id}>
                {d.slides && (
                  <RoundedRect
                    x={cx - 0.7}
                    y={Math.max(gTop + 8, cy - 12)}
                    width={1.4}
                    height={12}
                    r={0.7}
                    color="rgba(255, 255, 255, 0.25)"
                  />
                )}
                <Circle cx={cx} cy={cy} r={d.radius} color="rgba(255, 255, 255, 0.52)" />
              </Group>
            );
          })}

          {/* Sparkle Burst Particles */}
          {burstAlpha > 0.02 &&
            SPARKLE_SEEDS.map((sp) => (
              <Circle
                key={sp.id}
                cx={width / 2 + Math.cos(sp.angle) * (sp.dist * (1.2 - burstAlpha * 0.45))}
                cy={surfaceY + Math.sin(sp.angle) * (sp.dist * (1.2 - burstAlpha * 0.45)) * 0.7}
                r={sp.radius}
                color="rgba(186, 238, 255, 0.95)"
                opacity={burstAlpha}
              />
            ))}
        </Canvas>
      </Animated.View>

      {/* Floating +250ml Pop */}
      {popAlpha > 0.05 && (
        <View
          pointerEvents="none"
          style={[
            styles.popWrap,
            {
              opacity: popAlpha,
              transform: [{ translateY: popY }],
            },
          ]}
        >
          <Text style={styles.popText}>{popLabel}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  popWrap: {
    position: 'absolute',
    top: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(14, 165, 233, 0.9)',
  },
  popText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
});
