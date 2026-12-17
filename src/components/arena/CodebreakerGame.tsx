import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32, seededShuffle } from '../../services/games/seeded-rng';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface CodebreakerGameProps {
  onBack: () => void;
  seed?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

interface GuessRow {
  digits: number[];
  exact: number;
  misplaced: number;
}

export function CodebreakerGame({
  onBack,
  seed = 909101,
  playerLabel,
  onMatchFinish,
}: CodebreakerGameProps) {
  const styles = useThemedStyles(createStyles);
  const secret = useMemo(() => {
    const rng = mulberry32(seed);
    return seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], rng).slice(0, 4);
  }, [seed]);

  const [currentGuess, setCurrentGuess] = useState<number[]>([]);
  const [history, setHistory] = useState<GuessRow[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  useEffect(() => {
    if (finished) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [finished]);

  const finishGame = useCallback(
    async (won: boolean, attempts: number) => {
      if (finished) return;
      setFinished(true);
      const finalScore = won ? Math.max(200, 1000 - attempts * 80 - elapsed * 2) : 100;
      if (onMatchFinish) {
        onMatchFinish(finalScore, elapsed);
        return;
      }
      const stars = won ? (attempts <= 4 ? 3 : attempts <= 6 ? 2 : 1) : 1;
      const res = await arenaEngine.recordScore('codebreaker', finalScore, stars, 'medium', elapsed);
      setResultsData({
        score: finalScore,
        stars,
        coins: res.coinsEarned,
        xp: res.xpEarned,
        duration: elapsed,
      });
    },
    [finished, elapsed, onMatchFinish]
  );

  const submitGuess = () => {
    if (currentGuess.length !== 4 || finished) return;
    let exact = 0;
    let misplaced = 0;
    currentGuess.forEach((d, i) => {
      if (secret[i] === d) exact++;
      else if (secret.includes(d)) misplaced++;
    });

    const nextHistory = [{ digits: currentGuess, exact, misplaced }, ...history];
    setHistory(nextHistory);
    setCurrentGuess([]);

    if (exact === 4) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void finishGame(true, nextHistory.length);
    } else if (nextHistory.length >= 8) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      void finishGame(false, nextHistory.length);
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  return (
    <View style={styles.container}>
      <GameHUD
        score={Math.max(0, 1000 - history.length * 80)}
        timeLeft={elapsed}
        timerMode="stopwatch"
        combo={8 - history.length}
        title={playerLabel ? `${playerLabel} · Tries: ${history.length}/8` : `Codebreaker · Tries: ${history.length}/8`}
      />

      <Text style={styles.sub}>Crack the 4-digit code (digits 1–8, no repeats)</Text>

      <View style={styles.slotsRow}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.slot}>
            <Text style={styles.slotText}>{currentGuess[i] ?? '?'}</Text>
          </View>
        ))}
      </View>

      <View style={styles.pad}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((d) => (
          <TouchableOpacity
            key={d}
            style={[styles.digitBtn, currentGuess.includes(d) && { opacity: 0.4 }]}
            disabled={currentGuess.includes(d) || currentGuess.length >= 4}
            onPress={() => setCurrentGuess((g) => [...g, d])}
          >
            <Text style={styles.digitText}>{d}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.clearBtn} onPress={() => setCurrentGuess([])}>
          <Text style={styles.clearText}>Clear</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.submitBtn, currentGuess.length < 4 && { opacity: 0.4 }]}
          disabled={currentGuess.length < 4}
          onPress={submitGuess}
        >
          <Text style={styles.submitText}>Check Code</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1, width: '100%', marginTop: 12 }}>
        {history.map((h, i) => (
          <View key={i} style={styles.histRow}>
            <Text style={styles.histDigits}>{h.digits.join('  ')}</Text>
            <Text style={styles.histClue}>
              🟢 {h.exact} Exact  ·  🟡 {h.misplaced} Misplaced
            </Text>
          </View>
        ))}
      </ScrollView>

      {!onMatchFinish ? (
        <GameResultsModal
          visible={finished}
          title="Codebreaker"
          score={resultsData.score}
          stars={resultsData.stars}
          coinsEarned={resultsData.coins}
          xpEarned={resultsData.xp}
          durationSeconds={resultsData.duration}
          onPlayAgain={() => {
            setCurrentGuess([]);
            setHistory([]);
            setElapsed(0);
            setFinished(false);
          }}
          onExit={onBack}
        />
      ) : null}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, alignItems: 'center' },
  sub: { color: theme.textSecondary, fontSize: 12.5, marginVertical: 10 },
  slotsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  slot: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 2,
    borderColor: theme.info,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotText: { color: theme.textPrimary, fontSize: 22, fontWeight: '900' },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', maxWidth: 260 },
  digitBtn: {
    width: 56,
    height: 44,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitText: { color: theme.textPrimary, fontSize: 18, fontWeight: '900' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12, width: '100%', maxWidth: 260 },
  clearBtn: { flex: 1, backgroundColor: theme.cardBorder, paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
  clearText: { color: theme.textSecondary, fontWeight: '800' },
  submitBtn: { flex: 2, backgroundColor: theme.primary, paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
  submitText: { color: theme.bg, fontWeight: '900' },
  histRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: theme.surface,
    padding: 12,
    borderRadius: 10,
    marginBottom: 6,
  },
  histDigits: { color: theme.textPrimary, fontSize: 15, fontWeight: '900', letterSpacing: 2 },
  histClue: { color: theme.textSecondary, fontSize: 12.5, fontWeight: '700' },
});
