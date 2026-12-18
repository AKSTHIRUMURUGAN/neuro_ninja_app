import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { PauseOverlay } from './PauseOverlay';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32, seededInt, seededShuffle } from '../../services/games/engines/seeded-rng';
import {
  generateCrossMathPuzzle,
  generateLogicGridPuzzle,
  generatePatchesPuzzle,
  generateWendPuzzle,
  generateZipPuzzle,
} from '../../services/games/engines/puzzle-generators';
import {
  generateNumberMatrix,
  generatePatternBuilder,
  generateSequenceMaster,
} from '../../services/games/engines/arcade-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface SharedGameProps {
  slug: string;
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

function useGameFinish(
  slug: string,
  title: string,
  timeLimit: number,
  onMatchFinish?: (score: number, durationSeconds: number) => void
) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    outcome: 'win' | 'loss';
  }>({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0, outcome: 'win' });

  const finishRef = useRef<(score: number, won?: boolean) => void>(() => {});

  const timer = useGameTimer({
    mode: 'countdown',
    initialSeconds: timeLimit,
    active: isPlaying,
    allowPause: !onMatchFinish,
    onExpire: () => finishRef.current(100, false),
  });

  const finish = useCallback(async (score: number, won = true) => {
    setIsPlaying(false);
    const duration = Math.max(1, timer.elapsedRef.current);
    const stars = won ? (score >= 800 ? 3 : 2) : 0;
    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }
    const res = await arenaEngine.recordScore(slug, score, stars, 'medium', duration);
    setResultsData({
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome: won ? 'win' : 'loss',
    });
    setShowResults(true);
  }, [slug, onMatchFinish, timer.elapsedRef]);

  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  return {
    title,
    timeLeft: timer.seconds,
    timeLeftRef: timer.secondsRef,
    isPaused: timer.isPaused,
    pause: timer.pause,
    resume: timer.resume,
    isPlaying,
    showResults,
    resultsData,
    finish,
    resetTimer: () => {
      timer.reset(timeLimit);
      setIsPlaying(true);
      setShowResults(false);
    },
  };
}

/* 1. CROSS MATH */
export function CrossMathArenaGame({ onBack, seed, level = 15, playerLabel, onMatchFinish }: Omit<SharedGameProps, 'slug'>) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generateCrossMathPuzzle(activeSeed, level), [activeSeed, level]);
  const [inputs, setInputs] = useState<string[][]>(() =>
    puzzle.givens.map((row) => row.map((v) => (v === null ? '' : String(v))))
  );
  const gf = useGameFinish('cross-math', 'CrossMath ✖️', 90, onMatchFinish);

  const check = () => {
    let ok = true;
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        if (Number(inputs[r][c]) !== puzzle.solution[r][c]) ok = false;
      }
    }
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void gf.finish(Math.max(300, 600 + gf.timeLeftRef.current * 5), true);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  return (
    <View style={styles.container}>
      <GameHUD title={playerLabel ? `CROSSMATH (${playerLabel})` : 'CROSSMATH ✖️'} score={0} timeLeft={gf.timeLeft} combo={puzzle.size} onPause={!onMatchFinish ? gf.pause : undefined} />
      <Text style={styles.sub}>Fill missing cells so every row and column matches its target</Text>
      <View style={styles.card}>
        {puzzle.givens.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((given, c) => (
              <React.Fragment key={c}>
                <TextInput
                  style={[styles.numInput, given !== null && styles.givenInput]}
                  editable={given === null}
                  keyboardType="numeric"
                  value={inputs[r][c]}
                  onChangeText={(txt) => {
                    const next = inputs.map((x) => [...x]);
                    next[r][c] = txt.replace(/[^0-9-]/g, '');
                    setInputs(next);
                  }}
                />
                {c < puzzle.size - 1 && (
                  <Text style={styles.op}>{puzzle.rowOps[r][c] === '*' ? '×' : puzzle.rowOps[r][c]}</Text>
                )}
              </React.Fragment>
            ))}
            <Text style={styles.rowTarget}>= {puzzle.rowTargets[r]}</Text>
          </View>
        ))}
        <View style={styles.row}>
          {puzzle.colTargets.map((t, c) => (
            <React.Fragment key={c}>
              <Text style={styles.colTarget}>↓ {t}</Text>
              {c < puzzle.size - 1 && <View style={{ width: 14 }} />}
            </React.Fragment>
          ))}
          <View style={{ width: 34 }} />
        </View>
      </View>
      <TouchableOpacity style={styles.primaryBtn} onPress={check}>
        <Text style={styles.primaryBtnText}>Check Grid</Text>
      </TouchableOpacity>
      <PauseOverlay visible={gf.isPaused} gameTitle={gf.title} onResume={gf.resume} onRestart={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); gf.resetTimer(); }} onQuit={onBack} />
      <GameResultsModal visible={gf.showResults} title={gf.title} outcome={gf.resultsData.outcome} score={gf.resultsData.score} stars={gf.resultsData.stars} coinsEarned={gf.resultsData.coins} xpEarned={gf.resultsData.xp} durationSeconds={gf.resultsData.duration} onPlayAgain={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); gf.resetTimer(); }} onExit={onBack} />
    </View>
  );
}

/* 2. ZIP HAMILTONIAN PATH */
export function ZipArenaGame({ onBack, seed, level = 15, playerLabel, onMatchFinish }: Omit<SharedGameProps, 'slug'>) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generateZipPuzzle(activeSeed, level), [activeSeed, level]);
  const [path, setPath] = useState<[number, number][]>(() => {
    const entry = Object.entries(puzzle.waypoints).find(([, v]) => v === 1);
    if (!entry) return [[0, 0]];
    const [r, c] = entry[0].split(',').map(Number);
    return [[r, c]];
  });
  const gf = useGameFinish('zip', 'Zip ⚡', 120, onMatchFinish);

  const tapCell = (r: number, c: number) => {
    const idx = path.findIndex(([pr, pc]) => pr === r && pc === c);
    if (idx !== -1 && idx < path.length - 1) {
      setPath(path.slice(0, idx + 1));
      return;
    }
    const [lr, lc] = path[path.length - 1];
    if (Math.abs(lr - r) + Math.abs(lc - c) !== 1 || idx !== -1) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const nextPath: [number, number][] = [...path, [r, c]];
    setPath(nextPath);
    if (nextPath.length === puzzle.size * puzzle.size) {
      let wpOrder = 1;
      let valid = true;
      for (const [pr, pc] of nextPath) {
        const w = puzzle.waypoints[`${pr},${pc}`];
        if (w !== undefined) {
          if (w !== wpOrder) { valid = false; break; }
          wpOrder++;
        }
      }
      if (valid && wpOrder === puzzle.maxWaypoint + 1) {
        void gf.finish(Math.max(300, 500 + gf.timeLeftRef.current * 5), true);
      }
    }
  };

  return (
    <View style={styles.container}>
      <GameHUD title={playerLabel ? `ZIP (${playerLabel})` : 'ZIP ⚡'} score={path.length * 25} timeLeft={gf.timeLeft} combo={puzzle.maxWaypoint} onPause={!onMatchFinish ? gf.pause : undefined} />
      <Text style={styles.sub}>Connect 1 → {puzzle.maxWaypoint} visiting all {puzzle.size * puzzle.size} cells</Text>
      <View style={styles.card}>
        {Array.from({ length: puzzle.size }).map((_, r) => (
          <View key={r} style={styles.row}>
            {Array.from({ length: puzzle.size }).map((__, c) => {
              const pIdx = path.findIndex(([pr, pc]) => pr === r && pc === c);
              const wp = puzzle.waypoints[`${r},${c}`];
              return (
                <TouchableOpacity
                  key={c}
                  style={[styles.gridBtn, pIdx !== -1 && styles.gridBtnActive]}
                  onPress={() => tapCell(r, c)}
                >
                  <Text style={styles.gridBtnText}>{wp ?? (pIdx !== -1 ? '•' : '')}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
      <PauseOverlay visible={gf.isPaused} gameTitle={gf.title} onResume={gf.resume} onRestart={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); gf.resetTimer(); }} onQuit={onBack} />
      <GameResultsModal visible={gf.showResults} title={gf.title} outcome={gf.resultsData.outcome} score={gf.resultsData.score} stars={gf.resultsData.stars} coinsEarned={gf.resultsData.coins} xpEarned={gf.resultsData.xp} durationSeconds={gf.resultsData.duration} onPlayAgain={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); gf.resetTimer(); }} onExit={onBack} />
    </View>
  );
}

/* 3. WEND & CROSSCLIMB WORD LADDER */
export function WendArenaGame({ slug, onBack, seed, level = 15, playerLabel, onMatchFinish }: SharedGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generateWendPuzzle(activeSeed, level), [activeSeed, level]);
  const [chain, setChain] = useState<string[]>([puzzle.start]);
  const gf = useGameFinish(slug, slug === 'crossclimb' ? 'Crossclimb 🪜' : 'Wend 🔀', 150, onMatchFinish);

  const curWord = chain[chain.length - 1];
  const neighbors = puzzle.wordGraph[curWord] || [];

  const pickWord = (w: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = [...chain, w];
    setChain(next);
    if (w === puzzle.target) {
      const score = Math.max(250, 1200 - (next.length - 1 - puzzle.minMoves) * 100);
      void gf.finish(score, true);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GameHUD title={playerLabel ? `${slug.toUpperCase()} (${playerLabel})` : `${slug.toUpperCase()} 🪜`} score={chain.length * 100} timeLeft={gf.timeLeft} combo={puzzle.minMoves} onPause={!onMatchFinish ? gf.pause : undefined} />
      <Text style={styles.sub}>Reach {puzzle.target} from {puzzle.start} (Optimal: {puzzle.minMoves} steps)</Text>
      <View style={styles.chainRow}>
        {chain.map((w, i) => (
          <View key={i} style={styles.chip}><Text style={styles.chipText}>{w}</Text></View>
        ))}
      </View>
      <Text style={styles.sub}>Next 1-letter steps from {curWord}:</Text>
      <View style={styles.chainRow}>
        {neighbors.map((w) => (
          <TouchableOpacity key={w} style={styles.optBtn} onPress={() => pickWord(w)}>
            <Text style={styles.optText}>{w}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <PauseOverlay visible={gf.isPaused} gameTitle={gf.title} onResume={gf.resume} onRestart={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); setChain([puzzle.start]); gf.resetTimer(); }} onQuit={onBack} />
      <GameResultsModal visible={gf.showResults} title={gf.title} outcome={gf.resultsData.outcome} score={gf.resultsData.score} stars={gf.resultsData.stars} coinsEarned={gf.resultsData.coins} xpEarned={gf.resultsData.xp} durationSeconds={gf.resultsData.duration} onPlayAgain={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); setChain([puzzle.start]); gf.resetTimer(); }} onExit={onBack} />
    </ScrollView>
  );
}

/* 4. SCHULTE GRID */
export function SchulteArenaGame({ onBack, seed, level = 15, playerLabel, onMatchFinish }: Omit<SharedGameProps, 'slug'>) {
  const styles = useThemedStyles(createStyles);
  const size = level >= 40 ? 5 : 4;
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const nums = useMemo(() => seededShuffle(Array.from({ length: size * size }, (_, i) => i + 1), mulberry32(activeSeed)), [activeSeed, size]);
  const [nextNum, setNextNum] = useState(1);
  const gf = useGameFinish('schulte-grid', 'Schulte Grid 🎯', 90, onMatchFinish);

  const tap = (n: number) => {
    if (n !== nextNum) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (n === size * size) {
      void gf.finish(Math.max(300, 500 + gf.timeLeftRef.current * 8), true);
    } else {
      setNextNum(n + 1);
    }
  };

  return (
    <View style={styles.container}>
      <GameHUD title={playerLabel ? `SCHULTE (${playerLabel})` : 'SCHULTE GRID 🎯'} score={(nextNum - 1) * 40} timeLeft={gf.timeLeft} combo={nextNum} onPause={!onMatchFinish ? gf.pause : undefined} />
      <Text style={styles.sub}>Tap in ascending order — Next: {nextNum}</Text>
      <View style={[styles.wrapGrid, { width: size === 5 ? 290 : 256 }]}>
        {nums.map((n) => (
          <TouchableOpacity key={n} style={[styles.gridBtn, n < nextNum && styles.gridBtnDone]} onPress={() => tap(n)}>
            <Text style={styles.gridBtnText}>{n}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <PauseOverlay visible={gf.isPaused} gameTitle={gf.title} onResume={gf.resume} onRestart={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); setNextNum(1); gf.resetTimer(); }} onQuit={onBack} />
      <GameResultsModal visible={gf.showResults} title={gf.title} outcome={gf.resultsData.outcome} score={gf.resultsData.score} stars={gf.resultsData.stars} coinsEarned={gf.resultsData.coins} xpEarned={gf.resultsData.xp} durationSeconds={gf.resultsData.duration} onPlayAgain={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); setNextNum(1); gf.resetTimer(); }} onExit={onBack} />
    </View>
  );
}

/* 5. UNIVERSAL COGNITIVE DRILL (Sequences, Number Matrix, Speed Sprint, Fastest Finger, Puzzle Rush, Odd One Out, Flash Anzan, Logic Grid, Patches, Pattern Builder, KenKen, Mental Rotation, Word Recall, Focus Challenge, Quick Count) */
export function UniversalArenaDrill({ slug, onBack, seed, level = 15, playerLabel, onMatchFinish }: SharedGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const gf = useGameFinish(slug, slug.replace(/-/g, ' ').toUpperCase(), 60, onMatchFinish);

  const challenge = useMemo(() => {
    if (slug === 'sequence-master') {
      const s = generateSequenceMaster(activeSeed, round, level);
      return { prompt: `Next term: ${s.terms.join(', ')}, ?`, options: s.options.map(String), answer: String(s.answer) };
    }
    if (slug === 'number-matrix') {
      const m = generateNumberMatrix(activeSeed + round * 17, level);
      return { prompt: `${m.ruleHint}\n${m.grid.map((r) => r.map((x) => (x === null ? '?' : x)).join('  ')).join('\n')}`, options: m.options.map(String), answer: String(m.answer) };
    }
    if (slug === 'logic-grid') {
      const lg = generateLogicGridPuzzle(activeSeed + round * 23, level);
      return {
        prompt: `${lg.clues.join('\n')}\n\nWhich armor does ${lg.items[0][0]} wear?`,
        options: lg.items[1],
        answer: lg.items[1][lg.solution[0].b],
      };
    }
    if (slug === 'patches') {
      const p = generatePatchesPuzzle(activeSeed + round * 29, level);
      return {
        prompt: `Grid ${p.size}×${p.size} has ${p.clues.length} non-overlapping rectangles.\nWhat is the total area covered?`,
        options: [String(p.size * p.size), String(p.size * p.size - 2), String(p.size * p.size + 3), String(p.clues.length * 2)],
        answer: String(p.size * p.size),
      };
    }
    if (slug === 'pattern-builder') {
      const pb = generatePatternBuilder(activeSeed + round * 31, level);
      return {
        prompt: `Pattern ${pb.size}×${pb.size} uses ${pb.numColors} colors.\nTotal cells in pattern?`,
        options: [String(pb.size * pb.size), String(pb.size * 2), String(pb.numColors * pb.size), String(pb.size * pb.size + 1)],
        answer: String(pb.size * pb.size),
      };
    }
    // Seeded arithmetic / speed / cognitive MCQ fallback tailored per slug
    const rng = mulberry32(activeSeed + round * 47 + level);
    const a = seededInt(rng, 6, 18 + Math.floor(level / 2));
    const b = seededInt(rng, 3, 14 + Math.floor(level / 3));
    const ops = ['+', '-', '×'];
    const op = ops[round % ops.length];
    const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
    const opts = new Set<number>([ans]);
    while (opts.size < 4) opts.add(ans + seededInt(rng, -9, 9));
    return {
      prompt: `${a} ${op} ${b} = ?`,
      options: seededShuffle([...opts], rng).map(String),
      answer: String(ans),
    };
  }, [slug, activeSeed, round, level]);

  const answerOption = (opt: string) => {
    const ok = opt === challenge.answer;
    Haptics.impactAsync(ok ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Heavy);
    const nextScore = Math.max(0, score + (ok ? 150 : -30));
    setScore(nextScore);
    if (round >= 8) {
      void gf.finish(nextScore + gf.timeLeftRef.current * 4, true);
    } else {
      setRound((r) => r + 1);
    }
  };

  return (
    <View style={styles.container}>
      <GameHUD title={playerLabel ? `${slug.toUpperCase()} (${playerLabel})` : slug.replace(/-/g, ' ').toUpperCase()} score={score} timeLeft={gf.timeLeft} combo={round} onPause={!onMatchFinish ? gf.pause : undefined} />
      <Text style={styles.sub}>Round {round} / 8</Text>
      <View style={styles.promptBox}>
        <Text style={styles.promptText}>{challenge.prompt}</Text>
      </View>
      <View style={styles.optGrid}>
        {challenge.options.map((opt) => (
          <TouchableOpacity key={opt} style={styles.drillOpt} onPress={() => answerOption(opt)}>
            <Text style={styles.optText}>{opt}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <PauseOverlay visible={gf.isPaused} gameTitle={gf.title} onResume={gf.resume} onRestart={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); setRound(1); setScore(0); gf.resetTimer(); }} onQuit={onBack} />
      <GameResultsModal visible={gf.showResults} title={gf.title} outcome={gf.resultsData.outcome} score={gf.resultsData.score} stars={gf.resultsData.stars} coinsEarned={gf.resultsData.coins} xpEarned={gf.resultsData.xp} durationSeconds={gf.resultsData.duration} onPlayAgain={() => { setLocalSeed(Math.floor(100000 + Math.random() * 899999)); setRound(1); setScore(0); gf.resetTimer(); }} onExit={onBack} />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0D18', padding: 14, alignItems: 'center' },
  sub: { color: theme.textSecondary, fontSize: 13, fontWeight: '700', marginVertical: 10, textAlign: 'center' },
  card: { backgroundColor: theme.surfaceElevated, padding: 14, borderRadius: 24, gap: 8, marginVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  numInput: { width: 48, height: 48, borderRadius: 10, backgroundColor: theme.cardBorder, color: '#FFFFFF', textAlign: 'center', fontWeight: '900', fontSize: 18 },
  givenInput: { backgroundColor: theme.surfaceElevated, color: theme.info },
  op: { width: 14, color: theme.textSecondary, fontWeight: '900', fontSize: 16, textAlign: 'center' },
  rowTarget: { width: 48, color: theme.textPrimary, fontWeight: '900', fontSize: 16, textAlign: 'left', paddingLeft: 4 },
  colTarget: { width: 48, color: theme.primary, fontWeight: '800', textAlign: 'center' },
  primaryBtn: { backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14, marginTop: 12 },
  primaryBtnText: { color: '#052E16', fontWeight: '900', fontSize: 15 },
  gridBtn: { width: 52, height: 52, borderRadius: 12, backgroundColor: theme.cardBorder, alignItems: 'center', justifyContent: 'center' },
  gridBtnActive: { backgroundColor: '#0EA5E9' },
  gridBtnDone: { backgroundColor: '#065F46', opacity: 0.6 },
  gridBtnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 16 },
  wrapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 10 },
  chainRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginVertical: 8 },
  chip: { backgroundColor: '#312E81', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  chipText: { color: '#FFFFFF', fontWeight: '900' },
  optBtn: { backgroundColor: theme.cardBorder, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  optText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  promptBox: { width: '100%', backgroundColor: theme.surfaceElevated, padding: 20, borderRadius: 18, marginVertical: 14, borderWidth: 1, borderColor: theme.cardBorder },
  promptText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', textAlign: 'center', lineHeight: 26 },
  optGrid: { width: '100%', gap: 10 },
  drillOpt: { backgroundColor: theme.cardBorder, padding: 16, borderRadius: 14, alignItems: 'center' },
});
