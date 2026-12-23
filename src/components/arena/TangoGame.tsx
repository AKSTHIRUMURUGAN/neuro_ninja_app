import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { PauseOverlay } from './PauseOverlay';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import { generateTangoPuzzle } from '../../services/games/engines/puzzle-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type TangoCell = 'empty' | 'sun' | 'moon';

interface TangoGameProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

const mapCell = (v: 0 | 1 | 2): TangoCell => (v === 1 ? 'sun' : v === 2 ? 'moon' : 'empty');

export function TangoGame({
  onBack,
  seed,
  level = 25,
  playerLabel,
  onMatchFinish,
}: TangoGameProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generateTangoPuzzle(activeSeed, level), [activeSeed, level]);
  const N = puzzle.size;

  const [board, setBoard] = useState<TangoCell[][]>(() =>
    puzzle.givens.map(row => row.map(mapCell))
  );
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    outcome: 'win' | 'loss';
    subtitle?: string;
  }>({
    score: 0,
    stars: 1,
    coins: 0,
    xp: 0,
    duration: 0,
    outcome: 'win',
  });

  const handleGameOverRef = useRef<(won: boolean) => void>(() => {});

  const timer = useGameTimer({
    mode: 'countdown',
    initialSeconds: 120,
    active: isPlaying,
    allowPause: !onMatchFinish,
    onExpire: () => handleGameOverRef.current(false),
  });

  const handleGameOver = useCallback(async (won: boolean) => {
    setIsPlaying(false);
    const remaining = timer.secondsRef.current;
    const duration = Math.max(1, timer.elapsedRef.current);
    const score = won ? Math.max(120, Math.round((remaining / 120) * 1200)) : 60;
    const stars = won ? (remaining > 50 ? 3 : 2) : 0;

    void Haptics.notificationAsync(
      won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning
    );

    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }

    const res = await arenaEngine.recordScore('tango', score, stars, 'medium', duration);

    setResultsData({
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome: won ? 'win' : 'loss',
      subtitle: won ? 'Binary harmony restored!' : 'Time ran out before solving the grid.',
    });
    setShowResults(true);
  }, [onMatchFinish, timer.secondsRef, timer.elapsedRef]);

  useEffect(() => {
    handleGameOverRef.current = handleGameOver;
  }, [handleGameOver]);

  // Tap cycle: empty -> sun -> moon -> empty (locked givens cannot change)
  const handleCellTap = (r: number, c: number) => {
    if (!isPlaying || timer.isPaused || puzzle.givens[r]?.[c] !== 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    setBoard(prev => {
      const next = prev.map(row => [...row]);
      const cur = next[r][c];
      if (cur === 'empty') next[r][c] = 'sun';
      else if (cur === 'sun') next[r][c] = 'moon';
      else next[r][c] = 'empty';
      return next;
    });
  };

  // Live conflict highlights (3-in-a-row, over-count, = / x violations)
  const conflictSet = useMemo(() => {
    const set = new Set<string>();
    const half = N / 2;

    for (let r = 0; r < N; r++) {
      let suns = 0, moons = 0;
      for (let c = 0; c < N; c++) {
        const val = board[r]?.[c];
        if (val === 'sun') suns++;
        if (val === 'moon') moons++;
        if (val && val !== 'empty' && c + 2 < N && board[r][c + 1] === val && board[r][c + 2] === val) {
          set.add(`${r}-${c}`);
          set.add(`${r}-${c + 1}`);
          set.add(`${r}-${c + 2}`);
        }
      }
      if (suns > half || moons > half) {
        for (let c = 0; c < N; c++) {
          if (board[r]?.[c] !== 'empty') set.add(`${r}-${c}`);
        }
      }
    }

    for (let c = 0; c < N; c++) {
      let suns = 0, moons = 0;
      for (let r = 0; r < N; r++) {
        const val = board[r]?.[c];
        if (val === 'sun') suns++;
        if (val === 'moon') moons++;
        if (val && val !== 'empty' && r + 2 < N && board[r + 1]?.[c] === val && board[r + 2]?.[c] === val) {
          set.add(`${r}-${c}`);
          set.add(`${r + 1}-${c}`);
          set.add(`${r + 2}-${c}`);
        }
      }
      if (suns > half || moons > half) {
        for (let r = 0; r < N; r++) {
          if (board[r]?.[c] !== 'empty') set.add(`${r}-${c}`);
        }
      }
    }

    for (const ct of puzzle.constraints) {
      const v1 = board[ct.r1]?.[ct.c1];
      const v2 = board[ct.r2]?.[ct.c2];
      if (v1 && v2 && v1 !== 'empty' && v2 !== 'empty') {
        if ((ct.type === '=' && v1 !== v2) || (ct.type === 'x' && v1 === v2)) {
          set.add(`${ct.r1}-${ct.c1}`);
          set.add(`${ct.r2}-${ct.c2}`);
        }
      }
    }

    return set;
  }, [board, N, puzzle.constraints]);

  // Check victory: equal suns/moons (N/2 each), no 3-in-a-row, and all = / x constraints satisfied
  const checkVictory = useCallback(() => {
    const half = N / 2;
    for (let r = 0; r < N; r++) {
      let suns = 0;
      let moons = 0;
      for (let c = 0; c < N; c++) {
        const val = board[r]?.[c];
        if (!val || val === 'empty') return false;
        if (val === 'sun') suns++;
        if (val === 'moon') moons++;
        if (c >= 2 && val === board[r][c - 1] && val === board[r][c - 2]) return false;
      }
      if (suns !== half || moons !== half) return false;
    }

    for (let c = 0; c < N; c++) {
      let suns = 0;
      let moons = 0;
      for (let r = 0; r < N; r++) {
        const val = board[r][c];
        if (val === 'sun') suns++;
        if (val === 'moon') moons++;
        if (r >= 2 && val === board[r - 1][c] && val === board[r - 2][c]) return false;
      }
      if (suns !== half || moons !== half) return false;
    }

    for (const ct of puzzle.constraints) {
      const v1 = board[ct.r1]?.[ct.c1];
      const v2 = board[ct.r2]?.[ct.c2];
      if (ct.type === '=' && v1 !== v2) return false;
      if (ct.type === 'x' && v1 === v2) return false;
    }

    return true;
  }, [board, N, puzzle.constraints]);

  useEffect(() => {
    if (isPlaying && checkVictory()) {
      const timer = setTimeout(() => {
        handleGameOverRef.current(true);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [board, isPlaying, checkVictory]);

  const restart = () => {
    const nextSeed = seed ?? Math.floor(100000 + Math.random() * 899999);
    const nextPuzzle = generateTangoPuzzle(nextSeed, level);
    if (!seed) setLocalSeed(nextSeed);
    setBoard(nextPuzzle.givens.map(row => row.map(mapCell)));
    timer.reset(120);
    setIsPlaying(true);
    setShowResults(false);
  };

  const filledCount = board.reduce((acc, row) => acc + row.filter(c => c !== 'empty').length, 0);

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `TANGO (${playerLabel})` : 'TANGO ☀️🌙'}
        score={filledCount * 35}
        timeLeft={timer.seconds}
        combo={puzzle.constraints.length}
        onRestart={restart}
        onPause={!onMatchFinish ? timer.pause : undefined}
      />

      <View style={styles.instructionsBox}>
        <Text style={styles.instructionsText}>
          Fill {N}×{N} with {N / 2} Suns & {N / 2} Moons per row/col. No 3-in-a-row. Obey border = and × badges.
        </Text>
      </View>

      {/* NxN Tango Grid with inline border badges */}
      <View style={styles.boardCard}>
        <View style={styles.grid}>
          {board.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((cell, c) => {
                const isGiven = puzzle.givens[r]?.[c] !== 0;
                const rightBadge = puzzle.constraints.find(
                  (ct) => (ct.r1 === r && ct.c1 === c && ct.r2 === r && ct.c2 === c + 1) || (ct.r2 === r && ct.c2 === c && ct.r1 === r && ct.c1 === c + 1)
                );
                const bottomBadge = puzzle.constraints.find(
                  (ct) => (ct.r1 === r && ct.c1 === c && ct.r2 === r + 1 && ct.c2 === c) || (ct.r2 === r && ct.c2 === c && ct.r1 === r + 1 && ct.c1 === c)
                );
                const isConflict = conflictSet.has(`${r}-${c}`);
                return (
                  <View key={c} style={{ position: 'relative', flex: 1 }}>
                    <TouchableOpacity
                      style={[
                        styles.cell,
                        isGiven && { backgroundColor: theme.surfaceElevated, borderColor: '#475569' },
                        isConflict && { backgroundColor: 'rgba(239, 68, 68, 0.25)', borderColor: '#EF4444', borderWidth: 1.5 },
                      ]}
                      onPress={() => handleCellTap(r, c)}
                      activeOpacity={isGiven ? 1 : 0.7}
                    >
                      {cell === 'sun' && <Text style={styles.symbol}>☀️</Text>}
                      {cell === 'moon' && <Text style={styles.symbol}>🌙</Text>}
                    </TouchableOpacity>
                    {rightBadge && (
                      <View style={{ position: 'absolute', right: -10, top: 15, width: 20, height: 20, borderRadius: 10, backgroundColor: theme.bg, borderWidth: 1, borderColor: '#64748B', alignItems: 'center', justifyContent: 'center', zIndex: 10 }}>
                        <Text style={{ color: '#F0F6FC', fontSize: 11, fontWeight: '900' }}>{rightBadge.type}</Text>
                      </View>
                    )}
                    {bottomBadge && (
                      <View style={{ position: 'absolute', bottom: -10, left: 15, width: 20, height: 20, borderRadius: 10, backgroundColor: theme.bg, borderWidth: 1, borderColor: '#64748B', alignItems: 'center', justifyContent: 'center', zIndex: 10 }}>
                        <Text style={{ color: '#F0F6FC', fontSize: 11, fontWeight: '900' }}>{bottomBadge.type}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.footerRow}>
        <Text style={styles.footerHint}>Tap once for Sun ☀️ • Twice for Moon 🌙</Text>
      </View>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Tango Logic"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        title="Tango Logic ☀️🌙"
        outcome={resultsData.outcome}
        subtitle={resultsData.subtitle}
        score={resultsData.score}
        stars={resultsData.stars}
        coinsEarned={resultsData.coins}
        xpEarned={resultsData.xp}
        durationSeconds={resultsData.duration}
        onPlayAgain={restart}
        onExit={onBack}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
  },
  instructionsBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  instructionsText: {
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  boardCard: {
    backgroundColor: theme.bg,
    borderRadius: 20,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  grid: {
    width: 312,
    height: 312,
    borderWidth: 2,
    borderColor: '#334155',
    borderRadius: 12,
    overflow: 'hidden',
  },
  gridRow: {
    flex: 1,
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: theme.cardBorder,
    backgroundColor: theme.surface,
  },
  symbol: {
    fontSize: 24,
  },
  footerRow: {
    marginTop: 16,
    alignItems: 'center',
  },
  footerHint: {
    color: theme.textMuted,
    fontSize: 12,
  },
});
