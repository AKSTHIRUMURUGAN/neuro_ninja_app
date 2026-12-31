import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import {
  BUDDY_META,
  resolveMascotSource,
  type MascotBuddy,
  type MascotPose,
} from '../../constants/mascots';
import { COZY_MS, COZY_SQUASH_SCALE } from '../../constants/motion';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  approvePendingToolCall,
  runNeuroAiCommand,
  type AiHistoryMessage,
  type PendingApprovalItem,
} from '../../services/ai/neuro-ai-router';
import { AiPendingApprovalsBar } from '../ai/AiPendingApprovalsBar';
import { AiMicButton } from '../ai/AiMicButton';

interface ChatMessage {
  id: string;
  sender: 'buddy' | 'user';
  text: string;
  time: string;
  pendingApprovals?: PendingApprovalItem[];
}

export interface LifeOSMascotChatFabProps {
  buddy: MascotBuddy;
  domain: string;
  pose?: MascotPose;
  contextHint?: string;
  quickPrompts?: string[];
  bottomOffset?: number;
}

const DEFAULT_PROMPTS: Record<MascotBuddy, string[]> = {
  kage: ['Plan my next step', 'Summarize today', 'Keep me accountable'],
  kani: ['How is my spending?', 'Tips to save today', 'Log an expense'],
  uyir: ['Check my health today', 'Suggest a quick habit', 'Energy tips'],
  amaidhi: ['Guide a 1-min breath', 'Help me unwind', 'Wind-down check-in'],
  padippu: ['Quiz me on this', 'Help me focus to study', 'Plan a study sprint'],
  kaval: ['Check my safety shield', 'Privacy tips', 'Review blocked threats'],
};

let _msgSeq = 0;
function nextMsgId(prefix: string): string {
  _msgSeq += 1;
  return `${prefix}_${Date.now()}_${_msgSeq}`;
}

function nowTimeLabel(): string {
  const d = new Date();
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const hr12 = h % 12 || 12;
  const ampm = h >= 12 ? 'PM' : 'AM';
  return `${hr12}:${m} ${ampm}`;
}

/**
 * Transparent, borderless bottom-right mascot companion that opens a domain-aware AI chat sheet.
 */
export function LifeOSMascotChatFab({
  buddy,
  domain,
  pose,
  contextHint,
  quickPrompts,
  bottomOffset = 18,
}: LifeOSMascotChatFabProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const meta = BUDDY_META[buddy];
  const resolvedPose = pose ?? meta.defaultPose;
  const prompts = quickPrompts && quickPrompts.length > 0 ? quickPrompts : DEFAULT_PROMPTS[buddy];

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [breatheAnim] = useState(() => new Animated.Value(0));
  const [sheetAnim] = useState(() => new Animated.Value(0));
  const [fabPressAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breatheAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(breatheAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [breatheAnim]);

  const breatheScale = breatheAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.04],
  });

  const handleOpen = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (messages.length === 0) {
      setMessages([
        {
          id: nextMsgId('b'),
          sender: 'buddy',
          text: `Hey! I'm ${meta.name} (${meta.role}). Ask me anything about ${domain}.`,
          time: nowTimeLabel(),
        },
      ]);
    }
    // Law 7 (Anticipation wind-up) + Law 2 (Origin Awareness 250ms ease-out)
    Animated.sequence([
      Animated.timing(fabPressAnim, {
        toValue: COZY_SQUASH_SCALE,
        duration: 90,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.timing(fabPressAnim, {
        toValue: 1,
        duration: 90,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
    ]).start();
    sheetAnim.setValue(0);
    setOpen(true);
    Animated.timing(sheetAnim, {
      toValue: 1,
      duration: COZY_MS.sheet,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  };

  const handleClose = () => {
    Animated.timing(sheetAnim, {
      toValue: 0,
      duration: COZY_MS.exit,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start(() => setOpen(false));
  };

  const handleSend = async (raw?: string) => {
    const text = (raw ?? draft).trim();
    if (!text || thinking) return;
    if (!raw) setDraft('');
    void Haptics.selectionAsync();

    const userMsg: ChatMessage = {
      id: nextMsgId('u'),
      sender: 'user',
      text,
      time: nowTimeLabel(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);

    setThinking(true);
    try {
      const history: AiHistoryMessage[] = nextHistory.slice(-8).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        text: m.text,
      }));
      const scopedPrompt = contextHint
        ? `[Buddy: ${meta.name} | Domain: ${domain} | Context: ${contextHint}] ${text}`
        : `[Buddy: ${meta.name} | Domain: ${domain}] ${text}`;

      const aiRes = await runNeuroAiCommand(scopedPrompt, undefined, history);
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId('b'),
          sender: 'buddy',
          text: aiRes.reply || `I'm right here with you on ${domain}.`,
          time: nowTimeLabel(),
          pendingApprovals: aiRes.pendingApprovals,
        },
      ]);
    } catch {
      showToast({
        title: `Could not reach ${meta.name}`,
        message: 'Please try again in a moment.',
        mood: 'sad',
      });
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId('b'),
          sender: 'buddy',
          text: 'Sorry, I hit a quick snag. Try asking again in a second.',
          time: nowTimeLabel(),
        },
      ]);
    } finally {
      setThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    }
  };

  const mascotImg = resolveMascotSource(resolvedPose, 72);

  return (
    <>
      {/* Transparent Bottom-Right Floating Mascot Friend (No Circle/Border) */}
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={handleOpen}
        style={[styles.fab, { bottom: bottomOffset }]}
        accessibilityLabel={`Chat with ${meta.name} about ${domain}`}
      >
        <Animated.View style={{ transform: [{ scale: Animated.multiply(breatheScale, fabPressAnim) }] }}>
          <Image source={mascotImg} style={styles.fabImg} contentFit="contain" />
        </Animated.View>
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={handleClose}
      >
        <KeyboardAvoidingView
          style={styles.sheetOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableOpacity
            style={styles.backdropTap}
            activeOpacity={1}
            onPress={handleClose}
          />
          <Animated.View
            style={[
              styles.sheet,
              {
                transformOrigin: 'bottom right',
                opacity: sheetAnim,
                transform: [
                  {
                    scale: sheetAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.9, 1],
                    }),
                  },
                  {
                    translateY: sheetAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {/* Header */}
            <View style={styles.sheetHeader}>
              <Image
                source={resolveMascotSource(resolvedPose, 44)}
                style={styles.headerAvatarImg}
                contentFit="contain"
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{meta.name}</Text>
                <Text style={styles.sheetSub}>
                  {meta.role} · {domain}
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.closeBtn}
                accessibilityLabel="Close chat"
              >
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Messages */}
            <ScrollView
              ref={scrollRef}
              style={styles.chatArea}
              contentContainerStyle={styles.chatContent}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
            >
              {messages.map((m) => {
                const isUser = m.sender === 'user';
                return (
                  <View
                    key={m.id}
                    style={[
                      styles.bubbleRow,
                      isUser ? styles.bubbleRowUser : styles.bubbleRowBuddy,
                    ]}
                  >
                    <View
                      style={[
                        styles.bubble,
                        isUser ? styles.bubbleUser : styles.bubbleBuddy,
                      ]}
                    >
                      <Text
                        style={[
                          styles.bubbleText,
                          isUser && { color: theme.textPrimary },
                        ]}
                      >
                        {m.text}
                      </Text>
                      <AiPendingApprovalsBar
                        items={m.pendingApprovals}
                        onApprove={(item) => {
                          void approvePendingToolCall(item.intent).then((res) => {
                            showToast({
                              title: res.displayTitle || (res.ok ? 'Done!' : 'Oops!'),
                              message: res.spokenReply,
                              mood: res.ok ? 'celebrate' : 'sad',
                            });
                            setMessages((prev) => [
                              ...prev.map((msg) =>
                                msg.id === m.id
                                  ? {
                                      ...msg,
                                      pendingApprovals: (msg.pendingApprovals || []).filter(
                                        (p) => p.id !== item.id
                                      ),
                                    }
                                  : msg
                              ),
                              {
                                id: nextMsgId('b'),
                                sender: 'buddy',
                                text: res.spokenReply || (res.ok ? 'Done!' : 'Could not complete that.'),
                                time: nowTimeLabel(),
                              },
                            ]);
                          });
                        }}
                        onCancel={(item) => {
                          setMessages((prev) =>
                            prev.map((msg) =>
                              msg.id === m.id
                                ? {
                                    ...msg,
                                    pendingApprovals: (msg.pendingApprovals || []).filter(
                                      (p) => p.id !== item.id
                                    ),
                                  }
                                : msg
                            )
                          );
                        }}
                      />
                      <Text style={styles.bubbleTime}>{m.time}</Text>
                    </View>
                  </View>
                );
              })}
              {thinking && (
                <View style={[styles.bubbleRow, styles.bubbleRowBuddy]}>
                  <View style={[styles.bubble, styles.bubbleBuddy]}>
                    <Text style={[styles.bubbleText, { color: theme.textMuted }]}>
                      {meta.name} is thinking...
                    </Text>
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Quick Prompts */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.quickChipRow}
              contentContainerStyle={styles.quickChipContent}
            >
              {prompts.map((p) => (
                <TouchableOpacity
                  key={p}
                  style={styles.quickChip}
                  onPress={() => void handleSend(p)}
                >
                  <Text style={styles.quickChipText}>{p}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Input */}
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder={`Ask ${meta.name} about ${domain}...`}
                placeholderTextColor={theme.textMuted}
                returnKeyType="send"
                onSubmitEditing={() => void handleSend()}
              />
              <AiMicButton
                size={42}
                disabled={thinking}
                onTranscript={(text) => {
                  setDraft(text);
                  void handleSend(text);
                }}
              />
              <TouchableOpacity
                style={[styles.sendBtn, !draft.trim() && { opacity: 0.45 }]}
                onPress={() => void handleSend()}
                disabled={!draft.trim()}
              >
                <Ionicons name="send" size={17} color={theme.primaryText} />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    fab: {
      position: 'absolute',
      right: 12,
      width: 72,
      height: 72,
      backgroundColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 40,
    },
    fabImg: {
      width: 72,
      height: 72,
    },
    sheetOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdropTap: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.32)',
    },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      maxHeight: '72%',
      minHeight: 360,
      paddingBottom: Platform.OS === 'ios' ? 24 : 14,
      overflow: 'hidden',
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    headerAvatarImg: {
      width: 42,
      height: 42,
    },
    sheetTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    sheetSub: {
      fontSize: 12,
      color: theme.textSecondary,
      marginTop: 1,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chatArea: {
      flex: 1,
    },
    chatContent: {
      padding: 16,
      gap: 10,
    },
    bubbleRow: {
      flexDirection: 'row',
    },
    bubbleRowUser: {
      justifyContent: 'flex-end',
    },
    bubbleRowBuddy: {
      justifyContent: 'flex-start',
    },
    bubble: {
      maxWidth: '82%',
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderWidth: 1,
    },
    bubbleUser: {
      backgroundColor: hexToRgba(theme.primary, 0.14),
      borderColor: hexToRgba(theme.primary, 0.35),
      borderBottomRightRadius: 4,
    },
    bubbleBuddy: {
      backgroundColor: theme.card,
      borderColor: theme.cardBorder,
      borderBottomLeftRadius: 4,
    },
    bubbleText: {
      fontSize: 14,
      lineHeight: 20,
      color: theme.textPrimary,
    },
    bubbleTime: {
      fontSize: 10,
      color: theme.textMuted,
      marginTop: 4,
      alignSelf: 'flex-end',
    },
    quickChipRow: {
      maxHeight: 44,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
    },
    quickChipContent: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      gap: 8,
      alignItems: 'center',
    },
    quickChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    quickChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingTop: 8,
    },
    input: {
      flex: 1,
      minHeight: 42,
      maxHeight: 96,
      borderRadius: 21,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 16,
      color: theme.textPrimary,
      fontSize: 14,
    },
    sendBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
