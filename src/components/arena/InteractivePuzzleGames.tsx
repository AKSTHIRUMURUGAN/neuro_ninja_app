import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { PauseOverlay } from './PauseOverlay';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32 } from '../../services/games/engines/seeded-rng';
import {
  generateLogicGridPuzzle,
  generatePatchesPuzzle,
} from '../../services/games/engines/puzzle-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface InteractiveGameProps {
  onBack: () => void;
  seed?: number;
  level?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

const PATCH_PALETTE = [
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#0891B2',
  '#DC2626',
  '#65A30D',
  '#EA580C',
];

/* 1. PATCHES (SHIKAKU RECTANGLE PARTITION) */
export function PatchesArenaGame({
  onBack,
  seed,
  level = 15,
  playerLabel,
  onMatchFinish,
}: InteractiveGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generatePatchesPuzzle(activeSeed, level), [activeSeed, level]);
  const N = puzzle.size;

  const [grid, setGrid] = useState<number[][]>(() =>
    Array.from({ length: N }, () => Array(N).fill(-1))
  );
  const [activeClueId, setActiveClueId] = useState<number>(() => puzzle.clues[0]?.id ?? 0);
  const [finished, setFinished] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    outcome: 'win' | 'loss';
    subtitle?: string;
  }>({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0, outcome: 'win' });

  const finishRef = useRef<(won: boolean) => void>(() => {});
  const timer = useGameTimer({
    mode: 'countdown',
    initialSeconds: 150,
    active: !finished,
    allowPause: !onMatchFinish,
    onExpire: () => finishRef.current(false),
  });

  const finishGame = useCallback(async (won: boolean) => {
    if (finished) return;
    setFinished(true);
    const duration = Math.max(1, timer.elapsedRef.current);
    const score = won ? Math.max(300, 600 + timer.secondsRef.current * 4) : 100;
    const stars = won ? (timer.secondsRef.current > 60 ? 3 : 2) : 0;
    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }
    const res = await arenaEngine.recordScore('patches', score, stars, 'medium', duration);
    setResultsData({
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome: won ? 'win' : 'loss',
      subtitle: won ? 'Every patch forms an exact rectangle!' : 'Time expired before completing all patches.',
    });
    setShowResults(true);
  }, [finished, onMatchFinish, timer.elapsedRef, timer.secondsRef]);

  useEffect(() => {
    finishRef.current = finishGame;
  }, [finishGame]);

  const clueMap = useMemo(() => {
    const map = new Map<string, typeof puzzle.clues[number]>();
    for (const cl of puzzle.clues) map.set(`${cl.r}-${cl.c}`, cl);
    return map;
  }, [puzzle]);

  const countsById = useMemo(() => {
    const counts: Record<number, number> = {};
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const id = grid[r]?.[c] ?? -1;
        if (id >= 0) counts[id] = (counts[id] || 0) + 1;
      }
    }
    return counts;
  }, [grid, N]);

  const isSolved = useMemo(() => {
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if ((grid[r]?.[c] ?? -1) < 0) return false;
      }
    }
    for (const cl of puzzle.clues) {
      const cells: [number, number][] = [];
      let minR = N, maxR = -1, minC = N, maxC = -1;
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (grid[r][c] === cl.id) {
            cells.push([r, c]);
            if (r < minR) minR = r;
            if (r > maxR) maxR = r;
            if (c < minC) minC = c;
            if (c > maxC) maxC = c;
          }
        }
      }
      if (cells.length !== cl.area) return false;
      if ((maxR - minR + 1) * (maxC - minC + 1) !== cl.area) return false;
      if (grid[cl.r][cl.c] !== cl.id) return false;
    }
    return true;
  }, [grid, N, puzzle.clues]);

  useEffect(() => {
    if (!finished && isSolved) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const t = setTimeout(() => void finishGame(true), 40);
      return () => clearTimeout(t);
    }
  }, [finished, isSolved, finishGame]);

  const tapCell = (r: number, c: number) => {
    if (finished || timer.isPaused) return;
    const clueHere = clueMap.get(`${r}-${c}`);
    if (clueHere && clueHere.id !== activeClueId && grid[r][c] !== clueHere.id) {
      setActiveClueId(clueHere.id);
    }
    const targetId = clueHere ? clueHere.id : activeClueId;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGrid((prev) =>
      prev.map((row, ri) =>
        row.map((v, ci) => (ri === r && ci === c ? (v === targetId ? -1 : targetId) : v))
      )
    );
  };

  const restart = () => {
    const nextSeed = seed ?? Math.floor(100000 + Math.random() * 899999);
    const nextPuzzle = generatePatchesPuzzle(nextSeed, level);
    if (!seed) setLocalSeed(nextSeed);
    setGrid(Array.from({ length: nextPuzzle.size }, () => Array(nextPuzzle.size).fill(-1)));
    setActiveClueId(nextPuzzle.clues[0]?.id ?? 0);
    timer.reset(150);
    setFinished(false);
    setShowResults(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GameHUD
        title={playerLabel ? `PATCHES (${playerLabel})` : 'PATCHES 🧩'}
        score={Object.values(countsById).reduce((a, b) => a + b * 25, 0)}
        timeLeft={timer.seconds}
        combo={puzzle.clues.length}
        onRestart={restart}
        onPause={!onMatchFinish ? timer.pause : undefined}
      />
      <Text style={styles.sub}>
        Select a clue chip below, then tap cells to build a rectangle of that exact area.
      </Text>

      <View style={styles.chipRow}>
        {puzzle.clues.map((cl) => {
          const color = PATCH_PALETTE[cl.colorIndex % PATCH_PALETTE.length];
          const curCount = countsById[cl.id] || 0;
          const active = activeClueId === cl.id;
          return (
            <TouchableOpacity
              key={cl.id}
              onPress={() => setActiveClueId(cl.id)}
              style={[
                styles.clueChip,
                { borderColor: color, backgroundColor: active ? color : '#111827' },
              ]}
            >
              <Text style={[styles.clueChipText, active && { color: '#FFFFFF' }]}>
                Area {cl.area} ({curCount}/{cl.area})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.boardCard}>
        {grid.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((cellId, c) => {
              const clue = clueMap.get(`${r}-${c}`);
              const fillClue = cellId >= 0 ? puzzle.clues.find((x) => x.id === cellId) : undefined;
              const bg = fillClue
                ? PATCH_PALETTE[fillClue.colorIndex % PATCH_PALETTE.length]
                : '#0F172A';
              const cellSize = N >= 6 ? 46 : N === 5 ? 54 : 66;
              return (
                <TouchableOpacity
                  key={c}
                  onPress={() => tapCell(r, c)}
                  style={[
                    styles.patchCell,
                    { width: cellSize, height: cellSize, backgroundColor: bg },
                    clue && activeClueId === clue.id && styles.patchCellActiveClue,
                  ]}
                >
                  {clue ? (
                    <Text style={styles.patchClueNum}>{clue.area}</Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Patches"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        title="Patches 🧩"
        outcome={resultsData.outcome}
        subtitle={resultsData.subtitle}
        score={resultsData.score}
        stars={resultsData.stars}
        coinsEarned={resultsData.coins}
        xpEarned={resultsData.xp}
        durationSeconds={resultsData.duration}
        onPlayAgain={restart}
        onExit={onBack}
      />
    </ScrollView>
  );
}

/* 2. LOGIC GRID (INTERACTIVE EINSTEIN MATRIX) */
type MarkState = 'empty' | 'yes' | 'no';

export function LogicGridArenaGame({
  onBack,
  seed,
  level = 15,
  playerLabel,
  onMatchFinish,
}: InteractiveGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => generateLogicGridPuzzle(activeSeed, level), [activeSeed, level]);

  const [bGrid, setBGrid] = useState<MarkState[][]>(() =>
    Array.from({ length: 3 }, () => Array(3).fill('empty'))
  );
  const [cGrid, setCGrid] = useState<MarkState[][]>(() =>
    Array.from({ length: 3 }, () => Array(3).fill('empty'))
  );
  const [finished, setFinished] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    outcome: 'win' | 'loss';
    subtitle?: string;
  }>({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0, outcome: 'win' });

  const finishRef = useRef<(won: boolean) => void>(() => {});
  const timer = useGameTimer({
    mode: 'countdown',
    initialSeconds: 180,
    active: !finished,
    allowPause: !onMatchFinish,
    onExpire: () => finishRef.current(false),
  });

  const finishGame = useCallback(async (won: boolean) => {
    if (finished) return;
    setFinished(true);
    const duration = Math.max(1, timer.elapsedRef.current);
    const score = won ? Math.max(350, 700 + timer.secondsRef.current * 3) : 100;
    const stars = won ? (timer.secondsRef.current > 80 ? 3 : 2) : 0;
    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }
    const res = await arenaEngine.recordScore('logic-grid', score, stars, 'medium', duration);
    setResultsData({
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome: won ? 'win' : 'loss',
      subtitle: won ? 'All clues deduced accurately!' : 'Time expired before solving the grid.',
    });
    setShowResults(true);
  }, [finished, onMatchFinish, timer.elapsedRef, timer.secondsRef]);

  useEffect(() => {
    finishRef.current = finishGame;
  }, [finishGame]);

  const cycleCell = (which: 'b' | 'c', r: number, c: number) => {
    if (finished || timer.isPaused) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const updater = (prev: MarkState[][]) =>
      prev.map((row, ri) =>
        row.map((val, ci) =>
          ri === r && ci === c ? (val === 'empty' ? 'yes' : val === 'yes' ? 'no' : 'empty') : val
        )
      );
    if (which === 'b') setBGrid(updater);
    else setCGrid(updater);
  };

  useEffect(() => {
    if (finished) return;
    const validB = [0, 1, 2].every(
      (i) => bGrid[i][puzzle.solution[i].b] === 'yes' && bGrid[i].filter((v) => v === 'yes').length === 1
    );
    const validC = [0, 1, 2].every(
      (i) => cGrid[i][puzzle.solution[i].c] === 'yes' && cGrid[i].filter((v) => v === 'yes').length === 1
    );
    if (validB && validC) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const t = setTimeout(() => void finishGame(true), 40);
      return () => clearTimeout(t);
    }
  }, [bGrid, cGrid, puzzle.solution, finished, finishGame]);

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setBGrid(Array.from({ length: 3 }, () => Array(3).fill('empty')));
    setCGrid(Array.from({ length: 3 }, () => Array(3).fill('empty')));
    timer.reset(180);
    setFinished(false);
    setShowResults(false);
  };

  const renderMatrix = (label: string, colLabels: string[], gridState: MarkState[][], which: 'b' | 'c') => (
    <View style={styles.matrixCard}>
      <Text style={styles.matrixTitle}>{puzzle.categories[0]} × {label}</Text>
      <View style={styles.matrixRow}>
        <View style={styles.matrixCorner} />
        {colLabels.map((lbl) => (
          <Text key={lbl} style={styles.matrixColHead} numberOfLines={1}>{lbl}</Text>
        ))}
      </View>
      {puzzle.items[0].map((name, r) => (
        <View key={name} style={styles.matrixRow}>
          <Text style={styles.matrixRowHead} numberOfLines={1}>{name}</Text>
          {colLabels.map((_, c) => {
            const st = gridState[r][c];
            return (
              <TouchableOpacity
                key={c}
                onPress={() => cycleCell(which, r, c)}
                style={[
                  styles.matrixCell,
                  st === 'yes' && styles.matrixYes,
                  st === 'no' && styles.matrixNo,
                ]}
              >
                <Text style={styles.matrixMark}>{st === 'yes' ? '✓' : st === 'no' ? '✕' : ''}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GameHUD
        title={playerLabel ? `LOGIC GRID (${playerLabel})` : 'LOGIC GRID 🧠'}
        score={0}
        timeLeft={timer.seconds}
        combo={4}
        onRestart={restart}
        onPause={!onMatchFinish ? timer.pause : undefined}
      />

      <View style={styles.cluesCard}>
        {puzzle.clues.map((clue, i) => (
          <Text key={i} style={styles.clueLine}>• {clue}</Text>
        ))}
      </View>

      {renderMatrix(puzzle.categories[1], puzzle.items[1], bGrid, 'b')}
      {renderMatrix(puzzle.categories[2], puzzle.items[2], cGrid, 'c')}

      <Text style={styles.sub}>Tap cell: ✓ (match) → ✕ (eliminate) → clear</Text>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Logic Grid"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        title="Logic Grid 🧠"
        outcome={resultsData.outcome}
        subtitle={resultsData.subtitle}
        score={resultsData.score}
        stars={resultsData.stars}
        coinsEarned={resultsData.coins}
        xpEarned={resultsData.xp}
        durationSeconds={resultsData.duration}
        onPlayAgain={restart}
        onExit={onBack}
      />
    </ScrollView>
  );
}

/* 3. KENKEN 4x4 ARITHMETIC CAGE LATIN SQUARE */
interface KenKenCage {
  id: number;
  cells: [number, number][];
  target: number;
  op: '+' | '-' | '×' | '';
  color: string;
}

function buildSeededKenKen(seed: number) {
  const N = 4;
  const rng = mulberry32(seed);
  const base = Array.from({ length: N }, (_, r) =>
    Array.from({ length: N }, (_, c) => ((r + c) % N) + 1)
  );
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  const visited = Array.from({ length: N }, () => Array(N).fill(false));
  const cages: KenKenCage[] = [];
  const colors = ['#1E293B', '#1E3A5F', '#14532D', '#4C1D95', '#7C2D12', '#134E4A', '#701A75', '#3F6212'];
  let id = 0;

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (visited[r][c]) continue;
      visited[r][c] = true;
      const cells: [number, number][] = [[r, c]];
      if (c + 1 < N && !visited[r][c + 1] && rng() < 0.55) {
        visited[r][c + 1] = true;
        cells.push([r, c + 1]);
      } else if (r + 1 < N && !visited[r + 1][c] && rng() < 0.7) {
        visited[r + 1][c] = true;
        cells.push([r + 1, c]);
      }
      const vals = cells.map(([rr, cc]) => base[rr][cc]);
      let target = vals[0];
      let op: KenKenCage['op'] = '';
      if (vals.length === 2) {
        const useMul = rng() < 0.4;
        if (useMul) {
          target = vals[0] * vals[1];
          op = '×';
        } else if (rng() < 0.5) {
          target = vals[0] + vals[1];
          op = '+';
        } else {
          target = Math.abs(vals[0] - vals[1]);
          op = '-';
        }
      }
      cages.push({ id, cells, target, op, color: colors[id % colors.length] });
      id++;
    }
  }
  return { size: N, solution: base, cages };
}

export function KenKenArenaGame({
  onBack,
  seed,
  playerLabel,
  onMatchFinish,
}: InteractiveGameProps) {
  const styles = useThemedStyles(createStyles);
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzle = useMemo(() => buildSeededKenKen(activeSeed), [activeSeed]);
  const N = puzzle.size;

  const [grid, setGrid] = useState<number[][]>(() => Array.from({ length: N }, () => Array(N).fill(0)));
  const [selected, setSelected] = useState<[number, number] | null>([0, 0]);
  const [finished, setFinished] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    outcome: 'win' | 'loss';
    subtitle?: string;
  }>({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0, outcome: 'win' });

  const finishRef = useRef<(won: boolean) => void>(() => {});
  const timer = useGameTimer({
    mode: 'countdown',
    initialSeconds: 180,
    active: !finished,
    allowPause: !onMatchFinish,
    onExpire: () => finishRef.current(false),
  });

  const finishGame = useCallback(async (won: boolean) => {
    if (finished) return;
    setFinished(true);
    const duration = Math.max(1, timer.elapsedRef.current);
    const score = won ? Math.max(350, 750 + timer.secondsRef.current * 3) : 100;
    const stars = won ? (timer.secondsRef.current > 80 ? 3 : 2) : 0;
    if (onMatchFinish) {
      onMatchFinish(score, duration);
      return;
    }
    const res = await arenaEngine.recordScore('kenken', score, stars, 'medium', duration);
    setResultsData({
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome: won ? 'win' : 'loss',
      subtitle: won ? 'Every cage and Latin square rule satisfied!' : 'Time expired before solving KenKen.',
    });
    setShowResults(true);
  }, [finished, onMatchFinish, timer.elapsedRef, timer.secondsRef]);

  useEffect(() => {
    finishRef.current = finishGame;
  }, [finishGame]);

  const cageByCell = useMemo(() => {
    const map = new Map<string, { cage: KenKenCage; isAnchor: boolean }>();
    for (const cage of puzzle.cages) {
      cage.cells.forEach(([r, c], idx) => {
        map.set(`${r}-${c}`, { cage, isAnchor: idx === 0 });
      });
    }
    return map;
  }, [puzzle.cages]);

  const isSolved = useMemo(() => {
    for (let r = 0; r < N; r++) {
      const rSet = new Set(grid[r]);
      if (rSet.size !== N || rSet.has(0)) return false;
      const cSet = new Set(grid.map((row) => row[r]));
      if (cSet.size !== N || cSet.has(0)) return false;
    }
    for (const cage of puzzle.cages) {
      const vals = cage.cells.map(([r, c]) => grid[r][c]);
      if (cage.op === '' && vals[0] !== cage.target) return false;
      if (cage.op === '+' && vals.reduce((a, b) => a + b, 0) !== cage.target) return false;
      if (cage.op === '×' && vals.reduce((a, b) => a * b, 1) !== cage.target) return false;
      if (cage.op === '-' && Math.abs(vals[0] - vals[1]) !== cage.target) return false;
    }
    return true;
  }, [grid, N, puzzle.cages]);

  useEffect(() => {
    if (!finished && isSolved) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const t = setTimeout(() => void finishGame(true), 40);
      return () => clearTimeout(t);
    }
  }, [finished, isSolved, finishGame]);

  const setDigit = (num: number) => {
    if (!selected || finished || timer.isPaused) return;
    const [r, c] = selected;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGrid((prev) => prev.map((row, ri) => row.map((v, ci) => (ri === r && ci === c ? num : v))));
  };

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setGrid(Array.from({ length: N }, () => Array(N).fill(0)));
    setSelected([0, 0]);
    timer.reset(180);
    setFinished(false);
    setShowResults(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GameHUD
        title={playerLabel ? `KENKEN (${playerLabel})` : 'KENKEN 4×4 ➕'}
        score={grid.flat().filter((v) => v > 0).length * 40}
        timeLeft={timer.seconds}
        combo={puzzle.cages.length}
        onRestart={restart}
        onPause={!onMatchFinish ? timer.pause : undefined}
      />
      <Text style={styles.sub}>Fill 1–4 once per row & column. Match each cage target!</Text>

      <View style={styles.boardCard}>
        {grid.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((val, c) => {
              const info = cageByCell.get(`${r}-${c}`);
              const isSel = selected?.[0] === r && selected?.[1] === c;
              return (
                <TouchableOpacity
                  key={c}
                  onPress={() => setSelected([r, c])}
                  style={[
                    styles.kenCell,
                    { backgroundColor: info?.cage.color ?? '#1E293B' },
                    isSel && styles.kenCellSelected,
                  ]}
                >
                  {info?.isAnchor ? (
                    <Text style={styles.cageLabel}>
                      {info.cage.target}{info.cage.op}
                    </Text>
                  ) : null}
                  <Text style={styles.kenVal}>{val > 0 ? val : ''}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.numRow}>
        {[1, 2, 3, 4, 0].map((n) => (
          <TouchableOpacity key={n} style={styles.numBtn} onPress={() => setDigit(n)}>
            <Text style={styles.numBtnText}>{n === 0 ? '⌫' : n}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="KenKen 4×4"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        title="KenKen 4×4 ➕"
        outcome={resultsData.outcome}
        subtitle={resultsData.subtitle}
        score={resultsData.score}
        stars={resultsData.stars}
        coinsEarned={resultsData.coins}
        xpEarned={resultsData.xp}
        durationSeconds={resultsData.duration}
        onPlayAgain={restart}
        onExit={onBack}
      />
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#0A0D18', padding: 14, alignItems: 'center' },
  sub: { color: theme.textSecondary, fontSize: 12, fontWeight: '700', marginVertical: 8, textAlign: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginBottom: 10 },
  clueChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1.5 },
  clueChipText: { color: theme.textPrimary, fontSize: 11, fontWeight: '800' },
  boardCard: { backgroundColor: theme.surfaceElevated, padding: 10, borderRadius: 24, gap: 4, marginVertical: 8 },
  row: { flexDirection: 'row', gap: 4 },
  patchCell: { borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#334155' },
  patchCellActiveClue: { borderWidth: 2.5, borderColor: '#FFFFFF' },
  patchClueNum: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  cluesCard: { width: '100%', backgroundColor: theme.surfaceElevated, borderRadius: 24, padding: 12, gap: 4, marginBottom: 10, borderWidth: 1, borderColor: theme.cardBorder },
  clueLine: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  matrixCard: { width: '100%', backgroundColor: theme.surfaceElevated, borderRadius: 24, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: theme.cardBorder },
  matrixTitle: { color: theme.info, fontSize: 12, fontWeight: '900', marginBottom: 6 },
  matrixRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  matrixCorner: { width: 64 },
  matrixColHead: { flex: 1, color: theme.textSecondary, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  matrixRowHead: { width: 64, color: theme.textPrimary, fontSize: 11, fontWeight: '800' },
  matrixCell: { flex: 1, height: 36, borderRadius: 8, backgroundColor: theme.cardBorder, alignItems: 'center', justifyContent: 'center' },
  matrixYes: { backgroundColor: '#065F46', borderWidth: 1.5, borderColor: theme.primary },
  matrixNo: { backgroundColor: '#450A0A', borderWidth: 1, borderColor: theme.danger },
  matrixMark: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  kenCell: { width: 68, height: 68, borderRadius: 10, borderWidth: 1.5, borderColor: theme.textMuted, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  kenCellSelected: { borderColor: theme.primary, borderWidth: 2.5 },
  cageLabel: { position: 'absolute', top: 4, left: 6, color: '#93C5FD', fontSize: 11, fontWeight: '900' },
  kenVal: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  numRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  numBtn: { width: 52, height: 50, borderRadius: 12, backgroundColor: theme.cardBorder, alignItems: 'center', justifyContent: 'center' },
  numBtnText: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
});
