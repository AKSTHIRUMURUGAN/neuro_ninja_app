import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { COZY_EASE, COZY_MS } from '../../constants/motion';
import * as Haptics from 'expo-haptics';
import { CASTLE_ASSETS, NINJA_ANIMATIONS, UI_GAME_ICONS } from '../../assets/game-asset-registry';
import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';
import { getBuildingSprite, VILLAGE_BUILDING_MAP } from './village-catalog';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const TILE_W = 60;
const TILE_H = 31;
const MAP_ORIGIN_X = 520;
const MAP_ORIGIN_Y = 140;

export interface BattleTroopSprite {
  id: string;
  gx: number;
  gy: number;
  icon: string;
}

export interface IsometricVillageCanvasProps {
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
  battleTroops?: BattleTroopSprite[];
  isBattleMode?: boolean;
}

function isoToScreen(gx: number, gy: number) {
  return {
    x: MAP_ORIGIN_X + (gx - gy) * (TILE_W / 2),
    y: MAP_ORIGIN_Y + (gx + gy) * (TILE_H / 2),
  };
}

function screenToIsoDelta(dx: number, dy: number) {
  const gx = (dx / (TILE_W / 2) + dy / (TILE_H / 2)) / 2;
  const gy = (dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2;
  return { dgx: Math.round(gx), dgy: Math.round(gy) };
}

function effectiveDims(b: LandBuildingPlacement) {
  const rotated = b.rotation === 90 || b.rotation === 270;
  return {
    w: rotated ? b.height : b.width,
    h: rotated ? b.width : b.height,
  };
}

function checkPlacementValid(
  target: LandBuildingPlacement,
  nextX: number,
  nextY: number,
  allBuildings: LandBuildingPlacement[],
  gridCols: number,
  gridRows: number
) {
  const { w, h } = effectiveDims(target);
  if (nextX < 0 || nextY < 0 || nextX + w > gridCols || nextY + h > gridRows) {
    return false;
  }
  const targetCells = new Set<string>();
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      targetCells.add(`${nextX + dx},${nextY + dy}`);
    }
  }
  for (const other of allBuildings) {
    if (other.buildingInstanceId === target.buildingInstanceId) continue;
    const od = effectiveDims(other);
    for (let dx = 0; dx < od.w; dx++) {
      for (let dy = 0; dy < od.h; dy++) {
        if (targetCells.has(`${other.gridX + dx},${other.gridY + dy}`)) {
          return false;
        }
      }
    }
  }
  return true;
}

export function IsometricVillageCanvas({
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
  battleTroops,
  isBattleMode = false,
}: IsometricVillageCanvasProps) {
  const styles = useThemedStyles(createStyles);
  // Full-screen camera pan & zoom shared values
  const translateX = useSharedValue(-330);
  const translateY = useSharedValue(25);
  const scale = useSharedValue(0.95);
  const savedTranslateX = useSharedValue(-330);
  const savedTranslateY = useSharedValue(25);
  const savedScale = useSharedValue(0.95);

  const [dragPreview, setDragPreview] = useState<{
    id: string;
    gridX: number;
    gridY: number;
    valid: boolean;
  } | null>(null);
  const dragOriginRef = useSharedValue({ gridX: 0, gridY: 0 });

  const [patrolTick, setPatrolTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => {
      setPatrolTick((t) => (t + 1) % 24);
    }, 850);
    return () => clearInterval(interval);
  }, []);

  const cameraPan = Gesture.Pan()
    .enabled(!movingId)
    .onUpdate((e) => {
      translateX.value = Math.max(-620, Math.min(40, savedTranslateX.value + e.translationX));
      translateY.value = Math.max(-360, Math.min(260, savedTranslateY.value + e.translationY));
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const cameraPinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.max(0.6, Math.min(2.1, savedScale.value * e.scale));
    })
    .onEnd(() => {
      savedScale.value = scale.value;
    });

  const mapGesture = Gesture.Simultaneous(cameraPan, cameraPinch);

  const animatedMapStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  const updateDragPreview = (buildingId: string, transX: number, transY: number) => {
    const target = buildings.find((b) => b.buildingInstanceId === buildingId);
    if (!target) return;
    const invScale = 1 / Math.max(0.5, scale.value);
    const { dgx, dgy } = screenToIsoDelta(transX * invScale, transY * invScale);
    const nextX = Math.max(0, Math.min(gridCols - 1, dragOriginRef.value.gridX + dgx));
    const nextY = Math.max(0, Math.min(gridRows - 1, dragOriginRef.value.gridY + dgy));
    const valid = checkPlacementValid(target, nextX, nextY, buildings, gridCols, gridRows);
    setDragPreview({ id: buildingId, gridX: nextX, gridY: nextY, valid });
  };

  const commitDrag = (buildingId: string) => {
    if (dragPreview && dragPreview.id === buildingId && dragPreview.valid) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onMoveCommit(buildingId, dragPreview.gridX, dragPreview.gridY);
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
    setDragPreview(null);
  };

  const applyZoomDelta = (delta: number) => {
    const next = Math.max(0.6, Math.min(2.1, scale.value + delta));
    scale.set(withTiming(next, { duration: COZY_MS.card, easing: COZY_EASE }));
    savedScale.set(next);
  };

  const wallCoords = useMemo(() => {
    const s = new Set<string>();
    buildings.forEach((b) => {
      if (b.definitionId === 'wall') s.add(`${b.gridX},${b.gridY}`);
    });
    return s;
  }, [buildings]);

  const sortedBuildings = useMemo(() => {
    return [...buildings].sort((a, b) => {
      const da = a.gridX + a.gridY + a.width + a.height;
      const db = b.gridX + b.gridY + b.width + b.height;
      return da - db;
    });
  }, [buildings]);

  // 18x18 world tiles: -3..14 outer forest grass + 0..11 playable village grid
  const worldTiles = useMemo(() => {
    const tiles: { gx: number; gy: number; isPlayable: boolean; isRoad: boolean }[] = [];
    const midX = Math.floor(gridCols / 2);
    const midY = Math.floor(gridRows / 2);
    for (let gy = -3; gy < gridRows + 3; gy++) {
      for (let gx = -3; gx < gridCols + 3; gx++) {
        const isPlayable = gx >= 0 && gx < gridCols && gy >= 0 && gy < gridRows;
        const isRoad = isPlayable && (gx === midX || gy === midY);
        tiles.push({ gx, gy, isPlayable, isRoad });
      }
    }
    return tiles;
  }, [gridCols, gridRows]);

  // Outer forest trees & lanterns for Clash world depth
  const outerTrees = useMemo(() => {
    const coords = [
      [-2, -2], [-2, 3], [-2, 9], [-1, 13],
      [4, -2], [10, -2], [13, 2], [13, 8], [13, 13], [4, 13],
    ];
    return coords.map(([gx, gy], idx) => {
      const p = isoToScreen(gx, gy);
      return { id: `tree_${idx}`, x: p.x - 28, y: p.y - 26, isLantern: idx % 4 === 0 };
    });
  }, []);

  const patrolCitizens = useMemo(() => {
    if (isBattleMode) return [];
    const mid = Math.floor(gridCols / 2);
    const stepA = patrolTick < 12 ? patrolTick : 23 - patrolTick;
    const stepB = (patrolTick + 6) % 24;
    const posB = stepB < 12 ? stepB : 23 - stepB;
    return [
      { id: 'c1', gx: stepA, gy: mid, sprite: NINJA_ANIMATIONS.walk[patrolTick % NINJA_ANIMATIONS.walk.length] },
      { id: 'c2', gx: mid, gy: posB, sprite: NINJA_ANIMATIONS.master },
    ];
  }, [patrolTick, gridCols, isBattleMode]);

  return (
    <View style={styles.viewport}>
      {/* Floating Zoom HUD */}
      <View style={styles.zoomHud}>
        <Pressable onPress={() => applyZoomDelta(0.25)} style={styles.zoomBtn}>
          <Text style={styles.zoomBtnText}>+</Text>
        </Pressable>
        <Pressable onPress={() => applyZoomDelta(-0.25)} style={styles.zoomBtn}>
          <Text style={styles.zoomBtnText}>−</Text>
        </Pressable>
      </View>

      <GestureDetector gesture={mapGesture}>
        <Animated.View style={[styles.worldPlane, animatedMapStyle]}>
          {/* 18x18 Isometric World Terrain */}
          {worldTiles.map(({ gx, gy, isPlayable, isRoad }) => {
            const pos = isoToScreen(gx, gy);
            return (
              <Pressable
                key={`t_${gx}_${gy}`}
                onPress={() => {
                  if (!isPlayable) return;
                  if (onTapGround) onTapGround(gx, gy);
                  else onSelectBuilding(null);
                }}
                style={[
                  styles.tileSlot,
                  {
                    left: pos.x - TILE_W / 2,
                    top: pos.y,
                    opacity: isPlayable ? 1 : 0.48,
                  },
                ]}
              >
                <Image
                  source={isRoad ? CASTLE_ASSETS.tile_stone_path : CASTLE_ASSETS.tile_grass}
                  style={styles.tileImg}
                  resizeMode="stretch"
                />
              </Pressable>
            );
          })}

          {/* Outer Perimeter Forest Trees & Lanterns */}
          {outerTrees.map((t) => (
            <Image
              key={t.id}
              source={t.isLantern ? CASTLE_ASSETS.decor_lantern : CASTLE_ASSETS.decor_bonsai}
              style={[styles.forestProp, { left: t.x, top: t.y }]}
              resizeMode="contain"
            />
          ))}

          {/* Drag Footprint Preview (Green Valid / Red Collision) */}
          {dragPreview
            ? (() => {
                const target = buildings.find((b) => b.buildingInstanceId === dragPreview.id);
                if (!target) return null;
                const { w, h } = effectiveDims(target);
                const cells = [];
                for (let dx = 0; dx < w; dx++) {
                  for (let dy = 0; dy < h; dy++) {
                    const p = isoToScreen(dragPreview.gridX + dx, dragPreview.gridY + dy);
                    cells.push(
                      <View
                        key={`fp_${dx}_${dy}`}
                        pointerEvents="none"
                        style={[
                          styles.footprintDiamond,
                          {
                            left: p.x - TILE_W / 2 + 6,
                            top: p.y + 4,
                            backgroundColor: dragPreview.valid
                              ? 'rgba(16, 185, 129, 0.56)'
                              : 'rgba(239, 68, 68, 0.6)',
                            borderColor: dragPreview.valid ? '#34D399' : '#F87171',
                          },
                        ]}
                      />
                    );
                  }
                }
                return cells;
              })()
            : null}

          {/* Ambient Living Shinobi Patrols */}
          {patrolCitizens.map((c) => {
            const pos = isoToScreen(c.gx, c.gy);
            return (
              <Image
                key={c.id}
                source={c.sprite}
                style={[styles.patrolSprite, { left: pos.x - 16, top: pos.y - 12 }]}
                resizeMode="contain"
              />
            );
          })}

          {/* Active Battle Troops */}
          {battleTroops?.map((tr) => {
            const pos = isoToScreen(tr.gx, tr.gy);
            return (
              <Image
                key={tr.id}
                source={NINJA_ANIMATIONS.attack[patrolTick % NINJA_ANIMATIONS.attack.length]}
                style={[styles.troopSprite, { left: pos.x - 18, top: pos.y - 16 }]}
                resizeMode="contain"
              />
            );
          })}

          {/* Depth-Sorted Isometric Buildings */}
          {sortedBuildings.map((b) => {
            const isDraggingThis = dragPreview?.id === b.buildingInstanceId;
            const gx = isDraggingThis ? dragPreview.gridX : b.gridX;
            const gy = isDraggingThis ? dragPreview.gridY : b.gridY;
            const { w, h } = effectiveDims(b);
            const centerPos = isoToScreen(gx + (w - 1) / 2, gy + (h - 1) / 2);
            const spriteSize = w >= 2 || h >= 2 ? 102 : b.definitionId === 'wall' ? 50 : 72;
            const isSelected = selectedId === b.buildingInstanceId;
            const isMoving = movingId === b.buildingInstanceId;

            const isWallCorner =
              b.definitionId === 'wall' &&
              (wallCoords.has(`${b.gridX + 1},${b.gridY}`) || wallCoords.has(`${b.gridX - 1},${b.gridY}`)) &&
              (wallCoords.has(`${b.gridX},${b.gridY + 1}`) || wallCoords.has(`${b.gridX},${b.gridY - 1}`));

            const hpOverride = buildingHpOverrides?.[b.buildingInstanceId];
            const isDamaged = hpOverride ? hpOverride.hp < hpOverride.maxHp * 0.5 : false;
            const sprite = getBuildingSprite(b.definitionId, b.level, {
              isWallCorner,
              damaged: isDamaged,
            });
            const meta = VILLAGE_BUILDING_MAP[b.definitionId];
            const canCollect = readyToCollectIds?.has(b.buildingInstanceId) && !isBattleMode;

            const dragGesture = Gesture.Pan()
              .enabled(isMoving)
              .onStart(() => {
                dragOriginRef.value = { gridX: b.gridX, gridY: b.gridY };
                runOnJS(updateDragPreview)(b.buildingInstanceId, 0, 0);
              })
              .onUpdate((e) => {
                runOnJS(updateDragPreview)(b.buildingInstanceId, e.translationX, e.translationY);
              })
              .onEnd(() => {
                runOnJS(commitDrag)(b.buildingInstanceId);
              });

            const content = (
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSelectBuilding(b);
                }}
                onLongPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                  onLongPressBuilding(b);
                }}
                style={[
                  styles.buildingContainer,
                  {
                    left: centerPos.x - spriteSize / 2,
                    top: centerPos.y - spriteSize * 0.62,
                    width: spriteSize,
                    zIndex: Math.round((gx + gy) * 10) + (isMoving ? 500 : 10),
                    transform: [{ scale: isMoving ? 1.1 : isSelected ? 1.05 : 1 }],
                  },
                ]}
              >
                {canCollect ? (
                  <View style={styles.collectBubble}>
                    <Image source={UI_GAME_ICONS.res_gold} style={styles.collectIcon} resizeMode="contain" />
                  </View>
                ) : null}

                {isSelected || isMoving ? (
                  <View
                    style={[
                      styles.selectionRing,
                      {
                        borderColor: isMoving ? '#38BDF8' : '#10B981',
                        width: spriteSize * 0.85,
                      },
                    ]}
                  />
                ) : null}

                <Image
                  source={sprite}
                  style={{ width: spriteSize, height: spriteSize }}
                  resizeMode="contain"
                />

                {hpOverride ? (
                  <View style={styles.hpBarWrap}>
                    <View
                      style={[
                        styles.hpBarFill,
                        {
                          width: `${Math.max(
                            0,
                            Math.min(100, Math.round((hpOverride.hp / Math.max(1, hpOverride.maxHp)) * 100))
                          )}%`,
                        },
                      ]}
                    />
                  </View>
                ) : null}

                {isSelected ? (
                  <View style={styles.levelBadge}>
                    <Text style={styles.levelBadgeText} numberOfLines={1}>
                      {meta?.name ?? b.name} · L{b.level}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );

            return isMoving ? (
              <GestureDetector key={b.buildingInstanceId} gesture={dragGesture}>
                {content}
              </GestureDetector>
            ) : (
              <React.Fragment key={b.buildingInstanceId}>{content}</React.Fragment>
            );
          })}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  viewport: {
    flex: 1,
    backgroundColor: '#0A1914',
    overflow: 'hidden',
    position: 'relative',
  },
  worldPlane: {
    width: 1120,
    height: 760,
    position: 'relative',
  },
  zoomHud: {
    position: 'absolute',
    right: 12,
    top: 120,
    zIndex: 40,
    gap: 8,
  },
  zoomBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    color: theme.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  forestProp: {
    position: 'absolute',
    width: 58,
    height: 58,
    opacity: 0.85,
  },
  tileSlot: {
    position: 'absolute',
    width: TILE_W,
    height: TILE_H,
  },
  tileImg: {
    width: TILE_W,
    height: TILE_H,
  },
  footprintDiamond: {
    position: 'absolute',
    width: TILE_W - 12,
    height: TILE_H - 8,
    borderRadius: 6,
    borderWidth: 1.5,
    zIndex: 5,
  },
  patrolSprite: {
    position: 'absolute',
    width: 30,
    height: 30,
    zIndex: 200,
  },
  troopSprite: {
    position: 'absolute',
    width: 36,
    height: 36,
    zIndex: 250,
  },
  buildingContainer: {
    position: 'absolute',
    alignItems: 'center',
  },
  collectBubble: {
    position: 'absolute',
    top: -18,
    zIndex: 600,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1.5,
    borderColor: theme.warning,
    borderRadius: 999,
    padding: 4,
  },
  collectIcon: {
    width: 18,
    height: 18,
  },
  selectionRing: {
    position: 'absolute',
    bottom: 6,
    height: 20,
    borderRadius: 999,
    borderWidth: 2,
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
  },
  hpBarWrap: {
    width: 48,
    height: 5,
    borderRadius: 999,
    backgroundColor: theme.cardBorder,
    overflow: 'hidden',
    marginTop: -4,
  },
  hpBarFill: {
    height: '100%',
    backgroundColor: '#22C55E',
  },
  levelBadge: {
    backgroundColor: 'rgba(9, 13, 22, 0.94)',
    borderWidth: 1,
    borderColor: theme.primary,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginTop: 2,
  },
  levelBadgeText: {
    color: theme.textPrimary,
    fontSize: 10,
    fontWeight: '800',
  },
});
