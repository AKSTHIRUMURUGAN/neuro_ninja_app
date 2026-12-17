import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface ReactionTestGameProps {
  onBack: () => void;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

export function ReactionTestGame({ onBack, playerLabel, onMatchFinish }: ReactionTestGameProps) {
  const styles = useThemedStyles(createStyles);
  const [phase, setPhase] = useState<'wait' | 'ready' | 'early' | 'round_done'>('wait');
  const [round, setRound] = useState(1);
  const [times, setTimes] = useState<number[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });
  const readyAtRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleReady = () => {
    setPhase('wait');
    if (timerRef.current) clearTimeout(timerRef.current);
    const delay = 1200 + Math.floor(Math.random() * 2600);
    timerRef.current = setTimeout(() => {
      readyAtRef.current = Date.now();
      setPhase('ready');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }, delay);
  };

  useEffect(() => {
    const delay = 1200 + Math.floor(Math.random() * 2600);
    timerRef.current = setTimeout(() => {
      readyAtRef.current = Date.now();
      setPhase('ready');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }, delay);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleTap = async () => {
    if (phase === 'wait') {
      if (timerRef.current) clearTimeout(timerRef.current);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setPhase('early');
      return;
    }
    if (phase === 'early' || phase === 'round_done') {
      if (round >= 5 && phase === 'round_done') return;
      if (phase === 'round_done') setRound((r) => r + 1);
      scheduleReady();
      return;
    }
    if (phase === 'ready') {
      const ms = Math.max(80, Date.now() - readyAtRef.current);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const nextTimes = [...times, ms];
      setTimes(nextTimes);

      if (nextTimes.length >= 5) {
        const avg = Math.round(nextTimes.reduce((a, b) => a + b, 0) / nextTimes.length);
        const score = Math.max(100, Math.round(1400 - avg * 2));
        const stars = avg <= 240 ? 3 : avg <= 340 ? 2 : 1;
        if (onMatchFinish) {
          onMatchFinish(score, 15);
          return;
        }
        const res = await arenaEngine.recordScore('reaction-test', score, stars, 'medium', 15);
        setResultsData({ score, stars, coins: res.coinsEarned, xp: res.xpEarned, duration: 15 });
        setShowResults(true);
      } else {
        setPhase('round_done');
      }
    }
  };

  const restart = () => {
    setTimes([]);
    setRound(1);
    setShowResults(false);
    scheduleReady();
  };

  const lastMs = times[times.length - 1];

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `REACTION (${playerLabel})` : 'REACTION TEST ⏱️'}
        score={lastMs ? Math.max(0, 1000 - lastMs) : 0}
        timeLeft={30}
        combo={round}
        onRestart={restart}
      />

      <Text style={styles.roundText}>Round {round} / 5</Text>

      <TouchableOpacity
        style={[
          styles.pad,
          phase === 'wait' && styles.padWait,
          phase === 'ready' && styles.padReady,
          phase === 'early' && styles.padEarly,
          phase === 'round_done' && styles.padDone,
        ]}
        onPress={handleTap}
        activeOpacity={0.9}
      >
        <Text style={styles.padTitle}>
          {phase === 'wait' && 'WAIT FOR GREEN...'}
          {phase === 'ready' && 'TAP NOW!'}
          {phase === 'early' && 'TOO EARLY! Tap to retry'}
          {phase === 'round_done' && `${lastMs} ms\nTap for next round`}
        </Text>
      </TouchableOpacity>

      <GameResultsModal
        visible={showResults}
        title="Reaction Test ⏱️"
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
  container: { flex: 1, backgroundColor: '#0A0D18', padding: 14 },
  roundText: { color: theme.textSecondary, textAlign: 'center', fontWeight: '800', marginVertical: 12 },
  pad: { flex: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 20, padding: 20 },
  padWait: { backgroundColor: '#991B1B' },
  padReady: { backgroundColor: theme.primary },
  padEarly: { backgroundColor: '#D97706' },
  padDone: { backgroundColor: theme.cardBorder },
  padTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '900', textAlign: 'center' },
});
