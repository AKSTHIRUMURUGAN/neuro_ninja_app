import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { PauseOverlay } from './PauseOverlay';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import {
  checkConnect4Win,
  connect4AiMove,
} from '../../services/games/engines/arcade-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

function findWinning4(grid: number[][]): Set<string> {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = grid[r][c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        const cells: string[] = [`${r}-${c}`];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || grid[nr][nc] !== p) break;
          cells.push(`${nr}-${nc}`);
        }
        if (cells.length === 4) return new Set(cells);
      }
    }
  }
  return new Set();
}

interface Connect4GameProps {
  onBack: () => void;
  playerLabel?: string;
  p1Name?: string;
  p2Name?: string;
  /** Optional live 1v1 room board state */
  remoteBoard?: {
    grid: number[][];
    turn: number;
    winnerSlot?: number | null;
  };
  localPlayerSlot?: number;
  onTurnMove?: (payload: { col: number }) => void;
}

export function Connect4Game({
  onBack,
  playerLabel,
  p1Name = 'You',
  p2Name = 'Opponent',
  remoteBoard,
  localPlayerSlot = 0,
  onTurnMove,
}: Connect4GameProps) {
  const styles = useThemedStyles(createStyles);
  const isRemote = Boolean(remoteBoard && onTurnMove);
  const [localGrid, setLocalGrid] = useState<number[][]>(() =>
    Array.from({ length: 6 }, () => Array(7).fill(0))
  );
  const [localTurn, setLocalTurn] = useState<1 | 2>(1);
  const [statusText, setStatusText] = useState('Your Turn (Red)');
  const [matchEnded, setMatchEnded] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    outcome: 'win' | 'loss' | 'draw';
    subtitle?: string;
  }>({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0, outcome: 'win' });

  const timer = useGameTimer({
    mode: 'stopwatch',
    initialSeconds: 0,
    active: !matchEnded && !isRemote,
    allowPause: !isRemote,
  });

  const grid = remoteBoard?.grid ?? localGrid;
  const winningCells = useMemo(() => findWinning4(grid), [grid]);
  const activeTurnSlot = remoteBoard ? remoteBoard.turn : localTurn - 1;
  const isMyTurn = isRemote ? activeTurnSlot === localPlayerSlot : localTurn === 1;

  const finishMatch = useCallback(async (outcome: 'win' | 'loss' | 'draw') => {
    setMatchEnded(true);
    const duration = Math.max(1, timer.elapsedRef.current);
    const score = outcome === 'win' ? 1000 : outcome === 'draw' ? 400 : 120;
    const stars = outcome === 'win' ? 3 : outcome === 'draw' ? 2 : 0;
    const res = await arenaEngine.recordScore('connect-4', score, stars, 'medium', duration);
    setResultsData({
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome,
      subtitle: outcome === 'win' ? 'Connected 4 in a row!' : outcome === 'draw' ? 'Board full — Draw!' : 'Sensei AI connected 4!',
    });
    setShowResults(true);
  }, [timer.elapsedRef]);

  const handleDrop = (col: number) => {
    if (!isMyTurn || matchEnded || timer.isPaused) return;
    if (isRemote && onTurnMove) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onTurnMove({ col });
      return;
    }

    const next = localGrid.map((r) => [...r]);
    let row = -1;
    for (let r = 5; r >= 0; r--) {
      if (next[r][col] === 0) {
        row = r;
        break;
      }
    }
    if (row === -1) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    next[row][col] = 1;
    setLocalGrid(next);

    if (checkConnect4Win(next, 1)) {
      setStatusText('You Win!');
      void finishMatch('win');
      return;
    }
    if (next[0].every((c) => c !== 0)) {
      setStatusText('Draw!');
      void finishMatch('draw');
      return;
    }

    setLocalTurn(2);
    setStatusText('Sensei AI thinking...');
    setTimeout(() => {
      const aiNext = next.map((r) => [...r]);
      const aiCol = connect4AiMove(aiNext, 2, 4);
      if (aiCol >= 0) {
        for (let r = 5; r >= 0; r--) {
          if (aiNext[r][aiCol] === 0) {
            aiNext[r][aiCol] = 2;
            break;
          }
        }
      }
      setLocalGrid(aiNext);
      if (checkConnect4Win(aiNext, 2)) {
        setStatusText('Sensei AI Wins!');
        void finishMatch('loss');
        return;
      }
      if (aiNext[0].every((c) => c !== 0)) {
        setStatusText('Draw!');
        void finishMatch('draw');
        return;
      }
      setLocalTurn(1);
      setStatusText('Your Turn (Red)');
    }, 350);
  };

  const restart = () => {
    setLocalGrid(Array.from({ length: 6 }, () => Array(7).fill(0)));
    setLocalTurn(1);
    setStatusText('Your Turn (Red)');
    setMatchEnded(false);
    timer.reset(0);
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `CONNECT 4 (${playerLabel})` : 'CONNECT 4 DUEL 🔴'}
        score={0}
        timeLeft={timer.seconds}
        timerMode="stopwatch"
        combo={0}
        onRestart={isRemote ? undefined : restart}
        onPause={!isRemote ? timer.pause : undefined}
      />

      <Text style={styles.turnBanner}>
        {isRemote
          ? isMyTurn
            ? `🟢 ${localPlayerSlot === 0 ? p1Name : p2Name} (Your Turn) — Tap any column`
            : `⏳ ${localPlayerSlot === 0 ? p2Name : p1Name}'s Turn...`
          : statusText}
      </Text>

      <View style={styles.board}>
        {grid.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((cell, c) => (
              <TouchableOpacity
                key={c}
                style={[styles.slot, winningCells.has(`${r}-${c}`) && styles.slotWin]}
                onPress={() => handleDrop(c)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.disc,
                    cell === 1 && styles.discRed,
                    cell === 2 && styles.discGold,
                  ]}
                />
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Connect 4 Duel"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        title="Connect 4 Duel 🔴"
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
  container: { flex: 1, backgroundColor: '#0A0D18', padding: 14, alignItems: 'center' },
  turnBanner: { color: theme.textPrimary, fontSize: 15, fontWeight: '800', marginVertical: 12 },
  board: { backgroundColor: '#1E3A8A', padding: 10, borderRadius: 16, gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  slot: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#0A0D18', padding: 3 },
  slotWin: { borderWidth: 2.5, borderColor: theme.primary },
  disc: { flex: 1, borderRadius: 18, backgroundColor: 'transparent' },
  discRed: { backgroundColor: theme.danger },
  discGold: { backgroundColor: theme.warning },
});
