import React, { useState } from 'react';
import {
  ActivityIndicator,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { QrCodeMatrix } from '../guardian/QrCodeMatrix';
import type { ArenaRoomState } from '../../services/games/arena-multiplayer-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface ArenaWaitingLobbyProps {
  room: ArenaRoomState;
  gameTitle: string;
  qrPayload: string;
  onStartMatch: () => void;
  onLeave: () => void;
}

export function ArenaWaitingLobby({
  room,
  gameTitle,
  qrPayload,
  onStartMatch,
  onLeave,
}: ArenaWaitingLobbyProps) {
  const styles = useThemedStyles(createStyles);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const localPlayer = room.players.find((p) => p.userId === room.localPlayerId);
  const isHost = Boolean(localPlayer?.isHost) || room.players[0]?.userId === room.localPlayerId;
  const host = room.players[0];
  const challenger = room.players[1];

  const handleCopy = async () => {
    await Clipboard.setStringAsync(room.roomCode);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await Share.share({
      message: `Join my NeuroNinja Arena duel (${gameTitle})!\nRoom Code: ${room.roomCode}\nOpen NeuroNinja → Neuro Arena → Join Room`,
    }).catch(() => {});
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.kicker}>MULTIPLAYER WAITING LOBBY</Text>
        <Text style={styles.title}>{gameTitle}</Text>
        <Text style={styles.sub}>
          {room.onlineSynced ? '🟢 Live Synced Room' : '🟡 Local / Offline Room'} · Seed #{room.seed}
        </Text>

        {/* Shareable Room Code Box */}
        <View style={styles.codeBox}>
          <Text style={styles.codeLabel}>ROOM CODE</Text>
          <Text style={styles.codeValue}>{room.roomCode}</Text>
          <View style={styles.codeActions}>
            <TouchableOpacity style={styles.codeBtn} onPress={() => void handleCopy()}>
              <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={15} color="#10B981" />
              <Text style={styles.codeBtnText}>{copied ? 'Copied!' : 'Copy'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.codeBtn} onPress={() => void handleShare()}>
              <Ionicons name="share-social-outline" size={15} color="#38BDF8" />
              <Text style={[styles.codeBtnText, { color: '#38BDF8' }]}>Share</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.codeBtn} onPress={() => setShowQr((v) => !v)}>
              <Ionicons name="qr-code-outline" size={15} color="#F59E0B" />
              <Text style={[styles.codeBtnText, { color: '#F59E0B' }]}>
                {showQr ? 'Hide QR' : 'QR'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {showQr && (
          <View style={styles.qrWrap}>
            <QrCodeMatrix value={qrPayload} size={140} />
          </View>
        )}

        {/* 1v1 Player Slots */}
        <View style={styles.vsSlotsRow}>
          <View style={[styles.playerSlot, { borderColor: '#10B981' }]}>
            <Text style={styles.slotAvatar}>🥷</Text>
            <Text style={styles.slotName} numberOfLines={1}>
              {host?.name || room.hostName}
            </Text>
            <View style={styles.readyBadge}>
              <Text style={styles.readyText}>HOST · READY</Text>
            </View>
          </View>

          <View style={styles.vsBadge}>
            <Text style={styles.vsText}>VS</Text>
          </View>

          <View
            style={[
              styles.playerSlot,
              { borderColor: challenger ? '#38BDF8' : '#334155', borderStyle: challenger ? 'solid' : 'dashed' },
            ]}
          >
            {challenger ? (
              <>
                <Text style={styles.slotAvatar}>⚡</Text>
                <Text style={styles.slotName} numberOfLines={1}>
                  {challenger.name}
                </Text>
                <View style={[styles.readyBadge, { backgroundColor: 'rgba(56, 189, 248, 0.16)' }]}>
                  <Text style={[styles.readyText, { color: '#38BDF8' }]}>JOINED</Text>
                </View>
              </>
            ) : (
              <>
                <ActivityIndicator size="small" color="#64748B" style={{ marginVertical: 6 }} />
                <Text style={[styles.slotName, { color: '#64748B' }]}>Waiting...</Text>
                <Text style={styles.waitingHint}>Share code above</Text>
              </>
            )}
          </View>
        </View>

        {isHost ? (
          <TouchableOpacity
            style={styles.startBtn}
            onPress={() => {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              onStartMatch();
            }}
          >
            <Ionicons name="flash" size={18} color="#070A11" />
            <Text style={styles.startBtnText}>
              {challenger ? 'Start Synced Match Now' : 'Start Match Solo / Early'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.waitingHostBox}>
            <ActivityIndicator size="small" color="#10B981" />
            <Text style={styles.waitingHostText}>
              Waiting for {host?.name || 'Host'} to start the match...
            </Text>
          </View>
        )}

        <TouchableOpacity style={styles.leaveBtn} onPress={onLeave}>
          <Text style={styles.leaveText}>Leave Lobby</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 18 },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 14,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  kicker: { fontSize: 10.5, fontWeight: '900', color: theme.primary, letterSpacing: 1.4, textAlign: 'center' },
  title: { fontSize: 22, fontWeight: '900', color: theme.textPrimary, textAlign: 'center' },
  sub: { fontSize: 12, color: theme.textSecondary, textAlign: 'center', marginTop: -8 },
  codeBox: {
    backgroundColor: theme.bg,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    gap: 6,
  },
  codeLabel: { fontSize: 10, fontWeight: '800', color: theme.textMuted, letterSpacing: 1.2 },
  codeValue: { fontSize: 26, fontWeight: '900', color: theme.textPrimary, letterSpacing: 3 },
  codeActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  codeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.surface,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  codeBtnText: { fontSize: 11.5, fontWeight: '800', color: theme.primary },
  qrWrap: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 14,
  },
  vsSlotsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  playerSlot: {
    flex: 1,
    backgroundColor: theme.tabBarBg,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 5,
    minHeight: 104,
    justifyContent: 'center',
  },
  slotAvatar: { fontSize: 24 },
  slotName: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
  readyBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  readyText: { fontSize: 9.5, fontWeight: '900', color: theme.primary },
  waitingHint: { fontSize: 10, color: theme.textMuted },
  vsBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsText: { fontSize: 11, fontWeight: '900', color: theme.warning },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  startBtnText: { fontSize: 14.5, fontWeight: '900', color: theme.bg },
  waitingHostBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: theme.tabBarBg,
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  waitingHostText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
  leaveBtn: { alignItems: 'center', paddingVertical: 6 },
  leaveText: { fontSize: 12.5, fontWeight: '700', color: theme.textMuted },
});
