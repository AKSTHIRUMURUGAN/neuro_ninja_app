import { effectiveDims } from './collision';
import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';

/**
 * 4-bit orthogonal neighbor bitmask (North=1, East=2, South=4, West=8).
 * In isometric grid coordinates:
 * - North: (gx, gy - 1) -> up-right in screen space
 * - East:  (gx + 1, gy) -> down-right in screen space
 * - South: (gx, gy + 1) -> down-left in screen space
 * - West:  (gx - 1, gy) -> up-left in screen space
 */
export const BIT_N = 1;
export const BIT_E = 2;
export const BIT_S = 4;
export const BIT_W = 8;

const CONNECTABLE_WALL_IDS = new Set(['wall', 'bamboo_fence']);

export function isWallConnectable(definitionId: string): boolean {
  return CONNECTABLE_WALL_IDS.has(definitionId);
}

/**
 * Builds a cell lookup map of connectable structures, applying any active drag preview
 * so walls snap and connect in real time while dragging.
 */
export function buildConnectionGrid(
  buildings: LandBuildingPlacement[],
  dragPreview?: { id: string; gridX: number; gridY: number; valid: boolean } | null
): Map<string, LandBuildingPlacement> {
  const map = new Map<string, LandBuildingPlacement>();
  for (const b of buildings) {
    const isDragging = dragPreview && dragPreview.id === b.buildingInstanceId;
    const gx = isDragging ? dragPreview.gridX : b.gridX;
    const gy = isDragging ? dragPreview.gridY : b.gridY;
    const { w, h } = effectiveDims(b);
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) {
        map.set(`${gx + dx},${gy + dy}`, { ...b, gridX: gx, gridY: gy });
      }
    }
  }
  return map;
}

function canConnectTo(
  neighbor: LandBuildingPlacement | undefined,
  fromDirection: 'N' | 'E' | 'S' | 'W'
): boolean {
  if (!neighbor) return false;
  if (isWallConnectable(neighbor.definitionId)) return true;
  if (neighbor.definitionId === 'castle_gate') {
    // Gate at 0/180 spans East-West (connects on E/W); at 90/270 spans North-South (connects on N/S)
    const isNsAxis = neighbor.rotation === 90 || neighbor.rotation === 270;
    if (isNsAxis) {
      return fromDirection === 'N' || fromDirection === 'S';
    }
    return fromDirection === 'E' || fromDirection === 'W';
  }
  return false;
}

/**
 * Computes the 0..15 auto-tile bitmask for a 1x1 connectable wall at (gx, gy).
 */
export function computeWallBitmask(
  gx: number,
  gy: number,
  grid: Map<string, LandBuildingPlacement>
): number {
  let mask = 0;
  if (canConnectTo(grid.get(`${gx},${gy - 1}`), 'N')) mask |= BIT_N;
  if (canConnectTo(grid.get(`${gx + 1},${gy}`), 'E')) mask |= BIT_E;
  if (canConnectTo(grid.get(`${gx},${gy + 1}`), 'S')) mask |= BIT_S;
  if (canConnectTo(grid.get(`${gx - 1},${gy}`), 'W')) mask |= BIT_W;
  return mask;
}
