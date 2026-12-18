import React, { useCallback, useMemo, useState } from 'react';
import { PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { PauseOverlay } from './PauseOverlay';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32 } from '../../services/games/seeded-rng';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface Tile1024GameProps {
  onBack: () => void;
  seed?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

type Direction = 'up' | 'down' | 'left' | 'right';

const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  0: { bg: '#0B1220', fg: '#64748B' },
  2: { bg: '#1E293B', fg: '#F8FAFC' },
  4: { bg: '#1E3A5F', fg: '#E0F2FE' },
  8: { bg: '#0F766E', fg: '#CCFBF1' },
  16: { bg: '#059669', fg: '#FFFFFF' },
  32: { bg: '#D97706', fg: '#FFFFFF' },
  64: { bg: '#EA580C', fg: '#FFFFFF' },
  128: { bg: '#DB2777', fg: '#FFFFFF' },
  256: { bg: '#7C3AED', fg: '#FFFFFF' },
  512: { bg: '#4F46E5', fg: '#FFFFFF' },
  1024: { bg: '#00E699', fg: '#070A11' },
  2048: { bg: '#FACC15', fg: '#070A11' },
};

function spawnTile(grid: number[][], rng: () => number): number[][] {
  const empty: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(rng() * empty.length)];
  const next = grid.map((row) => [...row]);
  next[r][c] = rng() < 0.85 ? 2 : 4;
  return next;
}

function slideRowLeft(row: number[]): { row: number[]; gained: number } {
  const nonZero = row.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

function rotateCW(grid: number[][]): number[][] {
  return grid[0].map((_, c) => grid.map((row) => row[c]).reverse());
}

function moveGrid(grid: number[][], dir: Direction): { grid: number[][]; gained: number; moved: boolean } {
  let work = grid.map((r) => [...r]);
  const rotations = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
  for (let i = 0; i < rotations; i++) work = rotateCW(work);

  let gained = 0;
  work = work.map((row) => {
    const res = slideRowLeft(row);
    gained += res.gained;
    return res.row;
  });

  for (let i = 0; i < (4 - rotations) % 4; i++) work = rotateCW(work);

  const moved = work.some((row, r) => row.some((v, c) => v !== grid[r][c]));
  return { grid: work, gained, moved };
}

function hasAnyMove(grid: number[][]): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (r + 1 < 4 && grid[r][c] === grid[r + 1][c]) return true;
      if (c + 1 < 4 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

function buildInitialGrid(seed: number): number[][] {
  const rng = mulberry32(seed);
  let g = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  g = spawnTile(g, rng);
  g = spawnTile(g, rng);
  return g;
}

export function Tile1024Game({
  onBack,
  seed = 204801,
  playerLabel,
  onMatchFinish,
}: Tile1024GameProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [grid, setGrid] = useState<number[][]>(() => buildInitialGrid(seed));
  const [moveStep, setMoveStep] = useState(1);
  const [prevState, setPrevState] = useState<{ grid: number[][]; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [resultsData, setResultsData] = useState<{
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    outcome: 'win' | 'loss';
    subtitle?: string;
  }>({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0, outcome: 'win' });

  const timer = useGameTimer({
    mode: 'stopwatch',
    initialSeconds: 0,
    active: !finished,
    allowPause: !onMatchFinish,
  });

  const maxTile = useMemo(() => Math.max(...grid.flat()), [grid]);

  const endGame = useCallback(
    async (finalScore: number, topTile: number, reachedTarget = false) => {
      if (finished) return;
      setFinished(true);
      const elapsed = Math.max(1, timer.elapsedRef.current);
      if (onMatchFinish) {
        onMatchFinish(finalScore, elapsed);
        return;
      }
      const won = reachedTarget || topTile >= 1024;
      const stars = topTile >= 1024 ? 3 : topTile >= 256 ? 2 : 1;
      const res = await arenaEngine.recordScore('tile-1024', finalScore, stars, 'medium', elapsed);
      setResultsData({
        score: finalScore,
        stars,
        coins: res.coinsEarned,
        xp: res.xpEarned,
        duration: elapsed,
        outcome: won ? 'win' : 'loss',
        subtitle: won ? `Reached ${topTile} tile!` : `No more moves! Best tile: ${topTile}`,
      });
    },
    [finished, onMatchFinish, timer.elapsedRef]
  );

  const handleMove = useCallback(
    (dir: Direction) => {
      if (finished || timer.isPaused) return;
      const res = moveGrid(grid, dir);
      if (!res.moved) return;
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setPrevState({ grid: grid.map((r) => [...r]), score });
      const rng = mulberry32(seed + moveStep * 37);
      const withSpawn = spawnTile(res.grid, rng);
      const nextScore = score + res.gained;
      setGrid(withSpawn);
      setScore(nextScore);
      setMoveStep((s) => s + 1);

      const newMax = Math.max(...withSpawn.flat());
      if (newMax >= 1024 && maxTile < 1024) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      if (!hasAnyMove(withSpawn)) {
        void endGame(nextScore, newMax, newMax >= 1024);
      }
    },
    [finished, timer.isPaused, grid, score, seed, moveStep, maxTile, endGame]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 16 || Math.abs(g.dy) > 16,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > Math.abs(g.dy)) {
            handleMove(g.dx > 0 ? 'right' : 'left');
          } else {
            handleMove(g.dy > 0 ? 'down' : 'up');
          }
        },
      }),
    [handleMove]
  );

  return (
    <View style={styles.container}>
      <GameHUD
        score={score}
        timeLeft={timer.seconds}
        timerMode="stopwatch"
        combo={maxTile}
        title={playerLabel ? `${playerLabel} · Best Tile: ${maxTile}` : `1024 Merge · Peak: ${maxTile}`}
        onPause={!onMatchFinish ? timer.pause : undefined}
      />

      <View style={styles.board} {...panResponder.panHandlers}>
        {grid.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((val, c) => {
              const palette = TILE_COLORS[val] || { bg: '#FACC15', fg: '#070A11' };
              return (
                <View key={c} style={[styles.tile, { backgroundColor: palette.bg }]}>
                  {val > 0 ? (
                    <Text style={[styles.tileText, { color: palette.fg, fontSize: val >= 1024 ? 19 : 24 }]}>
                      {val}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.controlsRow}>
        <TouchableOpacity
          style={styles.toolBtn}
          disabled={!prevState}
          onPress={() => {
            if (!prevState) return;
            setGrid(prevState.grid);
            setScore(prevState.score);
            setPrevState(null);
          }}
        >
          <Ionicons name="arrow-undo" size={16} color="#38BDF8" />
          <Text style={styles.toolText}>Undo</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.toolBtn} onPress={() => void endGame(score, maxTile)}>
          <Ionicons name="flag-outline" size={16} color="#00E699" />
          <Text style={styles.toolText}>Finish &amp; Bank</Text>
        </TouchableOpacity>
      </View>

      {/* Tap D-pad fallback */}
      <View style={styles.dpad}>
        <TouchableOpacity style={styles.dpadBtn} onPress={() => handleMove('left')}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.dpadBtn} onPress={() => handleMove('up')}>
          <Ionicons name="arrow-up" size={20} color="#F8FAFC" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.dpadBtn} onPress={() => handleMove('down')}>
          <Ionicons name="arrow-down" size={20} color="#F8FAFC" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.dpadBtn} onPress={() => handleMove('right')}>
          <Ionicons name="arrow-forward" size={20} color="#F8FAFC" />
        </TouchableOpacity>
      </View>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="1024 / 2048 Merge"
        onResume={timer.resume}
        onRestart={() => {
          setGrid(buildInitialGrid(seed));
          setMoveStep(1);
          setScore(0);
          timer.reset(0);
          setPrevState(null);
          setFinished(false);
        }}
        onQuit={onBack}
      />

      {!onMatchFinish ? (
        <GameResultsModal
          visible={finished}
          title="1024 / 2048 Merge"
          outcome={resultsData.outcome}
          subtitle={resultsData.subtitle}
          score={resultsData.score}
          stars={resultsData.stars}
          coinsEarned={resultsData.coins}
          xpEarned={resultsData.xp}
          durationSeconds={resultsData.duration}
          onPlayAgain={() => {
            setGrid(buildInitialGrid(seed));
            setMoveStep(1);
            setScore(0);
            timer.reset(0);
            setPrevState(null);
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
  board: {
    backgroundColor: theme.surface,
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginVertical: 14,
    gap: 8,
  },
  row: { flexDirection: 'row', gap: 8 },
  tile: {
    width: 70,
    height: 70,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: { fontWeight: '900' },
  controlsRow: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: 310 },
  toolBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.surface,
    paddingVertical: 10,
    borderRadius: 10,
  },
  toolText: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
  dpad: { flexDirection: 'row', gap: 10, marginTop: 12 },
  dpadBtn: {
    width: 54,
    height: 44,
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
