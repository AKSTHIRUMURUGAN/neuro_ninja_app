import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
import {
  FOCUS_JAR_VARIANTS,
  JAR_BUBBLES,
  JAR_CONDENSATION,
  JAR_CONFETTI,
  JAR_FIREFLIES,
  JAR_RAIN,
  easeInQuad,
  easeOutCubic,
  singleBounceY,
  type FocusJarVariant,
} from './focus-jar-physics';

export interface FocusJarCanvasProps {
  /** 0..1 liquid level */
  level: number;
  variant?: FocusJarVariant;
  width?: number;
  height?: number;
  coinDropTrigger?: number;
  autoLoop?: boolean;
  /** Optional daily streak star sticker on jar */
  showStarSticker?: boolean;
  /** Slight fade when on break */
  onBreak?: boolean;
}

export function FocusJarCanvas({
  level,
  variant = 'rainy',
  width = 110,
  height = 140,
  coinDropTrigger = 0,
  autoLoop = false,
  showStarSticker = false,
  onBreak = false,
}: FocusJarCanvasProps) {
  const palette = FOCUS_JAR_VARIANTS[variant];
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({
    displayLevel: level,
    coinVisible: false,
    coinY: 0,
    coinScaleX: 1,
    clinkAlpha: 0,
    bubbleProgress: -1,
    sweepX: -1,
    glowAlpha: 0,
    lidClosedT: level >= 1 ? 1 : 0,
    confettiAlpha: 0,
  });

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    let dropStart = -1;
    let prevTrigger = coinDropTrigger;
    let baseLevel = level;
    let targetLevel = level;

    const step = (now: number) => {
      const t = (now - start) / 1000;
      setTick(t);

      if (autoLoop) {
        const lt = t % 2.5;
        let coinY = 0;
        let coinVisible = false;
        let coinScaleX = 1;
        let clinkAlpha = 0;
        let bubbleProgress = -1;
        let displayLevel = 0.55;
        let sweepX = -1;
        let glowAlpha = 0.16;

        if (lt < 0.3) {
          const p = lt / 0.3;
          coinVisible = true;
          coinY = easeInQuad(p);
          coinScaleX = Math.max(0.22, Math.abs(Math.cos(p * Math.PI * 2)));
        } else if (lt < 0.5) {
          const p = (lt - 0.3) / 0.2;
          coinVisible = true;
          coinY = 1 + singleBounceY(p) / 90;
          clinkAlpha = Math.max(0, 1 - p * 1.4);
          bubbleProgress = p * 0.2;
        } else if (lt < 1.2) {
          const p = (lt - 0.5) / 0.7;
          displayLevel = 0.55 + easeOutCubic(p) * 0.14;
          bubbleProgress = 0.2 + p * 0.8;
        } else if (lt < 1.5) {
          displayLevel = 0.69;
          sweepX = (lt - 1.2) / 0.3;
          glowAlpha = 0.42;
        } else {
          displayLevel = 0.69 - easeOutCubic((lt - 1.5) / 1.0) * 0.14;
          glowAlpha = 0.18;
        }

        setState({
          displayLevel,
          coinVisible,
          coinY,
          coinScaleX,
          clinkAlpha,
          bubbleProgress,
          sweepX,
          glowAlpha,
          lidClosedT: 0,
          confettiAlpha: 0,
        });
      } else {
        if (coinDropTrigger !== prevTrigger) {
          prevTrigger = coinDropTrigger;
          dropStart = t;
          baseLevel = Math.max(0.05, level - 0.1);
          targetLevel = level;
        }

        let coinVisible = false;
        let coinY = 0;
        let coinScaleX = 1;
        let clinkAlpha = 0;
        let bubbleProgress = -1;
        let sweepX = -1;
        let glowAlpha = level >= 1 ? 0.45 + Math.sin(t * 2.6) * 0.12 : 0;
        let displayLevel = level;

        if (dropStart >= 0) {
          const dt = t - dropStart;
          if (dt < 0.35) {
            const p = dt / 0.35;
            coinVisible = true;
            coinY = easeInQuad(p);
            coinScaleX = Math.max(0.2, Math.abs(Math.cos(p * Math.PI * 2)));
            displayLevel = baseLevel;
          } else if (dt < 0.55) {
            const p = (dt - 0.35) / 0.2;
            coinVisible = true;
            coinY = 1 + singleBounceY(p) / 90;
            clinkAlpha = Math.max(0, 1 - p * 1.4);
            bubbleProgress = p * 0.2;
            displayLevel = baseLevel;
          } else if (dt < 1.25) {
            const p = (dt - 0.55) / 0.7;
            displayLevel = baseLevel + (targetLevel - baseLevel) * easeOutCubic(p);
            bubbleProgress = 0.2 + p * 0.8;
          } else if (dt < 1.55) {
            sweepX = (dt - 1.25) / 0.3;
            glowAlpha = 0.48;
          } else {
            dropStart = -1;
          }
        }

        setState((prev) => ({
          displayLevel: dropStart >= 0 ? displayLevel : prev.displayLevel + (level - prev.displayLevel) * 0.14,
          coinVisible,
          coinY,
          coinScaleX,
          clinkAlpha,
          bubbleProgress,
          sweepX,
          glowAlpha,
          lidClosedT: prev.lidClosedT + ((level >= 1 ? 1 : 0) - prev.lidClosedT) * 0.14,
          confettiAlpha: level >= 1 ? Math.max(0, 0.55 + Math.sin(t * 3) * 0.35) : 0,
        }));
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoLoop, coinDropTrigger, level]);

  const jX = width * 0.22;
  const jW = width * 0.56;
  const jTop = height * 0.24;
  const jBot = height * 0.88;
  const jH = jBot - jTop;
  const r = jW * 0.22;

  const clampedFill = Math.max(0.03, Math.min(0.98, state.displayLevel));
  const innerPad = 3;
  const innerBot = jBot - 8;
  const innerH = jH - 12;
  const surfaceY = innerBot - innerH * clampedFill;

  const clipRect = rrect(
    rect(jX + innerPad, jTop + innerPad, jW - innerPad * 2, innerH + 6),
    r - 2,
    r - 2
  );

  // Continuous golden sine wave surface
  const steps = 12;
  let waveD = `M ${jX - 6} ${jBot + 8} L ${jX - 6} ${surfaceY}`;
  for (let i = 0; i <= steps; i += 1) {
    const frac = i / steps;
    const x = jX + frac * jW;
    const y = surfaceY + Math.sin(t_safe(tick) * 4 + frac * Math.PI * 2) * 2;
    waveD += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  waveD += ` L ${jX + jW + 6} ${jBot + 8} Z`;
  const liquidPath = Skia.Path.MakeFromSVGString(waveD) ?? waveD;

  const coinCx = width / 2;
  const coinCy = jTop - 16 + state.coinY * (innerBot - (jTop - 16) - 6);
  const lidY = jTop - 28 + state.lidClosedT * 24;

  return (
    <View style={[styles.wrap, { width, height }]}>
      <Canvas style={{ width, height }}>
        {/* Background Rain (Rainy Day Jar) */}
        {palette.hasRain &&
          JAR_RAIN.map((drop) => {
            const p = (drop.phase + tick * drop.speed) % 1;
            return (
              <RoundedRect
                key={drop.id}
                x={drop.xRatio * width}
                y={p * height}
                width={1.2}
                height={10}
                r={0.6}
                color="rgba(186, 230, 253, 0.36)"
              />
            );
          })}

        {/* Ambient Golden Lamp Glow */}
        {state.glowAlpha > 0.02 && (
          <Circle
            cx={width / 2}
            cy={jTop + jH * 0.55}
            r={width * 0.48}
            opacity={state.glowAlpha}
          >
            <RadialGradient
              c={vec(width / 2, jTop + jH * 0.55)}
              r={width * 0.48}
              colors={[palette.glowColor, 'rgba(255,215,94,0)']}
            />
          </Circle>
        )}

        {/* Table Contact Shadow */}
        <Oval
          x={jX - 5}
          y={jBot + 1}
          width={jW + 10}
          height={10}
          color="rgba(15, 23, 42, 0.24)"
        />

        {/* Glass Body Cavity */}
        <RoundedRect
          x={jX}
          y={jTop}
          width={jW}
          height={jH}
          r={r}
          color="rgba(255, 250, 235, 0.14)"
        />

        {/* Clipped Golden Liquid + Bubbles + Shine Sweep */}
        <Group clip={clipRect}>
          <Path path={liquidPath} opacity={onBreak ? 0.65 : 0.92}>
            <LinearGradient
              start={vec(jX, surfaceY)}
              end={vec(jX, innerBot)}
              colors={[palette.liquidTop, palette.liquidBottom]}
            />
          </Path>

          {/* 3 Rising Bubbles per coin */}
          {state.bubbleProgress >= 0 &&
            JAR_BUBBLES.map((b) => {
              const p = Math.max(0, Math.min(1, state.bubbleProgress - b.phase * 0.4));
              if (p <= 0 || p >= 1) return null;
              const bx = width / 2 + b.xOffset;
              const by = innerBot - p * Math.max(8, innerBot - surfaceY - 2);
              return (
                <Circle
                  key={b.id}
                  cx={bx}
                  cy={by}
                  r={2 + p * (b.maxRadius - 2)}
                  color="rgba(255, 255, 255, 0.68)"
                />
              );
            })}

          {/* Shine Sweep L -> R */}
          {state.sweepX >= 0 && state.sweepX <= 1 && (
            <RoundedRect
              x={jX - 18 + state.sweepX * (jW + 36)}
              y={jTop}
              width={18}
              height={jH}
              r={4}
              color="rgba(255, 255, 255, 0.42)"
            />
          )}
        </Group>

        {/* Dropping Spinning Gold Coin */}
        {state.coinVisible && (
          <Group>
            <Oval
              x={coinCx - 9 * state.coinScaleX}
              y={coinCy - 9}
              width={18 * state.coinScaleX}
              height={18}
              color="#FACC15"
            />
            <Oval
              x={coinCx - 5 * state.coinScaleX}
              y={coinCy - 5}
              width={10 * state.coinScaleX}
              height={10}
              color="#FEF08A"
            />
          </Group>
        )}

        {/* Metallic Clink Spark Star */}
        {state.clinkAlpha > 0.05 && (
          <Circle
            cx={coinCx}
            cy={innerBot - 6}
            r={7 * state.clinkAlpha}
            color="rgba(255, 255, 255, 0.95)"
            opacity={state.clinkAlpha}
          />
        )}

        {/* Glass Thick Base */}
        <RoundedRect
          x={jX + 2}
          y={jBot - 8}
          width={jW - 4}
          height={8}
          r={r * 0.55}
          color="rgba(255, 250, 235, 0.48)"
        />

        {/* Jar Rim & Specular Strip */}
        <RoundedRect
          x={jX}
          y={jTop}
          width={jW}
          height={jH}
          r={r}
          style="stroke"
          strokeWidth={2}
          color={palette.edgeTint}
        />
        <RoundedRect
          x={jX + 6}
          y={jTop + 10}
          width={4.5}
          height={jH - 22}
          r={2.2}
          color="rgba(255, 255, 255, 0.45)"
        />

        {/* Lid Closing at 100% */}
        {state.lidClosedT > 0.05 && (
          <RoundedRect
            x={jX + 6}
            y={lidY}
            width={jW - 12}
            height={10}
            r={5}
            color="rgba(255, 250, 235, 0.88)"
            opacity={state.lidClosedT}
          />
        )}

        {/* 15 Outer Condensation Droplets */}
        {JAR_CONDENSATION.map((d) => (
          <Circle
            key={d.id}
            cx={jX + d.xRatio * jW}
            cy={jTop + d.yRatio * jH}
            r={d.radius}
            color="rgba(255, 255, 255, 0.48)"
          />
        ))}

        {/* Streak Gold Star Sticker */}
        {showStarSticker && (
          <Circle cx={jX + jW - 10} cy={jTop + 18} r={6} color="#FFD75E" />
        )}

        {/* Night Fireflies */}
        {palette.hasFireflies &&
          JAR_FIREFLIES.map((f) => (
            <Circle
              key={f.id}
              cx={f.xRatio * width + Math.sin(tick * 1.4 + f.id) * 6}
              cy={f.yRatio * height + Math.cos(tick * 1.2 + f.id) * 5}
              r={2}
              color="rgba(254, 240, 138, 0.85)"
              opacity={0.45 + Math.sin(tick * 2.5 + f.phase * 6) * 0.35}
            />
          ))}

        {/* 12 Gold Confetti Particles on 100% */}
        {state.confettiAlpha > 0.05 &&
          JAR_CONFETTI.map((c) => (
            <Circle
              key={c.id}
              cx={width / 2 + Math.cos(c.angle) * c.dist}
              cy={jTop + Math.sin(c.angle) * c.dist * 0.7}
              r={c.radius}
              color={c.color}
              opacity={state.confettiAlpha}
            />
          ))}
      </Canvas>
    </View>
  );
}

function t_safe(v: number): number {
  return Number.isFinite(v) ? v : 0;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
