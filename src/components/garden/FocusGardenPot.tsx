import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import {
  Canvas,
  Circle,
  Group,
  Oval,
  Path,
  RadialGradient,
  RoundedRect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { resolveMascotSource } from '../../constants/mascots';
import {
  DUST_SEEDS,
  GARDEN_VARIANTS,
  POLLEN_SEEDS,
  RAIN_SEEDS,
  easeInQuad,
  easeOutBack,
  easeOutBounce,
  easeOutCubic,
  lerpHex,
  type GardenStage,
  type GardenVariant,
} from './garden-physics';

export interface FocusGardenPotProps {
  stage?: GardenStage;
  variant?: GardenVariant;
  wilted?: boolean;
  waterTrigger?: number;
  autoLoop?: boolean;
  width?: number;
  height?: number;
  showKage?: boolean;
}

export function FocusGardenPot({
  stage = 'bloom',
  variant = 'rose',
  wilted = false,
  waterTrigger = 0,
  autoLoop = false,
  width = 160,
  height = 176,
  showKage = true,
}: FocusGardenPotProps) {
  const palette = GARDEN_VARIANTS[variant];
  const [tick, setTick] = useState(0);
  const [loopState, setLoopState] = useState({
    seedY: 0,
    seedScale: 1,
    seedAlpha: 1,
    dustAlpha: 0,
    coverT: 0,
    watering: false,
    wetness: 0.25,
    crackSplit: 0,
    sproutScale: 0,
    stemT: 0,
    leafT: 0,
    budScale: 0,
    petalT: 0,
    glowAlpha: 0,
    pollenAlpha: 0,
    kageJump: 0,
  });

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    let waterStart = -1;
    let prevWaterTrigger = waterTrigger;

    const frame = (now: number) => {
      const t = (now - start) / 1000;
      setTick(t);

      if (waterTrigger !== prevWaterTrigger) {
        prevWaterTrigger = waterTrigger;
        waterStart = t;
      }

      if (autoLoop) {
        const lt = t % 5.0;
        const seedShow = lt < 0.5;
        const coverT = lt >= 1.0 && lt < 1.5 ? easeOutCubic((lt - 1.0) / 0.5) : lt >= 1.5 ? 1 : 0;
        const watering = lt >= 1.5 && lt < 2.2;
        const wetness = lt < 1.5 ? 0 : lt < 2.0 ? easeOutCubic((lt - 1.5) / 0.5) : 1;
        const sproutP = lt >= 2.2 && lt < 2.8 ? (lt - 2.2) / 0.6 : lt >= 2.8 ? 1 : 0;
        const stemP = lt >= 2.8 && lt < 3.5 ? (lt - 2.8) / 0.7 : lt >= 3.5 ? 1 : 0;
        const budP = lt >= 3.5 && lt < 3.9 ? (lt - 3.5) / 0.4 : lt >= 3.9 ? 1 : 0;
        const petalP = lt >= 3.6 && lt < 4.5 ? (lt - 3.6) / 0.9 : lt >= 4.5 ? 1 : 0;
        const glowP = lt >= 4.5 ? Math.sin(((lt - 4.5) / 0.5) * Math.PI) : 0;

        let seedY = -36;
        let dustAlpha = 0;
        if (seedShow) {
          seedY = -36 + Math.sin(lt * Math.PI * 2) * 3;
        } else if (lt < 0.8) {
          seedY = -36 + easeInQuad((lt - 0.5) / 0.3) * 36;
        } else if (lt < 0.95) {
          seedY = easeOutBounce((lt - 0.8) / 0.15);
          dustAlpha = Math.max(0, 1 - (lt - 0.8) / 0.4);
        } else {
          seedY = 0;
        }

        setLoopState({
          seedY,
          seedScale: seedShow ? 1.15 : 1,
          seedAlpha: lt < 1.25 ? 1 - coverT : 0,
          dustAlpha,
          coverT,
          watering,
          wetness,
          crackSplit: sproutP > 0 ? Math.min(1, sproutP * 1.4) * 4 : 0,
          sproutScale: easeOutBack(sproutP),
          stemT: easeOutCubic(stemP),
          leafT: stemP,
          budScale: easeOutBack(budP),
          petalT: petalP,
          glowAlpha: Math.max(0, glowP * 0.75),
          pollenAlpha: lt >= 4.3 ? Math.min(1, (lt - 4.3) / 0.4) : 0,
          kageJump: lt >= 4.5 ? Math.sin(((lt - 4.5) / 0.5) * Math.PI) * 10 : 0,
        });
      } else {
        const wActive = waterStart >= 0 && t - waterStart < 0.7;
        const wetnessBoost =
          waterStart >= 0 ? Math.min(1, (t - waterStart) / 0.5) : 0;
        if (waterStart >= 0 && t - waterStart > 4.0) waterStart = -1;

        const isSeed = stage === 'seed' || stage === 'sprout' || stage === 'leaves' || stage === 'bloom';
        const isSprout = stage === 'sprout' || stage === 'leaves' || stage === 'bloom';
        const isLeaves = stage === 'leaves' || stage === 'bloom';
        const isBloom = stage === 'bloom';

        setLoopState({
          seedY: stage === 'show_seed' ? -30 + Math.sin(t * 2.5) * 3 : 0,
          seedScale: stage === 'show_seed' ? 1.2 : 0,
          seedAlpha: stage === 'show_seed' ? 1 : 0,
          dustAlpha: 0,
          coverT: isSeed ? 1 : 0,
          watering: wActive,
          wetness: wilted ? 0.05 : Math.max(isBloom ? 0.75 : 0.45, wetnessBoost),
          crackSplit: isSprout ? 4 : 0,
          sproutScale: isSprout ? 1 : 0,
          stemT: isBloom ? 1 : isLeaves ? 0.78 : isSprout ? 0.25 : 0,
          leafT: isLeaves ? 1 : isSprout ? 0.45 : 0,
          budScale: isBloom ? 1 : 0,
          petalT: isBloom ? 1 : 0,
          glowAlpha: isBloom && !wilted ? 0.42 + Math.sin(t * 2.4) * 0.14 : 0,
          pollenAlpha: isBloom && !wilted ? 0.85 : 0,
          kageJump: 0,
        });
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [autoLoop, stage, wilted, waterTrigger]);

  const cx = width * 0.56;
  const potTopY = height * 0.63;
  const potBotY = height * 0.91;
  const potTopW = width * 0.42;
  const potBotW = width * 0.29;
  const soilY = potTopY + 2;

  const soilColor = lerpHex('#A67C52', '#5C3A21', loopState.wetness);
  const stemHeight = Math.min(height * 0.38, 66) * loopState.stemT;
  const sway = Math.sin(tick * 2) * 3 * loopState.stemT;
  const wiltDroop = wilted ? 11 : 0;
  const flowerX = cx + sway;
  const flowerY = soilY - stemHeight + wiltDroop;
  const plantAlpha = wilted ? 0.78 : 1;

  // Pot body SVG path (Skia v2.14 immutable API)
  const potBodyPath =
    Skia.Path.MakeFromSVGString(
      `M ${(cx - potTopW / 2 + 2).toFixed(1)} ${(potTopY + 10).toFixed(1)} ` +
        `L ${(cx + potTopW / 2 - 2).toFixed(1)} ${(potTopY + 10).toFixed(1)} ` +
        `L ${(cx + potBotW / 2).toFixed(1)} ${potBotY.toFixed(1)} ` +
        `L ${(cx - potBotW / 2).toFixed(1)} ${potBotY.toFixed(1)} Z`
    ) ?? '';

  const stemPath =
    Skia.Path.MakeFromSVGString(
      `M ${cx.toFixed(1)} ${soilY.toFixed(1)} ` +
        `Q ${(cx + sway * 0.45).toFixed(1)} ${(soilY - stemHeight * 0.55).toFixed(1)} ` +
        `${flowerX.toFixed(1)} ${flowerY.toFixed(1)}`
    ) ?? '';

  const kageMood =
    autoLoop && loopState.kageJump > 1
      ? 'proud'
      : stage === 'bloom' && !wilted
        ? 'proud'
        : wilted
          ? 'sad'
          : 'waving';

  return (
    <View style={[styles.container, { width, height }]}>
      <Canvas style={{ width, height }}>
        {/* Table Contact Shadow */}
        <Oval
          x={cx - potBotW * 0.78}
          y={potBotY - 3}
          width={potBotW * 1.56}
          height={10}
          color="rgba(15, 23, 42, 0.2)"
        />

        {/* Rainy Day Rose ambient rain */}
        {palette.hasRain &&
          RAIN_SEEDS.map((r) => {
            const p = (r.phase + tick * r.speed) % 1;
            const rx = r.xRatio * width - p * 8;
            const ry = p * height;
            return (
              <RoundedRect
                key={r.id}
                x={rx}
                y={ry}
                width={1.2}
                height={10}
                r={0.6}
                color="rgba(186, 230, 253, 0.4)"
              />
            );
          })}

        {/* Flower Glow Aura */}
        {loopState.glowAlpha > 0.03 && (
          <Circle
            cx={flowerX}
            cy={flowerY}
            r={34 + loopState.glowAlpha * 10}
            opacity={loopState.glowAlpha}
          >
            <RadialGradient
              c={vec(flowerX, flowerY)}
              r={42}
              colors={[palette.glowColor, 'rgba(255,255,255,0)']}
            />
          </Circle>
        )}

        {/* Stem */}
        {stemHeight > 2 && (
          <Path
            path={stemPath}
            style="stroke"
            strokeWidth={3.5}
            strokeCap="round"
            color={wilted ? '#6B8E63' : '#22C55E'}
            opacity={plantAlpha}
          />
        )}

        {/* Sprout & Staggered Leaves */}
        {loopState.sproutScale > 0.05 && (
          <Group opacity={plantAlpha}>
            {/* Left Leaf */}
            <Oval
              x={cx + sway * 0.5 - 15 * loopState.sproutScale}
              y={soilY - Math.max(8, stemHeight * 0.45)}
              width={15 * loopState.sproutScale}
              height={7 * loopState.sproutScale}
              color={wilted ? '#7D9E6F' : '#4ADE80'}
            />
            {/* Right Leaf */}
            <Oval
              x={cx + sway * 0.5}
              y={soilY - Math.max(12, stemHeight * 0.6)}
              width={15 * loopState.sproutScale}
              height={7 * loopState.sproutScale}
              color={wilted ? '#6F8E62' : '#22C55E'}
            />
            {/* Leaf water droplet shine */}
            {loopState.leafT > 0.4 && !wilted && (
              <Circle
                cx={cx + sway * 0.5 + 8}
                cy={soilY - Math.max(12, stemHeight * 0.6) + 2}
                r={1.8}
                color="rgba(255,255,255,0.9)"
              />
            )}
          </Group>
        )}

        {/* Bud & 5-Petal Blooming Flower */}
        {loopState.budScale > 0.05 && (
          <Group opacity={plantAlpha}>
            {[0, 1, 2, 3, 4].map((idx) => {
              const staggerStart = idx * 0.14;
              const open = Math.max(0, Math.min(1, (loopState.petalT - staggerStart) / 0.35));
              if (open <= 0.02) return null;
              const angle = (idx / 5) * Math.PI * 2 - Math.PI / 2;
              const dist = 9.5 * open;
              const px = flowerX + Math.cos(angle) * dist;
              const py = flowerY + Math.sin(angle) * dist + (wilted ? 3 : 0);
              return (
                <Circle
                  key={idx}
                  cx={px}
                  cy={py}
                  r={7.5 * open * Math.min(1.1, loopState.budScale)}
                  color={idx % 2 === 0 ? palette.petalInner : palette.petalOuter}
                />
              );
            })}
            <Circle
              cx={flowerX}
              cy={flowerY}
              r={5.8 * Math.min(1.1, loopState.budScale)}
              color={palette.centerColor}
            />
          </Group>
        )}

        {/* Terracotta Pot Body */}
        <Path path={potBodyPath} color="#C86D4A" />
        {/* Pot Left Highlight */}
        <RoundedRect
          x={cx - potTopW * 0.36}
          y={potTopY + 12}
          width={6}
          height={potBotY - potTopY - 18}
          r={3}
          color="rgba(255, 214, 190, 0.25)"
        />
        {/* Pot Rim */}
        <RoundedRect
          x={cx - potTopW / 2 - 4}
          y={potTopY}
          width={potTopW + 8}
          height={12}
          r={4}
          color="#D97B57"
        />

        {/* Real Soil Mound */}
        <Oval
          x={cx - potTopW * 0.44}
          y={soilY - 5}
          width={potTopW * 0.88}
          height={10}
          color={soilColor}
        />
        {/* Soil wet sheen (+20% specular after watering) */}
        {loopState.wetness > 0.35 && (
          <Oval
            x={cx - potTopW * 0.24}
            y={soilY - 3}
            width={potTopW * 0.48}
            height={4}
            color="rgba(255, 255, 255, 0.22)"
          />
        )}

        {/* 2 Cracking Soil Clods on Sprout */}
        {loopState.crackSplit > 0.2 && (
          <>
            <Circle cx={cx - 6 - loopState.crackSplit} cy={soilY - 1} r={3} color="#4A2E1A" />
            <Circle cx={cx + 6 + loopState.crackSplit} cy={soilY - 1} r={3} color="#4A2E1A" />
          </>
        )}

        {/* Golden Glowing Seed */}
        {loopState.seedAlpha > 0.05 && (
          <Group opacity={loopState.seedAlpha}>
            <Circle cx={cx} cy={soilY + loopState.seedY} r={10} color="rgba(250, 204, 21, 0.28)" />
            <Oval
              x={cx - 3.5 * loopState.seedScale}
              y={soilY + loopState.seedY - 5 * loopState.seedScale}
              width={7 * loopState.seedScale}
              height={10 * loopState.seedScale}
              color="#92400E"
            />
          </Group>
        )}

        {/* Watering Stream */}
        {loopState.watering && (
          <RoundedRect
            x={cx - 1.5}
            y={soilY - 46}
            width={3}
            height={46}
            r={1.5}
            color="rgba(186, 238, 255, 0.9)"
          />
        )}

        {/* 15 Soil Dust Burst Particles */}
        {loopState.dustAlpha > 0.04 &&
          DUST_SEEDS.map((d) => (
            <Circle
              key={d.id}
              cx={cx + Math.cos(d.angle) * d.dist * (1.2 - loopState.dustAlpha * 0.5)}
              cy={soilY + Math.sin(d.angle) * d.dist * 0.55}
              r={d.radius}
              color="#8C6239"
              opacity={loopState.dustAlpha}
            />
          ))}

        {/* 12 Upward Pollen / Night Fireflies */}
        {loopState.pollenAlpha > 0.05 &&
          POLLEN_SEEDS.map((p) => {
            const travel = (p.phase + tick * p.speed) % 1;
            const px = flowerX + p.xOffset + Math.sin(tick * 2 + p.id) * 4;
            const py = flowerY - travel * 46 + (palette.hasFireflies ? 12 : 0);
            return (
              <Circle
                key={p.id}
                cx={px}
                cy={py}
                r={p.radius}
                color={palette.pollenColor}
                opacity={loopState.pollenAlpha * (1 - travel * 0.7)}
              />
            );
          })}
      </Canvas>

      {/* Real Kage Mascot Seated Beside the Pot */}
      {showKage && (
        <Image
          source={resolveMascotSource(kageMood, 100)}
          style={[
            styles.kage,
            {
              width: width * 0.34,
              height: width * 0.34,
              bottom: height * 0.08 + loopState.kageJump,
            },
          ]}
          contentFit="contain"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kage: {
    position: 'absolute',
    left: 2,
  },
});
