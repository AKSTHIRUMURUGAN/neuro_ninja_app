import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Animated,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Square, Chess, type Color, type PieceSymbol } from 'chess.js';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import {
  ChessBoard,
  CHESS_BOARD_THEMES,
  type ChessBoardThemeId,
} from './chess-board';
import {
  resolveChessPieceSprite,
  type ChessPieceStyle,
} from '../../constants/chess-pieces';
import type { ChessAnimAction } from '../../constants/chess-anims';
import type { ActiveMoveAnim } from '../chess/ChessTravelLayer';
import type { ChessEmoteKind } from '../chess/ChessEmotionBubble';
import { computeChessWarMap } from '../../services/chess/chess-war-map';
import {
  classifyMoveEvent,
  mapChessEventToAnim,
} from '../../services/chess/chess-anim-state-machine';
import { ChessReplayModal } from '../chess/ChessReplayModal';
import {
  saveChessMatch,
  type SavedChessMatch,
} from '../../services/chess/chess-history-service';
import {
  getBestAIMove,
  getHintMove,
  type ChessBotDifficulty,
} from '../../services/chess/minimax-ai';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

interface ChessEngineMatchProps {
  onGameOver?: (winner: 'player' | 'ai' | 'draw') => void;
}

const BOT_TIERS: { id: ChessBotDifficulty; label: string; elo: string }[] = [
  { id: 'easy', label: 'Novice', elo: '600' },
  { id: 'medium', label: 'Casual', elo: '900' },
  { id: 'hard', label: 'Shadow', elo: '1200' },
  { id: 'sensei', label: 'Sensei', elo: '1550' },
];

const TIME_CONTROLS = [
  { id: 'untimed', label: 'No Clock', baseSec: 0, incSec: 0 },
  { id: 'blitz', label: '3+2', baseSec: 180, incSec: 2 },
  { id: 'rapid', label: '10+0', baseSec: 600, incSec: 0 },
] as const;

const PIECE_WORTH: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_UNICODE: Record<PieceSymbol, string> = {
  p: '♟',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
  k: '♚',
};

function fmtClock(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function ChessEngineMatch({ onGameOver }: ChessEngineMatchProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [chess] = useState(() => new Chess());
  const [fen, setFen] = useState(chess.fen());
  const [difficulty, setDifficulty] = useState<ChessBotDifficulty>('medium');
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [isFlipped, setIsFlipped] = useState(false);
  const [timeControlId, setTimeControlId] = useState<'untimed' | 'blitz' | 'rapid'>('untimed');
  const [whiteSec, setWhiteSec] = useState(0);
  const [blackSec, setBlackSec] = useState(0);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalMoves, setLegalMoves] = useState<Square[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [squareActions, setSquareActions] = useState<Partial<Record<Square, ChessAnimAction>>>({});
  const [activeMoveAnim, setActiveMoveAnim] = useState<ActiveMoveAnim | null>(null);
  const [emote, setEmote] = useState<{ kind: ChessEmoteKind; square: Square; seq: number } | null>(null);
  const [perspectiveTilt, setPerspectiveTilt] = useState(false);
  const animSeqRef = useRef(0);
  const lastAnimDurationRef = useRef(380);

  const handleMoveAnimArrived = useCallback((seq: number) => {
    setActiveMoveAnim((cur) => (cur && cur.seq === seq ? null : cur));
  }, []);

  const triggerMoveAnimation = (move: {
    piece: string;
    color?: Color;
    from: Square;
    to: Square;
    flags?: string;
    captured?: string;
    promotion?: string;
  }) => {
    const gaveCheck = chess.inCheck();
    const isMate = chess.isCheckmate();
    const ev = classifyMoveEvent({
      piece: move.piece,
      from: move.from,
      to: move.to,
      flags: move.flags,
      captured: move.captured,
      promotion: move.promotion,
      gaveCheck,
    });
    const spec = mapChessEventToAnim(ev);
    const seq = ++animSeqRef.current;
    const travelMs = spec.travelMs ?? 290;
    const settleMs = spec.settleMs ?? 100;
    lastAnimDurationRef.current = move.captured ? 1100 : travelMs + settleMs;

    const movingColor: Color = move.color ?? (chess.turn() === 'w' ? 'b' : 'w');
    const capturedColor: Color = movingColor === 'w' ? 'b' : 'w';

    // Run smooth physical travel overlay (ZERO walk-in-place on destination tile!)
    setActiveMoveAnim({
      seq,
      from: move.from,
      to: move.to,
      color: movingColor,
      piece: move.piece as any,
      captured: move.captured as any,
      capturedColor: move.captured ? capturedColor : undefined,
      action: spec.action,
      travelMs,
      settleMs,
      isKnightJump: move.piece === 'n',
      gaveCheck,
      isPromotion: Boolean(move.promotion),
      isMate,
    });

    // Floating character emotion badge for cinematic moments
    if (isMate || move.promotion) {
      setEmote({ kind: 'crown', square: move.to, seq });
    } else if (move.captured) {
      setEmote({ kind: 'attack', square: move.to, seq });
    } else if (gaveCheck) {
      setEmote({ kind: 'check', square: move.to, seq });
    }

    const nextActions: Partial<Record<Square, ChessAnimAction>> = {};
    if (isMate || move.promotion) {
      nextActions[move.to] = 'victory';
    } else if (gaveCheck) {
      const turn = chess.turn();
      const board = chess.board();
      for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
          const sq = board[r][c];
          if (sq && sq.type === 'k' && sq.color === turn) {
            nextActions[sq.square] = 'hurt';
            if (!move.captured) {
              setEmote({ kind: 'in_check', square: sq.square, seq: seq + 100000 });
            }
          }
        }
      }
    }
    setSquareActions(nextActions);

    setTimeout(() => {
      setSquareActions((prev) => {
        const cleaned = { ...prev };
        if (!isMate) {
          delete cleaned[move.to];
        }
        if (gaveCheck && !isMate) {
          const turn = chess.turn();
          const board = chess.board();
          for (let r = 0; r < 8; r += 1) {
            for (let c = 0; c < 8; c += 1) {
              const sq = board[r][c];
              if (sq && sq.type === 'k' && sq.color === turn) {
                cleaned[sq.square] = 'defend';
              }
            }
          }
        }
        return cleaned;
      });
    }, Math.max(420, spec.durationMs));
  };
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square } | null>(null);
  const [inCheckSquare, setInCheckSquare] = useState<Square | null>(null);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [gameResult, setGameResult] = useState<string | null>(null);
  const warMap = useMemo(
    () => computeChessWarMap(fen, selectedSquare, gameResult),
    [fen, selectedSquare, gameResult]
  );
  const [history, setHistory] = useState<string[]>([]);
  const [fenHistory, setFenHistory] = useState<string[]>(() => [chess.fen()]);
  const [savedMatch, setSavedMatch] = useState<SavedChessMatch | null>(null);
  const [replayOpen, setReplayOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [boardTheme, setBoardTheme] = useState<ChessBoardThemeId>(theme.isDark ? 'mist' : 'sage');
  const [pieceStyle, setPieceStyle] = useState<ChessPieceStyle>('3d_perspective');
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(null);
  const [turnPulse] = useState(() => new Animated.Value(1));
  const gameSeqRef = useRef(0);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(turnPulse, { toValue: 1.24, duration: 700, useNativeDriver: true }),
        Animated.timing(turnPulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [turnPulse]);

  const themeIds = useMemo(
    () => Object.keys(CHESS_BOARD_THEMES) as ChessBoardThemeId[],
    []
  );

  const cycleBoardTheme = (dir: 1 | -1) => {
    void Haptics.selectionAsync();
    setBoardTheme((cur) => {
      const idx = themeIds.indexOf(cur);
      return themeIds[(idx + dir + themeIds.length) % themeIds.length];
    });
  };

  const boardSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-24, 24])
        .failOffsetY([-18, 18])
        .onEnd((e) => {
          if (e.translationX <= -48) cycleBoardTheme(1);
          else if (e.translationX >= 48) cycleBoardTheme(-1);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [themeIds]
  );

  const timeControl = TIME_CONTROLS.find((t) => t.id === timeControlId) ?? TIME_CONTROLS[0];

  const updateCheckIndicator = () => {
    if (!chess.inCheck()) {
      setInCheckSquare(null);
      return;
    }
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === turn) {
          setInCheckSquare(`${String.fromCharCode(97 + c)}${8 - r}` as Square);
          return;
        }
      }
    }
  };

  const persistFinished = (result: 'win' | 'loss' | 'draw', reason: string, fens: string[]) => {
    gameSeqRef.current += 1;
    const match: SavedChessMatch = {
      id: `chess_${gameSeqRef.current}_${chess.history().length}`,
      dateIso: new Date().toISOString(),
      mode: 'ai',
      opponentName: `Ninja Bot (${BOT_TIERS.find((b) => b.id === difficulty)?.label})`,
      playerColor,
      timeControl: timeControl.label,
      result,
      reason,
      pgn: chess.pgn(),
      moves: chess.history(),
      fenHistory: fens,
    };
    setSavedMatch(match);
    void saveChessMatch(match);
  };

  const evaluateEnd = (lastMover: 'player' | 'ai', fens: string[]) => {
    if (!chess.isGameOver()) return false;
    if (chess.isCheckmate()) {
      const msg = lastMover === 'player' ? 'Checkmate! You Win!' : 'Checkmate! Bot Wins';
      setGameResult(msg);
      persistFinished(lastMover === 'player' ? 'win' : 'loss', 'Checkmate', fens);
      showToast({
        title: msg,
        mood: lastMover === 'player' ? 'celebrate' : 'sad',
      });
      onGameOver?.(lastMover);
    } else if (chess.isStalemate()) {
      setGameResult('Draw by Stalemate');
      persistFinished('draw', 'Stalemate', fens);
      onGameOver?.('draw');
    } else {
      setGameResult('Draw');
      persistFinished('draw', 'Draw', fens);
      onGameOver?.('draw');
    }
    return true;
  };

  const triggerAiMove = (diff: ChessBotDifficulty = difficulty, baseFens?: string[]) => {
    if (chess.isGameOver()) return;
    setIsAiThinking(true);
    const waitMs = Math.max(520, lastAnimDurationRef.current + 140);
    setTimeout(() => {
      const move = getBestAIMove(chess, diff);
      if (move) {
        chess.move(move);
        const nextFen = chess.fen();
        const nextFens = [...(baseFens ?? fenHistory), nextFen];
        setFen(nextFen);
        setFenHistory(nextFens);
        setHistory(chess.history());
        setLastMove({ from: move.from, to: move.to });
        setHintMove(null);
        updateCheckIndicator();
        triggerMoveAnimation(move);
        if (timeControl.incSec > 0) {
          if (move.color === 'w') setWhiteSec((s) => s + timeControl.incSec);
          else setBlackSec((s) => s + timeControl.incSec);
        }
        void Haptics.selectionAsync();
        evaluateEnd('ai', nextFens);
      }
      setIsAiThinking(false);
    }, waitMs);
  };

  // Live chess clock when a timed mode is active and at least 1 move was played
  useEffect(() => {
    if (timeControl.baseSec === 0 || gameResult || history.length === 0) return;
    const id = setInterval(() => {
      const turn = chess.turn();
      if (turn === 'w') {
        setWhiteSec((s) => {
          if (s <= 1) {
            setGameResult('Time Out — Black Wins');
            onGameOver?.(playerColor === 'w' ? 'ai' : 'player');
            return 0;
          }
          return s - 1;
        });
      } else {
        setBlackSec((s) => {
          if (s <= 1) {
            setGameResult('Time Out — White Wins');
            onGameOver?.(playerColor === 'b' ? 'ai' : 'player');
            return 0;
          }
          return s - 1;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [timeControl.baseSec, gameResult, history.length, chess, playerColor, onGameOver]);

  const startNewGame = (
    nextColor: 'w' | 'b' = playerColor,
    nextTimeId: 'untimed' | 'blitz' | 'rapid' = timeControlId
  ) => {
    const tc = TIME_CONTROLS.find((t) => t.id === nextTimeId) ?? TIME_CONTROLS[0];
    chess.reset();
    setPlayerColor(nextColor);
    setIsFlipped(nextColor === 'b');
    setTimeControlId(nextTimeId);
    setWhiteSec(tc.baseSec);
    setBlackSec(tc.baseSec);
    const startFen = chess.fen();
    setFen(startFen);
    setFenHistory([startFen]);
    setSavedMatch(null);
    setHistory([]);
    setSelectedSquare(null);
    setLegalMoves([]);
    setLastMove(null);
    setHintMove(null);
    setInCheckSquare(null);
    setGameResult(null);
    setIsAiThinking(false);
    if (nextColor === 'b') {
      triggerAiMove(difficulty);
    }
  };

  const executePlayerMove = (from: Square, to: Square, promotion: PieceSymbol = 'q') => {
    const move = chess.move({ from, to, promotion });
    if (!move) return false;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const nextFen = chess.fen();
    const nextFens = [...fenHistory, nextFen];
    setFen(nextFen);
    setFenHistory(nextFens);
    setHistory(chess.history());
    setLastMove({ from, to });
    setSelectedSquare(null);
    setLegalMoves([]);
    setHintMove(null);
    updateCheckIndicator();
    triggerMoveAnimation(move);
    if (timeControl.incSec > 0) {
      if (move.color === 'w') setWhiteSec((s) => s + timeControl.incSec);
      else setBlackSec((s) => s + timeControl.incSec);
    }
    if (!evaluateEnd('player', nextFens)) {
      triggerAiMove(difficulty, nextFens);
    }
    return true;
  };

  const handleSquarePress = (square: Square) => {
    if (isAiThinking || gameResult || chess.turn() !== playerColor) return;

    if (selectedSquare && legalMoves.includes(square)) {
      const piece = chess.get(selectedSquare);
      const isPawnPromo =
        piece?.type === 'p' &&
        ((piece.color === 'w' && square.endsWith('8')) ||
          (piece.color === 'b' && square.endsWith('1')));
      if (isPawnPromo) {
        setPromotionPending({ from: selectedSquare, to: square });
        return;
      }
      executePlayerMove(selectedSquare, square, 'q');
      return;
    }

    const piece = chess.get(square);
    if (piece && piece.color === playerColor) {
      setSelectedSquare(square);
      const moves = chess.moves({ square, verbose: true });
      setLegalMoves(moves.map((m) => m.to));
    } else {
      setSelectedSquare(null);
      setLegalMoves([]);
    }
  };

  const handleUndo = () => {
    if (isAiThinking || history.length === 0) return;
    chess.undo();
    if (chess.turn() !== playerColor && chess.history().length > 0) {
      chess.undo();
    }
    setFen(chess.fen());
    setHistory(chess.history());
    setSelectedSquare(null);
    setLegalMoves([]);
    setHintMove(null);
    setGameResult(null);
    updateCheckIndicator();
    void Haptics.selectionAsync();
  };

  const handleHint = () => {
    if (isAiThinking || gameResult || chess.turn() !== playerColor) return;
    const h = getHintMove(chess);
    if (h) {
      setHintMove({ from: h.from, to: h.to });
      setSelectedSquare(h.from);
      setLegalMoves([h.to]);
      showToast({
        title: `Hint: ${h.san}`,
        message: `${h.from} → ${h.to}`,
        mood: 'thinking',
      });
    }
  };

  // Captured material calculation
  const material = useMemo(() => {
    const start: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
    const wCount: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
    const bCount: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
    const board = chess.board();
    for (const row of board) {
      for (const p of row) {
        if (!p) continue;
        if (p.color === 'w') wCount[p.type] += 1;
        else bCount[p.type] += 1;
      }
    }
    let wPts = 0;
    let bPts = 0;
    const wCaptured: string[] = [];
    const bCaptured: string[] = [];
    (['q', 'r', 'b', 'n', 'p'] as PieceSymbol[]).forEach((t) => {
      wPts += wCount[t] * PIECE_WORTH[t];
      bPts += bCount[t] * PIECE_WORTH[t];
      for (let i = 0; i < Math.max(0, start[t] - bCount[t]); i++) wCaptured.push(PIECE_UNICODE[t]);
      for (let i = 0; i < Math.max(0, start[t] - wCount[t]); i++) bCaptured.push(PIECE_UNICODE[t]);
    });
    return { diff: wPts - bPts, wCaptured, bCaptured };
  }, [fen, chess]);

  // Format move pairs for SAN history strip
  const movePairs = useMemo(() => {
    const pairs: string[] = [];
    for (let i = 0; i < history.length; i += 2) {
      pairs.push(`${Math.floor(i / 2) + 1}. ${history[i]}${history[i + 1] ? ` ${history[i + 1]}` : ''}`);
    }
    return pairs;
  }, [history]);

  const topColor = isFlipped ? 'w' : 'b';
  const bottomColor = isFlipped ? 'b' : 'w';
  const topCaptured = topColor === 'w' ? material.wCaptured : material.bCaptured;
  const bottomCaptured = bottomColor === 'w' ? material.wCaptured : material.bCaptured;
  const topAdv = topColor === 'w' ? material.diff : -material.diff;
  const bottomAdv = bottomColor === 'w' ? material.diff : -material.diff;
  const topSec = topColor === 'w' ? whiteSec : blackSec;
  const bottomSec = bottomColor === 'w' ? whiteSec : blackSec;

  return (
    <View style={styles.screenRoot}>
      {/* 1. Compact Top SAN Move Ticker (Chess.com style — tap to review!) */}
      <View style={styles.topTickerBar}>
        {movePairs.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, alignItems: 'center', paddingHorizontal: 4 }}
          >
            {movePairs.map((pair, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.historyPill}
                onPress={() => {
                  if (!savedMatch) {
                    setSavedMatch({
                      id: `live_${history.length}`,
                      dateIso: new Date().toISOString(),
                      mode: 'ai',
                      opponentName: `Ninja Bot (${BOT_TIERS.find((b) => b.id === difficulty)?.label})`,
                      playerColor,
                      timeControl: timeControl.label,
                      result: 'draw',
                      reason: 'In Progress',
                      pgn: chess.pgn(),
                      moves: history,
                      fenHistory,
                    });
                  }
                  setReplayOpen(true);
                }}
              >
                <Text style={styles.historyText}>{pair}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.tickerHint}>
            {BOT_TIERS.find((b) => b.id === difficulty)?.label} {BOT_TIERS.find((b) => b.id === difficulty)?.elo} · {timeControl.label} · Swipe board for themes
          </Text>
        )}
      </View>

      {/* 2. Locked Center Stage: Opponent Bar + Edge-to-Edge Board + Your Bar */}
      <View style={styles.boardStage}>
        <View style={[styles.playerRow, chess.turn() === topColor && !gameResult && styles.playerRowActive]}>
          <View style={styles.avatarWrap}>
            {chess.turn() === topColor && !gameResult && (
              <Animated.View style={[styles.pulseRing, { transform: [{ scale: turnPulse }] }]} />
            )}
            <View style={styles.playerAvatar}>
              <MaterialCommunityIcons name="robot-outline" size={18} color={theme.primary} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.playerName}>
              Ninja Bot ({BOT_TIERS.find((b) => b.id === difficulty)?.label})
              {chess.turn() === topColor && !gameResult ? ' · TURN' : ''}
            </Text>
            <Text style={styles.capturedText} numberOfLines={1}>
              {topCaptured.join(' ')} {topAdv > 0 ? `+${topAdv}` : ''}
            </Text>
          </View>
          {isAiThinking && <ActivityIndicator size="small" color={theme.primary} />}
          {timeControl.baseSec > 0 && (
            <View style={styles.clockPill}>
              <Text style={styles.clockText}>{fmtClock(topSec)}</Text>
            </View>
          )}
        </View>

        <GestureDetector gesture={boardSwipeGesture}>
          <View style={{ alignItems: 'center' }}>
            <ChessBoard
              fen={fen}
              selectedSquare={selectedSquare}
              legalMoves={legalMoves}
              lastMove={hintMove ?? lastMove}
              inCheckSquare={inCheckSquare}
              isFlipped={isFlipped}
              boardTheme={boardTheme}
              pieceStyle={pieceStyle}
              playerColor={playerColor}
              squareActions={squareActions}
              warMap={warMap}
              activeMoveAnim={activeMoveAnim}
              emote={emote}
              perspectiveTilt={perspectiveTilt}
              onMoveAnimArrived={handleMoveAnimArrived}
              onSquarePress={handleSquarePress}
              disabled={Boolean(gameResult) || isAiThinking}
            />
            <View style={styles.boardQuickRow}>
              <TouchableOpacity
                onPress={() => {
                  void Haptics.selectionAsync();
                  setPerspectiveTilt((v) => !v);
                }}
                style={[
                  styles.boardQuickPill,
                  perspectiveTilt && styles.boardQuickPillActive,
                ]}
              >
                <Ionicons
                  name="cube-outline"
                  size={13}
                  color={perspectiveTilt ? theme.primary : theme.textSecondary}
                />
                <Text
                  style={[
                    styles.boardQuickText,
                    perspectiveTilt && { color: theme.primary },
                  ]}
                >
                  {perspectiveTilt ? '2.5D View ON' : '2.5D View'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  void Haptics.selectionAsync();
                  const idx = themeIds.indexOf(boardTheme);
                  const next = themeIds[(idx + 1) % themeIds.length];
                  setBoardTheme(next);
                  showToast({ title: `Board: ${CHESS_BOARD_THEMES[next].label}`, mood: 'happy' });
                }}
                style={[
                  styles.boardQuickPill,
                  CHESS_BOARD_THEMES[boardTheme].isGlass && styles.boardQuickPillActive,
                ]}
              >
                <Ionicons
                  name={CHESS_BOARD_THEMES[boardTheme].isGlass ? 'sparkles-outline' : 'color-palette-outline'}
                  size={13}
                  color={CHESS_BOARD_THEMES[boardTheme].isGlass ? theme.primary : theme.textSecondary}
                />
                <Text
                  style={[
                    styles.boardQuickText,
                    CHESS_BOARD_THEMES[boardTheme].isGlass && { color: theme.primary },
                  ]}
                >
                  {CHESS_BOARD_THEMES[boardTheme].label}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </GestureDetector>

        <View style={[styles.playerRow, chess.turn() === bottomColor && !gameResult && styles.playerRowActive]}>
          <View style={styles.avatarWrap}>
            {chess.turn() === bottomColor && !gameResult && (
              <Animated.View style={[styles.pulseRing, { transform: [{ scale: turnPulse }] }]} />
            )}
            <View style={styles.playerAvatar}>
              <Ionicons name="person-outline" size={16} color={theme.primary} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.playerName}>
              You ({playerColor === 'w' ? 'White' : 'Black'})
              {chess.turn() === bottomColor && !gameResult ? ' · YOUR TURN' : ''}
            </Text>
            <Text style={styles.capturedText} numberOfLines={1}>
              {bottomCaptured.join(' ')} {bottomAdv > 0 ? `+${bottomAdv}` : ''}
            </Text>
          </View>
          {timeControl.baseSec > 0 && (
            <View style={styles.clockPill}>
              <Text style={styles.clockText}>{fmtClock(bottomSec)}</Text>
            </View>
          )}
        </View>

        {gameResult && (
          <View style={styles.resultBanner}>
            <Text style={styles.resultText}>{gameResult}</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {savedMatch && (
                <TouchableOpacity style={styles.miniReviewBtn} onPress={() => setReplayOpen(true)}>
                  <Text style={styles.miniReviewText}>Replay</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.rematchBtn} onPress={() => startNewGame()}>
                <Text style={styles.rematchText}>Rematch</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* 3. Fixed Bottom 5-Button Thumb-Zone Bar (Chess.com signature) */}
      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.barItem} onPress={() => setOptionsOpen(true)}>
          <Ionicons name="menu-outline" size={21} color={theme.textPrimary} />
          <Text style={styles.barLabel}>Options</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.barItem} onPress={handleUndo}>
          <Ionicons name="arrow-undo-outline" size={19} color={theme.textPrimary} />
          <Text style={styles.barLabel}>Undo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.barItem} onPress={handleHint}>
          <Ionicons name="bulb-outline" size={19} color="#E09F3E" />
          <Text style={styles.barLabel}>Hint</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.barItem} onPress={() => setIsFlipped((v) => !v)}>
          <Ionicons name="swap-vertical-outline" size={19} color={theme.textPrimary} />
          <Text style={styles.barLabel}>Flip</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.barItem} onPress={() => startNewGame()}>
          <Ionicons name="refresh-outline" size={19} color={theme.primary} />
          <Text style={[styles.barLabel, { color: theme.primary }]}>New</Text>
        </TouchableOpacity>
      </View>

      {/* Options Bottom Sheet */}
      <Modal visible={optionsOpen} transparent animationType="slide" onRequestClose={() => setOptionsOpen(false)}>
        <View style={styles.optOverlay}>
          <TouchableOpacity style={styles.optBackdrop} activeOpacity={1} onPress={() => setOptionsOpen(false)} />
          <View style={styles.optSheet}>
            <View style={styles.optHandle} />
            <Text style={styles.optTitle}>Match Options</Text>

            <Text style={styles.optLabel}>BOT LEVEL</Text>
            <View style={styles.miniRow}>
              {BOT_TIERS.map((b) => {
                const active = difficulty === b.id;
                return (
                  <TouchableOpacity key={b.id} style={[styles.chip, active && styles.chipActive]} onPress={() => setDifficulty(b.id)}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{b.label} {b.elo}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.optLabel}>TIME CONTROL &amp; SIDE</Text>
            <View style={styles.miniRow}>
              {TIME_CONTROLS.map((tc) => {
                const active = timeControlId === tc.id;
                return (
                  <TouchableOpacity key={tc.id} style={[styles.miniChip, active && styles.chipActive]} onPress={() => { startNewGame(playerColor, tc.id); setOptionsOpen(false); }}>
                    <Text style={[styles.miniChipText, active && styles.chipTextActive]}>{tc.label}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity style={styles.miniChip} onPress={() => { startNewGame(playerColor === 'w' ? 'b' : 'w', timeControlId); setOptionsOpen(false); }}>
                <Text style={styles.miniChipText}>Play {playerColor === 'w' ? 'Black' : 'White'}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.optLabel}>PIECE STYLE</Text>
            <View style={styles.miniRow}>
              {(
                [
                  { id: '3d_perspective', label: '3D Duel' },
                  { id: '3d_front', label: '3D Front' },
                  { id: 'classic', label: 'Classic' },
                ] as { id: ChessPieceStyle; label: string }[]
              ).map((ps) => {
                const active = pieceStyle === ps.id;
                return (
                  <TouchableOpacity
                    key={ps.id}
                    style={[styles.miniChip, active && styles.chipActive]}
                    onPress={() => setPieceStyle(ps.id)}
                  >
                    <Text style={[styles.miniChipText, active && styles.chipTextActive]}>
                      {ps.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.optLabel}>BOARD THEME (SWIPE OR TAP)</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.themeSwatchScroll}
            >
              {themeIds.map((id) => {
                const def = CHESS_BOARD_THEMES[id];
                const active = boardTheme === id;
                return (
                  <TouchableOpacity
                    key={id}
                    style={[
                      styles.themeSwatchCard,
                      active && styles.themeSwatchCardActive,
                    ]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setBoardTheme(id);
                    }}
                  >
                    <View
                      style={[
                        styles.themeSwatchGrid,
                        def.isGlass && styles.themeSwatchGlassRim,
                      ]}
                    >
                      <View style={{ flexDirection: 'row', flex: 1 }}>
                        <View style={{ flex: 1, backgroundColor: def.light }} />
                        <View style={{ flex: 1, backgroundColor: def.dark }} />
                      </View>
                      <View style={{ flexDirection: 'row', flex: 1 }}>
                        <View style={{ flex: 1, backgroundColor: def.dark }} />
                        <View style={{ flex: 1, backgroundColor: def.light }} />
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.themeSwatchLabel,
                        active && styles.chipTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {def.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.miniRow}>
              <TouchableOpacity
                style={styles.optActionBtn}
                onPress={() => {
                  const pgn = chess.pgn();
                  void Clipboard.setStringAsync(pgn).catch(() => {});
                  void Share.share({ message: `Ninja Chess PGN:\n${pgn}` }).catch(() => {});
                  showToast({ title: 'PGN copied!', mood: 'happy' });
                  setOptionsOpen(false);
                }}
              >
                <Text style={styles.miniReviewText}>Share PGN</Text>
              </TouchableOpacity>
              {!gameResult && history.length > 0 && (
                <TouchableOpacity
                  style={styles.optResignBtn}
                  onPress={() => {
                    setGameResult('Resigned — Bot Wins');
                    persistFinished('loss', 'Resignation', fenHistory);
                    onGameOver?.('ai');
                    showToast({ title: 'Game resigned', mood: 'sad' });
                    setOptionsOpen(false);
                  }}
                >
                  <Text style={styles.optResignText}>Resign</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Pawn Promotion Picker Modal */}
      <Modal visible={Boolean(promotionPending)} transparent animationType="fade">
        <View style={styles.promoOverlay}>
          <View style={styles.promoCard}>
            <Text style={styles.promoTitle}>Promote Pawn</Text>
            <View style={styles.promoRow}>
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
                <TouchableOpacity
                  key={p}
                  style={styles.promoBtn}
                  onPress={() => {
                    if (promotionPending) {
                      executePlayerMove(promotionPending.from, promotionPending.to, p);
                    }
                    setPromotionPending(null);
                  }}
                >
                  {pieceStyle === 'classic' ? (
                    <Text style={styles.promoGlyph}>{PIECE_UNICODE[p]}</Text>
                  ) : (
                    <Image
                      source={resolveChessPieceSprite(playerColor, p, 'front')}
                      style={{ width: 42, height: 42 }}
                      contentFit="contain"
                    />
                  )}
                  <Text style={styles.promoLbl}>{p.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      <ChessReplayModal
        visible={replayOpen}
        match={savedMatch}
        boardTheme={boardTheme}
        onClose={() => setReplayOpen(false)}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: { paddingHorizontal: 14, paddingBottom: 30, gap: 8 },
    screenRoot: { flex: 1, justifyContent: 'space-between' },
    topTickerBar: {
      height: 36,
      justifyContent: 'center',
      paddingHorizontal: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
    },
    tickerHint: { fontSize: 11.5, fontWeight: '700', color: theme.textMuted, textAlign: 'center' },
    boardStage: { flex: 1, justifyContent: 'center', paddingHorizontal: 6, gap: 10 },
    bottomBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      height: 62,
      backgroundColor: theme.surface,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
      paddingHorizontal: 8,
    },
    barItem: { alignItems: 'center', justifyContent: 'center', gap: 3, minWidth: 56 },
    barLabel: { fontSize: 10.5, fontWeight: '700', color: theme.textSecondary },
    optOverlay: { flex: 1, justifyContent: 'flex-end' },
    optBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
    optSheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 28,
      gap: 10,
    },
    optHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: theme.cardBorder },
    optTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    optLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted, marginTop: 4 },
    optActionBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    optResignBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: hexToRgba('#EF4444', theme.isDark ? 0.16 : 0.08),
      borderWidth: 1,
      borderColor: hexToRgba('#EF4444', 0.3),
    },
    optResignText: { fontSize: 12.5, fontWeight: '800', color: '#E15B64' },
    boardQuickRow: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    boardQuickPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    boardQuickPillActive: {
      backgroundColor: theme.primarySoft,
      borderColor: theme.primary,
    },
    boardQuickText: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.textSecondary,
    },
    themeSwatchScroll: {
      gap: 8,
      paddingVertical: 2,
      paddingRight: 8,
    },
    themeSwatchCard: {
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 7,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
      minWidth: 74,
    },
    themeSwatchCardActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    themeSwatchGrid: {
      width: 40,
      height: 40,
      borderRadius: 8,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    themeSwatchGlassRim: {
      borderColor: 'rgba(255, 255, 255, 0.8)',
      borderBottomWidth: 2.5,
    },
    themeSwatchLabel: {
      fontSize: 10.5,
      fontWeight: '800',
      color: theme.textSecondary,
    },
    controlsBar: { gap: 6 },
    miniRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    miniChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    miniChipText: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
    chipTextActive: { color: theme.primaryText, fontWeight: '800' },
    playerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    playerRowActive: {
      borderColor: hexToRgba(theme.primary, 0.55),
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.14 : 0.08),
    },
    avatarWrap: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pulseRing: {
      position: 'absolute',
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 2,
      borderColor: theme.primary,
      opacity: 0.55,
    },
    themeDotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 2,
    },
    themeDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: theme.cardBorder,
    },
    themeHintText: {
      fontSize: 10,
      fontWeight: '700',
      color: theme.textMuted,
      marginLeft: 6,
    },
    miniReviewBtn: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    miniReviewText: { fontSize: 11.5, fontWeight: '800', color: theme.textPrimary },
    playerAvatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playerName: { fontSize: 13, fontWeight: '800', color: theme.textPrimary },
    capturedText: { fontSize: 12, color: theme.textMuted, fontWeight: '700' },
    clockPill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 10,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    clockText: {
      fontSize: 13.5,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
      color: theme.textPrimary,
    },
    resultBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.45),
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    resultText: { fontSize: 14, fontWeight: '900', color: theme.textPrimary },
    rematchBtn: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    rematchText: { fontSize: 12, fontWeight: '800', color: theme.primaryText },
    toolbar: { flexDirection: 'row', gap: 8 },
    toolBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: theme.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingVertical: 10,
    },
    toolText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    historyStrip: { flexGrow: 0, maxHeight: 34 },
    historyPill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    historyText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    promoOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    promoCard: {
      backgroundColor: theme.bg,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 18,
      alignItems: 'center',
      gap: 12,
    },
    promoTitle: { fontSize: 16, fontWeight: '900', color: theme.textPrimary },
    promoRow: { flexDirection: 'row', gap: 10 },
    promoBtn: {
      width: 58,
      height: 66,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    promoGlyph: { fontSize: 28, color: theme.textPrimary },
    promoLbl: { fontSize: 10, fontWeight: '800', color: theme.textMuted },
  });
