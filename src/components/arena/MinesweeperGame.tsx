import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { PauseOverlay } from './PauseOverlay';
import { GameResultsModal } from './GameResultsModal';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import {
  generateMinesweeperBoard,
  MinesweeperCell,
} from '../../services/games/engines/arcade-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface MinesweeperGameProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
  onProgress?: (progressPct: number, score: number) => void;
}

const NUM_COLORS: Record<number, string> = {
  1: '#38BDF8',
  2: '#10B981',
  3: '#F87171',
  4: '#818CF8',
  5: '#F59E0B',
  6: '#2DD4BF',
};

export function MinesweeperGame({
  onBack,
  seed,
  level = 10,
  playerLabel,
  onMatchFinish,
  onProgress,
}: MinesweeperGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const size = level >= 55 ? 12 : level >= 20 ? 10 : 8;
  const totalMines = level >= 55 ? 24 : level >= 20 ? 15 : 10;

  const [board, setBoard] = useState<MinesweeperCell[][] | null>(null);
  const [flagMode, setFlagMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    outcome: 'win' | 'loss';
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
  }>({ outcome: 'win', score: 0, stars: 0, coins: 0, xp: 0, duration: 0 });

  const allowPause = !onMatchFinish && !onProgress;

  const timer = useGameTimer({
    mode: 'stopwatch',
    active: isPlaying,
    allowPause,
  });

  const finishGame = useCallback(async (won: boolean, revealedSafe: number) => {
    setIsPlaying(false);
    const duration = Math.max(1, timer.elapsedRef.current);
    const score = won ? Math.max(300, 1200 - duration * 3) : Math.max(40, revealedSafe * 12);
    const stars = won ? (duration <= 60 ? 3 : duration <= 120 ? 2 : 1) : 0;

    Haptics.notificationAsync(
      won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error
    );

    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }

    const res = await arenaEngine.recordScore('minesweeper', score, Math.max(1, stars), 'medium', duration);
    setResultsData({ outcome: won ? 'win' : 'loss', score, stars, coins: res.coinsEarned, xp: res.xpEarned, duration });
    setShowResults(true);
  }, [onMatchFinish, timer.elapsedRef]);

  const floodReveal = (grid: MinesweeperCell[][], startR: number, startC: number) => {
    const q: [number, number][] = [[startR, startC]];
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

  const toggleFlag = (r: number, c: number) => {
    if (!isPlaying || timer.isPaused || !board) return;
    const next = board.map((row) => row.map((cell) => ({ ...cell })));
    if (next[r][c].revealed) return;
    next[r][c].flagged = !next[r][c].flagged;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setBoard(next);
  };

  const handleTap = (r: number, c: number) => {
    if (!isPlaying || timer.isPaused) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const next = board
      ? board.map((row) => row.map((cell) => ({ ...cell })))
      : generateMinesweeperBoard(activeSeed, level, r, c).board;

    const cell = next[r][c];
    if (flagMode && !cell.revealed) {
      cell.flagged = !cell.flagged;
      setBoard(next);
      return;
    }

    // Chord reveal when tapping an already-revealed number with matching neighbor flags
    if (cell.revealed && cell.adjacent > 0) {
      let adjFlags = 0;
      const toReveal: [number, number][] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            if (next[nr][nc].flagged) adjFlags++;
            else if (!next[nr][nc].revealed) toReveal.push([nr, nc]);
          }
        }
      }
      if (adjFlags === cell.adjacent && toReveal.length > 0) {
        for (const [nr, nc] of toReveal) {
          if (next[nr][nc].isMine) {
            for (const row of next) for (const item of row) if (item.isMine) item.revealed = true;
            setBoard(next);
            const safeCount = next.flat().filter((x) => x.revealed && !x.isMine).length;
            void finishGame(false, safeCount);
            return;
          }
          floodReveal(next, nr, nc);
        }
        setBoard(next);
        const safeTotal = size * size - totalMines;
        const revealedSafe = next.flat().filter((x) => x.revealed && !x.isMine).length;
        onProgress?.(Math.round((revealedSafe / safeTotal) * 100), revealedSafe * 15);
        if (revealedSafe >= safeTotal) void finishGame(true, revealedSafe);
      }
      return;
    }

    if (cell.flagged || cell.revealed) return;

    if (cell.isMine) {
      for (const row of next) for (const item of row) if (item.isMine) item.revealed = true;
      setBoard(next);
      const safeCount = next.flat().filter((x) => x.revealed && !x.isMine).length;
      void finishGame(false, safeCount);
      return;
    }

    floodReveal(next, r, c);
    setBoard(next);

    const safeTotal = size * size - totalMines;
    const revealedSafe = next.flat().filter((x) => x.revealed && !x.isMine).length;
    onProgress?.(Math.round((revealedSafe / safeTotal) * 100), revealedSafe * 15);
    if (revealedSafe >= safeTotal) {
      void finishGame(true, revealedSafe);
    }
  };

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setBoard(null);
    setFlagMode(false);
    timer.reset(0);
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
        timeLeft={timer.seconds}
        timerMode="stopwatch"
        combo={totalMines - flagCount}
        onRestart={restart}
        onPause={allowPause ? timer.pause : undefined}
      />

      <View style={styles.modeRow}>
        <TouchableOpacity
          style={[styles.modeBtn, !flagMode && styles.modeBtnActive]}
          onPress={() => setFlagMode(false)}
        >
          <Text style={styles.modeText}>⛏️ Dig (Tap # to Chord)</Text>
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
              const numColor = cell?.adjacent ? (NUM_COLORS[cell.adjacent] || '#E2E8F0') : '#E2E8F0';
              return (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.cell,
                    { width: size >= 10 ? 29 : 36, height: size >= 10 ? 29 : 36 },
                    revealed ? (cell?.isMine ? styles.mineCell : styles.openCell) : styles.closedCell,
                  ]}
                  onPress={() => handleTap(r, c)}
                  onLongPress={() => toggleFlag(r, c)}
                >
                  <Text style={[styles.cellText, revealed && !cell?.isMine && { color: numColor }]}>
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

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Minesweeper Blitz"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        outcome={resultsData.outcome}
        title="Minesweeper Blitz 💣"
        subtitle={resultsData.outcome === 'loss' ? 'Detonated a mine!' : `Cleared all ${size * size - totalMines} safe tiles`}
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
  container: { flex: 1, backgroundColor: theme.bg, padding: 14, alignItems: 'center' },
  modeRow: { flexDirection: 'row', gap: 10, marginVertical: 10 },
  modeBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.cardBorder },
  modeBtnActive: { backgroundColor: '#0EA5E9', borderColor: '#0EA5E9' },
  modeBtnFlag: { backgroundColor: theme.danger, borderColor: theme.danger },
  modeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  grid: { gap: 3, marginTop: 8, padding: 8, borderRadius: 12, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.cardBorder },
  row: { flexDirection: 'row', gap: 3 },
  cell: { borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  closedCell: { backgroundColor: '#334155' },
  openCell: { backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.cardBorder },
  mineCell: { backgroundColor: '#991B1B' },
  cellText: { color: theme.textPrimary, fontWeight: '900', fontSize: 13 },
});
