import type { ChessAnimAction } from '../../constants/chess-anims';

export type ChessGameEvent =
  | 'GAME_START'
  | 'PIECE_SELECTED'
  | 'MOVE_1_TILE'
  | 'MOVE_2_PLUS_TILES'
  | 'KNIGHT_MOVE'
  | 'CASTLING'
  | 'PAWN_PROMOTION'
  | 'CAPTURE'
  | 'GIVE_CHECK'
  | 'IN_CHECK'
  | 'BLOCK_CHECK'
  | 'PIECE_CAPTURED'
  | 'WIN'
  | 'LOSE'
  | 'DRAW'
  | 'ILLEGAL_MOVE'
  | 'MOVE_COMPLETE';

export interface AnimSpec {
  action: ChessAnimAction;
  loop: boolean;
  durationMs: number;
  travelMs?: number;
  settleMs?: number;
  next?: ChessAnimAction;
  removeAfter?: boolean;
}

/** Lower number = higher priority when 2 events collide on the same frame */
export const ACTION_PRIORITY: Record<ChessAnimAction, number> = {
  die: 1,
  capture: 2,
  attack: 3,
  defend: 4,
  hurt: 5,
  victory: 6,
  jump: 7,
  run: 8,
  walk: 9,
  idle: 10,
};

export function mapChessEventToAnim(event: ChessGameEvent): AnimSpec {
  switch (event) {
    case 'MOVE_1_TILE':
    case 'CASTLING':
      return { action: 'walk', loop: true, travelMs: 280, settleMs: 90, durationMs: 370, next: 'idle' };
    case 'MOVE_2_PLUS_TILES':
      return { action: 'run', loop: true, travelMs: 340, settleMs: 110, durationMs: 450, next: 'idle' };
    case 'KNIGHT_MOVE':
      return { action: 'jump', loop: false, travelMs: 390, settleMs: 120, durationMs: 510, next: 'idle' };
    case 'PAWN_PROMOTION':
      return { action: 'victory', loop: false, travelMs: 300, settleMs: 500, durationMs: 800, next: 'idle' };
    case 'CAPTURE':
      return { action: 'capture', loop: false, travelMs: 290, settleMs: 310, durationMs: 600, next: 'idle' };
    case 'GIVE_CHECK':
      return { action: 'attack', loop: false, travelMs: 300, settleMs: 240, durationMs: 540, next: 'idle' };
    case 'IN_CHECK':
      return { action: 'hurt', loop: false, travelMs: 0, settleMs: 420, durationMs: 420, next: 'defend' };
    case 'BLOCK_CHECK':
      return { action: 'defend', loop: false, travelMs: 280, settleMs: 220, durationMs: 500, next: 'idle' };
    case 'PIECE_CAPTURED':
      return { action: 'die', loop: false, travelMs: 0, settleMs: 520, durationMs: 520, removeAfter: true };
    case 'WIN':
      return { action: 'victory', loop: true, travelMs: 0, settleMs: 1000, durationMs: 1000 };
    case 'LOSE':
      return { action: 'die', loop: false, travelMs: 0, settleMs: 800, durationMs: 800 };
    case 'ILLEGAL_MOVE':
      return { action: 'hurt', loop: false, travelMs: 0, settleMs: 300, durationMs: 300, next: 'idle' };
    case 'GAME_START':
    case 'PIECE_SELECTED':
    case 'DRAW':
    case 'MOVE_COMPLETE':
    default:
      return { action: 'idle', loop: true, travelMs: 0, settleMs: 0, durationMs: 1200 };
  }
}

export function resolveHigherPriorityAction(
  current: ChessAnimAction,
  incoming: ChessAnimAction
): ChessAnimAction {
  return ACTION_PRIORITY[incoming] < ACTION_PRIORITY[current] ? incoming : current;
}

export function getMoveDistance(from: string, to: string): number {
  if (from.length < 2 || to.length < 2) return 1;
  const df = Math.abs(from.charCodeAt(0) - to.charCodeAt(0));
  const dr = Math.abs(Number(from[1]) - Number(to[1]));
  return Math.max(df, dr);
}

/**
 * Classifies a chess move into the exact state-machine event for the moving piece.
 * Priority: Capture > Promotion > Castling > Knight Jump > Run (2+ tiles) > Walk (1 tile)
 */
export function classifyMoveEvent(move: {
  piece: string;
  from: string;
  to: string;
  flags?: string;
  captured?: string;
  promotion?: string;
  gaveCheck?: boolean;
}): ChessGameEvent {
  if (move.captured) return 'CAPTURE';
  if (move.promotion) return 'PAWN_PROMOTION';
  if (move.flags && (move.flags.includes('k') || move.flags.includes('q'))) return 'CASTLING';
  if (move.gaveCheck) return 'GIVE_CHECK';
  if (move.piece === 'n') return 'KNIGHT_MOVE';
  const dist = getMoveDistance(move.from, move.to);
  return dist >= 2 ? 'MOVE_2_PLUS_TILES' : 'MOVE_1_TILE';
}
