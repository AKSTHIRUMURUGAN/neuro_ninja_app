import { isoToScreen, TILE_H, TILE_W } from './collision';

export interface SpriteCellRect {
  cols: number;
  rows: number;
  col: number;
  row: number;
}

export interface FootprintPlacement {
  centerX: number;
  bottomY: number;
  footprintWidth: number;
  footprintHeight: number;
  drawX: number;
  drawY: number;
  renderWidth: number;
  renderHeight: number;
}

/**
 * Computes exact 2:1 isometric diamond footprint bounds and bottom-anchored sprite rect
 * so 1x1, 2x1, 2x2, and 3x2 buildings sit strictly inside their tile footprint.
 */
export function computeTileFitPlacement(
  gx: number,
  gy: number,
  w: number,
  h: number,
  options?: {
    scale?: number;
    anchorBottomRatio?: number;
    liftY?: number;
  }
): FootprintPlacement {
  const scale = options?.scale ?? 1.02;
  const anchorBottomRatio = options?.anchorBottomRatio ?? 0.92;
  const liftY = options?.liftY ?? 0;

  const leftX = isoToScreen(gx, gy + h - 1).x - TILE_W / 2;
  const rightX = isoToScreen(gx + w - 1, gy).x + TILE_W / 2;
  const topY = isoToScreen(gx, gy).y - TILE_H / 2;
  const bottomY = isoToScreen(gx + w - 1, gy + h - 1).y + TILE_H / 2;

  const footprintWidth = rightX - leftX;
  const footprintHeight = bottomY - topY;
  const centerX = (leftX + rightX) / 2;

  const renderWidth = footprintWidth * scale;
  const renderHeight = renderWidth;
  const drawX = centerX - renderWidth / 2;
  const drawY = bottomY - renderHeight * anchorBottomRatio - liftY;

  return {
    centerX,
    bottomY,
    footprintWidth,
    footprintHeight,
    drawX,
    drawY,
    renderWidth,
    renderHeight,
  };
}

/**
 * Maps a 0..15 wall auto-tile bitmask (N=1, E=2, S=4, W=8) to its 4x4 sprite sheet cell.
 */
export function getWallSheetCell(bitmask: number): SpriteCellRect {
  const idx = Math.max(0, Math.min(15, bitmask));
  return {
    cols: 4,
    rows: 4,
    col: idx % 4,
    row: Math.floor(idx / 4),
  };
}

/**
 * Maps an orthogonal rotation (0, 90, 180, 270) to its 2x2 directional sprite sheet cell.
 * Top-Left (0,0): 0 deg SE | Top-Right (1,0): 90 deg SW
 * Bottom-Left (0,1): 180 deg NW | Bottom-Right (1,1): 270 deg NE
 */
export function getFourDirSheetCell(rotation: number): SpriteCellRect {
  const norm = ((rotation % 360) + 360) % 360;
  if (norm === 90) return { cols: 2, rows: 2, col: 1, row: 0 };
  if (norm === 180) return { cols: 2, rows: 2, col: 0, row: 1 };
  if (norm === 270) return { cols: 2, rows: 2, col: 1, row: 1 };
  return { cols: 2, rows: 2, col: 0, row: 0 };
}
