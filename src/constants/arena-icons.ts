import type { ImageSource } from 'expo-image';

export const ARENA_ICONS: Record<string, ImageSource> = {
  queens: require('../../assets/arena-icons/queens.webp'),
  tango: require('../../assets/arena-icons/tango.webp'),
  sudoku: require('../../assets/arena-icons/sudoku.webp'),
  'tile-1024': require('../../assets/arena-icons/tile-1024.webp'),
  'memory-grid': require('../../assets/arena-icons/memory-grid.webp'),
  codebreaker: require('../../assets/arena-icons/codebreaker.webp'),
  'dual-math': require('../../assets/arena-icons/dual-math.webp'),
  'mini-sudoku': require('../../assets/arena-icons/mini-sudoku.webp'),
  mindsnap: require('../../assets/arena-icons/mindsnap.webp'),
  'reaction-test': require('../../assets/arena-icons/reaction-test.webp'),
  'math-blitz': require('../../assets/arena-icons/math-blitz.webp'),
  'cross-math': require('../../assets/arena-icons/cross-math.webp'),
  pinpoint: require('../../assets/arena-icons/pinpoint.webp'),
  'memory-match': require('../../assets/arena-icons/memory-match.webp'),
  'chess-tactics': require('../../assets/arena-icons/chess-tactics.webp'),
  zip: require('../../assets/arena-icons/zip.webp'),
  patches: require('../../assets/arena-icons/patches.webp'),
  crossclimb: require('../../assets/arena-icons/crossclimb.webp'),
  wend: require('../../assets/arena-icons/wend.webp'),
  'logic-grid': require('../../assets/arena-icons/logic-grid.webp'),
  'chess-ai': require('../../assets/arena-icons/chess-ai.webp'),
  'schulte-grid': require('../../assets/arena-icons/schulte-grid.webp'),
  kenken: require('../../assets/arena-icons/kenken.webp'),
  wordle: require('../../assets/arena-icons/wordle.webp'),
  minesweeper: require('../../assets/arena-icons/minesweeper.webp'),
  'connect-4': require('../../assets/arena-icons/connect-4.webp'),
  'dots-and-boxes': require('../../assets/arena-icons/dots-and-boxes.webp'),
  'dual-n-back': require('../../assets/arena-icons/dual-n-back.webp'),
  'sliding-15': require('../../assets/arena-icons/sliding-15.webp'),
  'pattern-builder': require('../../assets/arena-icons/pattern-builder.webp'),
  'odd-one-out': require('../../assets/arena-icons/odd-one-out.webp'),
  'flash-anzan': require('../../assets/arena-icons/flash-anzan.webp'),
};

export function resolveArenaIcon(slug: string): ImageSource | undefined {
  return ARENA_ICONS[slug];
}

/** Strips trailing/inline emojis from registry names so bespoke 3D clay icons shine cleanly. */
export function cleanGameTitle(name: string): string {
  return name
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}
