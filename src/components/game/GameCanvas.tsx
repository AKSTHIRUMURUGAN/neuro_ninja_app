import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Canvas, Group } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { COZY_EASE, COZY_MS } from '../../constants/motion';
import * as Haptics from 'expo-haptics';
import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';
import {
  checkPlacementValid,
  effectiveDims,
  isoToScreen,
  screenToIsoDelta,
  screenToIsoGrid,
} from '../../game/engine/collision';
import type {
  BattleEffectEntity,
  ProjectileEntity,
  TroopEntity,
} from '../../game/engine/game-state';
import { VillageRenderer } from './VillageRenderer';
import { BuildingRenderer } from './BuildingRenderer';
import { NinjaAndEffectsRenderer } from './BattleEffects';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export interface GameCanvasProps {
  gridCols: number;
  gridRows: number;
  buildings: LandBuildingPlacement[];
  selectedId: string | null;
  movingId: string | null;
  readyToCollectIds?: Set<string>;
  onSelectBuilding: (building: LandBuildingPlacement | null) => void;
  onLongPressBuilding: (building: LandBuildingPlacement) => void;
  onMoveCommit: (buildingInstanceId: string, gridX: number, gridY: number) => void;
  onTapGround?: (gridX: number, gridY: number) => void;
  buildingHpOverrides?: Record<string, { hp: number; maxHp: number }>;
  troops?: TroopEntity[];
  projectiles?: ProjectileEntity[];
  effects?: BattleEffectEntity[];
  isBattleMode?: boolean;
}

function findBuildingAtWorldPoint(
  worldX: number,
  worldY: number,
  buildings: LandBuildingPlacement[]
): LandBuildingPlacement | null {
  // Check front-to-back (highest depth first) against each building's visual sprite box
  const sorted = [...buildings].sort((a, b) => {
    const da = a.gridX + a.gridY + a.width + a.height;
    const db = b.gridX + b.gridY + b.width + b.height;
    return db - da;
  });

  for (const b of sorted) {
    const { w, h } = effectiveDims(b);
    const center = isoToScreen(b.gridX + (w - 1) / 2, b.gridY + (h - 1) / 2);
    const spriteSize = w >= 2 || h >= 2 ? 112 : b.definitionId === 'wall' ? 54 : 78;
    const imgX = center.x - spriteSize / 2;
    const imgY = center.y - spriteSize * 0.56;
    if (
      worldX >= imgX - 8 &&
      worldX <= imgX + spriteSize + 8 &&
      worldY >= imgY - 8 &&
      worldY <= imgY + spriteSize + 12
    ) {
      return b;
    }
  }

  // Fallback to ground grid cell
  const { gx, gy } = screenToIsoGrid(worldX, worldY);
  for (const b of sorted) {
    const { w, h } = effectiveDims(b);
    if (gx >= b.gridX && gx < b.gridX + w && gy >= b.gridY && gy < b.gridY + h) {
      return b;
    }
  }
  return null;
}

export function GameCanvas({
  gridCols,
  gridRows,
  buildings,
  selectedId,
  movingId,
  readyToCollectIds,
  onSelectBuilding,
  onLongPressBuilding,
  onMoveCommit,
  onTapGround,
  buildingHpOverrides,
  troops = [],
  projectiles = [],
  effects = [],
  isBattleMode = false,
}: GameCanvasProps) {
  const styles = useThemedStyles(createStyles);
  const translateX = useSharedValue(-335);
  const translateY = useSharedValue(65);
  const scale = useSharedValue(0.88);
  const savedTranslateX = useSharedValue(-335);
  const savedTranslateY = useSharedValue(65);
  const savedScale = useSharedValue(0.88);

  const cameraTransform = useDerivedValue(() => [
    { translateX: translateX.value },
    { translateY: translateY.value },
    { scale: scale.value },
  ]);

  const [dragPreview, setDragPreview] = useState<{
    id: string;
    gridX: number;
    gridY: number;
    valid: boolean;
  } | null>(null);

  const dragOrigin = useSharedValue({ gridX: 0, gridY: 0 });

  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => (t + 1) % 24), 450);
    return () => clearInterval(timer);
  }, []);

  const patrolCitizens = useMemo(() => {
    if (isBattleMode) return [];
    const mid = Math.floor(gridCols / 2);
    const stepA = tick < 12 ? tick : 23 - tick;
    const stepB = (tick + 6) % 24;
    const posB = stepB < 12 ? stepB : 23 - stepB;
    return [
      { id: 'c1', gx: stepA, gy: mid },
      { id: 'c2', gx: mid, gy: posB },
    ];
  }, [tick, gridCols, isBattleMode]);

  const composed = useMemo(() => {
    const toWorld = (screenX: number, screenY: number) => {
      const s = Math.max(0.4, savedScale.value);
      return {
        worldX: (screenX - savedTranslateX.value) / s,
        worldY: (screenY - savedTranslateY.value) / s,
      };
    };

    const handleTap = (screenX: number, screenY: number) => {
      const { worldX, worldY } = toWorld(screenX, screenY);
      const hit = findBuildingAtWorldPoint(worldX, worldY, buildings);
      if (hit) {
        void Haptics.selectionAsync();
        onSelectBuilding(hit);
        return;
      }
      const { gx, gy } = screenToIsoGrid(worldX, worldY);
      if (gx >= 0 && gx < gridCols && gy >= 0 && gy < gridRows) {
        if (onTapGround) onTapGround(gx, gy);
        else onSelectBuilding(null);
      } else {
        onSelectBuilding(null);
      }
    };

    const handleLongPress = (screenX: number, screenY: number) => {
      const { worldX, worldY } = toWorld(screenX, screenY);
      const hit = findBuildingAtWorldPoint(worldX, worldY, buildings);
      if (hit) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        onLongPressBuilding(hit);
      }
    };

    const panGesture = Gesture.Pan()
      .runOnJS(true)
      .minDistance(8)
      .onStart(() => {
        if (!movingId) return;
        const target = buildings.find((b) => b.buildingInstanceId === movingId);
        if (!target) return;
        dragOrigin.set({ gridX: target.gridX, gridY: target.gridY });
        setDragPreview({ id: movingId, gridX: target.gridX, gridY: target.gridY, valid: true });
      })
      .onUpdate((e) => {
        if (movingId) {
          const target = buildings.find((b) => b.buildingInstanceId === movingId);
          if (!target) return;
          const inv = 1 / Math.max(0.5, savedScale.value);
          const { dgx, dgy } = screenToIsoDelta(e.translationX * inv, e.translationY * inv);
          const nextX = Math.max(0, Math.min(gridCols - 1, dragOrigin.value.gridX + dgx));
          const nextY = Math.max(0, Math.min(gridRows - 1, dragOrigin.value.gridY + dgy));
          const valid = checkPlacementValid(target, nextX, nextY, buildings, gridCols, gridRows);
          setDragPreview({ id: movingId, gridX: nextX, gridY: nextY, valid });
        } else {
          translateX.set(Math.max(-720, Math.min(80, savedTranslateX.value + e.translationX)));
          translateY.set(Math.max(-420, Math.min(280, savedTranslateY.value + e.translationY)));
        }
      })
      .onEnd((e) => {
        if (movingId) {
          const target = buildings.find((b) => b.buildingInstanceId === movingId);
          if (target) {
            const inv = 1 / Math.max(0.5, savedScale.value);
            const { dgx, dgy } = screenToIsoDelta(e.translationX * inv, e.translationY * inv);
            const nextX = Math.max(0, Math.min(gridCols - 1, dragOrigin.value.gridX + dgx));
            const nextY = Math.max(0, Math.min(gridRows - 1, dragOrigin.value.gridY + dgy));
            const valid = checkPlacementValid(target, nextX, nextY, buildings, gridCols, gridRows);
            if (valid) {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onMoveCommit(movingId, nextX, nextY);
            } else {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            }
          }
          setDragPreview(null);
        } else {
          savedTranslateX.set(translateX.value);
          savedTranslateY.set(translateY.value);
        }
      });

    const pinchGesture = Gesture.Pinch()
      .runOnJS(true)
      .onUpdate((e) => {
        scale.set(Math.max(0.58, Math.min(2.1, savedScale.value * e.scale)));
      })
      .onEnd(() => {
        savedScale.set(scale.value);
      });

    const tapGesture = Gesture.Tap()
      .runOnJS(true)
      .onEnd((e) => {
        handleTap(e.x, e.y);
      });

    const longPressGesture = Gesture.LongPress()
      .runOnJS(true)
      .minDuration(350)
      .onStart((e) => {
        handleLongPress(e.x, e.y);
      });

    return Gesture.Simultaneous(
      pinchGesture,
      panGesture,
      Gesture.Exclusive(longPressGesture, tapGesture)
    );
  }, [
    buildings,
    movingId,
    gridCols,
    gridRows,
    onSelectBuilding,
    onLongPressBuilding,
    onMoveCommit,
    onTapGround,
    scale,
    savedScale,
    translateX,
    translateY,
    savedTranslateX,
    savedTranslateY,
    dragOrigin,
  ]);

  const applyZoomDelta = (delta: number) => {
    const next = Math.max(0.58, Math.min(2.1, savedScale.value + delta));
    scale.set(withTiming(next, { duration: COZY_MS.card, easing: COZY_EASE }));
    savedScale.set(next);
  };

  const resetCamera = () => {
    translateX.set(withTiming(-335, { duration: COZY_MS.card, easing: COZY_EASE }));
    translateY.set(withTiming(65, { duration: COZY_MS.card, easing: COZY_EASE }));
    scale.set(withTiming(0.88, { duration: COZY_MS.card, easing: COZY_EASE }));
    savedTranslateX.set(-335);
    savedTranslateY.set(65);
    savedScale.set(0.88);
  };

  return (
    <View style={styles.root}>
      <View style={styles.zoomHud}>
        <Pressable onPress={() => applyZoomDelta(0.25)} style={styles.zoomBtn}>
          <Text style={styles.zoomBtnText}>+</Text>
        </Pressable>
        <Pressable onPress={() => applyZoomDelta(-0.25)} style={styles.zoomBtn}>
          <Text style={styles.zoomBtnText}>−</Text>
        </Pressable>
        <Pressable onPress={resetCamera} style={styles.zoomBtn}>
          <Text style={styles.zoomBtnText}>⌖</Text>
        </Pressable>
      </View>

      <GestureDetector gesture={composed}>
        <View style={styles.canvasWrap}>
          <Canvas style={styles.canvas}>
            <Group transform={cameraTransform}>
              <VillageRenderer gridCols={gridCols} gridRows={gridRows} />
              <BuildingRenderer
                buildings={buildings}
                selectedId={selectedId}
                movingId={movingId}
                dragPreview={dragPreview}
                readyToCollectIds={readyToCollectIds}
                buildingHpOverrides={buildingHpOverrides}
                isBattleMode={isBattleMode}
              />
              <NinjaAndEffectsRenderer
                patrolCitizens={patrolCitizens}
                troops={troops}
                projectiles={projectiles}
                effects={effects}
                animFrame={tick}
              />
            </Group>
          </Canvas>
        </View>
      </GestureDetector>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  canvasWrap: { flex: 1 },
  canvas: { flex: 1 },
  zoomHud: {
    position: 'absolute',
    right: 12,
    top: 118,
    zIndex: 40,
    gap: 8,
  },
  zoomBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    color: theme.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
});
