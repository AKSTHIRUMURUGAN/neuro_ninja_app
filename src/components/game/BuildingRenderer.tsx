import React, { useMemo } from 'react';
import {
  Circle,
  Group,
  Image as SkiaImage,
  Oval,
  Path,
  Rect,
  Skia,
  useImage,
} from '@shopify/react-native-skia';
import { CASTLE_ASSETS, UI_GAME_ICONS } from '../../assets/game-asset-registry';
import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';
import {
  diamondPoints,
  effectiveDims,
  isoToScreen,
  TILE_H,
  TILE_W,
} from '../../game/engine/collision';

interface BuildingRendererProps {
  buildings: LandBuildingPlacement[];
  selectedId: string | null;
  movingId: string | null;
  dragPreview: { id: string; gridX: number; gridY: number; valid: boolean } | null;
  readyToCollectIds?: Set<string>;
  buildingHpOverrides?: Record<string, { hp: number; maxHp: number }>;
  isBattleMode?: boolean;
}

function makeFootprintPath(gx: number, gy: number, w: number, h: number) {
  const segs: string[] = [];
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      const c = isoToScreen(gx + dx, gy + dy);
      const pts = diamondPoints(c.x, c.y, TILE_W - 6, TILE_H - 3);
      segs.push(
        `M ${pts[0].x} ${pts[0].y + 1.5} L ${pts[1].x} ${pts[1].y + 1.5} L ${pts[2].x} ${pts[2].y + 1.5} L ${pts[3].x} ${pts[3].y + 1.5} Z`
      );
    }
  }
  return Skia.Path.MakeFromSVGString(segs.join(' '))!;
}

export function BuildingRenderer({
  buildings,
  selectedId,
  movingId,
  dragPreview,
  readyToCollectIds,
  buildingHpOverrides,
  isBattleMode = false,
}: BuildingRendererProps) {
  // Preload Skia GPU textures once
  const textures = {
    keep_lv1: useImage(CASTLE_ASSETS.keep_lv1),
    keep_lv2: useImage(CASTLE_ASSETS.keep_lv2),
    keep_lv3: useImage(CASTLE_ASSETS.keep_lv3),
    task_forge: useImage(CASTLE_ASSETS.task_forge),
    zen_hot_springs: useImage(CASTLE_ASSETS.zen_hot_springs),
    castle_gate: useImage(CASTLE_ASSETS.castle_gate),
    castle_gate_damaged: useImage(CASTLE_ASSETS.castle_gate_damaged),
    resource_store: useImage(CASTLE_ASSETS.resource_store),
    training_yard: useImage(CASTLE_ASSETS.training_yard),
    dojo_lv1: useImage(CASTLE_ASSETS.dojo_lv1),
    dojo_lv2: useImage(CASTLE_ASSETS.dojo_lv2),
    knowledge_library: useImage(CASTLE_ASSETS.knowledge_library),
    vitality_garden: useImage(CASTLE_ASSETS.vitality_garden),
    spirit_shrine: useImage(CASTLE_ASSETS.spirit_shrine),
    watchtower: useImage(CASTLE_ASSETS.watchtower),
    archer_tower: useImage(CASTLE_ASSETS.archer_tower),
    wall_straight: useImage(CASTLE_ASSETS.wall_straight),
    wall_straight_ne: useImage(CASTLE_ASSETS.wall_straight_ne),
    wall_stone_lv2: useImage(CASTLE_ASSETS.wall_stone_lv2),
    wall_stone_lv2_ne: useImage(CASTLE_ASSETS.wall_stone_lv2_ne),
    wall_corner_tower: useImage(CASTLE_ASSETS.wall_corner_tower),
    castle_gate_se: useImage(CASTLE_ASSETS.castle_gate_se),
    castle_gate_back: useImage(CASTLE_ASSETS.castle_gate_back),
    castle_gate_back_nw: useImage(CASTLE_ASSETS.castle_gate_back_nw),
    building_rubble: useImage(CASTLE_ASSETS.building_rubble),
    decor_bonsai: useImage(CASTLE_ASSETS.decor_bonsai),
    decor_lantern: useImage(CASTLE_ASSETS.decor_lantern),
    gold_mine: useImage(CASTLE_ASSETS.gold_mine),
    stone_quarry: useImage(CASTLE_ASSETS.stone_quarry),
    builder_hut: useImage(CASTLE_ASSETS.builder_hut),
    tree_sakura: useImage(CASTLE_ASSETS.tree_sakura),
    tree_bamboo: useImage(CASTLE_ASSETS.tree_bamboo),
    res_gold: useImage(UI_GAME_ICONS.res_gold),
  };

  const wallCoords = useMemo(() => {
    const s = new Set<string>();
    buildings.forEach((b) => {
      if (b.definitionId === 'wall') s.add(`${b.gridX},${b.gridY}`);
    });
    return s;
  }, [buildings]);

  const sorted = useMemo(() => {
    return [...buildings].sort((a, b) => {
      const da = a.gridX + a.gridY + a.width + a.height;
      const db = b.gridX + b.gridY + b.width + b.height;
      return da - db;
    });
  }, [buildings]);

  const resolveTexture = (b: LandBuildingPlacement, damaged: boolean, destroyed: boolean) => {
    if (destroyed) return textures.building_rubble;
    switch (b.definitionId) {
      case 'tenshu':
        return b.level >= 7 ? textures.keep_lv3 : b.level >= 3 ? textures.keep_lv2 : textures.keep_lv1;
      case 'forge':
        return textures.task_forge;
      case 'springs':
        return textures.zen_hot_springs;
      case 'gates':
        if (damaged) return textures.castle_gate_damaged;
        if (b.rotation === 90) return textures.castle_gate_se;
        if (b.rotation === 180) return textures.castle_gate_back;
        if (b.rotation === 270) return textures.castle_gate_back_nw;
        return textures.castle_gate;
      case 'vault':
        return textures.resource_store;
      case 'barracks':
        return textures.training_yard;
      case 'academy':
        return b.level >= 4 ? textures.dojo_lv2 : textures.dojo_lv1;
      case 'library':
        return textures.knowledge_library;
      case 'garden':
        return textures.vitality_garden;
      case 'shrine':
        return textures.spirit_shrine;
      case 'watchtower':
        return textures.watchtower;
      case 'archer_tower':
        return textures.archer_tower;
      case 'wall': {
        const isCorner =
          (wallCoords.has(`${b.gridX + 1},${b.gridY}`) || wallCoords.has(`${b.gridX - 1},${b.gridY}`)) &&
          (wallCoords.has(`${b.gridX},${b.gridY + 1}`) || wallCoords.has(`${b.gridX},${b.gridY - 1}`));
        if (isCorner) return textures.wall_corner_tower;
        const isNeSw = b.rotation === 90 || b.rotation === 270;
        if (isNeSw) {
          return b.level >= 2 ? textures.wall_stone_lv2_ne : textures.wall_straight_ne;
        }
        return b.level >= 2 ? textures.wall_stone_lv2 : textures.wall_straight;
      }
      case 'bonsai':
        return textures.decor_bonsai;
      case 'lantern':
        return textures.decor_lantern;
      case 'gold_mine':
        return textures.gold_mine;
      case 'stone_quarry':
        return textures.stone_quarry;
      case 'builder_hut':
        return textures.builder_hut;
      case 'sakura_tree':
        return textures.tree_sakura;
      case 'bamboo_grove':
        return textures.tree_bamboo;
      default:
        return textures.dojo_lv1;
    }
  };

  return (
    <Group>
      {/* Drag Collision Footprint Overlay */}
      {dragPreview
        ? (() => {
            const target = buildings.find((b) => b.buildingInstanceId === dragPreview.id);
            if (!target) return null;
            const { w, h } = effectiveDims(target);
            const fpPath = makeFootprintPath(dragPreview.gridX, dragPreview.gridY, w, h);
            return (
              <Group>
                <Path
                  path={fpPath}
                  color={dragPreview.valid ? 'rgba(16, 185, 129, 0.55)' : 'rgba(239, 68, 68, 0.6)'}
                />
                <Path
                  path={fpPath}
                  color={dragPreview.valid ? '#34D399' : '#F87171'}
                  style="stroke"
                  strokeWidth={2}
                />
              </Group>
            );
          })()
        : null}

      {/* Depth-Sorted Buildings */}
      {sorted.map((b) => {
        const isDraggingThis = dragPreview?.id === b.buildingInstanceId;
        const gx = isDraggingThis ? dragPreview.gridX : b.gridX;
        const gy = isDraggingThis ? dragPreview.gridY : b.gridY;
        const { w, h } = effectiveDims(b);
        const center = isoToScreen(gx + (w - 1) / 2, gy + (h - 1) / 2);
        const isSelected = selectedId === b.buildingInstanceId;
        const isMoving = movingId === b.buildingInstanceId;

        const baseSize = w >= 2 || h >= 2 ? 112 : b.definitionId === 'wall' ? 54 : 78;
        const spriteSize = isMoving ? baseSize * 1.1 : isSelected ? baseSize * 1.05 : baseSize;

        const hpOverride = buildingHpOverrides?.[b.buildingInstanceId];
        const destroyed = hpOverride ? hpOverride.hp <= 0 : false;
        const damaged = hpOverride ? hpOverride.hp < hpOverride.maxHp * 0.5 && !destroyed : false;
        const img = resolveTexture(b, damaged, destroyed);

        const imgX = center.x - spriteSize / 2;
        const imgY = center.y - spriteSize * 0.56 - (isMoving ? 8 : 0);
        const canCollect = readyToCollectIds?.has(b.buildingInstanceId) && !isBattleMode;

        const selPath =
          isSelected || isMoving ? makeFootprintPath(gx, gy, w, h) : null;

        return (
          <Group key={b.buildingInstanceId}>
            {/* Soft Ground Shadow */}
            <Oval
              x={center.x - spriteSize * 0.34}
              y={center.y + 4}
              width={spriteSize * 0.68}
              height={spriteSize * 0.24}
              color="rgba(0, 0, 0, 0.36)"
            />

            {/* Selection / Moving Diamond Ring */}
            {selPath ? (
              <Path
                path={selPath}
                color={isMoving ? '#38BDF8' : '#10B981'}
                style="stroke"
                strokeWidth={2.5}
              />
            ) : null}

            {/* Building Sprite */}
            {img ? (
              <SkiaImage
                image={img}
                x={imgX}
                y={imgY}
                width={spriteSize}
                height={spriteSize}
                fit="contain"
              />
            ) : null}

            {/* Live Siege HP Bar */}
            {hpOverride && !destroyed ? (
              <Group>
                <Rect
                  x={center.x - 24}
                  y={imgY - 6}
                  width={48}
                  height={5}
                  color="#0F172A"
                />
                <Rect
                  x={center.x - 24}
                  y={imgY - 6}
                  width={Math.max(
                    0,
                    Math.min(48, (hpOverride.hp / Math.max(1, hpOverride.maxHp)) * 48)
                  )}
                  height={5}
                  color={hpOverride.hp > hpOverride.maxHp * 0.4 ? '#22C55E' : '#EF4444'}
                />
              </Group>
            ) : null}

            {/* Floating Gold Collect Bubble */}
            {canCollect && textures.res_gold ? (
              <Group>
                <Circle cx={center.x} cy={imgY - 6} r={14} color="rgba(15, 23, 42, 0.92)" />
                <Circle
                  cx={center.x}
                  cy={imgY - 6}
                  r={14}
                  color="#FBBF24"
                  style="stroke"
                  strokeWidth={2}
                />
                <SkiaImage
                  image={textures.res_gold}
                  x={center.x - 9}
                  y={imgY - 15}
                  width={18}
                  height={18}
                  fit="contain"
                />
              </Group>
            ) : null}
          </Group>
        );
      })}
    </Group>
  );
}
