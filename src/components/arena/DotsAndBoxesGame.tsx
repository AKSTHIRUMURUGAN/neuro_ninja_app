import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { PauseOverlay } from './PauseOverlay';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import { dotsBoxesAiMove } from '../../services/games/engines/arcade-generators';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface DotsAndBoxesGameProps {
  onBack: () => void;
  playerLabel?: string;
  p1Name?: string;
  p2Name?: string;
  remoteBoard?: {
    size: number;
    hEdges: number[][];
    vEdges: number[][];
    boxes: number[][];
    scores: number[];
    turn: number;
  };
  localPlayerSlot?: number;
  onTurnMove?: (payload: { orientation: 'h' | 'v'; r: number; c: number }) => void;
}

export function DotsAndBoxesGame({
  onBack,
  playerLabel,
  p1Name = 'You',
  p2Name = 'Opponent',
  remoteBoard,
  localPlayerSlot = 0,
  onTurnMove,
}: DotsAndBoxesGameProps) {
  const styles = useThemedStyles(createStyles);
  const size = remoteBoard?.size ?? 4;
  const isRemote = Boolean(remoteBoard && onTurnMove);

  const [hEdges, setHEdges] = useState<number[][]>(() =>
    Array.from({ length: size + 1 }, () => Array(size).fill(0))
  );
  const [vEdges, setVEdges] = useState<number[][]>(() =>
    Array.from({ length: size }, () => Array(size + 1).fill(0))
  );
  const [boxes, setBoxes] = useState<number[][]>(() =>
    Array.from({ length: size }, () => Array(size).fill(0))
  );
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [matchEnded, setMatchEnded] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState<{
    score: number;
    stars: number;
    coins: number;
    xp: number;
    duration: number;
    outcome: 'win' | 'loss' | 'draw';
    subtitle?: string;
  }>({ score: 0, stars: 1, coins: 0, xp: 0, duration: 0, outcome: 'win' });

  const timer = useGameTimer({
    mode: 'stopwatch',
    initialSeconds: 0,
    active: !matchEnded && !isRemote,
    allowPause: !isRemote,
  });

  const activeH = remoteBoard?.hEdges ?? hEdges;
  const activeV = remoteBoard?.vEdges ?? vEdges;
  const activeBoxes = remoteBoard?.boxes ?? boxes;
  const activeScores = remoteBoard?.scores ?? scores;
  const activeTurn = remoteBoard ? remoteBoard.turn : turn;
  const isMyTurn = isRemote ? activeTurn === localPlayerSlot : turn === 0;

  const finishMatch = useCallback(async (pScore: number, aiScore: number) => {
    setMatchEnded(true);
    const duration = Math.max(1, timer.elapsedRef.current);
    const outcome: 'win' | 'loss' | 'draw' = pScore > aiScore ? 'win' : pScore === aiScore ? 'draw' : 'loss';
    const score = pScore * 100 + (outcome === 'win' ? 400 : outcome === 'draw' ? 150 : 0);
    const stars = outcome === 'win' ? 3 : outcome === 'draw' ? 2 : 0;
    const res = await arenaEngine.recordScore('dots-and-boxes', score, stars, 'medium', duration);
    setResultsData({
      score,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome,
      subtitle: `Final boxes: You ${pScore} — ${aiScore} Opponent`,
    });
    setShowResults(true);
  }, [timer.elapsedRef]);

  const applyLocalMove = (
    orientation: 'h' | 'v',
    r: number,
    c: number,
    who: 0 | 1,
    curH: number[][],
    curV: number[][],
    curB: number[][],
    curS: [number, number]
  ) => {
    const nh = curH.map((row) => [...row]);
    const nv = curV.map((row) => [...row]);
    const nb = curB.map((row) => [...row]);
    const ns: [number, number] = [curS[0], curS[1]];
    const token = who + 1;

    if (orientation === 'h') nh[r][c] = token;
    else nv[r][c] = token;

    let claimed = 0;
    for (let br = 0; br < size; br++) {
      for (let bc = 0; bc < size; bc++) {
        if (
          nb[br][bc] === 0 &&
          nh[br][bc] &&
          nh[br + 1][bc] &&
          nv[br][bc] &&
          nv[br][bc + 1]
        ) {
          nb[br][bc] = token;
          ns[who] += 1;
          claimed += 1;
        }
      }
    }
    return { nh, nv, nb, ns, claimed };
  };

  const handleEdgeTap = (orientation: 'h' | 'v', r: number, c: number) => {
    if (!isMyTurn || matchEnded || timer.isPaused) return;
    if (orientation === 'h' && activeH[r][c] !== 0) return;
    if (orientation === 'v' && activeV[r][c] !== 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (isRemote && onTurnMove) {
      onTurnMove({ orientation, r, c });
      return;
    }

    const step = applyLocalMove(orientation, r, c, 0, hEdges, vEdges, boxes, scores);
    setHEdges(step.nh);
    setVEdges(step.nv);
    setBoxes(step.nb);
    setScores(step.ns);

    if (step.ns[0] + step.ns[1] >= size * size) {
      void finishMatch(step.ns[0], step.ns[1]);
      return;
    }
    if (step.claimed > 0) return; // bonus turn!

    setTurn(1);
    setTimeout(() => {
      let curH = step.nh;
      let curV = step.nv;
      let curB = step.nb;
      let curS = step.ns;
      // AI plays until it stops capturing boxes
      while (curS[0] + curS[1] < size * size) {
        const aiMove = dotsBoxesAiMove(curH, curV, size);
        if (!aiMove) break;
        const aiStep = applyLocalMove(aiMove.orientation, aiMove.r, aiMove.c, 1, curH, curV, curB, curS);
        curH = aiStep.nh;
        curV = aiStep.nv;
        curB = aiStep.nb;
        curS = aiStep.ns;
        if (aiStep.claimed === 0) break;
      }
      setHEdges(curH);
      setVEdges(curV);
      setBoxes(curB);
      setScores(curS);
      if (curS[0] + curS[1] >= size * size) {
        void finishMatch(curS[0], curS[1]);
        return;
      }
      setTurn(0);
    }, 300);
  };

  const restart = () => {
    setHEdges(Array.from({ length: size + 1 }, () => Array(size).fill(0)));
    setVEdges(Array.from({ length: size }, () => Array(size + 1).fill(0)));
    setBoxes(Array.from({ length: size }, () => Array(size).fill(0)));
    setScores([0, 0]);
    setTurn(0);
    setMatchEnded(false);
    timer.reset(0);
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `DOTS & BOXES (${playerLabel})` : 'DOTS & BOXES 🟦'}
        score={activeScores[0] * 100}
        timeLeft={timer.seconds}
        timerMode="stopwatch"
        combo={activeScores[0]}
        onRestart={isRemote ? undefined : restart}
        onPause={!isRemote ? timer.pause : undefined}
      />

      <Text style={styles.scoreLine}>
        {p1Name}: {activeScores[0]}  •  {p2Name}: {activeScores[1]}  ({isMyTurn ? 'Your Turn' : 'Wait...'})
      </Text>

      <View style={styles.board}>
        {Array.from({ length: size + 1 }).map((_, r) => (
          <View key={r}>
            <View style={styles.hRow}>
              {Array.from({ length: size }).map((__, c) => (
                <View key={c} style={styles.hCell}>
                  <View style={styles.dot} />
                  <TouchableOpacity
                    style={[
                      styles.hEdge,
                      activeH[r][c] === 1 && styles.edgeP1,
                      activeH[r][c] === 2 && styles.edgeP2,
                    ]}
                    onPress={() => handleEdgeTap('h', r, c)}
                  />
                </View>
              ))}
              <View style={styles.dot} />
            </View>
            {r < size && (
              <View style={styles.vRow}>
                {Array.from({ length: size }).map((__, c) => (
                  <View key={c} style={styles.vCell}>
                    <TouchableOpacity
                      style={[
                        styles.vEdge,
                        activeV[r][c] === 1 && styles.edgeP1,
                        activeV[r][c] === 2 && styles.edgeP2,
                      ]}
                      onPress={() => handleEdgeTap('v', r, c)}
                    />
                    <View
                      style={[
                        styles.box,
                        activeBoxes[r][c] === 1 && styles.boxP1,
                        activeBoxes[r][c] === 2 && styles.boxP2,
                      ]}
                    />
                  </View>
                ))}
                <TouchableOpacity
                  style={[
                    styles.vEdge,
                    activeV[r][size] === 1 && styles.edgeP1,
                    activeV[r][size] === 2 && styles.edgeP2,
                  ]}
                  onPress={() => handleEdgeTap('v', r, size)}
                />
              </View>
            )}
          </View>
        ))}
      </View>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Dots & Boxes"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        title="Dots & Boxes 🟦"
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
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0D18', padding: 14, alignItems: 'center' },
  scoreLine: { color: theme.textPrimary, fontSize: 14, fontWeight: '800', marginVertical: 12 },
  board: { padding: 16, borderRadius: 16, backgroundColor: theme.glassSurface ?? theme.surfaceElevated },
  hRow: { flexDirection: 'row', alignItems: 'center' },
  hCell: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: theme.textPrimary },
  hEdge: { width: 52, height: 10, borderRadius: 5, backgroundColor: theme.cardBorder, marginHorizontal: 2 },
  vRow: { flexDirection: 'row', alignItems: 'center' },
  vCell: { flexDirection: 'row', alignItems: 'center' },
  vEdge: { width: 10, height: 52, borderRadius: 5, backgroundColor: theme.cardBorder, marginVertical: 2 },
  box: { width: 52, height: 52, marginHorizontal: 3, borderRadius: 6, backgroundColor: 'transparent' },
  edgeP1: { backgroundColor: theme.info },
  edgeP2: { backgroundColor: theme.warning },
  boxP1: { backgroundColor: 'rgba(56, 189, 248, 0.35)' },
  boxP2: { backgroundColor: 'rgba(245, 158, 11, 0.35)' },
});
