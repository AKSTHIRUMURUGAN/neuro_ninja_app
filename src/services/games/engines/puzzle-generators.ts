import { mulberry32, seededInt, seededShuffle } from './seeded-rng';

/* ============================================================================
 * 1. QUEENS (N-Queens + Voronoi BFS Colored Regions)
 * ============================================================================ */
export interface QueensPuzzle {
  size: number;
  regions: number[][];
  solution: [number, number][];
}

export function generateQueensPuzzle(seed: number, level = 1): QueensPuzzle {
  const rng = mulberry32(seed + level * 17);
  const size = level >= 65 ? 8 : level >= 35 ? 7 : level >= 15 ? 6 : 5;

  // Backtracking solver with randomized column order to find a valid non-adjacent queen placement
  // (No 2 queens in same row, same col, or touching diagonally/orthogonally)
  const queensCols = Array(size).fill(-1);
  const usedCols = new Set<number>();

  function solveQueens(row: number): boolean {
    if (row === size) return true;
    const cols = seededShuffle(
      Array.from({ length: size }, (_, i) => i),
      rng
    );
    for (const col of cols) {
      if (usedCols.has(col)) continue;
      if (row > 0 && Math.abs(queensCols[row - 1] - col) <= 1) continue;
      queensCols[row] = col;
      usedCols.add(col);
      if (solveQueens(row + 1)) return true;
      usedCols.delete(col);
      queensCols[row] = -1;
    }
    return false;
  }

  if (!solveQueens(0)) {
    // Deterministic fallback valid 5x5 star placement
    const fallback = [0, 2, 4, 1, 3];
    for (let r = 0; r < 5; r++) queensCols[r] = fallback[r];
  }

  // Multi-source randomized BFS from each queen position to carve N contiguous colored regions
  const regions = Array.from({ length: size }, () => Array(size).fill(-1));
  const queue: Array<{ r: number; c: number; id: number }> = [];
  const solution: [number, number][] = [];

  for (let r = 0; r < size; r++) {
    const c = queensCols[r];
    regions[r][c] = r;
    solution.push([r, c]);
    queue.push({ r, c, id: r });
  }

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let head = 0;
  while (head < queue.length) {
    // Pick randomly from small frontier window to create organic region shapes
    const swapIdx = head + Math.floor(rng() * Math.min(4, queue.length - head));
    const tmp = queue[head];
    queue[head] = queue[swapIdx];
    queue[swapIdx] = tmp;

    const cur = queue[head++];
    for (const [dr, dc] of seededShuffle(dirs, rng)) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && regions[nr][nc] === -1) {
        regions[nr][nc] = cur.id;
        queue.push({ r: nr, c: nc, id: cur.id });
      }
    }
  }

  return { size, regions, solution };
}

/* ============================================================================
 * 2. TANGO (Sun = 1, Moon = 2, equal counts per row/col, no 3-in-a-row, = / x clues)
 * ============================================================================ */
export type TangoCell = 0 | 1 | 2; // 0 empty, 1 sun, 2 moon
export interface TangoConstraint {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
  type: '=' | 'x';
}
export interface TangoPuzzle {
  size: number;
  givens: TangoCell[][];
  solution: TangoCell[][];
  constraints: TangoConstraint[];
}

export function generateTangoPuzzle(seed: number, level = 1): TangoPuzzle {
  const rng = mulberry32(seed + level * 31);
  const size = level >= 25 ? 6 : 4;
  const half = size / 2;

  const grid: TangoCell[][] = Array.from({ length: size }, () => Array(size).fill(0));

  function canPlace(r: number, c: number, val: 1 | 2): boolean {
    if (c >= 2 && grid[r][c - 1] === val && grid[r][c - 2] === val) return false;
    if (r >= 2 && grid[r - 1][c] === val && grid[r - 2][c] === val) return false;
    let rowCount = 0;
    for (let j = 0; j < c; j++) if (grid[r][j] === val) rowCount++;
    if (rowCount >= half) return false;
    let colCount = 0;
    for (let i = 0; i < r; i++) if (grid[i][c] === val) colCount++;
    if (colCount >= half) return false;
    return true;
  }

  function fill(pos: number): boolean {
    if (pos === size * size) return true;
    const r = Math.floor(pos / size);
    const c = pos % size;
    const vals: (1 | 2)[] = rng() < 0.5 ? [1, 2] : [2, 1];
    for (const v of vals) {
      if (canPlace(r, c, v)) {
        grid[r][c] = v;
        if (fill(pos + 1)) return true;
        grid[r][c] = 0;
      }
    }
    return false;
  }

  fill(0);
  const solution = grid.map((r) => [...r]) as TangoCell[][];

  // Reveal ~35% givens (fewer at higher levels)
  const givenRatio = Math.max(0.22, 0.42 - level * 0.002);
  const givens: TangoCell[][] = Array.from({ length: size }, () => Array(size).fill(0));
  const coords = seededShuffle(
    Array.from({ length: size * size }, (_, i) => [Math.floor(i / size), i % size] as const),
    rng
  );
  const givenCount = Math.max(size, Math.round(size * size * givenRatio));
  for (let i = 0; i < givenCount; i++) {
    const [r, c] = coords[i];
    givens[r][c] = solution[r][c];
  }

  // Add = and x constraints between adjacent non-given pairs
  const constraints: TangoConstraint[] = [];
  const candidates: Array<[number, number, number, number]> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (c + 1 < size && (givens[r][c] === 0 || givens[r][c + 1] === 0)) {
        candidates.push([r, c, r, c + 1]);
      }
      if (r + 1 < size && (givens[r][c] === 0 || givens[r + 1][c] === 0)) {
        candidates.push([r, c, r + 1, c]);
      }
    }
  }
  const targetConstraints = size === 6 ? 6 : 3;
  for (const [r1, c1, r2, c2] of seededShuffle(candidates, rng).slice(0, targetConstraints)) {
    constraints.push({
      r1,
      c1,
      r2,
      c2,
      type: solution[r1][c1] === solution[r2][c2] ? '=' : 'x',
    });
  }

  return { size, givens, solution, constraints };
}

/* ============================================================================
 * 3. SUDOKU (6x6 & 9x9 with Unique-Solution Verification)
 * ============================================================================ */
export interface SudokuPuzzle {
  size: 6 | 9;
  boxRows: number;
  boxCols: number;
  puzzle: number[][];
  solution: number[][];
}

export function generateSudokuPuzzle(seed: number, size: 6 | 9, level = 1): SudokuPuzzle {
  const rng = mulberry32(seed + level * 43 + size);
  const boxRows = size === 9 ? 3 : 2;
  const boxCols = 3;

  const base = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => ((r * boxCols + Math.floor(r / boxRows) + c) % size) + 1)
  );

  // Permute digits, row bands, rows within bands, col bands, cols within bands
  const digits = seededShuffle(Array.from({ length: size }, (_, i) => i + 1), rng);
  const rowBands = seededShuffle(Array.from({ length: size / boxRows }, (_, i) => i), rng);
  const colBands = seededShuffle(Array.from({ length: size / boxCols }, (_, i) => i), rng);

  const rowOrder: number[] = [];
  for (const rb of rowBands) {
    const inner = seededShuffle(Array.from({ length: boxRows }, (_, i) => rb * boxRows + i), rng);
    rowOrder.push(...inner);
  }
  const colOrder: number[] = [];
  for (const cb of colBands) {
    const inner = seededShuffle(Array.from({ length: boxCols }, (_, i) => cb * boxCols + i), rng);
    colOrder.push(...inner);
  }

  const solution = rowOrder.map((r) => colOrder.map((c) => digits[base[r][c] - 1]));
  const puzzle = solution.map((r) => [...r]);

  const targetClues =
    size === 9
      ? Math.max(25, Math.round(44 - level * 0.18))
      : Math.max(11, Math.round(20 - level * 0.08));

  const cells = seededShuffle(
    Array.from({ length: size * size }, (_, i) => [Math.floor(i / size), i % size] as const),
    rng
  );

  let remaining = size * size;
  for (const [r, c] of cells) {
    if (remaining <= targetClues) break;
    const backup = puzzle[r][c];
    puzzle[r][c] = 0;
    if (countSudokuSolutions(puzzle, size, boxRows, boxCols, 2) === 1) {
      remaining--;
    } else {
      puzzle[r][c] = backup;
    }
  }

  return { size, boxRows, boxCols, puzzle, solution };
}

function countSudokuSolutions(
  grid: number[][],
  size: number,
  boxRows: number,
  boxCols: number,
  limit: number
): number {
  let bestR = -1;
  let bestC = -1;
  let bestCandidates: number[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] !== 0) continue;
      const used = new Set<number>();
      for (let i = 0; i < size; i++) {
        if (grid[r][i]) used.add(grid[r][i]);
        if (grid[i][c]) used.add(grid[i][c]);
      }
      const br = Math.floor(r / boxRows) * boxRows;
      const bc = Math.floor(c / boxCols) * boxCols;
      for (let i = 0; i < boxRows; i++) {
        for (let j = 0; j < boxCols; j++) {
          if (grid[br + i][bc + j]) used.add(grid[br + i][bc + j]);
        }
      }
      const cands: number[] = [];
      for (let v = 1; v <= size; v++) if (!used.has(v)) cands.push(v);
      if (cands.length === 0) return 0;
      if (bestR === -1 || cands.length < bestCandidates.length) {
        bestR = r;
        bestC = c;
        bestCandidates = cands;
        if (cands.length === 1) break;
      }
    }
    if (bestCandidates.length === 1) break;
  }

  if (bestR === -1) return 1;
  let count = 0;
  for (const v of bestCandidates) {
    grid[bestR][bestC] = v;
    count += countSudokuSolutions(grid, size, boxRows, boxCols, limit - count);
    grid[bestR][bestC] = 0;
    if (count >= limit) return count;
  }
  return count;
}

/* ============================================================================
 * 4. ZIP (Hamiltonian Path + Numbered Checkpoints)
 * ============================================================================ */
export interface ZipPuzzle {
  size: number;
  waypoints: Record<string, number>; // "r,c" -> 1..K
  maxWaypoint: number;
  solutionPath: [number, number][];
}

export function generateZipPuzzle(seed: number, level = 1): ZipPuzzle {
  const rng = mulberry32(seed + level * 53);
  const size = level >= 55 ? 6 : level >= 20 ? 5 : 4;
  const total = size * size;

  // Serpentine base Hamiltonian path + randomized backbite/corner flips or Warnsdorff walk
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const path: [number, number][] = [];
  const startR = seededInt(rng, 0, size - 1);
  const startC = seededInt(rng, 0, size - 1);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function warnsdorff(r: number, c: number): boolean {
    visited[r][c] = true;
    path.push([r, c]);
    if (path.length === total) return true;

    const neighbors: Array<{ nr: number; nc: number; deg: number }> = [];
    for (const [dr, dc] of seededShuffle(dirs, rng)) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc]) {
        let deg = 0;
        for (const [dr2, dc2] of dirs) {
          const rr = nr + dr2;
          const cc = nc + dc2;
          if (rr >= 0 && rr < size && cc >= 0 && cc < size && !visited[rr][cc]) deg++;
        }
        neighbors.push({ nr, nc, deg });
      }
    }
    neighbors.sort((a, b) => a.deg - b.deg);

    for (const n of neighbors) {
      if (warnsdorff(n.nr, n.nc)) return true;
    }
    visited[r][c] = false;
    path.pop();
    return false;
  }

  if (!warnsdorff(startR, startC)) {
    // Guaranteed serpentine fallback
    path.length = 0;
    for (let r = 0; r < size; r++) {
      for (let i = 0; i < size; i++) {
        const c = r % 2 === 0 ? i : size - 1 - i;
        path.push([r, c]);
      }
    }
  }

  const numWaypoints = size === 6 ? 7 : size === 5 ? 6 : 5;
  const waypoints: Record<string, number> = {};
  for (let k = 0; k < numWaypoints; k++) {
    const idx = k === numWaypoints - 1 ? total - 1 : Math.floor((k * (total - 1)) / (numWaypoints - 1));
    const [r, c] = path[idx];
    waypoints[`${r},${c}`] = k + 1;
  }

  return { size, waypoints, maxWaypoint: numWaypoints, solutionPath: path };
}

/* ============================================================================
 * 5. PATCHES (Shikaku Non-Overlapping Rectangle Partition)
 * ============================================================================ */
export interface PatchClue {
  id: number;
  r: number;
  c: number;
  area: number;
  colorIndex: number;
}
export interface PatchesPuzzle {
  size: number;
  clues: PatchClue[];
  solutionRects: Array<{ id: number; r1: number; c1: number; r2: number; c2: number }>;
}

export function generatePatchesPuzzle(seed: number, level = 1): PatchesPuzzle {
  const rng = mulberry32(seed + level * 61);
  const size = level >= 55 ? 6 : level >= 20 ? 5 : 4;
  const grid = Array.from({ length: size }, () => Array(size).fill(-1));
  const clues: PatchClue[] = [];
  const solutionRects: PatchesPuzzle['solutionRects'] = [];
  let nextId = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] !== -1) continue;
      let maxW = 1;
      while (c + maxW < size && grid[r][c + maxW] === -1 && maxW < 4) maxW++;
      const w = seededInt(rng, 1, maxW);

      let maxH = 1;
      outer: while (r + maxH < size && maxH < 4) {
        for (let dc = 0; dc < w; dc++) {
          if (grid[r + maxH][c + dc] !== -1) break outer;
        }
        maxH++;
      }
      const h = w === 1 && maxH > 1 ? seededInt(rng, 2, maxH) : seededInt(rng, 1, maxH);

      const id = nextId++;
      for (let dr = 0; dr < h; dr++) {
        for (let dc = 0; dc < w; dc++) {
          grid[r + dr][c + dc] = id;
        }
      }
      const clueR = r + seededInt(rng, 0, h - 1);
      const clueC = c + seededInt(rng, 0, w - 1);
      clues.push({ id, r: clueR, c: clueC, area: w * h, colorIndex: id % 8 });
      solutionRects.push({ id, r1: r, c1: c, r2: r + h - 1, c2: c + w - 1 });
    }
  }

  return { size, clues, solutionRects };
}

/* ============================================================================
 * 6. PINPOINT (30+ Multi-Clue Categories + Strict Matching)
 * ============================================================================ */
export interface PinpointPuzzle {
  clues: string[];
  answers: string[];
  displayAnswer: string;
}

const PINPOINT_BANK: PinpointPuzzle[] = [
  { clues: ['Apple', 'Samsung', 'Pixel', 'OnePlus', 'Motorola'], answers: ['smartphone', 'smartphones', 'phones', 'mobile', 'cellphone'], displayAnswer: 'Smartphones' },
  { clues: ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'], answers: ['planet', 'planets', 'solar system'], displayAnswer: 'Planets' },
  { clues: ['Java', 'Python', 'Rust', 'TypeScript', 'Kotlin'], answers: ['programming', 'programming languages', 'languages', 'code', 'coding'], displayAnswer: 'Programming Languages' },
  { clues: ['Crown', 'King', 'Queen', 'Bishop', 'Knight'], answers: ['chess', 'chess pieces', 'royalty'], displayAnswer: 'Chess Pieces' },
  { clues: ['Nile', 'Amazon', 'Danube', 'Thames', 'Ganges'], answers: ['river', 'rivers'], displayAnswer: 'Famous Rivers' },
  { clues: ['Violin', 'Cello', 'Harp', 'Guitar', 'Banjo'], answers: ['string', 'strings', 'string instruments', 'instruments'], displayAnswer: 'String Instruments' },
  { clues: ['Tokyo', 'Paris', 'Cairo', 'Ottawa', 'Canberra'], answers: ['capital', 'capitals', 'capital cities'], displayAnswer: 'Capital Cities' },
  { clues: ['Gold', 'Silver', 'Iron', 'Copper', 'Platinum'], answers: ['metal', 'metals', 'elements'], displayAnswer: 'Metals' },
  { clues: ['Cumulus', 'Stratus', 'Cirrus', 'Nimbus', 'Lenticular'], answers: ['cloud', 'clouds'], displayAnswer: 'Cloud Types' },
  { clues: ['Espresso', 'Latte', 'Cortado', 'Macchiato', 'Americano'], answers: ['coffee', 'espresso', 'drinks'], displayAnswer: 'Coffee Drinks' },
  { clues: ['Checkmate', 'Stalemate', 'Castling', 'En Passant', 'Fork'], answers: ['chess', 'chess terms'], displayAnswer: 'Chess Terms' },
  { clues: ['Sourdough', 'Brioche', 'Baguette', 'Focaccia', 'Ciabatta'], answers: ['bread', 'breads', 'bakery'], displayAnswer: 'Types of Bread' },
  { clues: ['Alpha', 'Beta', 'Gamma', 'Delta', 'Omega'], answers: ['greek', 'greek alphabet', 'greek letters', 'alphabet'], displayAnswer: 'Greek Letters' },
  { clues: ['Humerus', 'Femur', 'Tibia', 'Radius', 'Clavicle'], answers: ['bone', 'bones', 'skeleton', 'anatomy'], displayAnswer: 'Human Bones' },
  { clues: ['Emerald', 'Ruby', 'Sapphire', 'Amethyst', 'Topaz'], answers: ['gem', 'gems', 'gemstone', 'gemstones', 'jewels'], displayAnswer: 'Gemstones' },
  { clues: ['Monet', 'Picasso', 'Van Gogh', 'Rembrandt', 'Vermeer'], answers: ['painter', 'painters', 'artist', 'artists'], displayAnswer: 'Famous Painters' },
  { clues: ['Sahara', 'Gobi', 'Mojave', 'Kalahari', 'Atacama'], answers: ['desert', 'deserts'], displayAnswer: 'Deserts' },
  { clues: ['Proton', 'Neutron', 'Electron', 'Quark', 'Photon'], answers: ['particle', 'particles', 'subatomic', 'physics', 'atom'], displayAnswer: 'Subatomic Particles' },
  { clues: ['Cheddar', 'Brie', 'Gouda', 'Mozzarella', 'Parmesan'], answers: ['cheese', 'cheeses', 'dairy'], displayAnswer: 'Cheeses' },
  { clues: ['Pacific', 'Atlantic', 'Indian', 'Arctic', 'Southern'], answers: ['ocean', 'oceans'], displayAnswer: 'Oceans' },
  { clues: ['HTML', 'CSS', 'SQL', 'JSON', 'GraphQL'], answers: ['web', 'markup', 'data', 'coding', 'tech', 'languages'], displayAnswer: 'Web & Data Formats' },
  { clues: ['Tundra', 'Savanna', 'Taiga', 'Rainforest', 'Chaparral'], answers: ['biome', 'biomes', 'ecosystem', 'ecosystems'], displayAnswer: 'Biomes' },
  { clues: ['Haiku', 'Sonnet', 'Limerick', 'Ode', 'Ballad'], answers: ['poem', 'poems', 'poetry'], displayAnswer: 'Forms of Poetry' },
  { clues: ['Spring', 'Summer', 'Monsoon', 'Autumn', 'Winter'], answers: ['season', 'seasons'], displayAnswer: 'Seasons' },
];

export function generatePinpointPuzzle(seed: number, level = 1): PinpointPuzzle {
  const rng = mulberry32(seed + level * 71);
  const picked = PINPOINT_BANK[Math.floor(rng() * PINPOINT_BANK.length)];
  return {
    ...picked,
    clues: seededShuffle(picked.clues, rng),
  };
}

export function isPinpointMatch(guess: string, answers: string[]): boolean {
  const clean = guess.trim().toLowerCase().replace(/[^a-z0-9 ]/g, '');
  if (clean.length < 3) return false;
  return answers.some((ans) => {
    const target = ans.toLowerCase();
    if (clean === target) return true;
    if (target.split(' ').includes(clean) && clean.length >= 4) return true;
    // Allow 1-character typo on words >= 5 chars
    if (target.length >= 5 && Math.abs(clean.length - target.length) <= 1) {
      let diff = 0;
      const len = Math.min(clean.length, target.length);
      for (let i = 0; i < len; i++) if (clean[i] !== target[i]) diff++;
      diff += Math.abs(clean.length - target.length);
      return diff <= 1;
    }
    return false;
  });
}

/* ============================================================================
 * 7. WEND & CROSSCLIMB (BFS-Verified 1-Letter Word Graph)
 * ============================================================================ */
const FOUR_LETTER_CLUES: Record<string, string> = {
  COLD: 'Low temperature', CORD: 'Thick string or cable', CARD: 'Greeting or playing ___',
  WARD: 'Hospital division', WARM: 'Cozy heat', WORD: 'Unit of language',
  WORM: 'Soil crawler', WORK: 'Daily job or effort', FORK: 'Dining utensil',
  CORK: 'Wine bottle stopper', CORN: 'Yellow cob grain', HORN: 'Brass instrument or antler',
  BORN: 'Brought into life', BARN: 'Red farm building', BARK: 'Tree outer layer',
  DARK: 'Absence of light', DART: 'Pub throwing arrow', PART: 'Piece of a whole',
  CART: 'Shopping trolley', CAST: 'Actors in a film', FAST: 'High velocity',
  LAST: 'Final in order', LOST: 'Unable to find the way', POST: 'Mail or social update',
  PORT: 'Harbor for ships', SORT: 'Arrange by order', SOFT: 'Gentle to the touch',
  HEAD: 'Top of the body', HEAL: 'Recover from injury', HEAT: 'High temperature',
  MEAT: 'Protein food', SEAT: 'Chair to sit on', BEAT: 'Rhythm or defeat',
  BOAT: 'Water vessel', COAT: 'Winter jacket', GOAT: 'Mountain climber mammal',
  GOAL: 'Soccer score target', COAL: 'Black fossil fuel', FOAL: 'Young horse',
  TAIL: 'Animal rear appendage', TALL: 'High in stature', WALL: 'Brick barrier',
  WALK: 'Move on foot', TALK: 'Speak aloud', TALE: 'Story or legend',
  MOON: 'Earth natural satellite', MOOD: 'Emotional state', WOOD: 'Timber from trees',
  GOOD: 'High quality', FOOD: 'Nourishment', FOOT: 'End of the leg',
  SOOT: 'Chimney black dust', SHOT: 'Camera angle or attempt', SHOP: 'Retail store',
  SHIP: 'Ocean vessel', CHIP: 'Microprocessor or snack', WHIP: 'Cream beater',
  STAR: 'Shining night sky body', STAY: 'Remain in place', STIR: 'Mix with a spoon',
  SOAR: 'Fly high', SORE: 'Aching muscle', MORE: 'Greater amount',
  CORE: 'Center of an apple', CARE: 'Show concern', CASE: 'Container or legal trial',
  BASE: 'Foundation', BAKE: 'Cook in an oven', CAKE: 'Birthday dessert',
  MAKE: 'Create or build', LAKE: 'Inland body of water', LANE: 'Roadway strip',
  LINE: 'Straight mark', PINE: 'Evergreen tree', FINE: 'Penalty or high quality',
  FIRE: 'Combustion flame', WIRE: 'Metal conductor', WISE: 'Full of wisdom',
  SIDE: 'Lateral edge', RIDE: 'Travel on a bike', HIDE: 'Conceal from view',
  WIDE: 'Broad width', WINE: 'Fermented grape drink', WIND: 'Moving air',
  MIND: 'Seat of thought', FIND: 'Discover', KIND: 'Compassionate',
  KING: 'Monarch', RING: 'Circular band', SING: 'Vocalize music',
  WING: 'Bird flight limb', SONG: 'Musical track', LONG: 'Extended length',
  SAND: 'Beach grains', LAND: 'Solid ground', BAND: 'Music group',
  HAND: 'Five-fingered limb', HARD: 'Solid and firm', HARE: 'Fast rabbit relative',
  CARE2: 'Care',
};

const WEND_WORDS = Object.keys(FOUR_LETTER_CLUES).filter((w) => w.length === 4);

function diffOne(a: string, b: string): boolean {
  let d = 0;
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) d++;
  return d === 1;
}

export interface WendPuzzle {
  start: string;
  target: string;
  minMoves: number;
  wordGraph: Record<string, string[]>;
  optimalPath: string[];
}

export function generateWendPuzzle(seed: number, level = 1): WendPuzzle {
  const rng = mulberry32(seed + level * 79);
  const adj: Record<string, string[]> = {};
  for (const w of WEND_WORDS) {
    adj[w] = WEND_WORDS.filter((other) => other !== w && diffOne(w, other));
  }

  const desiredSteps = level >= 45 ? 5 : level >= 20 ? 4 : 3;
  const starts = seededShuffle(WEND_WORDS, rng);

  for (const start of starts) {
    // BFS to find words at exact distance `desiredSteps`
    const dist: Record<string, number> = { [start]: 0 };
    const parent: Record<string, string | null> = { [start]: null };
    const q = [start];
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      for (const nxt of adj[cur]) {
        if (dist[nxt] === undefined) {
          dist[nxt] = dist[cur] + 1;
          parent[nxt] = cur;
          q.push(nxt);
        }
      }
    }
    const candidates = q.filter((w) => dist[w] === desiredSteps);
    if (candidates.length > 0) {
      const target = candidates[Math.floor(rng() * candidates.length)];
      const path: string[] = [];
      let cur: string | null = target;
      while (cur) {
        path.unshift(cur);
        cur = parent[cur];
      }
      return {
        start,
        target,
        minMoves: desiredSteps,
        wordGraph: adj,
        optimalPath: path,
      };
    }
  }

  return {
    start: 'COLD',
    target: 'WARM',
    minMoves: 4,
    wordGraph: adj,
    optimalPath: ['COLD', 'CORD', 'CARD', 'WARD', 'WARM'],
  };
}

export interface CrossclimbPuzzle {
  rungs: Array<{ word: string; clue: string }>;
}

export function generateCrossclimbPuzzle(seed: number, level = 1): CrossclimbPuzzle {
  const wend = generateWendPuzzle(seed + 99, Math.max(20, level));
  return {
    rungs: wend.optimalPath.map((word) => ({
      word,
      clue: FOUR_LETTER_CLUES[word] || '4-letter word',
    })),
  };
}

/* ============================================================================
 * 8. LOGIC GRID (Procedural 3x3 Einstein Deduction)
 * ============================================================================ */
export interface LogicGridPuzzle {
  categories: [string, string, string];
  items: [string[], string[], string[]];
  clues: string[];
  /** solution[aIdx] = { b: bIdx, c: cIdx } */
  solution: Array<{ b: number; c: number }>;
}

const LOGIC_POOLS = {
  names: ['Aria', 'Kenji', 'Maya', 'Sora', 'Leo', 'Zara'],
  colors: ['Crimson', 'Cobalt', 'Jade', 'Amber', 'Violet', 'Silver'],
  items: ['Katana', 'Scroll', 'Compass', 'Lantern', 'Shuriken', 'Astrolabe'],
};

export function generateLogicGridPuzzle(seed: number, level = 1): LogicGridPuzzle {
  const rng = mulberry32(seed + level * 83);
  const aItems = seededShuffle(LOGIC_POOLS.names, rng).slice(0, 3);
  const bItems = seededShuffle(LOGIC_POOLS.colors, rng).slice(0, 3);
  const cItems = seededShuffle(LOGIC_POOLS.items, rng).slice(0, 3);

  const bPerm = seededShuffle([0, 1, 2], rng);
  const cPerm = seededShuffle([0, 1, 2], rng);
  const solution = [0, 1, 2].map((i) => ({ b: bPerm[i], c: cPerm[i] }));

  // Build unambiguous clue set tying all 3 categories together
  const clues = seededShuffle(
    [
      `${aItems[0]} wears ${bItems[solution[0].b]} armor.`,
      `The ninja carrying the ${cItems[solution[1].c]} wears ${bItems[solution[1].b]} armor.`,
      `${aItems[2]} does NOT carry the ${cItems[solution[0].c]} or the ${cItems[solution[1].c]}.`,
      `The ${cItems[solution[0].c]} belongs to ${aItems[0]}.`,
    ],
    rng
  );

  return {
    categories: ['Ninja', 'Armor', 'Relic'],
    items: [aItems, bItems, cItems],
    clues,
    solution,
  };
}

/* ============================================================================
 * 9. CROSS MATH (Interlocking Equation Grid 2x2 / 3x3)
 * ============================================================================ */
export interface CrossMathPuzzle {
  size: number; // 2 or 3
  solution: number[][];
  givens: Array<Array<number | null>>;
  rowOps: string[][];
  colOps: string[][];
  rowTargets: number[];
  colTargets: number[];
}

export function generateCrossMathPuzzle(seed: number, level = 1): CrossMathPuzzle {
  const rng = mulberry32(seed + level * 97);
  const size = level >= 30 ? 3 : 2;
  const maxVal = Math.min(15, 6 + Math.floor(level / 8));
  const solution = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => seededInt(rng, 1, maxVal))
  );

  const ops = ['+', '-', '*'];
  const evalOp = (a: number, op: string, b: number) =>
    op === '+' ? a + b : op === '-' ? a - b : a * b;

  const rowOps: string[][] = [];
  const rowTargets: number[] = [];
  for (let r = 0; r < size; r++) {
    const rOps: string[] = [];
    let acc = solution[r][0];
    for (let c = 1; c < size; c++) {
      const op = ops[Math.floor(rng() * (level >= 15 ? 3 : 2))];
      rOps.push(op);
      acc = evalOp(acc, op, solution[r][c]);
    }
    rowOps.push(rOps);
    rowTargets.push(acc);
  }

  const colOps: string[][] = [];
  const colTargets: number[] = [];
  for (let c = 0; c < size; c++) {
    const cOps: string[] = [];
    let acc = solution[0][c];
    for (let r = 1; r < size; r++) {
      const op = ops[Math.floor(rng() * (level >= 15 ? 3 : 2))];
      cOps.push(op);
      acc = evalOp(acc, op, solution[r][c]);
    }
    colOps.push(cOps);
    colTargets.push(acc);
  }

  const givens: Array<Array<number | null>> = solution.map((r) => r.map((v) => v));
  const hideCount = size === 3 ? Math.min(7, 4 + Math.floor(level / 25)) : 3;
  const coords = seededShuffle(
    Array.from({ length: size * size }, (_, i) => [Math.floor(i / size), i % size] as const),
    rng
  );
  for (let i = 0; i < hideCount; i++) {
    const [r, c] = coords[i];
    givens[r][c] = null;
  }

  return { size, solution, givens, rowOps, colOps, rowTargets, colTargets };
}
