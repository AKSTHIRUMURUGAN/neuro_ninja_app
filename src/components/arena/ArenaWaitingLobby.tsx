import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { QrCodeMatrix } from '../guardian/QrCodeMatrix';
import { RoomChatDrawer } from './RoomChatDrawer';
import type { ArenaRoomState } from '../../services/games/arena-multiplayer-service';
import type {
  ArenaChatMessage,
  ArenaTransport,
} from '../../services/games/arena-room-protocol';
import { resolveMascotSource } from '../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface ArenaWaitingLobbyProps {
  room: ArenaRoomState;
  gameTitle: string;
  qrPayload: string;
  transport?: ArenaTransport;
  chatMessages?: ArenaChatMessage[];
  localReady?: boolean;
  onToggleReady?: () => void;
  onSendChat?: (text: string, isQuick?: boolean) => void;
  onSendEmoji?: (emoji: string) => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export function ArenaWaitingLobby({
  room,
  gameTitle,
  qrPayload,
  transport,
  chatMessages,
  localReady = true,
  onToggleReady,
  onSendChat,
  onSendEmoji,
  onStartMatch,
  onLeave,
}: ArenaWaitingLobbyProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const localPlayer = room.players.find((p) => p.userId === room.localPlayerId);
  const isHost = Boolean(localPlayer?.isHost) || room.players[0]?.userId === room.localPlayerId;
  const host = room.players[0];
  const challenger = room.players[1];

  const resolvedTransport: ArenaTransport =
    transport ?? (room.onlineSynced ? 'online' : 'offline_local');
  const transportLabel =
    resolvedTransport === 'lan'
      ? 'LAN · Same Wi-Fi'
      : resolvedTransport === 'online'
        ? 'Online · Live Room'
        : 'Offline Room';
  const transportColor =
    resolvedTransport === 'lan'
      ? '#7C3AED'
      : resolvedTransport === 'online'
        ? '#10B981'
        : '#D97706';

  const hostReady = host?.userId ? (room.readyMap?.[host.userId] ?? true) : true;
  const challengerReady = challenger?.userId ? (room.readyMap?.[challenger.userId] ?? true) : false;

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
    <ScrollView
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <View style={[styles.transportPill, { backgroundColor: hexToRgba(transportColor, 0.14) }]}>
          <View style={[styles.transportDot, { backgroundColor: transportColor }]} />
          <Text style={[styles.transportText, { color: transportColor }]}>
            {transportLabel} · Seed #{room.seed}
          </Text>
        </View>

        <Text style={styles.title}>{gameTitle}</Text>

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
              <Ionicons name="share-social-outline" size={15} color="#0284C7" />
              <Text style={[styles.codeBtnText, { color: '#0284C7' }]}>Share</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.codeBtn} onPress={() => setShowQr((v) => !v)}>
              <Ionicons name="qr-code-outline" size={15} color="#D97706" />
              <Text style={[styles.codeBtnText, { color: '#D97706' }]}>
                {showQr ? 'Hide QR' : 'QR'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {showQr && (
          <View style={styles.qrWrap}>
            <QrCodeMatrix value={qrPayload} size={146} />
          </View>
        )}

        {/* 1v1 Profile Slots */}
        <View style={styles.vsSlotsRow}>
          <View style={[styles.playerSlot, { borderColor: '#10B981' }]}>
            <Image
              source={resolveMascotSource(hostReady ? 'celebrating' : 'idle', 52)}
              style={styles.slotMascot}
              contentFit="contain"
            />
            <Text style={styles.slotName} numberOfLines={1}>
              {host?.name || room.hostName}
            </Text>
            <View style={styles.readyBadge}>
              <Text style={styles.readyText}>HOST · {hostReady ? 'READY' : 'WAIT'}</Text>
            </View>
          </View>

          <View style={styles.vsBadge}>
            <Text style={styles.vsText}>VS</Text>
          </View>

          <View
            style={[
              styles.playerSlot,
              {
                borderColor: challenger ? '#0284C7' : theme.cardBorder,
                borderStyle: challenger ? 'solid' : 'dashed',
              },
            ]}
          >
            {challenger ? (
              <>
                <Image
                  source={resolveMascotSource(challengerReady ? 'cheering' : 'idle', 52)}
                  style={styles.slotMascot}
                  contentFit="contain"
                />
                <Text style={styles.slotName} numberOfLines={1}>
                  {challenger.name}
                </Text>
                <View style={[styles.readyBadge, { backgroundColor: hexToRgba('#0284C7', 0.14) }]}>
                  <Text style={[styles.readyText, { color: '#0284C7' }]}>
                    {challengerReady ? 'READY' : 'JOINED'}
                  </Text>
                </View>
              </>
            ) : (
              <>
                <ActivityIndicator size="small" color={theme.textMuted} style={{ marginVertical: 10 }} />
                <Text style={[styles.slotName, { color: theme.textMuted }]}>Open Slot</Text>
                <Text style={styles.waitingHint}>Share code or QR</Text>
              </>
            )}
          </View>
        </View>

        {/* Actions */}
        {onToggleReady && (
          <TouchableOpacity
            style={[styles.readyToggleBtn, localReady && styles.readyToggleActive]}
            onPress={() => {
              void Haptics.selectionAsync();
              onToggleReady();
            }}
          >
            <Ionicons
              name={localReady ? 'checkmark-circle' : 'ellipse-outline'}
              size={18}
              color={localReady ? '#10B981' : theme.textSecondary}
            />
            <Text style={[styles.readyToggleText, localReady && { color: '#10B981' }]}>
              {localReady ? 'You are Ready!' : 'Tap to Ready Up'}
            </Text>
          </TouchableOpacity>
        )}

        {isHost ? (
          <TouchableOpacity
            style={styles.startBtn}
            onPress={() => {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              onStartMatch();
            }}
          >
            <Ionicons name="flash" size={18} color={theme.primaryText} />
            <Text style={styles.startBtnText}>
              {challenger ? 'Start Synced Match Now' : 'Start Match Solo / Early'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.waitingHostBox}>
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={styles.waitingHostText}>
              Waiting for {host?.name || 'Host'} to start…
            </Text>
          </View>
        )}

        {/* Quick Chat & Emoji Drawer */}
        {onSendChat && onSendEmoji && (
          <RoomChatDrawer
            messages={chatMessages ?? room.chatMessages ?? []}
            localPlayerId={room.localPlayerId}
            onSendChat={onSendChat}
            onSendEmoji={onSendEmoji}
          />
        )}

        <TouchableOpacity style={styles.leaveBtn} onPress={onLeave}>
          <Text style={styles.leaveText}>Leave Lobby</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: { flexGrow: 1, justifyContent: 'center', padding: 16 },
    card: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 26,
      padding: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 12,
      shadowColor: theme.ambientGlow ?? theme.primarySoft,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: theme.isDark ? 0.4 : 0.7,
      shadowRadius: 18,
      elevation: 4,
    },
    transportPill: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
    },
    transportDot: { width: 7, height: 7, borderRadius: 3.5 },
    transportText: { fontSize: 11, fontWeight: '800' },
    title: { fontSize: 22, fontWeight: '900', color: theme.textPrimary, textAlign: 'center' },
    codeBox: {
      backgroundColor: theme.surface,
      borderRadius: 18,
      padding: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      gap: 5,
    },
    codeLabel: { fontSize: 9.5, fontWeight: '800', color: theme.textMuted, letterSpacing: 1.2 },
    codeValue: { fontSize: 25, fontWeight: '900', color: theme.textPrimary, letterSpacing: 3 },
    codeActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
    codeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: theme.bg,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    codeBtnText: { fontSize: 11.5, fontWeight: '800', color: '#10B981' },
    qrWrap: {
      alignSelf: 'center',
      backgroundColor: '#FFFFFF',
      padding: 10,
      borderRadius: 16,
    },
    vsSlotsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    playerSlot: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: 18,
      padding: 10,
      borderWidth: 1.5,
      alignItems: 'center',
      gap: 5,
      minHeight: 116,
      justifyContent: 'center',
    },
    slotMascot: { width: 48, height: 48 },
    slotName: { fontSize: 13, fontWeight: '800', color: theme.textPrimary },
    readyBadge: {
      backgroundColor: hexToRgba('#10B981', 0.14),
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    readyText: { fontSize: 9.5, fontWeight: '900', color: '#10B981' },
    waitingHint: { fontSize: 10.5, color: theme.textMuted },
    vsBadge: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    vsText: { fontSize: 10.5, fontWeight: '900', color: '#D97706' },
    readyToggleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    readyToggleActive: {
      borderColor: hexToRgba('#10B981', 0.5),
      backgroundColor: hexToRgba('#10B981', 0.1),
    },
    readyToggleText: { fontSize: 12.5, fontWeight: '800', color: theme.textSecondary },
    startBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 13,
    },
    startBtnText: { fontSize: 14, fontWeight: '900', color: theme.primaryText },
    waitingHostBox: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 999,
      paddingVertical: 13,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    waitingHostText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    leaveBtn: { alignItems: 'center', paddingVertical: 6 },
    leaveText: { fontSize: 12.5, fontWeight: '700', color: theme.textMuted },
  });
