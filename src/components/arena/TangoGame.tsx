import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { generateTangoPuzzle } from '../../services/games/engines/puzzle-generators';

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
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generateTangoPuzzle(activeSeed, level), [activeSeed, level]);
  const N = puzzle.size;

  const [board, setBoard] = useState<TangoCell[][]>(() =>
    puzzle.givens.map(row => row.map(mapCell))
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
    const score = won ? Math.max(120, Math.round((remaining / 120) * 1200)) : 60;
    const stars = won ? (remaining > 50 ? 3 : 2) : 1;

    Haptics.notificationAsync(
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
    });
    setShowResults(true);
  }, [onMatchFinish]);

  const handleGameOverRef = useRef(handleGameOver);
  useEffect(() => {
    handleGameOverRef.current = handleGameOver;
  }, [handleGameOver]);

  // Timer loop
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

  // Tap cycle: empty -> sun -> moon -> empty (locked givens cannot change)
  const handleCellTap = (r: number, c: number) => {
    if (!isPlaying || puzzle.givens[r]?.[c] !== 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    setBoard(prev => {
      const next = prev.map(row => [...row]);
      const cur = next[r][c];
      if (cur === 'empty') next[r][c] = 'sun';
      else if (cur === 'sun') next[r][c] = 'moon';
      else next[r][c] = 'empty';
      return next;
    });
  };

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
    setTimeLeft(120);
    setIsPlaying(true);
    setShowResults(false);
  };

  const filledCount = board.reduce((acc, row) => acc + row.filter(c => c !== 'empty').length, 0);

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `TANGO (${playerLabel})` : 'TANGO ☀️🌙'}
        score={filledCount * 35}
        timeLeft={timeLeft}
        combo={puzzle.constraints.length}
        onRestart={restart}
        onPause={() => Alert.alert('Paused', 'Tap OK to resume', [{ text: 'Resume' }])}
      />

      <View style={styles.instructionsBox}>
        <Text style={styles.instructionsText}>
          Fill {N}×{N} with <Text style={{ color: '#F59E0B', fontWeight: '800' }}>{N / 2} Suns ☀️</Text> &{' '}
          <Text style={{ color: '#818CF8', fontWeight: '800' }}>{N / 2} Moons 🌙</Text> per row/col.
          {puzzle.constraints.length > 0 ? ` Obey ${puzzle.constraints.map(c => `(${c.r1 + 1},${c.c1 + 1})${c.type}(${c.r2 + 1},${c.c2 + 1})`).slice(0, 3).join(' ')}` : ''}
        </Text>
      </View>

      {/* 6x6 Tango Grid */}
      <View style={styles.boardCard}>
        <View style={styles.grid}>
          {board.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((cell, c) => (
                <TouchableOpacity
                  key={c}
                  style={styles.cell}
                  onPress={() => handleCellTap(r, c)}
                  activeOpacity={0.7}
                >
                  {cell === 'sun' && <Text style={styles.symbol}>☀️</Text>}
                  {cell === 'moon' && <Text style={styles.symbol}>🌙</Text>}
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.footerRow}>
        <Text style={styles.footerHint}>Tap once for Sun ☀️ • Twice for Moon 🌙</Text>
      </View>

      <GameResultsModal
        visible={showResults}
        title="Tango Logic ☀️🌙"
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
    borderColor: '#1E293B',
    backgroundColor: '#0F1829',
  },
  symbol: {
    fontSize: 24,
  },
  footerRow: {
    marginTop: 16,
    alignItems: 'center',
  },
  footerHint: {
    color: '#64748B',
    fontSize: 12,
  },
});
