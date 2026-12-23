import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { QrCodeMatrix } from '../guardian/QrCodeMatrix';
import {
  arenaMultiplayerService,
  type ArenaRoomState,
} from '../../services/games/arena-multiplayer-service';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

interface ChessLobbySheetProps {
  visible: boolean;
  onClose: () => void;
  onStartMatch: (opts: {
    mode: 'ai' | 'local_2p' | 'online';
    roomCode?: string;
    opponentName?: string;
  }) => void;
}

export function ChessLobbySheet({
  visible,
  onClose,
  onStartMatch,
}: ChessLobbySheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [tab, setTab] = useState<'online' | 'local' | 'ai'>('online');
  const [room, setRoom] = useState<ArenaRoomState | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [pulseAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!room || countdown !== null) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.18, duration: 750, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [room, countdown, pulseAnim]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const code = room?.roomCode;
      const t = setTimeout(() => {
        setCountdown(null);
        setRoom(null);
        onClose();
        onStartMatch({
          mode: code ? 'online' : 'ai',
          roomCode: code,
          opponentName: code ? 'Online Opponent' : 'Ninja Bot',
        });
      }, 250);
      return () => clearTimeout(t);
    }
    const timer = setTimeout(() => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setCountdown((c) => (c !== null ? c - 1 : null));
    }, 850);
    return () => clearTimeout(timer);
  }, [countdown, room, onClose, onStartMatch]);

  const handleCreateRoom = async () => {
    const created = await arenaMultiplayerService.createRoom('chess-ai');
    setRoom(created);
    await Clipboard.setStringAsync(created.roomCode).catch(() => {});
    showToast({
      title: 'Chess room created!',
      message: `Code ${created.roomCode} copied for your friend.`,
      mood: 'celebrate',
    });
  };

  const handleJoinRoom = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    const joined = await arenaMultiplayerService.joinRoom(code, 'chess-ai');
    setRoom(joined);
    setCountdown(3);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>NINJA CHESS ARENA</Text>
              <Text style={styles.title}>Play &amp; Matchmaking</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          {countdown !== null ? (
            <View style={styles.countdownWrap}>
              <Text style={styles.countdownSub}>Opponent ready! Starting in</Text>
              <Text style={styles.countdownNum}>{countdown > 0 ? countdown : 'GO!'}</Text>
            </View>
          ) : (
            <>
              <View style={styles.segment}>
                {(
                  [
                    { id: 'online', label: 'Online' },
                    { id: 'local', label: '2P Local' },
                    { id: 'ai', label: 'vs AI' },
                  ] as const
                ).map((t) => {
                  const active = tab === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[styles.segBtn, active && styles.segBtnActive]}
                      onPress={() => {
                        setRoom(null);
                        setTab(t.id);
                      }}
                    >
                      <Text style={[styles.segText, active && styles.segTextActive]}>
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {tab === 'online' ? (
                room ? (
                  <View style={styles.waitingBox}>
                    <View style={styles.vsRow}>
                      <View style={styles.avatarCircle}>
                        <Ionicons name="person" size={22} color={theme.primary} />
                      </View>
                      <Text style={styles.vsText}>VS</Text>
                      <Animated.View
                        style={[
                          styles.avatarCircle,
                          styles.waitingCircle,
                          { transform: [{ scale: pulseAnim }] },
                        ]}
                      >
                        <ActivityIndicator size="small" color={theme.primary} />
                      </Animated.View>
                    </View>
                    <Text style={styles.waitingTitle}>Waiting for opponent…</Text>
                    <View style={styles.qrFrame}>
                      <QrCodeMatrix
                        value={arenaMultiplayerService.buildRoomQrPayload(room)}
                        size={140}
                      />
                    </View>
                    <Text style={styles.roomCode}>{room.roomCode}</Text>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      onPress={() => setCountdown(3)}
                    >
                      <Text style={styles.primaryBtnText}>Start Match (3-2-1)</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.body}>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      onPress={() => void handleCreateRoom()}
                    >
                      <Ionicons name="add-circle-outline" size={18} color={theme.primaryText} />
                      <Text style={styles.primaryBtnText}>Create Online Room &amp; QR</Text>
                    </TouchableOpacity>

                    <View style={styles.joinRow}>
                      <TextInput
                        style={styles.codeInput}
                        value={joinCode}
                        onChangeText={setJoinCode}
                        placeholder="Enter 6-char room code"
                        placeholderTextColor={theme.textMuted}
                        autoCapitalize="characters"
                      />
                      <TouchableOpacity
                        style={[styles.joinBtn, !joinCode.trim() && { opacity: 0.45 }]}
                        disabled={!joinCode.trim()}
                        onPress={() => void handleJoinRoom()}
                      >
                        <Text style={styles.joinBtnText}>Join</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )
              ) : tab === 'local' ? (
                <View style={styles.body}>
                  <Text style={styles.desc}>
                    Pass &amp; Play 2-Player Chess on this phone with crisp board orientation &amp; full clock.
                  </Text>
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() => {
                      onClose();
                      onStartMatch({ mode: 'local_2p', opponentName: 'Player 2' });
                    }}
                  >
                    <Ionicons name="people-outline" size={18} color={theme.primaryText} />
                    <Text style={styles.primaryBtnText}>Start 2P Match</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.body}>
                  <Text style={styles.desc}>
                    Challenge calibrated Ninja Chess Bots (`Novice 600` to `Sensei 1550`) with Hints, Undo &amp; Replay.
                  </Text>
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() => {
                      onClose();
                      onStartMatch({ mode: 'ai', opponentName: 'Ninja Bot' });
                    }}
                  >
                    <MaterialCommunityIcons name="robot-outline" size={18} color={theme.primaryText} />
                    <Text style={styles.primaryBtnText}>Play vs AI</Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.42)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 28,
      gap: 12,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
    },
    header: { flexDirection: 'row', alignItems: 'center' },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segment: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
    segBtnActive: { backgroundColor: theme.primary },
    segText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    segTextActive: { color: theme.primaryText, fontWeight: '800' },
    body: { gap: 12, paddingVertical: 6 },
    desc: { fontSize: 13.5, lineHeight: 20, color: theme.textSecondary },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 14,
      borderRadius: 999,
      backgroundColor: theme.primary,
      width: '100%',
    },
    primaryBtnText: { fontSize: 14, fontWeight: '900', color: theme.primaryText },
    joinRow: { flexDirection: 'row', gap: 8 },
    codeInput: {
      flex: 1,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
      letterSpacing: 1,
    },
    joinBtn: {
      paddingHorizontal: 20,
      borderRadius: 14,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.4),
      alignItems: 'center',
      justifyContent: 'center',
    },
    joinBtnText: { fontSize: 13.5, fontWeight: '800', color: theme.primary },
    waitingBox: { alignItems: 'center', gap: 10, paddingVertical: 6 },
    vsRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
    avatarCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: theme.primarySoft,
      borderWidth: 2,
      borderColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    waitingCircle: {
      borderStyle: 'dashed',
      backgroundColor: theme.surface,
    },
    vsText: { fontSize: 15, fontWeight: '900', color: theme.textMuted },
    waitingTitle: { fontSize: 14, fontWeight: '800', color: theme.textPrimary },
    qrFrame: { padding: 10, borderRadius: 18, backgroundColor: '#FFFFFF' },
    roomCode: { fontSize: 20, fontWeight: '900', letterSpacing: 2, color: theme.primary },
    countdownWrap: { alignItems: 'center', paddingVertical: 32, gap: 6 },
    countdownSub: { fontSize: 14, fontWeight: '700', color: theme.textSecondary },
    countdownNum: { fontSize: 64, fontWeight: '900', color: theme.primary },
  });
