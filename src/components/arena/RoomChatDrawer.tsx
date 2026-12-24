import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  COZY_EMOJI_SET,
  QUICK_CHAT_PHRASES,
  type ArenaChatMessage,
} from '../../services/games/arena-room-protocol';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface RoomChatDrawerProps {
  messages: ArenaChatMessage[];
  localPlayerId?: string;
  onSendChat: (text: string, isQuick?: boolean) => void;
  onSendEmoji: (emoji: string) => void;
  compact?: boolean;
}

export function RoomChatDrawer({
  messages,
  localPlayerId,
  onSendChat,
  onSendEmoji,
  compact = false,
}: RoomChatDrawerProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [draft, setDraft] = useState('');
  const [expanded, setExpanded] = useState(!compact);

  const handleSend = () => {
    const clean = draft.trim();
    if (!clean) return;
    void Haptics.selectionAsync();
    onSendChat(clean, false);
    setDraft('');
  };

  return (
    <View style={styles.container}>
      {/* Emoji Reaction Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.emojiRow}
      >
        {COZY_EMOJI_SET.map((emoji) => (
          <TouchableOpacity
            key={emoji}
            style={styles.emojiBtn}
            activeOpacity={0.75}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onSendEmoji(emoji);
            }}
          >
            <Text style={styles.emojiText}>{emoji}</Text>
          </TouchableOpacity>
        ))}
        {compact && (
          <TouchableOpacity
            style={styles.toggleBtn}
            onPress={() => setExpanded((v) => !v)}
          >
            <Ionicons
              name={expanded ? 'chatbubble' : 'chatbubble-outline'}
              size={14}
              color={theme.primary}
            />
            <Text style={styles.toggleText}>
              {expanded ? 'Hide' : `Chat${messages.length > 0 ? ` (${messages.length})` : ''}`}
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {expanded && (
        <>
          {/* Quick Phrase Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickRow}
          >
            {QUICK_CHAT_PHRASES.map((phrase) => (
              <TouchableOpacity
                key={phrase}
                style={styles.quickChip}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSendChat(phrase, true);
                }}
              >
                <Text style={styles.quickText}>{phrase}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Recent Messages */}
          {messages.length > 0 && (
            <View style={styles.msgList}>
              {messages.slice(-4).map((m) => {
                const mine = localPlayerId && m.senderId === localPlayerId;
                return (
                  <View
                    key={m.id}
                    style={[styles.msgRow, mine ? styles.msgMine : styles.msgTheirs]}
                  >
                    {!mine && (
                      <Text style={styles.msgSender} numberOfLines={1}>
                        {m.senderName}
                      </Text>
                    )}
                    <Text style={[styles.msgBody, mine && { color: theme.primaryText }]}>
                      {m.text}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          {/* Custom Short Input */}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={(t) => setDraft(t.slice(0, 80))}
              placeholder="Say hi or send a tip..."
              placeholderTextColor={theme.textMuted}
              returnKeyType="send"
              onSubmitEditing={handleSend}
            />
            <TouchableOpacity
              style={[styles.sendBtn, !draft.trim() && { opacity: 0.45 }]}
              disabled={!draft.trim()}
              onPress={handleSend}
            >
              <Ionicons name="send" size={14} color={theme.primaryText} />
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: {
      gap: 8,
      paddingTop: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.cardBorder,
    },
    emojiRow: {
      gap: 6,
      alignItems: 'center',
      paddingVertical: 2,
    },
    emojiBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emojiText: { fontSize: 16 },
    toggleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.3),
    },
    toggleText: { fontSize: 11, fontWeight: '800', color: theme.primary },
    quickRow: { gap: 6, paddingVertical: 1 },
    quickChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    quickText: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
    msgList: { gap: 4 },
    msgRow: {
      maxWidth: '86%',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
    },
    msgMine: {
      alignSelf: 'flex-end',
      backgroundColor: theme.primary,
    },
    msgTheirs: {
      alignSelf: 'flex-start',
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    msgSender: {
      fontSize: 9.5,
      fontWeight: '800',
      color: theme.textMuted,
      marginBottom: 1,
    },
    msgBody: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    inputRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
    input: {
      flex: 1,
      height: 36,
      borderRadius: 999,
      paddingHorizontal: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      color: theme.textPrimary,
      fontSize: 12,
      fontWeight: '600',
    },
    sendBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
