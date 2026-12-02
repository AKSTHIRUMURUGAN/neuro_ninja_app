import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import {
  evaluateWordleGuess,
  generateWordleTarget,
  WordleLetterState,
} from '../../services/games/engines/arcade-generators';

interface WordleGameProps {
  onBack: () => void;
  seed?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
  onProgress?: (progressPct: number, score: number) => void;
}

const KEY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'DEL'],
];

export function WordleGame({
  onBack,
  seed,
  playerLabel,
  onMatchFinish,
  onProgress,
}: WordleGameProps) {
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const target = useMemo(() => generateWordleTarget(activeSeed), [activeSeed]);

  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState('');
  const [timeLeft, setTimeLeft] = useState(180);
  const timeLeftRef = useRef(180);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  const finishGame = useCallback(async (won: boolean, usedGuesses: number) => {
    setIsPlaying(false);
    const duration = 180 - timeLeftRef.current;
    const score = won ? Math.max(250, 1200 - (usedGuesses - 1) * 150 + timeLeftRef.current * 2) : 60;
    const stars = won ? (usedGuesses <= 3 ? 3 : usedGuesses <= 5 ? 2 : 1) : 1;

    Haptics.notificationAsync(
      won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning
    );

    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }

    const res = await arenaEngine.recordScore('wordle', score, stars, 'medium', duration);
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
          finishRef.current(false, 6);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [isPlaying]);

  const keyStates = useMemo(() => {
    const map: Record<string, WordleLetterState> = {};
    const rank = { absent: 1, present: 2, correct: 3 };
    for (const g of guesses) {
      const evals = evaluateWordleGuess(g, target);
      for (let i = 0; i < 5; i++) {
        const ch = g[i];
        const st = evals[i];
        if (!map[ch] || rank[st] > rank[map[ch]]) map[ch] = st;
      }
    }
    return map;
  }, [guesses, target]);

  const handleKey = (key: string) => {
    if (!isPlaying) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (key === 'DEL') {
      setCurrent((c) => c.slice(0, -1));
      return;
    }
    if (key === 'ENTER') {
      if (current.length !== 5) {
        Alert.alert('5 Letters', 'Enter a 5-letter word.');
        return;
      }
      const nextGuesses = [...guesses, current];
      setGuesses(nextGuesses);
      setCurrent('');
      const won = current === target;
      onProgress?.(won ? 100 : Math.min(90, nextGuesses.length * 15), won ? 1000 : nextGuesses.length * 100);
      if (won) {
        finishGame(true, nextGuesses.length);
      } else if (nextGuesses.length >= 6) {
        Alert.alert('Out of Tries', `The word was ${target}`);
        finishGame(false, 6);
      }
      return;
    }
    if (current.length < 5) {
      setCurrent((c) => c + key);
    }
  };

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setGuesses([]);
    setCurrent('');
    setTimeLeft(180);
    setIsPlaying(true);
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `WORDLE (${playerLabel})` : 'NINJA WORDLE 🟩'}
        score={guesses.length * 100}
        timeLeft={timeLeft}
        combo={6 - guesses.length}
        onRestart={restart}
      />

      <View style={styles.grid}>
        {Array.from({ length: 6 }).map((_, rIdx) => {
          const word = rIdx < guesses.length ? guesses[rIdx] : rIdx === guesses.length ? current : '';
          const evals = rIdx < guesses.length ? evaluateWordleGuess(word, target) : null;
          return (
            <View key={rIdx} style={styles.row}>
              {Array.from({ length: 5 }).map((__, cIdx) => {
                const ch = word[cIdx] || '';
                const st = evals?.[cIdx];
                const bg =
                  st === 'correct'
                    ? '#10B981'
                    : st === 'present'
                      ? '#F59E0B'
                      : st === 'absent'
                        ? '#334155'
                        : '#0F172A';
                return (
                  <View key={cIdx} style={[styles.tile, { backgroundColor: bg, borderColor: ch && !st ? '#64748B' : '#1E293B' }]}>
                    <Text style={styles.tileText}>{ch}</Text>
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>

      <View style={styles.keyboard}>
        {KEY_ROWS.map((row, i) => (
          <View key={i} style={styles.keyRow}>
            {row.map((k) => {
              const st = keyStates[k];
              const bg =
                st === 'correct'
                  ? '#10B981'
                  : st === 'present'
                    ? '#F59E0B'
                    : st === 'absent'
                      ? '#1E293B'
                      : '#334155';
              const wide = k === 'ENTER' || k === 'DEL';
              return (
                <TouchableOpacity
                  key={k}
                  style={[styles.key, { backgroundColor: bg }, wide && styles.wideKey]}
                  onPress={() => handleKey(k)}
                >
                  <Text style={styles.keyText}>{k === 'DEL' ? '⌫' : k}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      <GameResultsModal
        visible={showResults}
        title="Ninja Wordle 🟩"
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
  container: { flex: 1, backgroundColor: '#0A0D18', padding: 14, justifyContent: 'space-between' },
  grid: { alignItems: 'center', gap: 6, marginVertical: 8 },
  row: { flexDirection: 'row', gap: 6 },
  tile: { width: 50, height: 50, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tileText: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  keyboard: { gap: 6, paddingBottom: 8 },
  keyRow: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  key: { minWidth: 30, height: 42, borderRadius: 8, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  wideKey: { paddingHorizontal: 10, backgroundColor: '#4F46E5' },
  keyText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
