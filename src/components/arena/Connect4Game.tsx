import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import {
  checkConnect4Win,
  connect4AiMove,
} from '../../services/games/engines/arcade-generators';

interface Connect4GameProps {
  onBack: () => void;
  playerLabel?: string;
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
  remoteBoard,
  localPlayerSlot = 0,
  onTurnMove,
}: Connect4GameProps) {
  const isRemote = Boolean(remoteBoard && onTurnMove);
  const [localGrid, setLocalGrid] = useState<number[][]>(() =>
    Array.from({ length: 6 }, () => Array(7).fill(0))
  );
  const [localTurn, setLocalTurn] = useState<1 | 2>(1);
  const [statusText, setStatusText] = useState('Your Turn (Red)');
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });
  const [startTime] = useState(() => Date.now());

  const grid = remoteBoard?.grid ?? localGrid;
  const activeTurnSlot = remoteBoard ? remoteBoard.turn : localTurn - 1;
  const isMyTurn = isRemote ? activeTurnSlot === localPlayerSlot : localTurn === 1;

  const finishMatch = useCallback(async (won: boolean) => {
    const duration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
    const score = won ? 1000 : 120;
    const stars = won ? 3 : 1;
    const res = await arenaEngine.recordScore('connect-4', score, stars, 'medium', duration);
    setResultsData({ score, stars, coins: res.coinsEarned, xp: res.xpEarned, duration });
    setShowResults(true);
  }, [startTime]);

  const handleDrop = (col: number) => {
    if (!isMyTurn) return;
    if (isRemote && onTurnMove) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    next[row][col] = 1;
    setLocalGrid(next);

    if (checkConnect4Win(next, 1)) {
      setStatusText('You Win!');
      void finishMatch(true);
      return;
    }
    if (next[0].every((c) => c !== 0)) {
      setStatusText('Draw!');
      void finishMatch(false);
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
        void finishMatch(false);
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
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `CONNECT 4 (${playerLabel})` : 'CONNECT 4 DUEL 🔴'}
        score={0}
        timeLeft={180}
        combo={0}
        onRestart={isRemote ? undefined : restart}
      />

      <Text style={styles.turnBanner}>
        {isRemote
          ? isMyTurn
            ? '🟢 Your Turn — Tap any column'
            : '⏳ Opponent Turn...'
          : statusText}
      </Text>

      <View style={styles.board}>
        {grid.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((cell, c) => (
              <TouchableOpacity
                key={c}
                style={styles.slot}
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

      <GameResultsModal
        visible={showResults}
        title="Connect 4 Duel 🔴"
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
  turnBanner: { color: '#E2E8F0', fontSize: 15, fontWeight: '800', marginVertical: 12 },
  board: { backgroundColor: '#1E3A8A', padding: 10, borderRadius: 16, gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  slot: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#0A0D18', padding: 3 },
  disc: { flex: 1, borderRadius: 18, backgroundColor: 'transparent' },
  discRed: { backgroundColor: '#EF4444' },
  discGold: { backgroundColor: '#F59E0B' },
});
