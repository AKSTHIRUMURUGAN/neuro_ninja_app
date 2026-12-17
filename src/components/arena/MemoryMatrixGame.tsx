import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32, seededShuffle } from '../../services/games/seeded-rng';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface MemoryMatrixGameProps {
  onBack: () => void;
  seed?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

export function MemoryMatrixGame({
  onBack,
  seed = 773311,
  playerLabel,
  onMatchFinish,
}: MemoryMatrixGameProps) {
  const styles = useThemedStyles(createStyles);
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState<'memorize' | 'recall' | 'done'>('memorize');
  const [targets, setTargets] = useState<number[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  const gridDim = level <= 2 ? 3 : level <= 5 ? 4 : 5;
  const targetCount = Math.min(gridDim * gridDim - 2, 3 + level);

  const setupRound = useCallback(
    (lvl: number) => {
      const dim = lvl <= 2 ? 3 : lvl <= 5 ? 4 : 5;
      const count = Math.min(dim * dim - 2, 3 + lvl);
      const rng = mulberry32(seed + lvl * 97);
      const indices = seededShuffle(
        Array.from({ length: dim * dim }, (_, i) => i),
        rng
      ).slice(0, count);
      setTargets(indices);
      setPicked([]);
      setPhase('memorize');
    },
    [seed]
  );

  useEffect(() => {
    const t = setTimeout(() => setupRound(1), 0);
    return () => clearTimeout(t);
  }, [setupRound]);

  useEffect(() => {
    if (phase !== 'memorize') return;
    const t = setTimeout(() => setPhase('recall'), 1500);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === 'done') return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const finishGame = useCallback(
    async (finalScore: number, lvlReached: number) => {
      setPhase('done');
      if (onMatchFinish) {
        onMatchFinish(finalScore, elapsed);
        return;
      }
      const stars = lvlReached >= 6 ? 3 : lvlReached >= 4 ? 2 : 1;
      const res = await arenaEngine.recordScore('memory-grid', finalScore, stars, 'medium', elapsed);
      setResultsData({
        score: finalScore,
        stars,
        coins: res.coinsEarned,
        xp: res.xpEarned,
        duration: elapsed,
      });
    },
    [elapsed, onMatchFinish]
  );

  const handleCellTap = (idx: number) => {
    if (phase !== 'recall' || picked.includes(idx)) return;
    if (!targets.includes(idx)) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      void finishGame(score, level);
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const nextPicked = [...picked, idx];
    setPicked(nextPicked);

    if (nextPicked.length === targets.length) {
      const nextScore = score + level * 120;
      setScore(nextScore);
      if (level >= 7) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        void finishGame(nextScore + 250, level);
      } else {
        const nextLvl = level + 1;
        setLevel(nextLvl);
        setupRound(nextLvl);
      }
    }
  };

  const cellSize = gridDim === 3 ? 88 : gridDim === 4 ? 68 : 54;

  return (
    <View style={styles.container}>
      <GameHUD
        score={score}
        timeLeft={elapsed}
        timerMode="stopwatch"
        combo={level}
        title={
          playerLabel
            ? `${playerLabel} · Level ${level}/7`
            : phase === 'memorize'
              ? `Memorize ${targetCount} tiles!`
              : `Recall (${picked.length}/${targetCount})`
        }
      />

      <Text style={styles.hint}>
        {phase === 'memorize' ? '👀 Watch the glowing tiles...' : '👆 Tap the exact tiles you saw!'}
      </Text>

      <View style={[styles.grid, { width: gridDim * cellSize + (gridDim - 1) * 8 + 26 }]}>
        {Array.from({ length: gridDim * gridDim }, (_, idx) => {
          const lit =
            (phase === 'memorize' && targets.includes(idx)) ||
            (phase !== 'memorize' && picked.includes(idx));
          return (
            <TouchableOpacity
              key={idx}
              onPress={() => handleCellTap(idx)}
              style={[
                styles.cell,
                { width: cellSize, height: cellSize },
                lit && styles.cellLit,
              ]}
            />
          );
        })}
      </View>

      {!onMatchFinish ? (
        <GameResultsModal
          visible={phase === 'done'}
          title="Memory Matrix"
          score={resultsData.score}
          stars={resultsData.stars}
          coinsEarned={resultsData.coins}
          xpEarned={resultsData.xp}
          durationSeconds={resultsData.duration}
          onPlayAgain={() => {
            setLevel(1);
            setScore(0);
            setElapsed(0);
            setupRound(1);
          }}
          onExit={onBack}
        />
      ) : null}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, alignItems: 'center' },
  hint: { color: theme.info, fontSize: 15, fontWeight: '800', marginVertical: 14 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    backgroundColor: theme.surface,
    padding: 12,
    borderRadius: 16,
  },
  cell: {
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  cellLit: {
    backgroundColor: theme.primary,
    borderColor: '#A7F3D0',
  },
});
