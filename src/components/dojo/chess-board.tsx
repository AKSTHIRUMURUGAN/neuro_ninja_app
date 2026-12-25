import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Stop, Rect } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { COZY_EASE, COZY_MS } from '../../constants/motion';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Square, PieceSymbol, Color } from 'chess.js';
import type { ChessPieceStyle } from '../../constants/chess-pieces';
import type { ChessAnimAction } from '../../constants/chess-anims';
import { ChessSpriteActor } from '../chess/ChessSpriteActor';
import { ChessActionVFX } from '../chess/ChessActionVFX';
import {
  ChessTravelLayer,
  squareToCoords,
  type ActiveMoveAnim,
} from '../chess/ChessTravelLayer';
import {
  ChessEmotionBubble,
  type ChessEmoteKind,
} from '../chess/ChessEmotionBubble';
import type { WarMapState } from '../../services/chess/chess-war-map';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export type ChessBoardThemeId =
  | 'sage'
  | 'wood'
  | 'matcha'
  | 'mist'
  | 'ocean'
  | 'walnut'
  | 'cozyGlass'
  | 'frostGlass';

export interface ChessBoardThemeDef {
  label: string;
  light: string;
  dark: string;
  coordOnLight: string;
  coordOnDark: string;
  isGlass?: boolean;
  frameBg?: string;
  frameLip?: string;
  frameBorder?: string;
  backdropStops?: [string, string, string];
  sheenOpacity?: number;
}

export const CHESS_BOARD_THEMES: Record<ChessBoardThemeId, ChessBoardThemeDef> = {
  sage: {
    label: 'Sage',
    light: '#EEEED2',
    dark: '#769656',
    coordOnLight: '#5D7A42',
    coordOnDark: '#EEEED2',
    frameLip: '#526A3C',
  },
  wood: {
    label: 'Wood',
    light: '#F0D9B5',
    dark: '#B58863',
    coordOnLight: '#8E6644',
    coordOnDark: '#F0D9B5',
    frameLip: '#7D583A',
  },
  matcha: {
    label: 'Matcha',
    light: '#F5F2E9',
    dark: '#8FB996',
    coordOnLight: '#5B8463',
    coordOnDark: '#F5F2E9',
    frameLip: '#628A6A',
  },
  mist: {
    label: 'Mist',
    light: '#B6C6D6',
    dark: '#637A92',
    coordOnLight: '#3B5066',
    coordOnDark: '#E6EFF7',
    frameLip: '#3E5166',
  },
  ocean: {
    label: 'Ocean',
    light: '#E3EEF5',
    dark: '#5A8AB0',
    coordOnLight: '#3A6282',
    coordOnDark: '#F0F8FF',
    frameLip: '#396180',
  },
  walnut: {
    label: 'Walnut',
    light: '#E8D5BC',
    dark: '#8C6239',
    coordOnLight: '#6A4726',
    coordOnDark: '#F5E9D9',
    frameLip: '#5D3E20',
  },
  cozyGlass: {
    label: 'Cozy Glass',
    light: 'rgba(255, 250, 242, 0.72)',
    dark: 'rgba(155, 126, 112, 0.58)',
    coordOnLight: '#6D5446',
    coordOnDark: '#FFF8F0',
    isGlass: true,
    frameBg: 'rgba(255, 248, 238, 0.42)',
    frameLip: '#A88C79',
    frameBorder: 'rgba(255, 255, 255, 0.72)',
    backdropStops: ['#FCE8D5', '#E9D9F2', '#DCEBE3'],
    sheenOpacity: 0.24,
  },
  frostGlass: {
    label: 'Frost Sage',
    light: 'rgba(246, 253, 250, 0.70)',
    dark: 'rgba(84, 144, 130, 0.58)',
    coordOnLight: '#2F665A',
    coordOnDark: '#F2FCF9',
    isGlass: true,
    frameBg: 'rgba(232, 248, 244, 0.42)',
    frameLip: '#4F7E72',
    frameBorder: 'rgba(255, 255, 255, 0.74)',
    backdropStops: ['#DFF4EE', '#D8EAF8', '#F2EDE4'],
    sheenOpacity: 0.26,
  },
};

interface ChessBoardProps {
  fen: string;
  selectedSquare: Square | null;
  legalMoves: Square[];
  lastMove?: { from: Square; to: Square } | null;
  inCheckSquare?: Square | null;
  isFlipped?: boolean;
  boardTheme?: ChessBoardThemeId;
  pieceStyle?: ChessPieceStyle;
  playerColor?: Color;
  squareActions?: Partial<Record<Square, ChessAnimAction>>;
  warMap?: WarMapState | null;
  activeMoveAnim?: ActiveMoveAnim | null;
  emote?: { kind: ChessEmoteKind; square: Square; seq: number } | null;
  perspectiveTilt?: boolean;
  onMoveAnimArrived?: (seq: number) => void;
  onSquarePress: (square: Square) => void;
  disabled?: boolean;
}

const SCREEN_WIDTH = Dimensions.get('window').width;
const BOARD_SIZE = Math.min(SCREEN_WIDTH - 16, 410);
const SQUARE_SIZE = Math.floor(BOARD_SIZE / 8);

type MCIIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const PIECE_ICON_MAP: Record<PieceSymbol, MCIIconName> = {
  p: 'chess-pawn',
  r: 'chess-rook',
  n: 'chess-knight',
  b: 'chess-bishop',
  q: 'chess-queen',
  k: 'chess-king',
};

export function ChessBoard({
  fen,
  selectedSquare,
  legalMoves,
  lastMove,
  inCheckSquare,
  isFlipped = false,
  boardTheme,
  pieceStyle = '3d_perspective',
  playerColor: _playerColor = 'w',
  squareActions,
  warMap = null,
  activeMoveAnim = null,
  emote = null,
  perspectiveTilt = false,
  onMoveAnimArrived,
  onSquarePress,
  disabled = false,
}: ChessBoardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  // Cinematic Camera Rig (UI thread, 60 FPS)
  const camScale = useSharedValue(1);
  const camX = useSharedValue(0);
  const camY = useSharedValue(0);
  const camShakeX = useSharedValue(0);
  const camRotateX = useSharedValue(perspectiveTilt ? 15 : 0);

  useEffect(() => {
    camRotateX.value = withTiming(perspectiveTilt ? 15 : 0, { duration: COZY_MS.card, easing: COZY_EASE });
  }, [perspectiveTilt, camRotateX]);

  useEffect(() => {
    if (!activeMoveAnim) return;
    const isBigMoment = Boolean(
      activeMoveAnim.captured || activeMoveAnim.gaveCheck || activeMoveAnim.isPromotion || activeMoveAnim.isMate
    );
    if (!isBigMoment) return;

    const start = squareToCoords(activeMoveAnim.from, SQUARE_SIZE, isFlipped);
    const end = squareToCoords(activeMoveAnim.to, SQUARE_SIZE, isFlipped);
    const boardPx = SQUARE_SIZE * 8;

    // Frame BOTH Attacker (from) AND Defender (to) in a cinematic battle shot!
    const midX = (start.x + end.x + SQUARE_SIZE) / 2 - boardPx / 2;
    const midY = (start.y + end.y + SQUARE_SIZE) / 2 - boardPx / 2;
    const dist = Math.hypot(end.x - start.x, end.y - start.y);

    const focusX = activeMoveAnim.captured ? midX : end.x + SQUARE_SIZE / 2 - boardPx / 2;
    const focusY = activeMoveAnim.captured ? midY : end.y + SQUARE_SIZE / 2 - boardPx / 2;

    const clashZoom = activeMoveAnim.isMate
      ? 1.24
      : activeMoveAnim.isPromotion
        ? 1.18
        : activeMoveAnim.captured
          ? Math.max(1.16, Math.min(1.38, 1.42 - dist / (boardPx * 1.6)))
          : 1.12;
    const panFactor = activeMoveAnim.isMate ? 0.28 : 0.24;

    if (activeMoveAnim.captured) {
      // Battle Camera Timeline: zoom IN early -> hold through hit-stop & kill -> smooth pull-back to 1.0x
      camScale.value = withSequence(
        withTiming(clashZoom, { duration: 190, easing: Easing.out(Easing.cubic) }),
        withDelay(520, withTiming(1, { duration: 360, easing: Easing.inOut(Easing.cubic) }))
      );
      camX.value = withSequence(
        withTiming(-focusX * panFactor, { duration: 190, easing: Easing.out(Easing.cubic) }),
        withDelay(520, withTiming(0, { duration: 360, easing: Easing.inOut(Easing.cubic) }))
      );
      camY.value = withSequence(
        withTiming(-focusY * panFactor, { duration: 190, easing: Easing.out(Easing.cubic) }),
        withDelay(520, withTiming(0, { duration: 360, easing: Easing.inOut(Easing.cubic) }))
      );
      camShakeX.value = withDelay(
        305,
        withSequence(
          withTiming(-5, { duration: 38 }),
          withTiming(5, { duration: 38 }),
          withTiming(-3, { duration: 38 }),
          withTiming(2, { duration: 38 }),
          withTiming(0, { duration: 38 })
        )
      );
    } else {
      const delayMs = Math.max(140, Math.round(activeMoveAnim.travelMs * 0.72));
      camScale.value = withDelay(
        delayMs,
        activeMoveAnim.isMate
          ? withTiming(clashZoom, { duration: 360, easing: Easing.out(Easing.cubic) })
          : withSequence(
              withTiming(clashZoom, { duration: 200, easing: Easing.out(Easing.cubic) }),
              withDelay(240, withTiming(1, { duration: 340, easing: Easing.inOut(Easing.quad) }))
            )
      );
      camX.value = withDelay(
        delayMs,
        activeMoveAnim.isMate
          ? withTiming(-focusX * panFactor, { duration: 360 })
          : withSequence(
              withTiming(-focusX * panFactor, { duration: 200 }),
              withDelay(240, withTiming(0, { duration: 340 }))
            )
      );
      camY.value = withDelay(
        delayMs,
        activeMoveAnim.isMate
          ? withTiming(-focusY * panFactor, { duration: 360 })
          : withSequence(
              withTiming(-focusY * panFactor, { duration: 200 }),
              withDelay(240, withTiming(0, { duration: 340 }))
            )
      );
      if (activeMoveAnim.gaveCheck) {
        camShakeX.value = withDelay(
          delayMs,
          withSequence(
            withTiming(-4, { duration: 40 }),
            withTiming(4, { duration: 40 }),
            withTiming(0, { duration: 40 })
          )
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMoveAnim?.seq]);

  const cameraStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: `${camRotateX.value}deg` },
      { scale: camScale.value },
      { translateX: camX.value + camShakeX.value },
      { translateY: camY.value },
    ],
  }));

  // Whichever color is currently at the visual bottom of the board faces away ('back')
  const bottomColor: Color = isFlipped ? 'b' : 'w';

  const resolvedThemeId: ChessBoardThemeId = boardTheme ?? (theme.isDark ? 'mist' : 'sage');
  const palette = CHESS_BOARD_THEMES[resolvedThemeId];

  const piecePlacement = fen.split(' ')[0];
  const rows = piecePlacement.split('/');
  const boardMatrix: ({ type: PieceSymbol; color: Color } | null)[][] = [];

  for (const rowStr of rows) {
    const row: ({ type: PieceSymbol; color: Color } | null)[] = [];
    for (const char of rowStr) {
      if (!isNaN(parseInt(char, 10))) {
        const emptyCount = parseInt(char, 10);
        for (let i = 0; i < emptyCount; i++) row.push(null);
      } else {
        const color: Color = char === char.toUpperCase() ? 'w' : 'b';
        const type = char.toLowerCase() as PieceSymbol;
        row.push({ type, color });
      }
    }
    boardMatrix.push(row);
  }

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];

  const displayedRanks = isFlipped ? [...ranks].reverse() : ranks;
  const displayedFiles = isFlipped ? [...files].reverse() : files;

  const isGlassTheme = Boolean(palette.isGlass);
  const boardPx = SQUARE_SIZE * 8;
  const backdropStops = palette.backdropStops ?? ['#FCE8D5', '#E9D9F2', '#DCEBE3'];

  return (
    <View
      style={[
        styles.boardContainer,
        isGlassTheme && {
          backgroundColor: palette.frameBg,
          borderColor: palette.frameBorder,
          borderBottomColor: palette.frameLip,
          borderWidth: 1.5,
          borderBottomWidth: 9,
          borderRadius: 24,
          padding: 8,
          shadowColor: theme.isDark ? '#000' : (palette.frameLip ?? theme.primary),
          shadowOffset: { width: 0, height: 14 },
          shadowOpacity: theme.isDark ? 0.5 : 0.3,
          shadowRadius: 22,
          elevation: 12,
        },
        !isGlassTheme &&
          palette.frameLip && {
            borderBottomWidth: 6,
            borderBottomColor: palette.frameLip,
          },
      ]}
    >
      {isGlassTheme && (
        <View style={styles.frameTopSpecular} pointerEvents="none" />
      )}
      <Animated.View
        style={[
          styles.boardGrid,
          { width: boardPx, height: boardPx },
          isGlassTheme && styles.glassBoardGrid,
          cameraStyle,
        ]}
      >
        {isGlassTheme && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width={boardPx} height={boardPx}>
              <Defs>
                <SvgLinearGradient id="cozyGlassBg" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={backdropStops[0]} stopOpacity="1" />
                  <Stop offset="0.52" stopColor={backdropStops[1]} stopOpacity="1" />
                  <Stop offset="1" stopColor={backdropStops[2]} stopOpacity="1" />
                </SvgLinearGradient>
              </Defs>
              <Rect x="0" y="0" width={boardPx} height={boardPx} fill="url(#cozyGlassBg)" />
            </Svg>
          </View>
        )}
        {displayedRanks.map((rank, rIdx) => (
          <View key={rank} style={styles.rankRow}>
            {displayedFiles.map((file, fIdx) => {
              const square = `${file}${rank}` as Square;
              const origRow = isFlipped ? 7 - rIdx : rIdx;
              const origCol = isFlipped ? 7 - fIdx : fIdx;
              const piece = boardMatrix[origRow]?.[origCol];

              const isLight = (rIdx + fIdx) % 2 === 0;
              const isSelected = selectedSquare === square;
              const isLegalTarget = legalMoves.includes(square);
              const isCaptureTarget = warMap
                ? warMap.captureSquares.has(square)
                : isLegalTarget && Boolean(piece);
              const isQuietMove = warMap
                ? warMap.moveSquares.has(square)
                : isLegalTarget && !piece;
              const isDefender = Boolean(warMap?.defendSquares.has(square));
              const isLastMove = lastMove?.from === square || lastMove?.to === square;
              const isInCheck = inCheckSquare === square;

              const liveAction: ChessAnimAction =
                squareActions?.[square] ?? warMap?.squareActions[square] ?? 'idle';

              return (
                <TouchableOpacity
                  key={square}
                  activeOpacity={0.82}
                  disabled={disabled}
                  style={[
                    styles.square,
                    {
                      width: SQUARE_SIZE,
                      height: SQUARE_SIZE,
                      backgroundColor: isLight ? palette.light : palette.dark,
                    },
                    isGlassTheme && (isLight ? styles.glassTileLight : styles.glassTileDark),
                    isLastMove && styles.lastMoveOverlay,
                    isDefender && !isCaptureTarget && styles.defenderSquare,
                    isCaptureTarget && styles.captureSquareTint,
                    isSelected && styles.selectedSquare,
                    isInCheck && styles.inCheckSquare,
                  ]}
                  onPress={() => onSquarePress(square)}
                >
                  {fIdx === 0 && (
                    <Text
                      style={[
                        styles.coordRank,
                        { color: isLight ? palette.coordOnLight : palette.coordOnDark },
                      ]}
                    >
                      {rank}
                    </Text>
                  )}
                  {rIdx === 7 && (
                    <Text
                      style={[
                        styles.coordFile,
                        { color: isLight ? palette.coordOnLight : palette.coordOnDark },
                      ]}
                    >
                      {file}
                    </Text>
                  )}

                  {piece && activeMoveAnim?.to !== square && (
                    <View style={styles.pieceWrapper}>
                      {pieceStyle === 'classic' ? (
                        <MaterialCommunityIcons
                          name={PIECE_ICON_MAP[piece.type]}
                          size={SQUARE_SIZE * 0.76}
                          color={piece.color === 'w' ? '#FFFDF7' : '#1B222C'}
                          style={
                            piece.color === 'w'
                              ? styles.whitePieceContrast
                              : styles.blackPieceContrast
                          }
                        />
                      ) : (
                        <>
                          <View style={styles.groundShadow} />
                          <ChessActionVFX
                            action={liveAction}
                            size={SQUARE_SIZE}
                          />
                          <View style={isSelected ? styles.spriteSelected : undefined}>
                            <ChessSpriteActor
                              color={piece.color}
                              piece={piece.type}
                              view={
                                pieceStyle === '3d_perspective' && piece.color === bottomColor
                                  ? 'back'
                                  : 'front'
                              }
                              action={liveAction}
                              size={SQUARE_SIZE * 0.96}
                              seed={square}
                              loop={
                                liveAction === 'idle' ||
                                liveAction === 'walk' ||
                                liveAction === 'run' ||
                                liveAction === 'defend' ||
                                liveAction === 'victory'
                              }
                            />
                          </View>
                        </>
                      )}
                    </View>
                  )}

                  {(isCaptureTarget || isQuietMove) && (
                    <View style={styles.targetIndicatorContainer}>
                      {isCaptureTarget ? (
                        <View style={styles.captureTargetRing} />
                      ) : (
                        <View style={styles.moveTargetDot} />
                      )}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
        {pieceStyle !== 'classic' && activeMoveAnim && (
          <ChessTravelLayer
            anim={activeMoveAnim}
            squareSize={SQUARE_SIZE}
            isFlipped={isFlipped}
            bottomColor={bottomColor}
            onArrived={(seq) => onMoveAnimArrived?.(seq)}
          />
        )}
        {emote && (() => {
          const coords = squareToCoords(emote.square, SQUARE_SIZE, isFlipped);
          return (
            <ChessEmotionBubble
              key={emote.seq}
              emote={emote.kind}
              x={coords.x}
              y={coords.y}
              squareSize={SQUARE_SIZE}
            />
          );
        })()}
        {isGlassTheme && (
          <View style={styles.glassSheenOverlay} pointerEvents="none">
            <Svg width={boardPx} height={boardPx}>
              <Defs>
                <SvgLinearGradient id="cozyGlassSheen" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor="#FFFFFF" stopOpacity={palette.sheenOpacity ?? 0.24} />
                  <Stop offset="0.32" stopColor="#FFFFFF" stopOpacity="0.06" />
                  <Stop offset="0.65" stopColor="#FFFFFF" stopOpacity="0" />
                  <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.1" />
                </SvgLinearGradient>
              </Defs>
              <Rect x="0" y="0" width={boardPx} height={boardPx} fill="url(#cozyGlassSheen)" />
            </Svg>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    boardContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: 6,
      backgroundColor: theme.surface,
      borderRadius: 20,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
      shadowColor: theme.isDark ? '#000' : theme.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: theme.isDark ? 0.35 : 0.14,
      shadowRadius: 14,
      elevation: 6,
    },
    boardGrid: {
      overflow: 'hidden',
      borderRadius: 14,
    },
    glassBoardGrid: {
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: 'rgba(255, 255, 255, 0.72)',
    },
    frameTopSpecular: {
      position: 'absolute',
      top: 1.5,
      left: 20,
      right: 20,
      height: 2,
      borderRadius: 999,
      backgroundColor: 'rgba(255, 255, 255, 0.78)',
      zIndex: 4,
    },
    glassTileLight: {
      borderTopWidth: 1,
      borderLeftWidth: 1,
      borderBottomWidth: 1,
      borderRightWidth: 1,
      borderTopColor: 'rgba(255, 255, 255, 0.78)',
      borderLeftColor: 'rgba(255, 255, 255, 0.62)',
      borderBottomColor: 'rgba(130, 110, 95, 0.14)',
      borderRightColor: 'rgba(130, 110, 95, 0.12)',
    },
    glassTileDark: {
      borderTopWidth: 1,
      borderLeftWidth: 1,
      borderBottomWidth: 1,
      borderRightWidth: 1,
      borderTopColor: 'rgba(255, 255, 255, 0.34)',
      borderLeftColor: 'rgba(255, 255, 255, 0.24)',
      borderBottomColor: 'rgba(20, 28, 38, 0.24)',
      borderRightColor: 'rgba(20, 28, 38, 0.18)',
    },
    glassSheenOverlay: {
      ...StyleSheet.absoluteFill,
      zIndex: 1,
    },
    rankRow: {
      flexDirection: 'row',
    },
    square: {
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    lastMoveOverlay: {
      backgroundColor: 'rgba(246, 209, 75, 0.62)',
    },
    selectedSquare: {
      backgroundColor: 'rgba(56, 189, 128, 0.62)',
      borderWidth: 2,
      borderColor: '#FFFFFF',
    },
    inCheckSquare: {
      backgroundColor: 'rgba(225, 91, 100, 0.72)',
    },
    coordRank: {
      position: 'absolute',
      top: 2,
      left: 3,
      fontSize: 9,
      fontWeight: '800',
    },
    coordFile: {
      position: 'absolute',
      bottom: 1,
      right: 3,
      fontSize: 9,
      fontWeight: '800',
    },
    pieceWrapper: {
      zIndex: 2,
      alignItems: 'center',
      justifyContent: 'flex-end',
      width: SQUARE_SIZE,
      height: SQUARE_SIZE,
    },
    groundShadow: {
      position: 'absolute',
      bottom: 2,
      width: SQUARE_SIZE * 0.56,
      height: 6,
      borderRadius: 999,
      backgroundColor: 'rgba(15, 23, 42, 0.24)',
    },
    spriteImg: {
      width: SQUARE_SIZE * 0.94,
      height: SQUARE_SIZE * 0.98,
    },
    spriteSelected: {
      transform: [{ scale: 1.1 }, { translateY: -3 }],
    },
    whitePieceContrast: {
      textShadowColor: 'rgba(20, 28, 38, 0.85)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    blackPieceContrast: {
      textShadowColor: 'rgba(255, 253, 245, 0.62)',
      textShadowOffset: { width: 0, height: 0 },
      textShadowRadius: 2.5,
    },
    targetIndicatorContainer: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 3,
    },
    moveTargetDot: {
      width: Math.round(SQUARE_SIZE * 0.3),
      height: Math.round(SQUARE_SIZE * 0.3),
      borderRadius: Math.round(SQUARE_SIZE * 0.15),
      backgroundColor: 'rgba(16, 185, 129, 0.78)',
      borderWidth: 1.5,
      borderColor: 'rgba(255, 255, 255, 0.85)',
    },
    captureTargetRing: {
      width: SQUARE_SIZE - 4,
      height: SQUARE_SIZE - 4,
      borderRadius: (SQUARE_SIZE - 4) / 2,
      borderWidth: 3.5,
      borderColor: '#EF4444',
    },
    captureSquareTint: {
      borderWidth: 2,
      borderColor: '#EF4444',
      backgroundColor: 'rgba(239, 68, 68, 0.24)',
    },
    defenderSquare: {
      borderWidth: 1.5,
      borderColor: 'rgba(56, 189, 248, 0.65)',
    },
  });
