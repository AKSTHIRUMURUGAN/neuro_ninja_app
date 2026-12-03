import React, { useState, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { PauseOverlay } from './PauseOverlay';
import { GameResultsModal } from './GameResultsModal';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import {
  buildWordleShareGrid,
  evaluateWordleGuess,
  generateWordleTarget,
  isValidWordleGuess,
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
  const [notice, setNotice] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    outcome: 'win' | 'loss';
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    shareText: string;
  }>({ outcome: 'win', score: 0, stars: 0, coins: 0, xp: 0, duration: 0, shareText: '' });

  const allowPause = !onMatchFinish && !onProgress;

  const finishGame = useCallback(async (won: boolean, usedGuesses: number, finalGuesses: string[], remainingSec: number) => {
    setIsPlaying(false);
    const duration = Math.max(1, 180 - remainingSec);
    const score = won ? Math.max(250, 1200 - (usedGuesses - 1) * 150 + remainingSec * 2) : 60;
    const stars = won ? (usedGuesses <= 3 ? 3 : usedGuesses <= 5 ? 2 : 1) : 0;

    Haptics.notificationAsync(
      won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error
    );

    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }

    const res = await arenaEngine.recordScore('wordle', score, Math.max(1, stars), 'medium', duration);
    setResultsData({
      outcome: won ? 'win' : 'loss',
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      shareText: buildWordleShareGrid(finalGuesses, target),
    });
    setShowResults(true);
  }, [onMatchFinish, target]);

  const timer = useGameTimer({
    mode: 'countdown',
    initialSeconds: 180,
    active: isPlaying,
    allowPause,
    onExpire: () => {
      void finishGame(false, guesses.length || 6, guesses, 0);
    },
  });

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

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 1500);
  };

  const handleKey = (key: string) => {
    if (!isPlaying || timer.isPaused) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (key === 'DEL') {
      setCurrent((c) => c.slice(0, -1));
      return;
    }
    if (key === 'ENTER') {
      if (current.length !== 5) {
        showTempNotice('Enter a 5-letter word');
        return;
      }
      if (!isValidWordleGuess(current)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        showTempNotice('Not in word list');
        return;
      }
      const nextGuesses = [...guesses, current];
      setGuesses(nextGuesses);
      setCurrent('');
      const won = current === target;
      onProgress?.(won ? 100 : Math.min(90, nextGuesses.length * 15), won ? 1000 : nextGuesses.length * 100);
      if (won) {
        void finishGame(true, nextGuesses.length, nextGuesses, timer.secondsRef.current);
      } else if (nextGuesses.length >= 6) {
        void finishGame(false, 6, nextGuesses, timer.secondsRef.current);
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
    setNotice(null);
    timer.reset(180);
    setIsPlaying(true);
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `WORDLE (${playerLabel})` : 'NINJA WORDLE 🟩'}
        score={guesses.length * 100}
        timeLeft={timer.seconds}
        combo={6 - guesses.length}
        onRestart={restart}
        onPause={allowPause ? timer.pause : undefined}
      />

      {notice ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{notice}</Text>
        </View>
      ) : null}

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
                    ? '#538D4E'
                    : st === 'present'
                      ? '#B59F3B'
                      : st === 'absent'
                        ? '#3A3A3C'
                        : '#12151E';
                return (
                  <View key={cIdx} style={[styles.tile, { backgroundColor: bg, borderColor: ch && !st ? '#64748B' : '#262C36' }]}>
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
                  ? '#538D4E'
                  : st === 'present'
                    ? '#B59F3B'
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

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Ninja Wordle"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        outcome={resultsData.outcome}
        title="Ninja Wordle 🟩"
        subtitle={resultsData.outcome === 'loss' ? `Answer: ${target}` : `Solved in ${guesses.length}/6 tries`}
        score={resultsData.score}
        stars={resultsData.stars}
        coinsEarned={resultsData.coins}
        xpEarned={resultsData.xp}
        durationSeconds={resultsData.duration}
        shareText={resultsData.shareText}
        onPlayAgain={restart}
        onExit={onBack}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0E1117', padding: 14, justifyContent: 'space-between' },
  toast: { alignSelf: 'center', backgroundColor: '#F0F6FC', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  toastText: { color: '#0E1117', fontWeight: '900', fontSize: 12 },
  grid: { alignItems: 'center', gap: 6, marginVertical: 8 },
  row: { flexDirection: 'row', gap: 6 },
  tile: { width: 50, height: 50, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tileText: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  keyboard: { gap: 6, paddingBottom: 8 },
  keyRow: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  key: { minWidth: 30, height: 42, borderRadius: 8, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  wideKey: { paddingHorizontal: 10, backgroundColor: '#3B82F6' },
  keyText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
