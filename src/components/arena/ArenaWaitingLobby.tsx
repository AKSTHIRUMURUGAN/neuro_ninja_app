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

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 18 },
  card: {
    backgroundColor: '#0F1829',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 14,
  },
  kicker: { fontSize: 10.5, fontWeight: '900', color: '#10B981', letterSpacing: 1.4, textAlign: 'center' },
  title: { fontSize: 22, fontWeight: '900', color: '#F8FAFC', textAlign: 'center' },
  sub: { fontSize: 12, color: '#94A3B8', textAlign: 'center', marginTop: -8 },
  codeBox: {
    backgroundColor: '#070A11',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
    alignItems: 'center',
    gap: 6,
  },
  codeLabel: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 1.2 },
  codeValue: { fontSize: 26, fontWeight: '900', color: '#F8FAFC', letterSpacing: 3 },
  codeActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  codeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#111C30',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  codeBtnText: { fontSize: 11.5, fontWeight: '800', color: '#10B981' },
  qrWrap: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 14,
  },
  vsSlotsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  playerSlot: {
    flex: 1,
    backgroundColor: '#0B1220',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 5,
    minHeight: 104,
    justifyContent: 'center',
  },
  slotAvatar: { fontSize: 24 },
  slotName: { fontSize: 13.5, fontWeight: '800', color: '#F8FAFC' },
  readyBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  readyText: { fontSize: 9.5, fontWeight: '900', color: '#10B981' },
  waitingHint: { fontSize: 10, color: '#475569' },
  vsBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsText: { fontSize: 11, fontWeight: '900', color: '#F59E0B' },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    borderRadius: 14,
    paddingVertical: 14,
  },
  startBtnText: { fontSize: 14.5, fontWeight: '900', color: '#070A11' },
  waitingHostBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#0B1220',
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  waitingHostText: { fontSize: 12.5, fontWeight: '700', color: '#94A3B8' },
  leaveBtn: { alignItems: 'center', paddingVertical: 6 },
  leaveText: { fontSize: 12.5, fontWeight: '700', color: '#64748B' },
});
