import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Square, PieceSymbol, Color } from 'chess.js';
import type { ChessPieceStyle } from '../../constants/chess-pieces';
import type { ChessAnimAction } from '../../constants/chess-anims';
import { ChessSpriteActor } from '../chess/ChessSpriteActor';
import { ChessActionVFX } from '../chess/ChessActionVFX';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export type ChessBoardThemeId = 'sage' | 'wood' | 'matcha' | 'mist' | 'ocean' | 'walnut';

export const CHESS_BOARD_THEMES: Record<
  ChessBoardThemeId,
  { label: string; light: string; dark: string; coordOnLight: string; coordOnDark: string }
> = {
  sage: {
    label: 'Sage',
    light: '#EEEED2',
    dark: '#769656',
    coordOnLight: '#5D7A42',
    coordOnDark: '#EEEED2',
  },
  wood: {
    label: 'Wood',
    light: '#F0D9B5',
    dark: '#B58863',
    coordOnLight: '#8E6644',
    coordOnDark: '#F0D9B5',
  },
  matcha: {
    label: 'Matcha',
    light: '#F5F2E9',
    dark: '#8FB996',
    coordOnLight: '#5B8463',
    coordOnDark: '#F5F2E9',
  },
  mist: {
    label: 'Mist',
    light: '#B6C6D6',
    dark: '#637A92',
    coordOnLight: '#3B5066',
    coordOnDark: '#E6EFF7',
  },
  ocean: {
    label: 'Ocean',
    light: '#E3EEF5',
    dark: '#5A8AB0',
    coordOnLight: '#3A6282',
    coordOnDark: '#F0F8FF',
  },
  walnut: {
    label: 'Walnut',
    light: '#E8D5BC',
    dark: '#8C6239',
    coordOnLight: '#6A4726',
    coordOnDark: '#F5E9D9',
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
  onSquarePress,
  disabled = false,
}: ChessBoardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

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

  return (
    <View style={styles.boardContainer}>
      <View style={[styles.boardGrid, { width: SQUARE_SIZE * 8, height: SQUARE_SIZE * 8 }]}>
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
              const isLastMove = lastMove?.from === square || lastMove?.to === square;
              const isInCheck = inCheckSquare === square;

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
                    isLastMove && styles.lastMoveOverlay,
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

                  {piece && (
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
                            action={squareActions?.[square] ?? 'idle'}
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
                              action={squareActions?.[square] ?? 'idle'}
                              size={SQUARE_SIZE * 0.96}
                              seed={square}
                              loop={
                                !squareActions?.[square] ||
                                squareActions[square] === 'idle' ||
                                squareActions[square] === 'walk' ||
                                squareActions[square] === 'run' ||
                                squareActions[square] === 'victory'
                              }
                            />
                          </View>
                        </>
                      )}
                    </View>
                  )}

                  {isLegalTarget && (
                    <View style={styles.targetIndicatorContainer}>
                      {piece ? (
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
      </View>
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
      backgroundColor: 'rgba(20, 32, 24, 0.28)',
    },
    captureTargetRing: {
      width: SQUARE_SIZE - 4,
      height: SQUARE_SIZE - 4,
      borderRadius: (SQUARE_SIZE - 4) / 2,
      borderWidth: 3.5,
      borderColor: 'rgba(20, 32, 24, 0.32)',
    },
  });
