import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';

export const TILE_W = 64;
export const TILE_H = 32;
export const MAP_ORIGIN_X = 560;
export const MAP_ORIGIN_Y = 180;

export function isoToScreen(gx: number, gy: number) {
  return {
    x: MAP_ORIGIN_X + (gx - gy) * (TILE_W / 2),
    y: MAP_ORIGIN_Y + (gx + gy) * (TILE_H / 2),
  };
}

export function screenToIsoDelta(dx: number, dy: number) {
  const gx = (dx / (TILE_W / 2) + dy / (TILE_H / 2)) / 2;
  const gy = (dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2;
  return { dgx: Math.round(gx), dgy: Math.round(gy) };
}

export function screenToIsoGrid(sx: number, sy: number) {
  const relX = sx - MAP_ORIGIN_X;
  const relY = sy - MAP_ORIGIN_Y;
  const gx = (relX / (TILE_W / 2) + relY / (TILE_H / 2)) / 2;
  const gy = (relY / (TILE_H / 2) - relX / (TILE_W / 2)) / 2;
  return { gx: Math.floor(gx), gy: Math.floor(gy) };
}

export function effectiveDims(b: LandBuildingPlacement) {
  const rotated = b.rotation === 90 || b.rotation === 270;
  return {
    w: rotated ? b.height : b.width,
    h: rotated ? b.width : b.height,
  };
}

export function checkPlacementValid(
  target: LandBuildingPlacement,
  nextX: number,
  nextY: number,
  allBuildings: LandBuildingPlacement[],
  gridCols: number,
  gridRows: number
): boolean {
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

export function diamondPoints(cx: number, cy: number, w = TILE_W, h = TILE_H) {
  return [
    { x: cx, y: cy },
    { x: cx + w / 2, y: cy + h / 2 },
    { x: cx, y: cy + h },
    { x: cx - w / 2, y: cy + h / 2 },
  ];
}
