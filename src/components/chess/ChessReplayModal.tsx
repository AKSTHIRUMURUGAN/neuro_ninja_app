import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { ChessBoard, type ChessBoardThemeId } from '../dojo/chess-board';
import type { SavedChessMatch } from '../../services/chess/chess-history-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

interface ChessReplayModalProps {
  visible: boolean;
  match: SavedChessMatch | null;
  boardTheme?: ChessBoardThemeId;
  onClose: () => void;
}

export function ChessReplayModal({
  visible,
  match,
  boardTheme,
  onClose,
}: ChessReplayModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [ply, setPly] = useState(0);
  const [playing, setPlaying] = useState(false);

  const maxPly = match ? Math.max(0, match.fenHistory.length - 1) : 0;

  useEffect(() => {
    if (!visible || !match) return;
    const t = setTimeout(() => {
      setPly(0);
      setPlaying(false);
    }, 0);
    return () => clearTimeout(t);
  }, [visible, match]);

  useEffect(() => {
    if (!playing || !visible || !match) return;
    const id = setInterval(() => {
      setPly((prev) => {
        if (prev >= maxPly) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 950);
    return () => clearInterval(id);
  }, [playing, visible, match, maxPly]);

  if (!match) return null;

  const currentFen = match.fenHistory[ply] ?? match.fenHistory[0];

  const handleSharePgn = async () => {
    const text = `Ninja Chess (${match.result.toUpperCase()} — ${match.reason})\nvs ${match.opponentName}\n\n${match.pgn}`;
    await Clipboard.setStringAsync(text).catch(() => {});
    void Share.share({ message: text }).catch(() => {});
    showToast({ title: 'PGN copied!', message: 'Ready to share.', mood: 'happy' });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>
                {match.result.toUpperCase()} · {match.reason.toUpperCase()}
              </Text>
              <Text style={styles.title}>Replay vs {match.opponentName}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ChessBoard
            fen={currentFen}
            selectedSquare={null}
            legalMoves={[]}
            isFlipped={match.playerColor === 'b'}
            boardTheme={boardTheme}
            pieceStyle="3d_perspective"
            playerColor={match.playerColor}
            onSquarePress={() => {}}
            disabled
          />

          <Text style={styles.plyLabel}>
            Move {ply} / {maxPly}
            {ply > 0 && match.moves[ply - 1] ? ` · ${match.moves[ply - 1]}` : ' · Start'}
          </Text>

          {/* Scrub Move Chips */}
          {match.moves.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.moveStrip}
              contentContainerStyle={{ gap: 6, alignItems: 'center' }}
            >
              {match.moves.map((san, idx) => {
                const active = ply === idx + 1;
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.movePill, active && styles.movePillActive]}
                    onPress={() => {
                      setPlaying(false);
                      setPly(idx + 1);
                    }}
                  >
                    <Text style={[styles.moveText, active && styles.moveTextActive]}>
                      {Math.floor(idx / 2) + 1}.{idx % 2 === 1 ? '..' : ''} {san}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Playback Controls (|< < ▶/⏸ > >|) */}
          <View style={styles.controls}>
            <TouchableOpacity
              style={styles.ctrlBtn}
              onPress={() => {
                setPlaying(false);
                setPly(0);
              }}
            >
              <Ionicons name="play-skip-back" size={19} color={theme.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.ctrlBtn}
              onPress={() => {
                setPlaying(false);
                setPly((p) => Math.max(0, p - 1));
              }}
            >
              <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.playBtn}
              onPress={() => {
                if (ply >= maxPly) setPly(0);
                setPlaying((v) => !v);
              }}
            >
              <Ionicons
                name={playing ? 'pause' : 'play'}
                size={22}
                color={theme.primaryText}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.ctrlBtn}
              onPress={() => {
                setPlaying(false);
                setPly((p) => Math.min(maxPly, p + 1));
              }}
            >
              <Ionicons name="chevron-forward" size={22} color={theme.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.ctrlBtn}
              onPress={() => {
                setPlaying(false);
                setPly(maxPly);
              }}
            >
              <Ionicons name="play-skip-forward" size={19} color={theme.textPrimary} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.shareBtn} onPress={() => void handleSharePgn()}>
            <Ionicons name="share-outline" size={16} color={theme.primary} />
            <Text style={styles.shareText}>Copy &amp; Share PGN</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.46)', justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingTop: 10,
      paddingBottom: 24,
      gap: 10,
      alignItems: 'center',
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: theme.cardBorder },
    header: { flexDirection: 'row', alignItems: 'center', width: '100%', paddingHorizontal: 4 },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1 },
    title: { fontSize: 17, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plyLabel: { fontSize: 12.5, fontWeight: '800', color: theme.textSecondary },
    moveStrip: { flexGrow: 0, maxHeight: 34, width: '100%' },
    movePill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    movePillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    moveText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    moveTextActive: { color: theme.primaryText, fontWeight: '900' },
    controls: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
    ctrlBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playBtn: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    shareBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      width: '100%',
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    shareText: { fontSize: 13, fontWeight: '800', color: theme.primary },
  });
