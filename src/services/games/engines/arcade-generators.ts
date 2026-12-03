import { mulberry32, seededInt, seededShuffle } from './seeded-rng';

/* ============================================================================
 * 1. WORDLE (5-Letter Target + Evaluation)
 * ============================================================================ */
export const WORDLE_TARGETS = [
  'BRAIN', 'FOCUS', 'NINJA', 'SHARP', 'LOGIC', 'CHESS', 'SPEED', 'SMART',
  'QUEST', 'SKILL', 'THINK', 'SPARK', 'STORM', 'BLADE', 'CROWN', 'FLAME',
  'GHOST', 'SWIFT', 'POWER', 'PULSE', 'LASER', 'PRISM', 'DRIFT', 'FLASH',
  'STONE', 'RIVER', 'CLOUD', 'OCEAN', 'EARTH', 'SOLAR', 'ORBIT', 'COMET',
  'DELTA', 'ALPHA', 'OMEGA', 'GAMMA', 'SIGMA', 'PIXEL', 'STACK', 'GRAPH',
  'QUEUE', 'ARRAY', 'INDEX', 'REACT', 'BUILD', 'SCALE', 'TRAIN', 'SCORE',
  'RIVAL', 'ARENA', 'CLASH', 'GUARD', 'SIEGE', 'TOWER', 'VAULT', 'FORGE',
  'METAL', 'STEEL', 'AMBER', 'CORAL', 'PEARL', 'IVORY', 'JADE', 'ONION',
  'APPLE', 'GRAPE', 'LEMON', 'MANGO', 'PEACH', 'BERRY', 'MELON', 'OLIVE',
  'TIGER', 'EAGLE', 'SHARK', 'WHALE', 'PANDA', 'KOALA', 'ZEBRA', 'OTTER',
  'PIANO', 'FLUTE', 'DRUMS', 'CELLO', 'VIOLA', 'CHORD', 'TEMPO', 'LYRIC',
  'NOVEL', 'POEMS', 'ESSAY', 'STAGE', 'SCENE', 'FRAME', 'PAINT', 'BRUSH',
].filter((w) => w.length === 5);

export const WORDLE_EXTRA_VALID = [
  'ABOUT', 'ABOVE', 'ACTOR', 'ACUTE', 'ADIEU', 'ADMIT', 'ADOPT', 'ADULT', 'AFTER', 'AGAIN',
  'AGENT', 'AGILE', 'AGREE', 'AHEAD', 'ALARM', 'ALBUM', 'ALERT', 'ALIKE', 'ALIVE', 'ALLOW',
  'ALONE', 'ALONG', 'ALTER', 'AMONG', 'ANGER', 'ANGLE', 'ANGRY', 'APART', 'APPLY', 'ARGUE',
  'ARISE', 'ARMOR', 'ASIDE', 'ASSET', 'AUDIO', 'AUDIT', 'AVOID', 'AWARD', 'AWARE', 'BADGE',
  'BASIC', 'BASIS', 'BEACH', 'BEGIN', 'BEING', 'BELOW', 'BENCH', 'BIRTH', 'BLACK', 'BLAME',
  'BLANK', 'BLAST', 'BLEND', 'BLESS', 'BLIND', 'BLOCK', 'BLOOD', 'BOARD', 'BOOST', 'BOOTH',
  'BOUND', 'BRAVE', 'BREAD', 'BREAK', 'BREED', 'BRICK', 'BRIEF', 'BRING', 'BROAD', 'BROKE',
  'BROWN', 'BUYER', 'CABLE', 'CALIF', 'CARRY', 'CATCH', 'CAUSE', 'CHAIN', 'CHAIR', 'CHAOS',
  'CHARM', 'CHART', 'CHASE', 'CHEAP', 'CHECK', 'CHEST', 'CHIEF', 'CHILD', 'CHINA', 'CHOSE',
  'CIVIL', 'CLAIM', 'CLASS', 'CLEAN', 'CLEAR', 'CLICK', 'CLOCK', 'CLOSE', 'COACH', 'COAST',
  'COULD', 'COUNT', 'COURT', 'COVER', 'CRAFT', 'CRANE', 'CRASH', 'CRAZY', 'CREAM', 'CRIME',
  'CRISP', 'CROSS', 'CROWD', 'CRUDE', 'CURVE', 'CYCLE', 'DAILY', 'DANCE', 'DATED', 'DEALT',
  'DEATH', 'DEBUT', 'DELAY', 'DEPTH', 'DOING', 'DOUBT', 'DOZEN', 'DRAFT', 'DRAMA', 'DRAWN',
  'DREAM', 'DRESS', 'DRINK', 'DRIVE', 'DROVE', 'DYING', 'EAGER', 'EARLY', 'EIGHT', 'ELITE',
  'EMPTY', 'ENEMY', 'ENJOY', 'ENTER', 'ENTRY', 'EQUAL', 'ERROR', 'EVENT', 'EVERY', 'EXACT',
  'EXIST', 'EXTRA', 'FAITH', 'FALSE', 'FAULT', 'FIBER', 'FIELD', 'FIFTH', 'FIFTY', 'FIGHT',
  'FINAL', 'FIRST', 'FIXED', 'FLOOR', 'FLUID', 'FORCE', 'FORTH', 'FORTY', 'FORUM', 'FOUND',
  'FRANK', 'FRAUD', 'FRESH', 'FRONT', 'FRUIT', 'FULLY', 'FUNNY', 'GIANT', 'GIVEN', 'GLASS',
  'GLOBE', 'GOING', 'GRACE', 'GRADE', 'GRAND', 'GRANT', 'GRASS', 'GREAT', 'GREEN', 'GROSS',
  'GROUP', 'GROWN', 'GUESS', 'GUEST', 'GUIDE', 'HAPPY', 'HEART', 'HEAVY', 'HENCE', 'HENRY',
  'HORSE', 'HOTEL', 'HOUSE', 'HUMAN', 'IDEAL', 'IMAGE', 'IMPLY', 'INNER', 'INPUT', 'ISSUE',
  'JOINT', 'JONES', 'JUDGE', 'KNOWN', 'LABEL', 'LARGE', 'LATER', 'LAUGH', 'LAYER', 'LEARN',
  'LEASE', 'LEAST', 'LEAVE', 'LEGAL', 'LEVEL', 'LIGHT', 'LIMIT', 'LINKS', 'LIVES', 'LOCAL',
  'LOOSE', 'LOWER', 'LUCKY', 'LUNCH', 'LYING', 'MAGIC', 'MAJOR', 'MAKER', 'MARCH', 'MATCH',
  'MAYBE', 'MAYOR', 'MEANT', 'MEDIA', 'MIGHT', 'MINOR', 'MINUS', 'MIXED', 'MODEL', 'MONEY',
  'MONTH', 'MORAL', 'MOTOR', 'MOUNT', 'MOUSE', 'MOUTH', 'MOVIE', 'MUSIC', 'NEEDS', 'NEVER',
  'NEWLY', 'NIGHT', 'NOBLE', 'NOISE', 'NORTH', 'NOTED', 'NURSE', 'OCCUR', 'OFFER', 'OFTEN',
  'ORDER', 'OTHER', 'OUGHT', 'PAINT', 'PANEL', 'PAPER', 'PARTY', 'PEACE', 'PHASE', 'PHONE',
  'PHOTO', 'PIECE', 'PILOT', 'PITCH', 'PLACE', 'PLAIN', 'PLANE', 'PLANT', 'PLATE', 'POINT',
  'POUND', 'PRESS', 'PRICE', 'PRIDE', 'PRIME', 'PRINT', 'PRIOR', 'PRIZE', 'PROOF', 'PROUD',
  'PROVE', 'QUEEN', 'QUICK', 'QUIET', 'QUITE', 'RADIO', 'RAISE', 'RANGE', 'RAPID', 'RATIO',
  'REACH', 'READY', 'REFER', 'RIGHT', 'RIVER', 'ROBIN', 'ROGER', 'ROMAN', 'ROUGH', 'ROUND',
  'ROUTE', 'ROYAL', 'RURAL', 'SCALE', 'SCENE', 'SCOPE', 'SENSE', 'SERVE', 'SEVEN', 'SHALL',
  'SHAPE', 'SHARE', 'SHEET', 'SHELF', 'SHELL', 'SHIFT', 'SHIRT', 'SHOCK', 'SHOOT', 'SHORT',
  'SHOWN', 'SIGHT', 'SINCE', 'SIXTH', 'SIXTY', 'SIZED', 'SLATE', 'SLEEP', 'SLIDE', 'SMALL',
  'SMILE', 'SMITH', 'SMOKE', 'SOLID', 'SOLVE', 'SORRY', 'SOUND', 'SOUTH', 'SPACE', 'SPARE',
  'SPEAK', 'SPEND', 'SPENT', 'SPLIT', 'SPOKE', 'SPORT', 'STAFF', 'STAKE', 'STAND', 'STARE',
  'START', 'STATE', 'STEAM', 'STICK', 'STILL', 'STOCK', 'STOOD', 'STORE', 'STORY', 'STRIP',
  'STUCK', 'STUDY', 'STUFF', 'STYLE', 'SUGAR', 'SUITE', 'SUPER', 'SWEET', 'TABLE', 'TAKEN',
  'TASTE', 'TAXES', 'TEACH', 'TEETH', 'THANK', 'THEFT', 'THEIR', 'THEME', 'THERE', 'THESE',
  'THICK', 'THING', 'THIRD', 'THOSE', 'THREE', 'THREW', 'THROW', 'TIGHT', 'TIMES', 'TIRED',
  'TITLE', 'TODAY', 'TOPIC', 'TOTAL', 'TOUCH', 'TOUGH', 'TRACE', 'TRACK', 'TRADE', 'TREAT',
  'TREND', 'TRIAL', 'TRIED', 'TRIES', 'TRUCK', 'TRULY', 'TRUST', 'TRUTH', 'TWICE', 'UNDER',
  'UNDUE', 'UNION', 'UNITY', 'UNTIL', 'UPPER', 'UPSET', 'URBAN', 'USAGE', 'USUAL', 'VALID',
  'VALUE', 'VIDEO', 'VIRUS', 'VISIT', 'VITAL', 'VIVID', 'VOICE', 'WASTE', 'WATCH', 'WATER',
  'WHEEL', 'WHERE', 'WHICH', 'WHILE', 'WHITE', 'WHOLE', 'WHOSE', 'WOMAN', 'WOMEN', 'WORLD',
  'WORRY', 'WORSE', 'WORST', 'WORTH', 'WOULD', 'WOUND', 'WRITE', 'WRONG', 'WROTE', 'YIELD',
  'YOUNG', 'YOUTH',
];

const WORDLE_VALID_SET = new Set<string>([...WORDLE_TARGETS, ...WORDLE_EXTRA_VALID]);

export function isValidWordleGuess(guess: string): boolean {
  const clean = guess.trim().toUpperCase();
  return clean.length === 5 && WORDLE_VALID_SET.has(clean);
}

export function buildWordleShareGrid(guesses: string[], target: string): string {
  const rows = guesses.map((g) =>
    evaluateWordleGuess(g, target)
      .map((s) => (s === 'correct' ? '🟩' : s === 'present' ? '🟨' : '⬛'))
      .join('')
  );
  return `NeuroNinja Wordle ${guesses.length}/6\n${rows.join('\n')}`;
}

export type WordleLetterState = 'correct' | 'present' | 'absent';

export function generateWordleTarget(seed: number): string {
  const rng = mulberry32(seed);
  return WORDLE_TARGETS[Math.floor(rng() * WORDLE_TARGETS.length)];
}

export function evaluateWordleGuess(guess: string, target: string): WordleLetterState[] {
  const g = guess.toUpperCase().split('');
  const t = target.toUpperCase().split('');
  const res: WordleLetterState[] = Array(5).fill('absent');
  const remaining: Record<string, number> = {};

  for (let i = 0; i < 5; i++) {
    if (g[i] === t[i]) {
      res[i] = 'correct';
    } else {
      remaining[t[i]] = (remaining[t[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'correct') continue;
    if ((remaining[g[i]] || 0) > 0) {
      res[i] = 'present';
      remaining[g[i]] -= 1;
    }
  }
  return res;
}

/* ============================================================================
 * 2. MINESWEEPER (Safe First Click + Deterministic Mine Placement)
 * ============================================================================ */
export interface MinesweeperCell {
  isMine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

export function generateMinesweeperBoard(
  seed: number,
  level: number,
  safeR: number,
  safeC: number
): { rows: number; cols: number; mines: number; board: MinesweeperCell[][] } {
  const rows = level >= 55 ? 12 : level >= 20 ? 10 : 8;
  const cols = rows;
  const mines = level >= 55 ? 24 : level >= 20 ? 15 : 10;
  const rng = mulberry32(seed + level * 19 + safeR * 7 + safeC * 13);

  const board: MinesweeperCell[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      isMine: false,
      revealed: false,
      flagged: false,
      adjacent: 0,
    }))
  );

  const candidates: Array<[number, number]> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
      candidates.push([r, c]);
    }
  }

  for (const [mr, mc] of seededShuffle(candidates, rng).slice(0, mines)) {
    board[mr][mc].isMine = true;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].isMine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc].isMine) count++;
        }
      }
      board[r][c].adjacent = count;
    }
  }

  return { rows, cols, mines, board };
}

/* ============================================================================
 * 3. SLIDING 15-PUZZLE (Guaranteed Solvable Parity)
 * ============================================================================ */
export function generateSliding15Board(seed: number, size: 3 | 4 | 5 = 4): number[] {
  const rng = mulberry32(seed + size * 29);
  const tiles = Array.from({ length: size * size }, (_, i) => (i + 1) % (size * size));

  // Perform valid blank-tile random walks from solved state => 100% guaranteed solvable!
  let blankIdx = size * size - 1;
  let prevIdx = -1;
  const steps = size * size * 18;
  for (let s = 0; s < steps; s++) {
    const r = Math.floor(blankIdx / size);
    const c = blankIdx % size;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push((r - 1) * size + c);
    if (r < size - 1) neighbors.push((r + 1) * size + c);
    if (c > 0) neighbors.push(r * size + (c - 1));
    if (c < size - 1) neighbors.push(r * size + (c + 1));
    const filtered = neighbors.filter((n) => n !== prevIdx);
    const pick = filtered[Math.floor(rng() * filtered.length)];
    tiles[blankIdx] = tiles[pick];
    tiles[pick] = 0;
    prevIdx = blankIdx;
    blankIdx = pick;
  }
  return tiles;
}

/* ============================================================================
 * 4. CONNECT 4 (Win Check + Minimax Alpha-Beta AI)
 * ============================================================================ */
export function checkConnect4Win(grid: number[][], token: number): boolean {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== token) continue;
      for (const [dr, dc] of dirs) {
        let count = 1;
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === token) count++;
          else break;
        }
        if (count >= 4) return true;
      }
    }
  }
  return false;
}

export function connect4AiMove(grid: number[][], aiToken: number, depth = 4): number {
  const oppToken = aiToken === 1 ? 2 : 1;
  const validCols = [3, 2, 4, 1, 5, 0, 6].filter((c) => grid[0][c] === 0);
  if (validCols.length === 0) return -1;

  const dropRow = (g: number[][], c: number) => {
    for (let r = 5; r >= 0; r--) if (g[r][c] === 0) return r;
    return -1;
  };

  function scoreWindow(win: number[]): number {
    const aiC = win.filter((v) => v === aiToken).length;
    const oppC = win.filter((v) => v === oppToken).length;
    const emptyC = win.filter((v) => v === 0).length;
    if (aiC === 4) return 10000;
    if (oppC === 4) return -10000;
    if (aiC === 3 && emptyC === 1) return 12;
    if (aiC === 2 && emptyC === 2) return 3;
    if (oppC === 3 && emptyC === 1) return -15;
    return 0;
  }

  function evaluate(g: number[][]): number {
    let score = 0;
    for (let r = 0; r < 6; r++) if (g[r][3] === aiToken) score += 4;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c <= 3; c++) score += scoreWindow([g[r][c], g[r][c + 1], g[r][c + 2], g[r][c + 3]]);
    }
    for (let c = 0; c < 7; c++) {
      for (let r = 0; r <= 2; r++) score += scoreWindow([g[r][c], g[r + 1][c], g[r + 2][c], g[r + 3][c]]);
    }
    for (let r = 0; r <= 2; r++) {
      for (let c = 0; c <= 3; c++) {
        score += scoreWindow([g[r][c], g[r + 1][c + 1], g[r + 2][c + 2], g[r + 3][c + 3]]);
        score += scoreWindow([g[r + 3][c], g[r + 2][c + 1], g[r + 1][c + 2], g[r][c + 3]]);
      }
    }
    return score;
  }

  function minimax(g: number[][], d: number, alpha: number, beta: number, maximizing: boolean): [number, number] {
    const cols = [3, 2, 4, 1, 5, 0, 6].filter((c) => g[0][c] === 0);
    if (checkConnect4Win(g, aiToken)) return [-1, 100000 + d];
    if (checkConnect4Win(g, oppToken)) return [-1, -100000 - d];
    if (cols.length === 0 || d === 0) return [-1, evaluate(g)];

    let bestCol = cols[0];
    if (maximizing) {
      let val = -Infinity;
      for (const c of cols) {
        const r = dropRow(g, c);
        g[r][c] = aiToken;
        const [, nextScore] = minimax(g, d - 1, alpha, beta, false);
        g[r][c] = 0;
        if (nextScore > val) {
          val = nextScore;
          bestCol = c;
        }
        alpha = Math.max(alpha, val);
        if (alpha >= beta) break;
      }
      return [bestCol, val];
    } else {
      let val = Infinity;
      for (const c of cols) {
        const r = dropRow(g, c);
        g[r][c] = oppToken;
        const [, nextScore] = minimax(g, d - 1, alpha, beta, true);
        g[r][c] = 0;
        if (nextScore < val) {
          val = nextScore;
          bestCol = c;
        }
        beta = Math.min(beta, val);
        if (alpha >= beta) break;
      }
      return [bestCol, val];
    }
  }

  const clone = grid.map((r) => [...r]);
  const [col] = minimax(clone, Math.min(5, Math.max(2, depth)), -Infinity, Infinity, true);
  return col !== -1 ? col : validCols[0];
}

/* ============================================================================
 * 5. DOTS & BOXES AI
 * ============================================================================ */
export function dotsBoxesAiMove(
  hEdges: number[][],
  vEdges: number[][],
  size: number
): { orientation: 'h' | 'v'; r: number; c: number } | null {
  const countBoxSides = (br: number, bc: number) =>
    (hEdges[br][bc] ? 1 : 0) +
    (hEdges[br + 1][bc] ? 1 : 0) +
    (vEdges[br][bc] ? 1 : 0) +
    (vEdges[br][bc + 1] ? 1 : 0);

  const allMoves: Array<{ orientation: 'h' | 'v'; r: number; c: number; completes: boolean; givesThird: boolean }> = [];

  for (let r = 0; r <= size; r++) {
    for (let c = 0; c < size; c++) {
      if (hEdges[r][c] !== 0) continue;
      const topSides = r > 0 ? countBoxSides(r - 1, c) : 0;
      const botSides = r < size ? countBoxSides(r, c) : 0;
      allMoves.push({
        orientation: 'h',
        r,
        c,
        completes: topSides === 3 || botSides === 3,
        givesThird: topSides === 2 || botSides === 2,
      });
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size; c++) {
      if (vEdges[r][c] !== 0) continue;
      const leftSides = c > 0 ? countBoxSides(r, c - 1) : 0;
      const rightSides = c < size ? countBoxSides(r, c) : 0;
      allMoves.push({
        orientation: 'v',
        r,
        c,
        completes: leftSides === 3 || rightSides === 3,
        givesThird: leftSides === 2 || rightSides === 2,
      });
    }
  }

  if (allMoves.length === 0) return null;
  const capture = allMoves.find((m) => m.completes);
  if (capture) return capture;
  const safe = allMoves.filter((m) => !m.givesThird);
  if (safe.length > 0) return safe[Math.floor(Math.random() * safe.length)];
  return allMoves[0];
}

/* ============================================================================
 * 6. DUAL N-BACK + PATTERN BUILDER + NUMBER MATRIX + SEQUENCE MASTER + MENTAL ROTATION
 * ============================================================================ */
export interface DualNBackTrial {
  pos: number; // 0..8
  letter: string;
}

export function generateDualNBackSequence(seed: number, n: number, length = 18): DualNBackTrial[] {
  const rng = mulberry32(seed + n * 41);
  const letters = ['C', 'H', 'K', 'L', 'Q', 'R', 'S', 'T'];
  const seq: DualNBackTrial[] = [];
  for (let i = 0; i < length; i++) {
    const matchPos = i >= n && rng() < 0.3;
    const matchLet = i >= n && rng() < 0.3;
    seq.push({
      pos: matchPos ? seq[i - n].pos : seededInt(rng, 0, 8),
      letter: matchLet ? seq[i - n].letter : letters[seededInt(rng, 0, letters.length - 1)],
    });
  }
  return seq;
}

export function generatePatternBuilder(seed: number, level = 1): { size: number; numColors: number; target: number[][] } {
  const rng = mulberry32(seed + level * 59);
  const size = level >= 45 ? 5 : level >= 15 ? 4 : 3;
  const numColors = level >= 40 ? 4 : 3;
  const target = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => seededInt(rng, 0, numColors - 1))
  );
  return { size, numColors, target };
}

export function generateNumberMatrix(seed: number, level = 1): { grid: Array<Array<number | null>>; answer: number; options: number[]; ruleHint: string } {
  const rng = mulberry32(seed + level * 67);
  const rule = seededInt(rng, 0, 3);
  const grid: Array<Array<number | null>> = Array.from({ length: 4 }, () => Array(4).fill(0));
  let ruleHint = 'Each row increases by a constant step';

  if (rule === 0) {
    for (let r = 0; r < 4; r++) {
      const start = seededInt(rng, 2, 12 + Math.floor(level / 3));
      const step = seededInt(rng, 2, 7 + Math.floor(level / 10));
      for (let c = 0; c < 4; c++) grid[r][c] = start + c * step;
    }
  } else if (rule === 1) {
    ruleHint = 'Column 4 equals the sum of Columns 1–3';
    for (let r = 0; r < 4; r++) {
      const a = seededInt(rng, 2, 15 + Math.floor(level / 4));
      const b = seededInt(rng, 2, 15 + Math.floor(level / 4));
      const c = seededInt(rng, 2, 15 + Math.floor(level / 4));
      grid[r] = [a, b, c, a + b + c];
    }
  } else if (rule === 2) {
    ruleHint = 'Each cell = Row base × Column multiplier';
    const bases = [2, 3, 5, 7].map((x) => x + Math.floor(level / 20));
    const mults = [2, 3, 4, 5];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) grid[r][c] = bases[r] * mults[c];
    }
  } else {
    ruleHint = 'Alternating +step and ×2 across each row';
    for (let r = 0; r < 4; r++) {
      const s = seededInt(rng, 2, 9);
      const d = seededInt(rng, 2, 6);
      grid[r] = [s, s + d, (s + d) * 2, (s + d) * 2 + d];
    }
  }

  const mr = seededInt(rng, 1, 3);
  const mc = seededInt(rng, 2, 3);
  const answer = grid[mr][mc] as number;
  grid[mr][mc] = null;

  const opts = new Set<number>([answer]);
  while (opts.size < 4) {
    const delta = seededInt(rng, -8, 8);
    if (delta !== 0 && answer + delta > 0) opts.add(answer + delta);
  }
  return { grid, answer, options: seededShuffle([...opts], rng), ruleHint };
}

export function generateSequenceMaster(seed: number, round = 1, level = 1): { terms: number[]; answer: number; options: number[]; hint: string } {
  const rng = mulberry32(seed + round * 101 + level * 13);
  const kind = seededInt(rng, 0, 5);
  let terms: number[] = [];
  let answer = 0;
  let hint = '';

  if (kind === 0) {
    const a = seededInt(rng, 2, 12);
    const d = seededInt(rng, 3, 9 + Math.floor(level / 8));
    terms = [a, a + d, a + 2 * d, a + 3 * d, a + 4 * d];
    answer = a + 5 * d;
    hint = 'Arithmetic progression';
  } else if (kind === 1) {
    const a = seededInt(rng, 1, 5);
    const b = seededInt(rng, 2, 7);
    terms = [a, b, a + b, a + 2 * b, 2 * a + 3 * b];
    answer = terms[3] + terms[4];
    hint = 'Fibonacci-style sum of previous two';
  } else if (kind === 2) {
    const base = seededInt(rng, 2, 6);
    terms = [0, 1, 2, 3, 4].map((i) => (base + i) * (base + i));
    answer = (base + 5) * (base + 5);
    hint = 'Consecutive squares';
  } else if (kind === 3) {
    const a = seededInt(rng, 2, 6);
    const r = seededInt(rng, 2, 3);
    terms = [a, a * r, a * r * r, a * r * r * r];
    answer = a * r * r * r * r;
    hint = 'Geometric multiplier';
  } else if (kind === 4) {
    const start = seededInt(rng, 3, 10);
    terms = [start, start + 2, start + 6, start + 12, start + 20];
    answer = start + 30;
    hint = 'Second-order differences (+2, +4, +6, +8, +10)';
  } else {
    const a = seededInt(rng, 2, 9);
    const b = seededInt(rng, 20, 35);
    terms = [a, b, a + 3, b - 2, a + 6];
    answer = b - 4;
    hint = 'Interleaved dual series';
  }

  const opts = new Set<number>([answer]);
  while (opts.size < 4) {
    const delta = seededInt(rng, -6, 6);
    if (delta !== 0 && answer + delta > 0) opts.add(answer + delta);
  }
  return { terms, answer, options: seededShuffle([...opts], rng), hint };
}
