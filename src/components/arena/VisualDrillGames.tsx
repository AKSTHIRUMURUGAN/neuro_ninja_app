import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32, seededInt } from '../../services/games/engines/seeded-rng';
import { generatePatternBuilder } from '../../services/games/engines/arcade-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface VisualProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

const PALETTE = ['#334155', '#10B981', '#38BDF8', '#F59E0B'];

/* 1. PATTERN BUILDER (Memorize & Paint Grid) */
export function PatternBuilderArenaGame({ onBack, seed, level = 15, playerLabel, onMatchFinish }: VisualProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const pattern = useMemo(() => generatePatternBuilder(activeSeed, level), [activeSeed, level]);
  const [phase, setPhase] = useState<'memorize' | 'paint'>('memorize');
  const [grid, setGrid] = useState<number[][]>(() =>
    Array.from({ length: pattern.size }, () => Array(pattern.size).fill(0))
  );
  const [timeLeft, setTimeLeft] = useState(90);
  const timeLeftRef = useRef(90);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  useEffect(() => {
    const t = setTimeout(() => setPhase('paint'), 2200);
    return () => clearTimeout(t);
  }, [activeSeed]);

  const finish = useCallback(async (score: number, won: boolean) => {
    const duration = Math.max(1, 90 - timeLeftRef.current);
    const stars = won ? 3 : 1;
    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }
    const res = await arenaEngine.recordScore('pattern-builder', score, stars, 'medium', duration);
    setResultsData({ score, stars, coins: res.coinsEarned, xp: res.xpEarned, duration });
    setShowResults(true);
  }, [onMatchFinish]);

  const tapCell = (r: number, c: number) => {
    if (phase !== 'paint') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = grid.map((row) => [...row]);
    next[r][c] = (next[r][c] + 1) % pattern.numColors;
    setGrid(next);
  };

  const check = () => {
    let matches = 0;
    const total = pattern.size * pattern.size;
    for (let r = 0; r < pattern.size; r++) {
      for (let c = 0; c < pattern.size; c++) {
        if (grid[r][c] === pattern.target[r][c]) matches++;
      }
    }
    const won = matches === total;
    const score = Math.round((matches / total) * 1000) + (won ? timeLeftRef.current * 4 : 0);
    Haptics.notificationAsync(won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
    void finish(score, won);
  };

  useEffect(() => {
    if (showResults) return;
    const iv = setInterval(() => {
      setTimeLeft((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => clearInterval(iv);
  }, [showResults]);

  const activeGrid = phase === 'memorize' ? pattern.target : grid;

  return (
    <View style={styles.container}>
      <GameHUD title={playerLabel ? `PATTERN (${playerLabel})` : 'PATTERN BUILDER 🎨'} score={0} timeLeft={timeLeft} combo={pattern.size} />
      <Text style={styles.sub}>{phase === 'memorize' ? 'Memorize the colors...' : 'Tap cells to cycle colors & match!'}</Text>
      <View style={styles.card}>
        {activeGrid.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((val, c) => (
              <TouchableOpacity
                key={c}
                style={[styles.tile, { backgroundColor: PALETTE[val % PALETTE.length] }]}
                onPress={() => tapCell(r, c)}
                disabled={phase === 'memorize'}
              />
            ))}
          </View>
        ))}
      </View>
      {phase === 'paint' && (
        <TouchableOpacity style={styles.btn} onPress={check}>
          <Text style={styles.btnText}>Check Pattern</Text>
        </TouchableOpacity>
      )}
      <GameResultsModal
        visible={showResults}
        title="Pattern Builder 🎨"
        score={resultsData.score}
        stars={resultsData.stars}
        coinsEarned={resultsData.coins}
        xpEarned={resultsData.xp}
        durationSeconds={resultsData.duration}
        onPlayAgain={() => {
          setLocalSeed(Math.floor(100000 + Math.random() * 899999));
          setPhase('memorize');
          setGrid(Array.from({ length: pattern.size }, () => Array(pattern.size).fill(0)));
          setTimeLeft(90);
          setShowResults(false);
        }}
        onExit={onBack}
      />
    </View>
  );
}

/* 2. ODD ONE OUT (Visual Color Anomaly Grid) */
export function OddOneOutArenaGame({ onBack, seed, level = 15, playerLabel, onMatchFinish }: VisualProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const timeLeftRef = useRef(60);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  const puzzle = useMemo(() => {
    const rng = mulberry32(activeSeed + round * 37);
    const size = Math.min(6, 3 + Math.floor((round + level / 20) / 2));
    const hue = seededInt(rng, 0, 359);
    const delta = Math.max(8, 28 - round * 2);
    const oddIdx = seededInt(rng, 0, size * size - 1);
    return {
      size,
      oddIdx,
      baseColor: `hsl(${hue}, 55%, 42%)`,
      oddColor: `hsl(${hue}, 55%, ${42 + delta}%)`,
    };
  }, [activeSeed, round, level]);

  const finish = useCallback(async (finalScore: number) => {
    const duration = Math.max(1, 60 - timeLeftRef.current);
    const stars = finalScore >= 800 ? 3 : finalScore >= 400 ? 2 : 1;
    if (onMatchFinish) {
      onMatchFinish(finalScore, duration);
      return;
    }
    const res = await arenaEngine.recordScore('odd-one-out', finalScore, stars, 'medium', duration);
    setResultsData({ score: finalScore, stars, coins: res.coinsEarned, xp: res.xpEarned, duration });
    setShowResults(true);
  }, [onMatchFinish]);

  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; }, [finish]);

  useEffect(() => {
    if (showResults) return;
    const iv = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(iv);
          void finishRef.current(score);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [showResults, score]);

  const tap = (idx: number) => {
    const ok = idx === puzzle.oddIdx;
    Haptics.impactAsync(ok ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Heavy);
    const nextScore = Math.max(0, score + (ok ? 150 : -50));
    setScore(nextScore);
    if (round >= 8) void finish(nextScore + timeLeftRef.current * 4);
    else setRound((r) => r + 1);
  };

  const cellPx = Math.floor(260 / puzzle.size);

  return (
    <View style={styles.container}>
      <GameHUD title={playerLabel ? `ODD ONE (${playerLabel})` : 'ODD ONE OUT 👀'} score={score} timeLeft={timeLeft} combo={round} />
      <Text style={styles.sub}>Round {round}/8 · Tap the tile with the subtle shade difference</Text>
      <View style={[styles.wrapGrid, { width: puzzle.size * (cellPx + 6) + 20 }]}>
        {Array.from({ length: puzzle.size * puzzle.size }).map((_, idx) => (
          <TouchableOpacity
            key={idx}
            style={{ width: cellPx, height: cellPx, borderRadius: 10, backgroundColor: idx === puzzle.oddIdx ? puzzle.oddColor : puzzle.baseColor }}
            onPress={() => tap(idx)}
          />
        ))}
      </View>
      <GameResultsModal
        visible={showResults}
        title="Odd One Out 👀"
        score={resultsData.score}
        stars={resultsData.stars}
        coinsEarned={resultsData.coins}
        xpEarned={resultsData.xp}
        durationSeconds={resultsData.duration}
        onPlayAgain={() => {
          setLocalSeed(Math.floor(100000 + Math.random() * 899999));
          setRound(1);
          setScore(0);
          setTimeLeft(60);
          setShowResults(false);
        }}
        onExit={onBack}
      />
    </View>
  );
}

/* 3. FLASH ANZAN (Rapid Number Flash) */
export function FlashAnzanArenaGame({ onBack, seed, level = 15, playerLabel, onMatchFinish }: VisualProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const seq = useMemo(() => {
    const rng = mulberry32(activeSeed + level * 11);
    const len = Math.min(8, 3 + Math.floor(level / 15));
    return Array.from({ length: len }, () => seededInt(rng, 2, 19));
  }, [activeSeed, level]);
  const sum = useMemo(() => seq.reduce((a, b) => a + b, 0), [seq]);

  const [step, setStep] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0 });

  useEffect(() => {
    if (step >= seq.length) return;
    const t = setTimeout(() => setStep((s) => s + 1), 850);
    return () => clearTimeout(t);
  }, [step, seq.length]);

  const options = useMemo(() => {
    const rng = mulberry32(activeSeed + 7);
    const opts = new Set<number>([sum]);
    while (opts.size < 4) opts.add(Math.max(1, sum + seededInt(rng, -8, 8)));
    return [...opts].sort((a, b) => a - b);
  }, [activeSeed, sum]);

  const pick = async (val: number) => {
    const ok = val === sum;
    const score = ok ? 900 : 100;
    const stars = ok ? 3 : 1;
    if (onMatchFinish) {
      onMatchFinish(score, seq.length);
      return;
    }
    const res = await arenaEngine.recordScore('flash-anzan', score, stars, 'medium', seq.length);
    setResultsData({ score, stars, coins: res.coinsEarned, xp: res.xpEarned, duration: seq.length });
    setShowResults(true);
  };

  return (
    <View style={styles.container}>
      <GameHUD title={playerLabel ? `ANZAN (${playerLabel})` : 'FLASH ANZAN 👁️'} score={0} timeLeft={seq.length - Math.min(step, seq.length)} combo={seq.length} />
      {step < seq.length ? (
        <View style={styles.flashBox}>
          <Text style={styles.flashNum}>{seq[step]}</Text>
          <Text style={styles.sub}>Number {step + 1} of {seq.length}</Text>
        </View>
      ) : (
        <View style={{ width: '100%', gap: 10, marginTop: 16 }}>
          <Text style={styles.sub}>What was the total sum?</Text>
          {options.map((opt) => (
            <TouchableOpacity key={opt} style={styles.optBtn} onPress={() => void pick(opt)}>
              <Text style={styles.optText}>{opt}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <GameResultsModal
        visible={showResults}
        title="Flash Anzan 👁️"
        score={resultsData.score}
        stars={resultsData.stars}
        coinsEarned={resultsData.coins}
        xpEarned={resultsData.xp}
        durationSeconds={resultsData.duration}
        onPlayAgain={() => {
          setLocalSeed(Math.floor(100000 + Math.random() * 899999));
          setStep(0);
          setShowResults(false);
        }}
        onExit={onBack}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, padding: 14, alignItems: 'center' },
  sub: { color: '#8B949E', fontSize: 13, fontWeight: '700', marginVertical: 10, textAlign: 'center' },
  card: { backgroundColor: theme.surface, padding: 14, borderRadius: 24, gap: 8, borderWidth: 1, borderColor: theme.cardBorder },
  row: { flexDirection: 'row', gap: 8 },
  tile: { width: 56, height: 56, borderRadius: 10 },
  btn: { backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12, marginTop: 16 },
  btnText: { color: '#052E16', fontWeight: '900', fontSize: 15 },
  wrapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, backgroundColor: theme.surface, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: theme.cardBorder },
  flashBox: { width: '100%', height: 220, backgroundColor: theme.surface, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.cardBorder, marginTop: 16 },
  flashNum: { color: '#F0F6FC', fontSize: 64, fontWeight: '900' },
  optBtn: { backgroundColor: theme.surface, padding: 16, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: theme.cardBorder },
  optText: { color: '#F0F6FC', fontSize: 20, fontWeight: '800' },
});
