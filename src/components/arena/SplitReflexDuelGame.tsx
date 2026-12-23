import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32, seededInt, seededShuffle } from '../../services/games/engines/seeded-rng';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface SplitReflexDuelGameProps {
  slug: string;
  onBack: () => void;
  seed?: number;
}

const STROOP_COLORS = [
  { name: 'RED', hex: '#EF4444' },
  { name: 'BLUE', hex: '#3B82F6' },
  { name: 'GREEN', hex: '#10B981' },
  { name: 'GOLD', hex: '#F59E0B' },
];

export function SplitReflexDuelGame({ slug, onBack, seed = 777 }: SplitReflexDuelGameProps) {
  const styles = useThemedStyles(createStyles);
  const isStroop = slug === 'stroop-clash' || slug === 'mindsnap';
  const [round, setRound] = useState(1);
  const [p1Score, setP1Score] = useState(0);
  const [p2Score, setP2Score] = useState(0);
  const [winner, setWinner] = useState<string | null>(null);

  const { prompt, promptColor, options, answer } = useMemo(() => {
    const rng = mulberry32(seed + round * 131);
    if (isStroop) {
      const word = STROOP_COLORS[seededInt(rng, 0, 3)];
      const ink = STROOP_COLORS[seededInt(rng, 0, 3)];
      return {
        prompt: word.name,
        promptColor: ink.hex,
        answer: ink.name,
        options: STROOP_COLORS.map((c) => c.name),
      };
    }
    const a = seededInt(rng, 4, 19);
    const b = seededInt(rng, 2, 12);
    const op = ['+', '-', '×'][round % 3];
    const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
    const opts = new Set<number>([ans]);
    while (opts.size < 4) opts.add(ans + seededInt(rng, -7, 7));
    return {
      prompt: `${a} ${op} ${b}`,
      promptColor: '#F0F6FC',
      answer: String(ans),
      options: seededShuffle([...opts], rng).map(String),
    };
  }, [seed, round, isStroop]);

  const handleTap = (player: 1 | 2, picked: string) => {
    if (winner) return;
    const ok = picked === answer;
    Haptics.impactAsync(ok ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Heavy);
    const nextP1 = player === 1 ? Math.max(0, p1Score + (ok ? 1 : -1)) : p1Score;
    const nextP2 = player === 2 ? Math.max(0, p2Score + (ok ? 1 : -1)) : p2Score;
    setP1Score(nextP1);
    setP2Score(nextP2);

    if (nextP1 >= 10 || nextP2 >= 10) {
      const win = nextP1 >= 10 ? 'Player 1 (Bottom)' : 'Player 2 (Top)';
      setWinner(win);
      void arenaEngine.recordScore(slug, Math.max(nextP1, nextP2) * 100, 3, 'medium', 45);
      return;
    }
    setRound(round + 1);
  };

  const reset = () => {
    setP1Score(0);
    setP2Score(0);
    setWinner(null);
    setRound(1);
  };

  return (
    <View style={styles.container}>
      {/* Player 2 (Rotated 180°) */}
      <View style={[styles.half, { transform: [{ rotate: '180deg' }] }]}>
        <Text style={styles.tag}>PLAYER 2 · {p2Score}/10</Text>
        <Text style={[styles.prompt, { color: promptColor }]}>{prompt}</Text>
        <View style={styles.grid}>
          {options.map((opt) => (
            <TouchableOpacity key={opt} style={styles.btn} onPress={() => handleTap(2, opt)}>
              <Text style={styles.btnText}>{opt}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.divider}>
        <Text style={styles.divText}>SAME PHONE 2P · FIRST TO 10</Text>
      </View>

      {/* Player 1 */}
      <View style={styles.half}>
        <Text style={styles.tag}>PLAYER 1 · {p1Score}/10</Text>
        <Text style={[styles.prompt, { color: promptColor }]}>{prompt}</Text>
        <View style={styles.grid}>
          {options.map((opt) => (
            <TouchableOpacity key={opt} style={styles.btn} onPress={() => handleTap(1, opt)}>
              <Text style={styles.btnText}>{opt}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <GameResultsModal
        visible={Boolean(winner)}
        title={`${winner ?? ''} Wins!`}
        score={Math.max(p1Score, p2Score) * 100}
        stars={3}
        coinsEarned={40}
        xpEarned={60}
        durationSeconds={45}
        onPlayAgain={reset}
        onExit={onBack}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  half: { flex: 1, padding: 14, justifyContent: 'space-between', alignItems: 'center' },
  tag: { color: '#8B949E', fontSize: 12, fontWeight: '800' },
  prompt: { fontSize: 38, fontWeight: '900' },
  grid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  btn: { width: '46%', backgroundColor: theme.surface, paddingVertical: 16, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: theme.cardBorder },
  btnText: { color: '#F0F6FC', fontSize: 18, fontWeight: '800' },
  divider: { backgroundColor: theme.primary, paddingVertical: 6, alignItems: 'center' },
  divText: { color: '#052E16', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
});
