import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { mulberry32, seededInt, seededShuffle } from '../../services/games/seeded-rng';
import { arenaEngine } from '../../services/games/arena-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface SplitMathDuelGameProps {
  onBack: () => void;
  seed?: number;
}

interface Question {
  prompt: string;
  answer: number;
  options: number[];
}

function makeQuestion(seed: number, round: number): Question {
  const rng = mulberry32(seed + round * 131);
  const ops = ['+', '-', '×'] as const;
  const op = ops[seededInt(rng, 0, 2)];
  let a = seededInt(rng, 3, 19);
  let b = seededInt(rng, 2, 12);
  let ans = 0;
  if (op === '+') ans = a + b;
  else if (op === '-') {
    if (a < b) [a, b] = [b, a];
    ans = a - b;
  } else {
    a = seededInt(rng, 2, 12);
    b = seededInt(rng, 2, 9);
    ans = a * b;
  }

  const wrongs = new Set<number>();
  while (wrongs.size < 3) {
    const delta = seededInt(rng, 1, 7) * (rng() > 0.5 ? 1 : -1);
    const cand = ans + delta;
    if (cand !== ans && cand >= 0) wrongs.add(cand);
  }
  const options = seededShuffle([...wrongs, ans], rng);
  return { prompt: `${a} ${op} ${b}`, answer: ans, options };
}

export function SplitMathDuelGame({ onBack, seed = 551199 }: SplitMathDuelGameProps) {
  const styles = useThemedStyles(createStyles);
  const [round, setRound] = useState(0);
  const [p1Score, setP1Score] = useState(0);
  const [p2Score, setP2Score] = useState(0);
  const [winner, setWinner] = useState<'P1' | 'P2' | null>(null);

  const q = useMemo(() => makeQuestion(seed, round), [seed, round]);

  const handleTap = useCallback(
    (player: 'P1' | 'P2', val: number) => {
      if (winner) return;
      const correct = val === q.answer;
      if (!correct) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        if (player === 'P1') setP1Score((s) => Math.max(0, s - 1));
        else setP2Score((s) => Math.max(0, s - 1));
        return;
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const nextP1 = player === 'P1' ? p1Score + 1 : p1Score;
      const nextP2 = player === 'P2' ? p2Score + 1 : p2Score;
      setP1Score(nextP1);
      setP2Score(nextP2);

      if (nextP1 >= 10 || nextP2 >= 10) {
        const w = nextP1 >= 10 ? 'P1' : 'P2';
        setWinner(w);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        void arenaEngine.recordScore('dual-math', Math.max(nextP1, nextP2) * 100, 3, 'medium', 45);
      } else {
        setRound((r) => r + 1);
      }
    },
    [winner, q.answer, p1Score, p2Score]
  );

  const renderHalf = (player: 'P1' | 'P2', rotated: boolean) => (
    <View
      style={[
        styles.half,
        rotated && { transform: [{ rotate: '180deg' }] },
        player === 'P2' ? styles.p2Half : styles.p1Half,
      ]}
    >
      <View style={styles.topBar}>
        <Text style={styles.playerTag}>
          {player === 'P1' ? 'PLAYER 1 (BOTTOM)' : 'PLAYER 2 (TOP)'}
        </Text>
        <Text style={styles.scoreText}>
          {player === 'P1' ? p1Score : p2Score} / 10
        </Text>
      </View>

      {winner ? (
        <View style={styles.winBox}>
          <Text style={styles.winText}>
            {winner === player ? '🏆 YOU WIN!' : '👏 GOOD MATCH!'}
          </Text>
          {player === 'P1' ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <TouchableOpacity
                style={styles.rematchBtn}
                onPress={() => {
                  setP1Score(0);
                  setP2Score(0);
                  setRound((r) => r + 1);
                  setWinner(null);
                }}
              >
                <Text style={styles.rematchText}>Rematch</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.exitBtn} onPress={onBack}>
                <Text style={styles.exitText}>Exit</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : (
        <>
          <Text style={styles.question}>{q.prompt}</Text>
          <View style={styles.optsGrid}>
            {q.options.map((opt) => (
              <TouchableOpacity
                key={opt}
                style={styles.optBtn}
                onPress={() => handleTap(player, opt)}
              >
                <Text style={styles.optText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {renderHalf('P2', true)}
      <View style={styles.divider}>
        <Text style={styles.vsText}>⚡ 2-PLAYER SPLIT DUEL · FIRST TO 10</Text>
      </View>
      {renderHalf('P1', false)}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  half: { flex: 1, padding: 16, justifyContent: 'space-between' },
  p2Half: { backgroundColor: '#0B1324' },
  p1Half: { backgroundColor: '#09141C' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  playerTag: { color: theme.info, fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
  scoreText: { color: theme.primary, fontSize: 20, fontWeight: '900' },
  question: { color: theme.textPrimary, fontSize: 40, fontWeight: '900', textAlign: 'center' },
  optsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  optBtn: {
    width: '46%',
    backgroundColor: theme.cardBorder,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  optText: { color: theme.textPrimary, fontSize: 22, fontWeight: '900' },
  divider: {
    backgroundColor: theme.primary,
    paddingVertical: 6,
    alignItems: 'center',
  },
  vsText: { color: theme.bg, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  winBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  winText: { color: '#FACC15', fontSize: 26, fontWeight: '900' },
  rematchBtn: { backgroundColor: theme.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  rematchText: { color: theme.bg, fontWeight: '900' },
  exitBtn: { backgroundColor: theme.cardBorder, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  exitText: { color: theme.textPrimary, fontWeight: '800' },
});
