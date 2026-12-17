import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32, seededShuffle } from '../../services/games/engines/seeded-rng';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface MemoryMatchGameProps {
  onBack: () => void;
  seed?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

const EMOJIS = ['🥷', '⚔️', '🧠', '🔥', '⚡', '👑', '🛡️', '💎'];

export function MemoryMatchGame({ onBack, seed, playerLabel, onMatchFinish }: MemoryMatchGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;

  const cards = useMemo(() => {
    const rng = mulberry32(activeSeed);
    return seededShuffle([...EMOJIS, ...EMOJIS], rng);
  }, [activeSeed]);

  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [timeLeft, setTimeLeft] = useState(90);
  const timeLeftRef = useRef(90);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  const finishGame = useCallback(async (won: boolean, moveCount: number) => {
    setIsPlaying(false);
    const duration = 90 - timeLeftRef.current;
    const score = won ? Math.max(250, 1200 - moveCount * 20 + timeLeftRef.current * 4) : 60;
    const stars = won ? (moveCount <= 12 ? 3 : 2) : 1;
    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }
    const res = await arenaEngine.recordScore('memory-match', score, stars, 'medium', duration);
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
          finishRef.current(false, moves);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [isPlaying, moves]);

  const handleTap = (idx: number) => {
    if (!isPlaying || flipped.length >= 2 || flipped.includes(idx) || matched.includes(idx)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const nextFlipped = [...flipped, idx];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [a, b] = nextFlipped;
      if (cards[a] === cards[b]) {
        const nextMatched = [...matched, a, b];
        setMatched(nextMatched);
        setFlipped([]);
        if (nextMatched.length === cards.length) {
          void finishGame(true, nextMoves);
        }
      } else {
        setTimeout(() => setFlipped([]), 650);
      }
    }
  };

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setTimeLeft(90);
    setIsPlaying(true);
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `MATCH (${playerLabel})` : 'MEMORY MATCH 🎴'}
        score={matched.length * 60}
        timeLeft={timeLeft}
        combo={moves}
        onRestart={restart}
      />

      <Text style={styles.sub}>Pairs: {matched.length / 2}/8 • Moves: {moves}</Text>

      <View style={styles.grid}>
        {cards.map((emoji, idx) => {
          const open = flipped.includes(idx) || matched.includes(idx);
          return (
            <TouchableOpacity
              key={idx}
              style={[styles.card, open && styles.cardOpen, matched.includes(idx) && styles.cardMatched]}
              onPress={() => handleTap(idx)}
            >
              <Text style={styles.cardText}>{open ? emoji : '?'}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <GameResultsModal
        visible={showResults}
        title="Memory Match 🎴"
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
  sub: { color: theme.textSecondary, fontWeight: '700', marginVertical: 12 },
  grid: { width: 300, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  card: { width: 66, height: 80, borderRadius: 12, backgroundColor: theme.cardBorder, alignItems: 'center', justifyContent: 'center' },
  cardOpen: { backgroundColor: '#312E81' },
  cardMatched: { backgroundColor: '#065F46', borderWidth: 1, borderColor: theme.primary },
  cardText: { color: '#FFFFFF', fontSize: 28, fontWeight: '900' },
});
