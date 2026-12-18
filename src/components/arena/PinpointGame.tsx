import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { generatePinpointPuzzle, isPinpointMatch } from '../../services/games/engines/puzzle-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface PinpointGameProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

export function PinpointGame({
  onBack,
  seed,
  level = 1,
  playerLabel,
  onMatchFinish,
}: PinpointGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generatePinpointPuzzle(activeSeed, level), [activeSeed, level]);

  const [revealed, setRevealed] = useState(1);
  const [guess, setGuess] = useState('');
  const [attempts, setAttempts] = useState<string[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });
  const startRef = useRef(0);
  useEffect(() => {
    startRef.current = Date.now();
  }, []);

  const finishGame = async (won: boolean, usedClues: number) => {
    const duration = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
    const score = won ? Math.max(200, 1200 - (usedClues - 1) * 200) : 60;
    const stars = won ? (usedClues <= 2 ? 3 : 2) : 1;
    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }
    const res = await arenaEngine.recordScore('pinpoint', score, stars, 'medium', duration);
    setResultsData({ score, stars, coins: res.coinsEarned, xp: res.xpEarned, duration });
    setShowResults(true);
  };

  const handleSubmit = () => {
    const trimmed = guess.trim();
    if (!trimmed) return;
    setAttempts((a) => [...a, trimmed]);
    setGuess('');

    if (isPinpointMatch(trimmed, puzzle.answers)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void finishGame(true, revealed);
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    if (revealed < puzzle.clues.length) {
      setRevealed((r) => r + 1);
    } else {
      Alert.alert('Answer Revealed', `Category: ${puzzle.displayAnswer}`);
      void finishGame(false, revealed);
    }
  };

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setRevealed(1);
    setGuess('');
    setAttempts([]);
    startRef.current = Date.now();
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `PINPOINT (${playerLabel})` : 'PINPOINT 📍'}
        score={(6 - revealed) * 200}
        timeLeft={90}
        combo={revealed}
        onRestart={restart}
      />

      <Text style={styles.sub}>What category connects these clues?</Text>

      <View style={styles.clues}>
        {puzzle.clues.slice(0, revealed).map((clue, i) => (
          <View key={i} style={styles.clueCard}>
            <Text style={styles.clueIndex}>Clue {i + 1}</Text>
            <Text style={styles.clueText}>{clue}</Text>
          </View>
        ))}
      </View>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={guess}
          onChangeText={setGuess}
          placeholder="Type category (e.g. Planets)"
          placeholderTextColor="#64748B"
          onSubmitEditing={handleSubmit}
        />
        <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit}>
          <Text style={styles.submitText}>Guess</Text>
        </TouchableOpacity>
      </View>

      {attempts.length > 0 && (
        <Text style={styles.attempts}>Previous: {attempts.join(', ')}</Text>
      )}

      <GameResultsModal
        visible={showResults}
        title="Pinpoint 📍"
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
  sub: { color: theme.textSecondary, fontWeight: '700', textAlign: 'center', marginVertical: 10 },
  clues: { gap: 8, marginVertical: 10 },
  clueCard: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderRadius: 24, padding: 12, flexDirection: 'row', justifyContent: 'space-between', borderWidth: 1, borderColor: theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  clueIndex: { color: theme.info, fontWeight: '800', fontSize: 12 },
  clueText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  input: { flex: 1, backgroundColor: theme.cardBorder, color: '#FFFFFF', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontWeight: '700' },
  submitBtn: { backgroundColor: '#0EA5E9', borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center' },
  submitText: { color: '#FFFFFF', fontWeight: '900' },
  attempts: { color: '#F87171', marginTop: 10, fontSize: 12, textAlign: 'center' },
});
