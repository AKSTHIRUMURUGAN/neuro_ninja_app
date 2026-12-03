import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Chess, Square } from 'chess.js';
import * as Haptics from 'expo-haptics';
import { GameHUD } from './GameHUD';
import { GameResultsModal } from './GameResultsModal';
import { PauseOverlay } from './PauseOverlay';
import { useGameTimer } from '../../hooks/use-game-timer';
import { arenaEngine } from '../../services/games/arena-engine';
import { mulberry32, seededShuffle } from '../../services/games/engines/seeded-rng';

const TACTIC_PUZZLES = [
  { fen: '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', motif: 'Back-Rank Mate in 1', best: 'd1d8' },
  { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', motif: "Scholar's Mate in 1", best: 'h5f7' },
  { fen: '4r1k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', motif: 'Back-Rank Exchange Mate', best: 'e2e8' },
  { fen: 'r2qk2r/ppp2ppp/2n1bn2/3pp3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1', motif: 'Central Bishop Strike', best: 'e4d5' },
  { fen: '5rk1/pp3ppp/8/3N4/8/8/PP3PPP/4R1K1 w - - 0 1', motif: 'Knight Fork / Invasion', best: 'd5e7' },
  { fen: '6k1/5ppp/8/8/8/6N1/5PPP/6K1 w - - 0 1', motif: 'Knight Outpost Jump', best: 'g3f5' },
  { fen: '2r3k1/5ppp/8/8/3Q4/8/5PPP/6K1 w - - 0 1', motif: 'Back-Rank Queen Mate', best: 'd4d8' },
  { fen: 'r1b1k2r/ppppqppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w kq - 0 1', motif: 'Bishop Pin on f7', best: 'c4f7' },
];

const PIECE_GLYPHS: Record<string, string> = {
  wp: '♟', wn: '♞', wb: '♝', wr: '♜', wq: '♛', wk: '♚',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
};

interface ChessTacticsGameProps {
  onBack: () => void;
  seed?: number;
  playerLabel?: string;
  onMatchFinish?: (score: number, durationSeconds: number) => void;
}

export function ChessTacticsGame({ onBack, seed, playerLabel, onMatchFinish }: ChessTacticsGameProps) {
  const [localSeed, setLocalSeed] = useState(() => seed ?? Math.floor(100000 + Math.random() * 899999));
  const activeSeed = seed ?? localSeed;
  const puzzles = useMemo(() => seededShuffle(TACTIC_PUZZLES, mulberry32(activeSeed)).slice(0, 3), [activeSeed]);

  const [idx, setIdx] = useState(0);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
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

  const current = puzzles[idx];
  const chess = useMemo(() => new Chess(current.fen), [current.fen]);
  const board = chess.board();
  const legalTargets = useMemo(() => {
    if (!selectedSquare) return new Set<string>();
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [chess, selectedSquare]);

  const finishRef = useRef<(finalScore: number, hits: number) => void>(() => {});

  const timer = useGameTimer({
    mode: 'countdown',
    initialSeconds: 120,
    active: isPlaying,
    allowPause: !onMatchFinish,
    onExpire: () => finishRef.current(score, solvedCount),
  });

  const finishGame = useCallback(async (finalScore: number, hits: number) => {
    setIsPlaying(false);
    const duration = Math.max(1, timer.elapsedRef.current);
    const won = hits >= 2;
    const stars = finalScore >= 1000 ? 3 : finalScore >= 600 ? 2 : won ? 1 : 0;
    if (onMatchFinish) {
      onMatchFinish(finalScore, duration);
      return;
    }
    const res = await arenaEngine.recordScore('chess-tactics', finalScore, stars, 'medium', duration);
    setResultsData({
      score: finalScore,
      stars,
      coins: res.coinsEarned,
      xp: res.xpEarned,
      duration,
      outcome: won ? 'win' : 'loss',
      subtitle: `Solved ${hits}/${puzzles.length} tactical puzzles`,
    });
    setShowResults(true);
  }, [onMatchFinish, puzzles.length, timer.elapsedRef]);

  useEffect(() => {
    finishRef.current = finishGame;
  }, [finishGame]);

  const handleSquarePress = (sq: string, hasWhitePiece: boolean) => {
    if (!isPlaying || timer.isPaused) return;
    if (!selectedSquare) {
      if (hasWhitePiece) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setSelectedSquare(sq);
      }
      return;
    }
    if (selectedSquare === sq) {
      setSelectedSquare(null);
      return;
    }

    const moveUci = `${selectedSquare}${sq}`;
    const ok = moveUci === current.best;
    void Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
    const nextScore = ok ? score + 400 : Math.max(0, score);
    const nextHits = ok ? solvedCount + 1 : solvedCount;
    setScore(nextScore);
    setSolvedCount(nextHits);
    setSelectedSquare(null);

    if (idx + 1 >= puzzles.length) {
      void finishGame(nextScore + (ok ? timer.secondsRef.current * 2 : 0), nextHits);
    } else {
      setIdx(idx + 1);
    }
  };

  const restart = () => {
    if (!seed) setLocalSeed(Math.floor(100000 + Math.random() * 899999));
    setIdx(0);
    setSelectedSquare(null);
    setScore(0);
    setSolvedCount(0);
    timer.reset(120);
    setIsPlaying(true);
    setShowResults(false);
  };

  return (
    <View style={styles.container}>
      <GameHUD
        title={playerLabel ? `TACTICS (${playerLabel})` : 'CHESS TACTICS ♟️'}
        score={score}
        timeLeft={timer.seconds}
        combo={idx + 1}
        onRestart={restart}
        onPause={!onMatchFinish ? timer.pause : undefined}
      />

      <Text style={styles.motifText}>
        Puzzle {idx + 1}/{puzzles.length} · {current.motif} (White to move)
      </Text>

      <View style={styles.board}>
        {board.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((piece, c) => {
              const sq = `${'abcdefgh'[c]}${8 - r}`;
              const isDark = (r + c) % 2 === 1;
              const isSel = selectedSquare === sq;
              const isLegal = legalTargets.has(sq);
              const isWhite = piece?.color === 'w';
              return (
                <TouchableOpacity
                  key={sq}
                  style={[
                    styles.square,
                    { backgroundColor: isSel ? '#BACB44' : isDark ? '#769656' : '#EEEED2' },
                  ]}
                  onPress={() => handleSquarePress(sq, Boolean(isWhite))}
                  activeOpacity={0.8}
                >
                  {piece ? (
                    <Text
                      style={[
                        styles.piece,
                        isWhite ? styles.whitePiece : styles.blackPiece,
                      ]}
                    >
                      {PIECE_GLYPHS[`${piece.color}${piece.type}`]}
                    </Text>
                  ) : isLegal ? (
                    <View style={styles.legalDot} />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      <PauseOverlay
        visible={timer.isPaused}
        gameTitle="Chess Tactics"
        onResume={timer.resume}
        onRestart={restart}
        onQuit={onBack}
      />

      <GameResultsModal
        visible={showResults}
        title="Chess Tactics ♟️"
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

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, alignItems: 'center' },
  motifText: { color: '#E2E8F0', fontSize: 13, fontWeight: '800', marginBottom: 12 },
  board: { borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: '#30363D' },
  row: { flexDirection: 'row' },
  square: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center' },
  piece: { fontSize: 28, fontWeight: '900' },
  whitePiece: { color: '#FFFFFF', textShadowColor: '#111827', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  blackPiece: { color: '#111827' },
  legalDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: 'rgba(15, 23, 42, 0.35)' },
});
