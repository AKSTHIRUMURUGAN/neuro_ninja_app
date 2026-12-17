import React, { useState, useMemo, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { generateDualNBackSequence } from '../../services/games/engines/arcade-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface DualNBackGameProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

export function DualNBackGame({
  onBack,
  seed,
  level = 1,
  playerLabel,
  onMatchFinish,
}: DualNBackGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const nBack = level >= 60 ? 3 : level >= 25 ? 2 : 1;
  const sequence = useMemo(() => generateDualNBackSequence(activeSeed, nBack, 16), [activeSeed, nBack]);

  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const [posPressed, setPosPressed] = useState(false);
  const [letPressed, setLetPressed] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });
  const scoreRef = useRef(0);
  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    if (showResults) return;
    if (step >= sequence.length) {
      const finalScore = Math.max(100, scoreRef.current);
      const stars = finalScore >= 700 ? 3 : finalScore >= 400 ? 2 : 1;
      if (onMatchFinish) {
        onMatchFinish(finalScore, sequence.length * 2);
        return;
      }
      void arenaEngine.recordScore('dual-n-back', finalScore, stars, 'medium', sequence.length * 2).then((res) => {
        setResultsData({
          score: finalScore,
          stars,
          coins: res.coinsEarned,
          xp: res.xpEarned,
          duration: sequence.length * 2,
        });
        setShowResults(true);
      });
      return;
    }

    const timer = setTimeout(() => {
      setPosPressed(false);
      setLetPressed(false);
      setStep((s) => s + 1);
    }, 2000);
    return () => clearTimeout(timer);
  }, [step, sequence.length, showResults, onMatchFinish]);

  const trial = sequence[step];

  const handleMatch = (kind: 'pos' | 'let') => {
    if (!trial || step < nBack) return;
    const prev = sequence[step - nBack];
    if (kind === 'pos' && !posPressed) {
      setPosPressed(true);
      const ok = trial.pos === prev.pos;
      Haptics.impactAsync(ok ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Heavy);
      setScore((s) => Math.max(0, s + (ok ? 100 : -40)));
    }
    if (kind === 'let' && !letPressed) {
      setLetPressed(true);
      const ok = trial.letter === prev.letter;
      Haptics.impactAsync(ok ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Heavy);
      setScore((s) => Math.max(0, s + (ok ? 100 : -40)));
    }
  };

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setStep(0);
    setScore(0);
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `${nBack}-BACK (${playerLabel})` : `DUAL ${nBack}-BACK 🧬`}
        score={score}
        timeLeft={(sequence.length - step) * 2}
        combo={nBack}
        onRestart={restart}
      />

      <Text style={styles.sub}>
        Trial {Math.min(step + 1, sequence.length)}/{sequence.length} • Match {nBack} step{nBack > 1 ? 's' : ''} back
      </Text>

      <View style={styles.grid}>
        {Array.from({ length: 9 }).map((_, idx) => {
          const active = trial?.pos === idx;
          return (
            <View key={idx} style={[styles.cell, active && styles.activeCell]}>
              {active && <Text style={styles.letter}>{trial.letter}</Text>}
            </View>
          );
        })}
      </View>

      <View style={styles.btnRow}>
        <TouchableOpacity
          style={[styles.btn, posPressed && styles.btnUsed]}
          onPress={() => handleMatch('pos')}
          disabled={step < nBack}
        >
          <Text style={styles.btnText}>📍 Position Match</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, letPressed && styles.btnUsed]}
          onPress={() => handleMatch('let')}
          disabled={step < nBack}
        >
          <Text style={styles.btnText}>🔤 Letter Match</Text>
        </TouchableOpacity>
      </View>

      <GameResultsModal
        visible={showResults}
        title={`Dual ${nBack}-Back 🧬`}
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
  grid: { width: 264, flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 14 },
  cell: { width: 82, height: 82, borderRadius: 14, backgroundColor: theme.cardBorder, alignItems: 'center', justifyContent: 'center' },
  activeCell: { backgroundColor: '#7C3AED' },
  letter: { color: '#FFFFFF', fontSize: 30, fontWeight: '900' },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 18 },
  btn: { backgroundColor: '#2563EB', paddingHorizontal: 18, paddingVertical: 14, borderRadius: 14 },
  btnUsed: { opacity: 0.45 },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
