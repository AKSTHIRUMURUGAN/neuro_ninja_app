import { getDatabase } from '../database/database';
import { enqueueSyncItem } from '../sync/sync-engine';
import type {
  GameMetadata,
  GameScoreRecord,
  GameStatsSummary,
  GameDifficulty,
} from './game-types';

export const GAME_REGISTRY: GameMetadata[] = [
  // Viral Logic
  {
    slug: 'queens',
    name: 'Queens 👑',
    description: 'Place 1 Queen per row, column & colored territory without diagonal conflicts',
    category: 'logic',
    icon: 'crown',
    gradientColors: ['#F59E0B', '#D97706'],
    timeLimitSeconds: 120,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'VIRAL #1',
  },
  {
    slug: 'tango',
    name: 'Tango ☀️🌙',
    description: 'Fill grid with Sun and Moon without 3-in-a-row and following equal/cross clues',
    category: 'logic',
    icon: 'sun',
    gradientColors: ['#6366F1', '#4F46E5'],
    timeLimitSeconds: 120,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'DAILY HIT',
  },
  {
    slug: 'sudoku',
    name: 'Sudoku Classic 9×9',
    description: 'Full 9x9 logic grid with pencil notes, hints, and seeded 2P/Room challenges',
    category: 'logic',
    icon: 'grid',
    gradientColors: ['#10B981', '#059669'],
    timeLimitSeconds: 300,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'MOST PLAYED',
  },
  {
    slug: 'tile-1024',
    name: '1024 / 2048 Merge',
    description: 'Swipe & merge powers of 2 to reach 1024 and 2048 with Undo & seeded duels',
    category: 'logic',
    icon: 'apps',
    gradientColors: ['#F59E0B', '#B45309'],
    timeLimitSeconds: 240,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'CLASSIC HIT',
  },
  {
    slug: 'memory-grid',
    name: 'Memory Matrix 🧠',
    description: 'Lumosity-style spatial pattern recall across escalating 3x3 to 5x5 grids',
    category: 'memory',
    icon: 'apps',
    gradientColors: ['#00E699', '#059669'],
    timeLimitSeconds: 120,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'BRAIN BOOST',
  },
  {
    slug: 'codebreaker',
    name: 'Codebreaker 🔐',
    description: 'Crack the secret 4-digit code in 8 tries using exact & misplaced clues',
    category: 'logic',
    icon: 'key',
    gradientColors: ['#38BDF8', '#0284C7'],
    timeLimitSeconds: 150,
    difficulties: ['easy', 'medium', 'hard'],
  },
  {
    slug: 'dual-math',
    name: '2P Split Math Duel ⚡',
    description: 'Same-mobile 2-player split-screen race! Opposite ends, first to 10 wins',
    category: 'math',
    icon: 'people',
    gradientColors: ['#EC4899', '#9333EA'],
    timeLimitSeconds: 60,
    difficulties: ['medium'],
    badge: '2P SAME PHONE',
  },
  {
    slug: 'mini-sudoku',
    name: 'Mini Sudoku 🔢',
    description: '6x6 Speed Sudoku with rapid number placement',
    category: 'logic',
    icon: 'grid',
    gradientColors: ['#10B981', '#059669'],
    timeLimitSeconds: 150,
    difficulties: ['easy', 'medium', 'hard'],
  },
  // Speed & Reflex
  {
    slug: 'mindsnap',
    name: 'MindSnap Stroop ⚡',
    description: 'Match ink color vs font meaning in rapid reflex rounds',
    category: 'speed',
    icon: 'zap',
    gradientColors: ['#EC4899', '#DB2777'],
    timeLimitSeconds: 45,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'FASTEST',
  },
  {
    slug: 'reaction-test',
    name: 'Reaction Test ⏱️',
    description: 'Test visual response latency down to the exact millisecond',
    category: 'speed',
    icon: 'clock',
    gradientColors: ['#06B6D4', '#0891B2'],
    timeLimitSeconds: 30,
    difficulties: ['medium'],
  },
  // Mental Math
  {
    slug: 'math-blitz',
    name: 'Math Blitz ➕',
    description: 'Rapid-fire mental arithmetic sprints with escalating difficulty',
    category: 'math',
    icon: 'calculator',
    gradientColors: ['#8B5CF6', '#7C3AED'],
    timeLimitSeconds: 60,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'BOOST IQ',
  },
  {
    slug: 'cross-math',
    name: 'CrossMath ✖️',
    description: 'Fill crossword equations with numbers 1-9 to balance row & column results',
    category: 'math',
    icon: 'hash',
    gradientColors: ['#3B82F6', '#2563EB'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
  },
  // Memory
  {
    slug: 'pinpoint',
    name: 'Pinpoint 📍',
    description: 'Guess the hidden common category connecting progressive mystery clues',
    category: 'memory',
    icon: 'help-circle',
    gradientColors: ['#F97316', '#EA580C'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'DEDUCTION',
  },
  {
    slug: 'memory-match',
    name: 'Memory Match 🎴',
    description: 'Flip and recall pairs in the shortest moves and fewest mistakes',
    category: 'memory',
    icon: 'layers',
    gradientColors: ['#14B8A6', '#0D9488'],
    timeLimitSeconds: 60,
    difficulties: ['easy', 'medium', 'hard'],
  },
  // Chess
  {
    slug: 'chess-tactics',
    name: 'Chess Tactics ♟️',
    description: 'Solve forks, pins, skewers, and checkmates validated by chess.js',
    category: 'chess',
    icon: 'shield',
    gradientColors: ['#64748B', '#475569'],
    timeLimitSeconds: 120,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'STRATEGY',
    roomMode: 'seeded_race',
  },
  // Cross-Platform Synced Games from Web Arena
  {
    slug: 'zip',
    name: 'Zip ⚡',
    description: 'Draw a single continuous Hamiltonian path connecting checkpoints 1 to N',
    category: 'spatial',
    icon: 'zap',
    gradientColors: ['#06B6D4', '#2563EB'],
    timeLimitSeconds: 120,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'PATHFINDER',
    roomMode: 'seeded_race',
  },
  {
    slug: 'patches',
    name: 'Patches 🧩',
    description: 'Carve non-overlapping rectangular regions matching each numbered area clue',
    category: 'spatial',
    icon: 'grid',
    gradientColors: ['#F43F5E', '#FB923C'],
    timeLimitSeconds: 150,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'TILING',
    roomMode: 'seeded_race',
  },
  {
    slug: 'crossclimb',
    name: 'Crossclimb 🪜',
    description: 'Solve trivia clues and reorder ladder rungs so adjacent words differ by 1 letter',
    category: 'logic',
    icon: 'list',
    gradientColors: ['#10B981', '#0D9488'],
    timeLimitSeconds: 180,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'WORD LADDER',
    roomMode: 'seeded_race',
  },
  {
    slug: 'wend',
    name: 'Wend 🔀',
    description: 'Navigate single-letter word transitions from start word to target destination',
    category: 'logic',
    icon: 'shuffle',
    gradientColors: ['#6366F1', '#8B5CF6'],
    timeLimitSeconds: 150,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'seeded_race',
  },
  {
    slug: 'logic-grid',
    name: 'Logic Grid 🔍',
    description: 'Deduce every entity pairing from multi-category Einstein-style clues',
    category: 'logic',
    icon: 'check-square',
    gradientColors: ['#0EA5E9', '#1D4ED8'],
    timeLimitSeconds: 180,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'seeded_race',
  },
  {
    slug: 'kenken',
    name: 'KenKen Cage 🧮',
    description: 'Fill Latin-square digits satisfying arithmetic cage targets (+, -, ×, ÷)',
    category: 'math',
    icon: 'grid',
    gradientColors: ['#F59E0B', '#B45309'],
    timeLimitSeconds: 180,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'seeded_race',
  },
  {
    slug: 'speed-sprint',
    name: 'Speed Sprint 🚀',
    description: '30-second daily-seeded arithmetic & algebra blitz with streak multipliers',
    category: 'speed',
    icon: 'zap',
    gradientColors: ['#F97316', '#DC2626'],
    timeLimitSeconds: 30,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'DAILY',
    roomMode: 'sync_rounds',
  },
  {
    slug: 'fastest-finger',
    name: 'Fastest Finger ⚡',
    description: '10-round speed-answer duel where reaction milliseconds decide bonus points',
    category: 'speed',
    icon: 'flash',
    gradientColors: ['#EC4899', '#8B5CF6'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'puzzle-rush',
    name: 'Puzzle Rush 🔥',
    description: '3-lives escalating arithmetic & missing-operator survival run',
    category: 'math',
    icon: 'flame',
    gradientColors: ['#EF4444', '#EA580C'],
    timeLimitSeconds: 180,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'flash-anzan',
    name: 'Flash Anzan 👁️',
    description: 'Add rapidly flashing numbers in your head with Soroban mental focus',
    category: 'memory',
    icon: 'eye',
    gradientColors: ['#14B8A6', '#0284C7'],
    timeLimitSeconds: 60,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'number-matrix',
    name: 'Number Matrix 🔢',
    description: 'Find the missing value in a seeded 4×4 mathematical relationship grid',
    category: 'logic',
    icon: 'grid',
    gradientColors: ['#3B82F6', '#4F46E5'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'sequence-master',
    name: 'Sequence Master 📈',
    description: 'Identify the next term across Fibonacci, prime-offset & interleaved series',
    category: 'logic',
    icon: 'trending-up',
    gradientColors: ['#8B5CF6', '#6D28D9'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'odd-one-out',
    name: 'Odd One Out 👀',
    description: 'Spot the subtle color or symbol anomaly on escalating 3×3 to 7×7 grids',
    category: 'spatial',
    icon: 'eye',
    gradientColors: ['#10B981', '#047857'],
    timeLimitSeconds: 60,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'mental-rotation',
    name: 'Mental Rotation 🔄',
    description: 'Distinguish true rotated polyominoes from mirror reflections',
    category: 'spatial',
    icon: 'refresh-cw',
    gradientColors: ['#6366F1', '#4338CA'],
    timeLimitSeconds: 75,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'word-recall',
    name: 'Word Recall 📝',
    description: 'Memorize a target word list and filter out semantic distractors',
    category: 'memory',
    icon: 'book-open',
    gradientColors: ['#0EA5E9', '#0369A1'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'focus-challenge',
    name: 'Focus Challenge 🎯',
    description: 'Tap only target symbols under distraction with real accuracy tracking',
    category: 'speed',
    icon: 'target',
    gradientColors: ['#F43F5E', '#BE123C'],
    timeLimitSeconds: 60,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'quick-count',
    name: 'Quick Count ⚡',
    description: 'Subitize flashing dot clusters and filtered shapes in milliseconds',
    category: 'speed',
    icon: 'clock',
    gradientColors: ['#06B6D4', '#0E7490'],
    timeLimitSeconds: 60,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'sync_rounds',
  },
  {
    slug: 'schulte-grid',
    name: 'Schulte Grid 🎯',
    description: 'Tap numbers in ascending, reverse, or alternating order to widen visual span',
    category: 'speed',
    icon: 'grid',
    gradientColors: ['#06B6D4', '#4F46E5'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'seeded_race',
  },
  {
    slug: 'pattern-builder',
    name: 'Pattern Builder 🎨',
    description: 'Memorize and reconstruct seeded multi-color grid patterns',
    category: 'memory',
    icon: 'layers',
    gradientColors: ['#EC4899', '#9333EA'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'seeded_race',
  },
  // 6 New Popular Games (Synced Web & Mobile)
  {
    slug: 'wordle',
    name: 'Ninja Wordle 🟩',
    description: 'Guess the hidden 5-letter word in 6 tries — Daily Seed & 1v1 Wordle Race',
    category: 'logic',
    icon: 'type',
    gradientColors: ['#10B981', '#15803D'],
    timeLimitSeconds: 180,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'NEW HIT',
    roomMode: 'seeded_race',
  },
  {
    slug: 'minesweeper',
    name: 'Minesweeper Blitz 💣',
    description: 'Clear the minefield with safe first-click cascade & flag logic',
    category: 'logic',
    icon: 'alert-triangle',
    gradientColors: ['#EF4444', '#991B1B'],
    timeLimitSeconds: 180,
    difficulties: ['easy', 'medium', 'hard'],
    badge: 'NEW HIT',
    roomMode: 'seeded_race',
  },
  {
    slug: 'connect-4',
    name: 'Connect 4 Duel 🔴',
    description: 'Drop discs to align 4-in-a-row vs Minimax AI or live Mobile ↔ Web 1v1 PvP',
    category: 'logic',
    icon: 'circle',
    gradientColors: ['#EF4444', '#F59E0B'],
    timeLimitSeconds: 180,
    difficulties: ['easy', 'medium', 'hard'],
    badge: '1V1 PVP',
    roomMode: 'turn_based',
  },
  {
    slug: 'dots-and-boxes',
    name: 'Dots & Boxes 🟦',
    description: 'Connect adjacent dots to capture boxes & earn bonus turns vs AI or live 1v1 PvP',
    category: 'spatial',
    icon: 'square',
    gradientColors: ['#3B82F6', '#4338CA'],
    timeLimitSeconds: 180,
    difficulties: ['easy', 'medium', 'hard'],
    badge: '1V1 PVP',
    roomMode: 'turn_based',
  },
  {
    slug: 'dual-n-back',
    name: 'Dual N-Back 🧬',
    description: 'Recall visual grid position & letter N steps back with adaptive N=1..5',
    category: 'memory',
    icon: 'cpu',
    gradientColors: ['#8B5CF6', '#6D28D9'],
    timeLimitSeconds: 90,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'seeded_race',
  },
  {
    slug: 'sliding-15',
    name: '15-Puzzle Slide 💠',
    description: 'Slide numbered tiles into order on guaranteed-solvable 3×3 to 5×5 boards',
    category: 'spatial',
    icon: 'grid',
    gradientColors: ['#14B8A6', '#059669'],
    timeLimitSeconds: 150,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'seeded_race',
  },
  {
    slug: 'chess-ai',
    name: 'Ninja Chess vs AI ♚',
    description: 'Full 8×8 chess match against Novice, Shadow, or Sensei Minimax bot',
    category: 'chess',
    icon: 'shield',
    gradientColors: ['#10B981', '#047857'],
    timeLimitSeconds: 600,
    difficulties: ['easy', 'medium', 'hard'],
    roomMode: 'seeded_race',
  },
];

export const SLUG_ALIASES: Record<string, string> = {
  'tile-2048': 'tile-1024',
  'mind-snap': 'memory-grid',
  'stroop-clash': 'mindsnap',
  'math-sprint': 'math-blitz',
  'math-duel': 'dual-math',
  'schulte': 'schulte-grid',
};

export const CANONICAL_WEB_SLUGS: Record<string, string> = {
  'tile-1024': 'tile-2048',
  'memory-grid': 'mind-snap',
  'mindsnap': 'stroop-clash',
  'math-blitz': 'math-sprint',
  'dual-math': 'math-duel',
  'schulte': 'schulte-grid',
};

export function toWebSlug(slug: string): string {
  return CANONICAL_WEB_SLUGS[slug] || slug;
}

export function resolveMobileSlug(slug: string): string {
  return SLUG_ALIASES[slug] || slug;
}

export class ArenaEngine {
  /**
   * Get all registered games
   */
  getRegistry(): GameMetadata[] {
    return GAME_REGISTRY;
  }

  /**
   * Get game by slug
   */
  getGameBySlug(slug: string): GameMetadata | undefined {
    const mobileSlug = resolveMobileSlug(slug);
    return GAME_REGISTRY.find(g => g.slug === mobileSlug || g.slug === slug);
  }

  /**
   * Record game match score and award coins & XP
   */
  async recordScore(
    gameSlug: string,
    score: number,
    stars: number,
    difficulty: GameDifficulty,
    durationSeconds: number
  ): Promise<{ scoreRecord: GameScoreRecord; coinsEarned: number; xpEarned: number }> {
    const db = await getDatabase();
    const scoreId = 'score_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const now = new Date().toISOString();

    // Reward math based on difficulty & stars
    const diffMultiplier = difficulty === 'hard' ? 2.0 : difficulty === 'medium' ? 1.5 : 1.0;
    const baseCoins = Math.round((stars * 10) * diffMultiplier);
    const baseXp = Math.round((stars * 25) * diffMultiplier);

    const record: GameScoreRecord = {
      id: scoreId,
      gameSlug,
      score,
      stars,
      difficulty,
      durationSeconds,
      coinsEarned: baseCoins,
      xpEarned: baseXp,
      playedAt: now,
    };

    await db.runAsync(
      `INSERT INTO brain_game_scores (score_id, game_slug, score, stars, difficulty, duration_seconds, coins_earned, xp_earned, played_at, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [scoreId, gameSlug, score, stars, difficulty, durationSeconds, baseCoins, baseXp, now]
    );

    const game = this.getGameBySlug(gameSlug);
    const gameName = game ? game.name : 'Brain Arena';

    if (stars > 0) {
      const { realmEventEngine } = await import('../shinobi-realm/realm-event-engine');
      void realmEventEngine
        .emitAction({
          dedupeKey: `brain_game:${scoreId}`,
          source: 'brain_game',
          sourceEntityId: scoreId,
          actionKey: 'brain_game_complete',
          actionLabel: gameName,
          baseAmount: 60 + stars * 10,
          domain: 'mind',
          verification: 'system',
          metadata: { stars, score, durationSeconds },
        })
        .catch(() => {});
    }

    try {
      await enqueueSyncItem('brain_game_scores', scoreId, 'insert', record);
    } catch (e) {
      console.warn('[ArenaEngine] enqueueSync error:', e);
    }

    return {
      scoreRecord: record,
      coinsEarned: baseCoins,
      xpEarned: baseXp,
    };
  }

  /**
   * Get user high scores and stats summary
   */
  async getGameStats(gameSlug: string): Promise<GameStatsSummary> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{
      games_played: number;
      high_score: number | null;
      best_stars: number | null;
      total_coins: number | null;
    }>(
      `SELECT
         COUNT(*) as games_played,
         MAX(score) as high_score,
         MAX(stars) as best_stars,
         SUM(coins_earned) as total_coins
       FROM brain_game_scores
       WHERE game_slug = ?`,
      [gameSlug]
    );

    return {
      gameSlug,
      gamesPlayed: row?.games_played ?? 0,
      highScore: row?.high_score ?? 0,
      bestStars: row?.best_stars ?? 0,
      totalCoinsWon: row?.total_coins ?? 0,
    };
  }

  /**
   * Get user recent match history
   */
  async getRecentScores(limit = 20): Promise<GameScoreRecord[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      score_id: string;
      game_slug: string;
      score: number;
      stars: number;
      difficulty: GameDifficulty;
      duration_seconds: number;
      coins_earned: number;
      xp_earned: number;
      played_at: string;
    }>('SELECT * FROM brain_game_scores ORDER BY played_at DESC LIMIT ?', [limit]);

    return rows.map(r => ({
      id: r.score_id,
      gameSlug: r.game_slug,
      score: r.score,
      stars: r.stars,
      difficulty: r.difficulty,
      durationSeconds: r.duration_seconds,
      coinsEarned: r.coins_earned,
      xpEarned: r.xp_earned,
      playedAt: r.played_at,
    }));
  }
}

export const arenaEngine = new ArenaEngine();
