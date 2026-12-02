import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import {
  generateMinesweeperBoard,
  MinesweeperCell,
} from '../../services/games/engines/arcade-generators';

interface MinesweeperGameProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
  onProgress?: (progressPct: number, score: number) => void;
}

export function MinesweeperGame({
  onBack,
  seed,
  level = 10,
  playerLabel,
  onMatchFinish,
  onProgress,
}: MinesweeperGameProps) {
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const size = level >= 55 ? 12 : level >= 20 ? 10 : 8;
  const totalMines = level >= 55 ? 24 : level >= 20 ? 15 : 10;

  const [board, setBoard] = useState<MinesweeperCell[][] | null>(null);
  const [flagMode, setFlagMode] = useState(false);
  const [timeLeft, setTimeLeft] = useState(180);
  const timeLeftRef = useRef(180);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  const finishGame = useCallback(async (won: boolean, revealedSafe: number) => {
    setIsPlaying(false);
    const duration = 180 - timeLeftRef.current;
    const score = won ? Math.max(300, 900 + timeLeftRef.current * 4) : Math.max(40, revealedSafe * 12);
    const stars = won ? (timeLeftRef.current > 90 ? 3 : 2) : 1;

    Haptics.notificationAsync(
      won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error
    );

    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }

    const res = await arenaEngine.recordScore('minesweeper', score, stars, 'medium', duration);
    setResultsData({ score, stars, coins: res.coinsEarned, xp: res.xpEarned, duration });
    setShowResults(true);
  }, [onMatchFinish]);

  const finishRef = useRef(finishGame);
  useEffect(() => {
    finishRef.current = finishGame;
  }, [finishGame]);

  useEffect(() => {
    if (!isPlaying) return;
    const iv = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(iv);
          finishRef.current(false, 0);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [isPlaying]);

  const floodReveal = (grid: MinesweeperCell[][], startR: number, startC: number) => {
    const q: Array<[number, number]> = [[startR, startC]];
    while (q.length > 0) {
      const [r, c] = q.shift()!;
      if (grid[r][c].revealed || grid[r][c].flagged) continue;
      grid[r][c].revealed = true;
      if (grid[r][c].adjacent === 0 && !grid[r][c].isMine) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && !grid[nr][nc].revealed) {
              q.push([nr, nc]);
            }
          }
        }
      }
    }
  };

  const handleTap = (r: number, c: number) => {
    if (!isPlaying) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    let next: MinesweeperCell[][];
    if (!board) {
      const gen = generateMinesweeperBoard(activeSeed, level, r, c);
      next = gen.board.map((row) => row.map((cell) => ({ ...cell })));
    } else {
      next = board.map((row) => row.map((cell) => ({ ...cell })));
    }

    const cell = next[r][c];
    if (flagMode && !cell.revealed) {
      cell.flagged = !cell.flagged;
      setBoard(next);
      return;
    }
    if (cell.flagged || cell.revealed) return;

    if (cell.isMine) {
      for (const row of next) for (const item of row) if (item.isMine) item.revealed = true;
      setBoard(next);
      const safeCount = next.flat().filter((x) => x.revealed && !x.isMine).length;
      finishGame(false, safeCount);
      return;
    }

    floodReveal(next, r, c);
    setBoard(next);

    const safeTotal = size * size - totalMines;
    const revealedSafe = next.flat().filter((x) => x.revealed && !x.isMine).length;
    const pct = Math.round((revealedSafe / safeTotal) * 100);
    onProgress?.(pct, revealedSafe * 15);
    if (revealedSafe >= safeTotal) {
      finishGame(true, revealedSafe);
    }
  };

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setBoard(null);
    setFlagMode(false);
    setTimeLeft(180);
    setIsPlaying(true);
    setShowResults(false);
  };

  const revealedCount = board ? board.flat().filter((x) => x.revealed && !x.isMine).length : 0;
  const flagCount = board ? board.flat().filter((x) => x.flagged).length : 0;

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `MINES (${playerLabel})` : 'MINESWEEPER 💣'}
        score={revealedCount * 15}
        timeLeft={timeLeft}
        combo={totalMines - flagCount}
        onRestart={restart}
      />

      <View style={styles.modeRow}>
        <TouchableOpacity
          style={[styles.modeBtn, !flagMode && styles.modeBtnActive]}
          onPress={() => setFlagMode(false)}
        >
          <Text style={styles.modeText}>⛏️ Dig</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeBtn, flagMode && styles.modeBtnFlag]}
          onPress={() => setFlagMode(true)}
        >
          <Text style={styles.modeText}>🚩 Flag ({flagCount}/{totalMines})</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.grid}>
        {Array.from({ length: size }).map((_, r) => (
          <View key={r} style={styles.row}>
            {Array.from({ length: size }).map((__, c) => {
              const cell = board?.[r]?.[c];
              const revealed = cell?.revealed;
              return (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.cell,
                    { width: size >= 10 ? 29 : 36, height: size >= 10 ? 29 : 36 },
                    revealed ? (cell?.isMine ? styles.mineCell : styles.openCell) : styles.closedCell,
                  ]}
                  onPress={() => handleTap(r, c)}
                >
                  <Text style={styles.cellText}>
                    {revealed
                      ? cell?.isMine
                        ? '💣'
                        : cell?.adjacent
                          ? String(cell.adjacent)
                          : ''
                      : cell?.flagged
                        ? '🚩'
                        : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      <GameResultsModal
        visible={showResults}
        title="Minesweeper Blitz 💣"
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
  container: { flex: 1, backgroundColor: '#0A0D18', padding: 14, alignItems: 'center' },
  modeRow: { flexDirection: 'row', gap: 10, marginVertical: 10 },
  modeBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, backgroundColor: '#1E293B' },
  modeBtnActive: { backgroundColor: '#0EA5E9' },
  modeBtnFlag: { backgroundColor: '#EF4444' },
  modeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  grid: { gap: 3, marginTop: 8, padding: 8, borderRadius: 12, backgroundColor: '#111827' },
  row: { flexDirection: 'row', gap: 3 },
  cell: { borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  closedCell: { backgroundColor: '#334155' },
  openCell: { backgroundColor: '#0F172A', borderWidth: 1, borderColor: '#1E293B' },
  mineCell: { backgroundColor: '#991B1B' },
  cellText: { color: '#E2E8F0', fontWeight: '900', fontSize: 13 },
});
