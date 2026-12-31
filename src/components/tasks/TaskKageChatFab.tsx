import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import {
  getMicroCoachSuggestion,
  type MicroCoachSuggestion,
} from '../../services/ai/micro-coach-engine';
import {
  createTask,
  toggleTaskComplete,
  type LifeOSTask,
} from '../../services/tasks/task-engine';
import { parseTaskNaturalLanguage } from '../../services/tasks/nlp-parser';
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
  sender: 'kage' | 'user';
  text: string;
  time: string;
  actionLabel?: string;
  onAction?: () => void;
  pendingApprovals?: PendingApprovalItem[];
}

interface TaskKageChatFabProps {
  tasks: LifeOSTask[];
  onTasksChanged: () => void;
}

function nowTimeLabel(): string {
  const d = new Date();
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const hr12 = h % 12 || 12;
  const ampm = h >= 12 ? 'PM' : 'AM';
  return `${hr12}:${m} ${ampm}`;
}

function cleanAddTaskPhrase(raw: string): string {
  return raw
    .replace(/^(please\s+)?(can you\s+)?(add|create|new|remind me to|make)\s+/i, '')
    .replace(/\s+(as\s+(a\s+)?(new\s+)?task|to\s+(my\s+)?(tasks?|list|todo))$/i, '')
    .replace(/^(a\s+)?new\s+/i, '')
    .trim();
}

function capitalizeFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function TaskKageChatFab({ tasks, onTasksChanged }: TaskKageChatFabProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [suggestion, setSuggestion] = useState<MicroCoachSuggestion | null>(null);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const loadSuggestion = useCallback(() => {
    void getMicroCoachSuggestion('tasks').then((s) => setSuggestion(s));
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadSuggestion, 0);
    return () => clearTimeout(timer);
  }, [loadSuggestion, tasks.length]);

  const applySuggestion = useCallback(
    async (s: MicroCoachSuggestion) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const res = await s.apply();
      setSuggestion(null);
      onTasksChanged();
      setMessages((prev) => [
        ...prev,
        {
          id: `k_${Date.now()}`,
          sender: 'kage',
          text: 'Done bro! Moved the extra load out of your way. Focus on what matters today.',
          time: nowTimeLabel(),
        },
      ]);
      showToast({
        title: 'Plan lightened!',
        message: s.message,
        mood: 'celebrate',
        actionLabel: res.undo ? 'Undo' : undefined,
        onAction: res.undo
          ? () => {
              void res.undo?.().then(() => {
                onTasksChanged();
                loadSuggestion();
              });
            }
          : undefined,
      });
    },
    [onTasksChanged, showToast, loadSuggestion]
  );

  const seedChat = useCallback(() => {
    const openTasks = tasks.filter((t) => t.status !== 'completed');
    const doneTasks = tasks.filter((t) => t.status === 'completed');
    const seeded: ChatMessage[] = [];

    if (suggestion) {
      seeded.push({
        id: 'seed_coach',
        sender: 'kage',
        text: suggestion.message,
        time: nowTimeLabel(),
        actionLabel: suggestion.actionLabel,
        onAction: () => void applySuggestion(suggestion),
      });
    } else if (openTasks.length === 0) {
      seeded.push({
        id: 'seed_empty',
        sender: 'kage',
        text: 'Clean slate today! Type any task here and I will add it for you.',
        time: nowTimeLabel(),
      });
    } else {
      seeded.push({
        id: 'seed_summary',
        sender: 'kage',
        text: `Hey! You have ${openTasks.length} open task${openTasks.length === 1 ? '' : 's'} and ${doneTasks.length} done. Want me to pick your top 3 or add a task?`,
        time: nowTimeLabel(),
      });
    }
    setMessages(seeded);
  }, [tasks, suggestion, applySuggestion]);

  const handleOpen = () => {
    void Haptics.selectionAsync();
    seedChat();
    setOpen(true);
  };

  const handleSend = async (rawText?: string) => {
    const text = (rawText ?? draft).trim();
    if (!text) return;
    setDraft('');
    void Haptics.selectionAsync();

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text,
      time: nowTimeLabel(),
    };
    setMessages((prev) => [...prev, userMsg]);

    const lower = text.toLowerCase();
    const openTasks = tasks.filter((t) => t.status !== 'completed');
    const doneTasks = tasks.filter((t) => t.status === 'completed');

    let reply: ChatMessage;

    if (/(make|mark|set)\s+(all|both|them|these|everything)\s+(as\s+)?(done|complete|completed|finished)|complete\s+(all|both)|finish\s+(all|both)/.test(lower)) {
      if (openTasks.length === 0) {
        reply = {
          id: `k_${Date.now() + 1}`,
          sender: 'kage',
          text: 'All tasks are already completed! Nothing left to mark done.',
          time: nowTimeLabel(),
        };
      } else {
        const targets = /\bboth\b/.test(lower) ? openTasks.slice(0, 2) : openTasks;
        for (const t of targets) {
          await toggleTaskComplete(t.taskId);
        }
        onTasksChanged();
        const names = targets.map((t) => `"${t.title}"`).join(', ');
        reply = {
          id: `k_${Date.now() + 1}`,
          sender: 'kage',
          text: `Done! Marked ${targets.length} task${targets.length === 1 ? '' : 's'} as completed: ${names}.`,
          time: nowTimeLabel(),
        };
        showToast({
          title: `Completed ${targets.length} task${targets.length === 1 ? '' : 's'}!`,
          message: names,
          mood: 'celebrate',
        });
      }
    } else if (/(top\s*3|next|focus|priority|what should i do)/.test(lower)) {
      if (openTasks.length === 0) {
        reply = {
          id: `k_${Date.now() + 1}`,
          sender: 'kage',
          text: 'All clear right now! Enjoy the calm or ask me to add a task.',
          time: nowTimeLabel(),
        };
      } else {
        const sorted = [...openTasks].sort((a, b) => {
          const rank: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
          return (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2);
        });
        const top = sorted.slice(0, 3);
        const listText = top.map((t, i) => `${i + 1}. ${t.title}`).join('\n');
        reply = {
          id: `k_${Date.now() + 1}`,
          sender: 'kage',
          text: `Your best focus picks right now:\n${listText}`,
          time: nowTimeLabel(),
          actionLabel: 'Start 25m',
          onAction: () => {
            setOpen(false);
            router.push(
              `/focus/pomodoro?minutes=${top[0].estimatedMinutes || 25}&label=${encodeURIComponent(top[0].title)}` as any
            );
          },
        };
      }
    } else if (/(lighten|overwhelm|too many|move)/.test(lower)) {
      if (suggestion) {
        await applySuggestion(suggestion);
        return;
      }
      reply = {
        id: `k_${Date.now() + 1}`,
        sender: 'kage',
        text: 'Your load already looks manageable today. Keep steady!',
        time: nowTimeLabel(),
      };
    } else if (/(how many|status|summary|progress|done\?)/.test(lower)) {
      reply = {
        id: `k_${Date.now() + 1}`,
        sender: 'kage',
        text: `${doneTasks.length} completed · ${openTasks.length} open. One small win at a time!`,
        time: nowTimeLabel(),
      };
    } else if (/(25m|pomodoro|timer|start focus)/.test(lower)) {
      const first = openTasks[0];
      reply = {
        id: `k_${Date.now() + 1}`,
        sender: 'kage',
        text: first
          ? `Ready for a 25m sprint on "${first.title}"?`
          : 'Ready for a calm 25m deep focus sprint?',
        time: nowTimeLabel(),
        actionLabel: 'Open Timer',
        onAction: () => {
          setOpen(false);
          router.push(
            `/focus/pomodoro?minutes=25&label=${encodeURIComponent(first?.title ?? 'Deep Focus')}` as any
          );
        },
      };
    } else if (/^(add|create)\s+/i.test(text) && !/\b(both|all)\b/i.test(text)) {
      // Explicit add command — strip command phrasing so "add diet as task" -> "Diet"
      const cleaned = capitalizeFirst(cleanAddTaskPhrase(text));
      const parsed = parseTaskNaturalLanguage(cleaned || text);
      const finalTitle = capitalizeFirst(
        (parsed.hasInterpretation ? parsed.cleanTitle : cleaned) || cleaned || text
      );
      await createTask({
        title: finalTitle,
        priority: parsed.hasInterpretation ? parsed.priority : undefined,
        dueAtUtc: parsed.hasInterpretation ? parsed.dueAtUtc : undefined,
        dueLocal: parsed.hasInterpretation ? parsed.dueDateLabel : undefined,
        estimatedMinutes: parsed.hasInterpretation ? parsed.estimatedMinutes : undefined,
        tags: parsed.hasInterpretation ? parsed.tags : [],
        recurrence: parsed.hasInterpretation ? parsed.recurrence : undefined,
        source: 'manual',
      });
      onTasksChanged();
      reply = {
        id: `k_${Date.now() + 1}`,
        sender: 'kage',
        text: `Added "${finalTitle}" to your tasks!`,
        time: nowTimeLabel(),
      };
      showToast({
        title: 'Task added!',
        message: finalTitle,
        mood: 'happy',
      });
    } else {
      // Route through the real Neuro AI / Kage tool router (NO blind task creation!)
      setThinking(true);
      try {
        const history: AiHistoryMessage[] = messages.slice(-8).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          text: m.text,
        }));
        const aiRes = await runNeuroAiCommand(text, undefined, history);
        if (aiRes.executedActions.length > 0) {
          onTasksChanged();
          const failed = aiRes.executedActions.some((a) => !a.ok);
          showToast({
            title: aiRes.executedActions[0].displayTitle || (failed ? 'Oops!' : 'Done!'),
            message: aiRes.executedActions[0].spokenReply,
            mood: failed ? 'sad' : 'celebrate',
          });
        }
        reply = {
          id: `k_${Date.now() + 1}`,
          sender: 'kage',
          text: aiRes.reply || 'Got it! Ask me anything about your tasks.',
          time: nowTimeLabel(),
          pendingApprovals: aiRes.pendingApprovals,
        };
      } catch {
        showToast({
          title: 'Could not reach Kage',
          message: 'Try again in a moment.',
          mood: 'sad',
        });
        reply = {
          id: `k_${Date.now() + 1}`,
          sender: 'kage',
          text: 'Sorry, I hit a snag processing that. Try asking again or say "add <task>".',
          time: nowTimeLabel(),
        };
      } finally {
        setThinking(false);
      }
    }

    setMessages((prev) => [...prev, reply]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const mascotIcon = resolveMascotSource(suggestion ? 'waving' : 'idle', 56);

  return (
    <>
      {/* Fixed Bottom-Right Floating Mascot Bubble */}
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={handleOpen}
        style={styles.fab}
        accessibilityLabel="Chat with Kage about tasks"
      >
        <Image source={mascotIcon} style={styles.fabImg} contentFit="contain" />
        {suggestion ? <View style={styles.unreadDot} /> : null}
      </TouchableOpacity>

      {/* Cozy WhatsApp-Style Quick Chat Sheet (No TTS) */}
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.sheetOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableOpacity
            style={styles.backdropTap}
            activeOpacity={1}
            onPress={() => setOpen(false)}
          />
          <View style={styles.sheet}>
            {/* Header */}
            <View style={styles.sheetHeader}>
              <View style={styles.headerAvatar}>
                <Image
                  source={resolveMascotSource('smiling', 40)}
                  style={styles.headerAvatarImg}
                  contentFit="contain"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Kage</Text>
                <Text style={styles.sheetSub}>Task Buddy · Quick chat</Text>
              </View>
              <TouchableOpacity
                onPress={() => setOpen(false)}
                style={styles.closeBtn}
                accessibilityLabel="Close chat"
              >
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Chat Messages */}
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
                      isUser ? styles.bubbleRowUser : styles.bubbleRowKage,
                    ]}
                  >
                    <View
                      style={[
                        styles.bubble,
                        isUser ? styles.bubbleUser : styles.bubbleKage,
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
                      {m.actionLabel && m.onAction ? (
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={m.onAction}
                          style={styles.bubbleActionBtn}
                        >
                          <Text style={styles.bubbleActionText}>{m.actionLabel}</Text>
                        </TouchableOpacity>
                      ) : null}
                      <AiPendingApprovalsBar
                        items={m.pendingApprovals}
                        onApprove={(item) => {
                          void approvePendingToolCall(item.intent).then((res) => {
                            if (res.ok) onTasksChanged();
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
                                id: `k_${Date.now()}`,
                                sender: 'kage',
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
                <View style={[styles.bubbleRow, styles.bubbleRowKage]}>
                  <View style={[styles.bubble, styles.bubbleKage]}>
                    <Text style={[styles.bubbleText, { color: theme.textMuted }]}>
                      Kage is thinking...
                    </Text>
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Quick Reply Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.quickChipRow}
              contentContainerStyle={styles.quickChipContent}
            >
              {suggestion && (
                <TouchableOpacity
                  style={[styles.quickChip, styles.quickChipAccent]}
                  onPress={() => void applySuggestion(suggestion)}
                >
                  <Text style={[styles.quickChipText, { color: theme.primary }]}>
                    {suggestion.actionLabel}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.quickChip}
                onPress={() => void handleSend('Pick my top 3')}
              >
                <Text style={styles.quickChipText}>Top 3</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickChip}
                onPress={() => void handleSend('Start 25m focus')}
              >
                <Text style={styles.quickChipText}>25m Focus</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickChip}
                onPress={() => void handleSend('How many done?')}
              >
                <Text style={styles.quickChipText}>Progress</Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Message / Quick Task Input */}
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder="Chat or type a new task..."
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
          </View>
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
      bottom: 18,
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
    unreadDot: {
      position: 'absolute',
      top: 4,
      right: 4,
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: theme.primary,
      borderWidth: 2,
      borderColor: theme.card,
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
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: theme.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    headerAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    headerAvatarImg: {
      width: 36,
      height: 36,
    },
    sheetTitle: {
      fontSize: 16,
      fontWeight: '900',
      color: theme.textPrimary,
    },
    sheetSub: {
      fontSize: 11.5,
      fontWeight: '600',
      color: theme.primary,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chatArea: {
      flex: 1,
    },
    chatContent: {
      padding: 14,
      gap: 8,
    },
    bubbleRow: {
      flexDirection: 'row',
    },
    bubbleRowUser: {
      justifyContent: 'flex-end',
    },
    bubbleRowKage: {
      justifyContent: 'flex-start',
    },
    bubble: {
      maxWidth: '82%',
      borderRadius: 18,
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderWidth: 1,
      gap: 6,
    },
    bubbleUser: {
      backgroundColor: theme.primarySoft,
      borderColor: hexToRgba(theme.primary, 0.35),
      borderBottomRightRadius: 4,
    },
    bubbleKage: {
      backgroundColor: theme.surface,
      borderColor: theme.cardBorder,
      borderBottomLeftRadius: 4,
    },
    bubbleText: {
      fontSize: 13.5,
      lineHeight: 19,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    bubbleActionBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    bubbleActionText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: theme.primaryText,
    },
    bubbleTime: {
      fontSize: 9.5,
      color: theme.textMuted,
      alignSelf: 'flex-end',
      fontWeight: '600',
    },
    quickChipRow: {
      flexGrow: 0,
      flexShrink: 0,
      maxHeight: 40,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
    },
    quickChipContent: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      gap: 8,
      alignItems: 'center',
    },
    quickChip: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    quickChipAccent: {
      backgroundColor: theme.primarySoft,
      borderColor: hexToRgba(theme.primary, 0.45),
    },
    quickChipText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingTop: 8,
    },
    input: {
      flex: 1,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 999,
      paddingHorizontal: 16,
      paddingVertical: 10,
      fontSize: 13.5,
      color: theme.textPrimary,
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
