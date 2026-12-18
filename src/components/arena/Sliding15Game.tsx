import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { generateSliding15Board } from '../../services/games/engines/arcade-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface Sliding15GameProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
  onProgress?: (progressPct: number, score: number) => void;
}

export function Sliding15Game({
  onBack,
  seed,
  level = 10,
  playerLabel,
  onMatchFinish,
  onProgress,
}: Sliding15GameProps) {
  const styles = useThemedStyles(createStyles);
  const size: 3 | 4 = level >= 20 ? 4 : 3;
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;

  const [tiles, setTiles] = useState<number[]>(() => generateSliding15Board(activeSeed, size));
  const [moves, setMoves] = useState(0);
  const [timeLeft, setTimeLeft] = useState(150);
  const timeLeftRef = useRef(150);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  const finishGame = useCallback(async (won: boolean, moveCount: number) => {
    setIsPlaying(false);
    const duration = 150 - timeLeftRef.current;
    const score = won ? Math.max(250, 1200 - moveCount * 5 + timeLeftRef.current * 3) : 60;
    const stars = won ? (timeLeftRef.current > 60 ? 3 : 2) : 1;

    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }

    const res = await arenaEngine.recordScore('sliding-15', score, stars, 'medium', duration);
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

  const handleTileTap = (idx: number) => {
    if (!isPlaying || tiles[idx] === 0) return;
    const blankIdx = tiles.indexOf(0);
    const r1 = Math.floor(idx / size);
    const c1 = idx % size;
    const r2 = Math.floor(blankIdx / size);
    const c2 = blankIdx % size;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = [...tiles];
    next[blankIdx] = next[idx];
    next[idx] = 0;
    const nextMoves = moves + 1;
    setTiles(next);
    setMoves(nextMoves);

    let inPlace = 0;
    for (let i = 0; i < next.length - 1; i++) {
      if (next[i] === i + 1) inPlace++;
    }
    const pct = Math.round((inPlace / (next.length - 1)) * 100);
    onProgress?.(pct, inPlace * 60);

    if (inPlace === next.length - 1 && next[next.length - 1] === 0) {
      void finishGame(true, nextMoves);
    }
  };

  const restart = () => {
    const nextSeed = seed ?? Math.floor(100000 + Math.random() * 899999);
    if (!seed) setLocalSeed(nextSeed);
    setTiles(generateSliding15Board(nextSeed, size));
    setMoves(0);
    setTimeLeft(150);
    setIsPlaying(true);
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `SLIDE (${playerLabel})` : '15-PUZZLE SLIDE 💠'}
        score={moves}
        timeLeft={timeLeft}
        combo={size}
        onRestart={restart}
      />

      <Text style={styles.sub}>Moves: {moves} • Order tiles 1 to {size * size - 1}</Text>

      <View style={[styles.grid, { width: size === 4 ? 304 : 268 }]}>
        {tiles.map((val, idx) => (
          <TouchableOpacity
            key={idx}
            style={[
              styles.tile,
              { width: size === 4 ? 64 : 76, height: size === 4 ? 64 : 76 },
              val === 0 && styles.blankTile,
              val !== 0 && val === idx + 1 && styles.correctTile,
            ]}
            onPress={() => handleTileTap(idx)}
            disabled={val === 0}
          >
            {val !== 0 && <Text style={styles.tileText}>{val}</Text>}
          </TouchableOpacity>
        ))}
      </View>

      <GameResultsModal
        visible={showResults}
        title="15-Puzzle Slide 💠"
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
  sub: { color: theme.textSecondary, fontSize: 13, fontWeight: '700', marginVertical: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 10, borderRadius: 16, backgroundColor: theme.glassSurface ?? theme.surfaceElevated },
  tile: { borderRadius: 12, backgroundColor: theme.cardBorder, alignItems: 'center', justifyContent: 'center' },
  correctTile: { backgroundColor: '#065F46', borderWidth: 1, borderColor: theme.primary },
  blankTile: { backgroundColor: 'transparent' },
  tileText: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
});
