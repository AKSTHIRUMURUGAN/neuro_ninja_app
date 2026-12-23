import type { ImageSource } from 'expo-image';
import type { Color, PieceSymbol } from 'chess.js';

export type ChessPieceStyle = '3d_perspective' | '3d_front' | 'classic';
export type ChessPieceView = 'front' | 'back';

export const CHESS_PIECE_SPRITES: Record<Color, Record<PieceSymbol, Record<ChessPieceView, ImageSource>>> = {
  w: {
    k: {
      front: require('../../assets/chess-pieces/w_k_front.webp'),
      back: require('../../assets/chess-pieces/w_k_back.webp'),
    },
    q: {
      front: require('../../assets/chess-pieces/w_q_front.webp'),
      back: require('../../assets/chess-pieces/w_q_back.webp'),
    },
    r: {
      front: require('../../assets/chess-pieces/w_r_front.webp'),
      back: require('../../assets/chess-pieces/w_r_back.webp'),
    },
    b: {
      front: require('../../assets/chess-pieces/w_b_front.webp'),
      back: require('../../assets/chess-pieces/w_b_back.webp'),
    },
    n: {
      front: require('../../assets/chess-pieces/w_n_front.webp'),
      back: require('../../assets/chess-pieces/w_n_back.webp'),
    },
    p: {
      front: require('../../assets/chess-pieces/w_p_front.webp'),
      back: require('../../assets/chess-pieces/w_p_back.webp'),
    },
  },
  b: {
    k: {
      front: require('../../assets/chess-pieces/b_k_front.webp'),
      back: require('../../assets/chess-pieces/b_k_back.webp'),
    },
    q: {
      front: require('../../assets/chess-pieces/b_q_front.webp'),
      back: require('../../assets/chess-pieces/b_q_back.webp'),
    },
    r: {
      front: require('../../assets/chess-pieces/b_r_front.webp'),
      back: require('../../assets/chess-pieces/b_r_back.webp'),
    },
    b: {
      front: require('../../assets/chess-pieces/b_b_front.webp'),
      back: require('../../assets/chess-pieces/b_b_back.webp'),
    },
    n: {
      front: require('../../assets/chess-pieces/b_n_front.webp'),
      back: require('../../assets/chess-pieces/b_n_back.webp'),
    },
    p: {
      front: require('../../assets/chess-pieces/b_p_front.webp'),
      back: require('../../assets/chess-pieces/b_p_back.webp'),
    },
  },
};

export function resolveChessPieceSprite(
  color: Color,
  type: PieceSymbol,
  view: ChessPieceView = 'front'
): ImageSource {
  return CHESS_PIECE_SPRITES[color][type][view];
}
