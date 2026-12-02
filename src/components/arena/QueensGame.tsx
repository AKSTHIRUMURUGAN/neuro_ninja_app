import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { generateQueensPuzzle } from '../../services/games/engines/puzzle-generators';

const REGION_COLORS = [
  'rgba(59, 130, 246, 0.25)', // Blue
  'rgba(16, 185, 129, 0.25)', // Green
  'rgba(245, 158, 11, 0.25)', // Amber
  'rgba(139, 92, 246, 0.25)', // Purple
  'rgba(236, 72, 153, 0.25)', // Pink
  'rgba(6, 182, 212, 0.25)',  // Cyan
  'rgba(244, 63, 94, 0.25)',  // Rose
  'rgba(132, 204, 22, 0.25)', // Lime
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
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generateQueensPuzzle(activeSeed, level), [activeSeed, level]);
  const N = puzzle.size;

  const [board, setBoard] = useState<CellState[][]>(() =>
    Array(N).fill(null).map(() => Array(N).fill('empty'))
  );
  const [timeLeft, setTimeLeft] = useState(120);
  const timeLeftRef = useRef(120);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({
    score: 0,
    stars: 1,
    coins: 0,
    xp: 0,
    duration: 0,
  });

  const handleGameOver = useCallback(async (won: boolean) => {
    setIsPlaying(false);
    const remaining = timeLeftRef.current;
    const duration = 120 - remaining;
    const score = won ? Math.max(100, Math.round((remaining / 120) * 1000)) : 50;
    const stars = won ? (remaining > 60 ? 3 : 2) : 1;

    Haptics.notificationAsync(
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
    });
    setShowResults(true);
  }, [onMatchFinish]);

  const handleGameOverRef = useRef(handleGameOver);
  useEffect(() => {
    handleGameOverRef.current = handleGameOver;
  }, [handleGameOver]);

  // Timer loop (does not recreate every second)
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          clearInterval(interval);
          handleGameOverRef.current(false);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying]);

  // Tap cell: empty -> cross (dot) -> queen -> empty
  const handleCellTap = (r: number, c: number) => {
    if (!isPlaying) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    setBoard(prev => {
      const next = prev.map(row => [...row]);
      const cur = next[r][c];
      if (cur === 'empty') next[r][c] = 'cross';
      else if (cur === 'cross') next[r][c] = 'queen';
      else next[r][c] = 'empty';
      return next;
    });
  };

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
    setTimeLeft(120);
    setIsPlaying(true);
    setShowResults(false);
  };

  const queenCount = board.reduce((acc, row) => acc + row.filter(c => c === 'queen').length, 0);

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `QUEENS (${playerLabel})` : 'QUEENS 👑'}
        score={queenCount * 150}
        timeLeft={timeLeft}
        combo={queenCount}
        onRestart={restart}
        onPause={() => Alert.alert('Paused', 'Tap OK to resume', [{ text: 'Resume' }])}
      />

      <View style={styles.instructionsBox}>
        <Text style={styles.instructionsText}>
          Place <Text style={{ color: '#00E699', fontWeight: '800' }}>{N} Queens</Text> (1 per
          row, col & color zone). Queens cannot touch diagonally.
        </Text>
      </View>

      {/* Dynamic NxN Puzzle Grid */}
      <View style={styles.boardCard}>
        <View style={styles.grid}>
          {board.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((cell, c) => {
                const reg = puzzle.regions[r]?.[c] ?? 0;
                const bg = REGION_COLORS[reg % REGION_COLORS.length];

                return (
                  <TouchableOpacity
                    key={c}
                    style={[styles.cell, { backgroundColor: bg }]}
                    onPress={() => handleCellTap(r, c)}
                    activeOpacity={0.7}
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

      <GameResultsModal
        visible={showResults}
        title="Queens Logic 👑"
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  instructionsBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  instructionsText: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  boardCard: {
    backgroundColor: '#070A11',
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
    borderColor: '#1E293B',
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
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
  },
  footerHint: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 4,
  },
});
