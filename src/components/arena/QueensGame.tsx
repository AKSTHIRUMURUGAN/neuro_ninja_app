import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { PauseOverlay } from './PauseOverlay';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import { generateQueensPuzzle } from '../../services/games/engines/puzzle-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const REGION_COLORS = [
  '#3B5998', // Muted Cobalt
  '#2E6F5E', // Muted Sage
  '#9A6B2F', // Muted Ochre
  '#6B4C8C', // Muted Plum
  '#8C445B', // Muted Rose
  '#2C6E7A', // Muted Teal
  '#7A543E', // Muted Umber
  '#516E3A', // Muted Olive
];

type CellState = 'empty' | 'queen' | 'cross';

interface QueensGameProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

export function QueensGame({
  onBack,
  seed,
  level = 15,
  playerLabel,
  onMatchFinish,
}: QueensGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generateQueensPuzzle(activeSeed, level), [activeSeed, level]);
  const N = puzzle.size;

  const [board, setBoard] = useState<CellState[][]>(() =>
    Array(N).fill(null).map(() => Array(N).fill('empty'))
  );
  const [autoX, setAutoX] = useState(true);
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
    const score = won ? Math.max(100, Math.round((remaining / 120) * 1000)) : 50;
    const stars = won ? (remaining > 60 ? 3 : 2) : 0;

    void Haptics.notificationAsync(
      won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning
    );

    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }

    const res = await arenaEngine.recordScore('queens', score, stars, 'medium', duration);

    setResultsData({
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome: won ? 'win' : 'loss',
      subtitle: won ? 'All crowns placed with zero conflicts!' : 'Time expired before all crowns were placed.',
    });
    setShowResults(true);
  }, [onMatchFinish, timer.secondsRef, timer.elapsedRef]);

  useEffect(() => {
    handleGameOverRef.current = handleGameOver;
  }, [handleGameOver]);

  // Tap cell: empty -> cross (dot) -> queen -> empty
  const handleCellTap = (r: number, c: number) => {
    if (!isPlaying || timer.isPaused) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    setBoard(prev => {
      const next = prev.map(row => [...row]);
      const cur = next[r][c];
      if (cur === 'empty') {
        next[r][c] = 'cross';
      } else if (cur === 'cross') {
        next[r][c] = 'queen';
        if (autoX) {
          const placedReg = puzzle.regions[r][c];
          for (let rr = 0; rr < N; rr++) {
            for (let cc = 0; cc < N; cc++) {
              if (rr === r && cc === c) continue;
              if (next[rr][cc] !== 'empty') continue;
              const sameRowOrCol = rr === r || cc === c;
              const sameReg = puzzle.regions[rr][cc] === placedReg;
              const adjacent = Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1;
              if (sameRowOrCol || sameReg || adjacent) {
                next[rr][cc] = 'cross';
              }
            }
          }
        }
      } else {
        next[r][c] = 'empty';
      }
      return next;
    });
  };

  const { conflictSet, conflictMessage } = useMemo(() => {
    const queens: { r: number; c: number; reg: number }[] = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (board[r]?.[c] === 'queen') {
          queens.push({ r, c, reg: puzzle.regions[r][c] });
        }
      }
    }
    const cSet = new Set<string>();
    let msg: string | null = null;
    for (let i = 0; i < queens.length; i++) {
      for (let j = i + 1; j < queens.length; j++) {
        const q1 = queens[i];
        const q2 = queens[j];
        const sameRow = q1.r === q2.r;
        const sameCol = q1.c === q2.c;
        const sameReg = q1.reg === q2.reg;
        const touches = Math.abs(q1.r - q2.r) <= 1 && Math.abs(q1.c - q2.c) <= 1;
        if (sameRow || sameCol || sameReg || touches) {
          cSet.add(`${q1.r}-${q1.c}`);
          cSet.add(`${q2.r}-${q2.c}`);
          if (!msg) {
            if (sameRow) msg = `Row ${q1.r + 1} has multiple Queens`;
            else if (sameCol) msg = `Column ${String.fromCharCode(65 + q1.c)} has multiple Queens`;
            else if (sameReg) msg = 'Two Queens share the same color region';
            else msg = 'Queens cannot touch, even diagonally';
          }
        }
      }
    }
    return { conflictSet: cSet, conflictMessage: msg };
  }, [board, N, puzzle]);

  // Check victory condition
  const checkVictory = useCallback(() => {
    const queens: { r: number; c: number; reg: number }[] = [];

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (board[r]?.[c] === 'queen') {
          queens.push({ r, c, reg: puzzle.regions[r][c] });
        }
      }
    }

    if (queens.length !== N) return false;

    const rows = new Set(queens.map(q => q.r));
    const cols = new Set(queens.map(q => q.c));
    const regs = new Set(queens.map(q => q.reg));

    if (rows.size !== N || cols.size !== N || regs.size !== N) return false;

    for (let i = 0; i < queens.length; i++) {
      for (let j = i + 1; j < queens.length; j++) {
        const q1 = queens[i];
        const q2 = queens[j];
        if (Math.abs(q1.r - q2.r) <= 1 && Math.abs(q1.c - q2.c) <= 1) {
          return false;
        }
      }
    }

    return true;
  }, [board, N, puzzle]);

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
    const nextSize = generateQueensPuzzle(nextSeed, level).size;
    if (!seed) setLocalSeed(nextSeed);
    setBoard(Array(nextSize).fill(null).map(() => Array(nextSize).fill('empty')));
    timer.reset(120);
    setIsPlaying(true);
    setShowResults(false);
  };

  const queenCount = board.reduce((acc, row) => acc + row.filter(c => c === 'queen').length, 0);

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `QUEENS (${playerLabel})` : 'QUEENS 👑'}
        score={queenCount * 150}
        timeLeft={timer.seconds}
        combo={queenCount}
        onRestart={restart}
        onPause={!onMatchFinish ? timer.pause : undefined}
      />

      <View style={styles.instructionsBox}>
        <Text style={styles.instructionsText}>
          Place <Text style={{ color: '#00E699', fontWeight: '800' }}>{N} Queens</Text> (1 per
          row, col & color zone). Queens cannot touch diagonally.
        </Text>
        <View style={styles.toolbarRow}>
          <TouchableOpacity
            style={[styles.autoXBtn, autoX && styles.autoXBtnActive]}
            onPress={() => setAutoX(v => !v)}
          >
            <Text style={[styles.autoXText, autoX && styles.autoXTextActive]}>
              Auto-X: {autoX ? 'ON' : 'OFF'}
            </Text>
          </TouchableOpacity>
          {conflictMessage ? (
            <Text style={styles.conflictBadge} numberOfLines={1}>⚠ {conflictMessage}</Text>
          ) : null}
        </View>
      </View>

      {/* Dynamic NxN Puzzle Grid */}
      <View style={styles.boardCard}>
        <View style={styles.grid}>
          {board.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((cell, c) => {
                const reg = puzzle.regions[r]?.[c] ?? 0;
                const bg = REGION_COLORS[reg % REGION_COLORS.length];
                const bTop = r === 0 || puzzle.regions[r - 1]?.[c] !== reg ? 2.5 : 0.5;
                const bBot = r === N - 1 || puzzle.regions[r + 1]?.[c] !== reg ? 2.5 : 0.5;
                const bLeft = c === 0 || puzzle.regions[r]?.[c - 1] !== reg ? 2.5 : 0.5;
                const bRight = c === N - 1 || puzzle.regions[r]?.[c + 1] !== reg ? 2.5 : 0.5;

                const isConflict = conflictSet.has(`${r}-${c}`);

                return (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.cell,
                      {
                        backgroundColor: isConflict ? '#7F1D1D' : bg,
                        borderTopWidth: bTop,
                        borderBottomWidth: bBot,
                        borderLeftWidth: bLeft,
                        borderRightWidth: bRight,
                        borderColor: isConflict ? '#F87171' : '#E2E8F0',
                      },
                    ]}
                    onPress={() => handleCellTap(r, c)}
                    activeOpacity={0.75}
                  >
                    {cell === 'queen' && <Text style={styles.queenIcon}>👑</Text>}
                    {cell === 'cross' && <Text style={styles.crossIcon}>•</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      {/* Legend */}
      <View style={styles.footerRow}>
        <Text style={styles.footerText}>
          👑 Queens placed: <Text style={{ color: '#F59E0B', fontWeight: '800' }}>{queenCount}/{N}</Text>
        </Text>
        <Text style={styles.footerHint}>Tap once for dot • Twice for Queen</Text>
      </View>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Queens Logic"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        title="Queens Logic 👑"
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
    borderRadius: 8,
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
  },
  queenIcon: {
    fontSize: 26,
  },
  crossIcon: {
    fontSize: 24,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  footerRow: {
    marginTop: 16,
    alignItems: 'center',
  },
  footerText: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  footerHint: {
    color: theme.textMuted,
    fontSize: 12,
    marginTop: 4,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
  },
  autoXBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
  },
  autoXBtnActive: {
    borderColor: theme.primary,
    backgroundColor: theme.primarySoft,
  },
  autoXText: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  autoXTextActive: {
    color: theme.primary,
  },
  conflictBadge: {
    color: '#FCA5A5',
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
});
