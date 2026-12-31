import React, { useState, useCallback, useRef } from 'react';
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
  Share,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import {
  autoResolveDayConflicts,
  createCalendarBlock,
  deleteCalendarBlock,
  generatePlanMyDayProposals,
  type CalendarBlock,
} from '../../services/calendar/calendar-engine';
import {
  findAvailableSlotsAcrossDays,
  formatShareableSlotsText,
} from '../../services/calendar/availability-service';
import {
  approvePendingToolCall,
  runNeuroAiCommand,
  type AiHistoryMessage,
  type PendingApprovalItem,
} from '../../services/ai/neuro-ai-router';
import { AiPendingApprovalsBar } from '../ai/AiPendingApprovalsBar';
import { AiMicButton } from '../ai/AiMicButton';

interface CalChatMessage {
  id: string;
  sender: 'kage' | 'user';
  text: string;
  time: string;
  actionLabel?: string;
  onAction?: () => void;
  pendingApprovals?: PendingApprovalItem[];
}

interface CalendarKageChatFabProps {
  selectedDate: Date;
  dayBlocks: CalendarBlock[];
  onCalendarChanged: () => void;
  onOpenPlanModal: () => void;
}

let calChatSeq = 0;
function nextMsgId(prefix: string): string {
  calChatSeq += 1;
  return `${prefix}_${calChatSeq}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function CalendarKageChatFab({
  selectedDate,
  dayBlocks,
  onCalendarChanged,
  onOpenPlanModal,
}: CalendarKageChatFabProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState<CalChatMessage[]>([]);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const seedChat = useCallback(() => {
    const count = dayBlocks.length;
    const next = dayBlocks.find(
      (b) => b.status === 'scheduled' && new Date(b.endAtUtc).getTime() > Date.now()
    );
    const intro =
      count === 0
        ? 'Your schedule is wide open! Ask me to plan your day, find free slots, or book a meeting.'
        : next
          ? `You have ${count} block${count === 1 ? '' : 's'} on this day. Next up: "${next.title}" at ${new Date(next.startAtUtc).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
          : `You have ${count} block${count === 1 ? '' : 's'} logged. Want to share open slots or plan tomorrow?`;
    setMessages([
      { id: 'cal_seed', sender: 'kage', text: intro, time: nowTimeLabel() },
    ]);
  }, [dayBlocks]);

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

    setMessages((prev) => [
      ...prev,
      { id: nextMsgId('u'), sender: 'user', text, time: nowTimeLabel() },
    ]);

    const lower = text.toLowerCase();
    let reply: CalChatMessage;

    if (/(find|free|open|available)\s*(a\s+)?(slot|slots|time)/.test(lower)) {
      const durMatch = lower.match(/(\d+)\s*(m|min|mins|minute|minutes|h|hr)/);
      let dur = 30;
      if (durMatch) {
        const val = Number(durMatch[1]);
        dur = durMatch[2].startsWith('h') ? val * 60 : val;
      }
      const start = new Date(selectedDate);
      if (/tomorrow/.test(lower)) start.setDate(new Date().getDate() + 1);
      const groups = await findAvailableSlotsAcrossDays(start, 3, dur, 3);
      const formatted = formatShareableSlotsText(groups, dur);
      const firstSlot = groups[0]?.slots[0];
      reply = {
        id: nextMsgId('k'),
        sender: 'kage',
        text: formatted,
        time: nowTimeLabel(),
        actionLabel: firstSlot ? `Book ${firstSlot.timeLabel}` : undefined,
        onAction: firstSlot
          ? () => {
              void createCalendarBlock({
                title: `${dur}m Scheduled Block`,
                startDate: new Date(firstSlot.startAtUtc),
                endDate: new Date(firstSlot.endAtUtc),
                color: theme.accent,
                icon: 'videocam-outline',
                eventType: 'meeting',
                flexibility: 'locked',
                source: 'ai_approved',
              }).then(() => {
                onCalendarChanged();
                showToast({
                  title: 'Slot booked!',
                  message: `${firstSlot.dayLabel} at ${firstSlot.timeLabel}`,
                  mood: 'celebrate',
                });
              });
            }
          : undefined,
      };
    } else if (/(share|send|copy).*(slot|availability|free)/.test(lower)) {
      const groups = await findAvailableSlotsAcrossDays(new Date(), 4, 30, 3);
      const formatted = formatShareableSlotsText(groups, 30);
      await Clipboard.setStringAsync(formatted).catch(() => {});
      void Share.share({ message: formatted }).catch(() => {});
      showToast({
        title: 'Availability copied!',
        message: 'Ready to paste into WhatsApp or Email.',
        mood: 'happy',
      });
      reply = {
        id: nextMsgId('k'),
        sender: 'kage',
        text: `Shared & copied your open 30m slots:\n\n${formatted}`,
        time: nowTimeLabel(),
      };
    } else if (/(plan my day|auto.*schedule|time.?block)/.test(lower)) {
      const drafts = await generatePlanMyDayProposals(selectedDate);
      if (drafts.length === 0) {
        reply = {
          id: nextMsgId('k'),
          sender: 'kage',
          text: 'No unscheduled tasks waiting right now. Your day is clean!',
          time: nowTimeLabel(),
        };
      } else {
        reply = {
          id: nextMsgId('k'),
          sender: 'kage',
          text: `I drafted ${drafts.length} optimal time block${drafts.length === 1 ? '' : 's'} around your existing events.`,
          time: nowTimeLabel(),
          actionLabel: 'Review Plan',
          onAction: () => {
            setOpen(false);
            onOpenPlanModal();
          },
        };
      }
    } else if (/(fix|resolve).*conflict|overlap/.test(lower)) {
      const res = await autoResolveDayConflicts(selectedDate);
      if (res.movedCount === 0) {
        reply = {
          id: nextMsgId('k'),
          sender: 'kage',
          text: 'Zero conflicts detected on this day! Everything fits smoothly.',
          time: nowTimeLabel(),
        };
      } else {
        onCalendarChanged();
        showToast({
          title: `Resolved ${res.movedCount} conflict${res.movedCount === 1 ? '' : 's'}!`,
          message: `Moved flexible block(s): ${res.movedTitles.join(', ')}`,
          mood: 'celebrate',
        });
        reply = {
          id: nextMsgId('k'),
          sender: 'kage',
          text: `Moved ${res.movedCount} flexible block${res.movedCount === 1 ? '' : 's'} to keep your locked meetings untouched: ${res.movedTitles.join(', ')}.`,
          time: nowTimeLabel(),
        };
      }
    } else if (/(next meeting|what's next|whats next|upcoming)/.test(lower)) {
      const next = dayBlocks.find(
        (b) => b.status === 'scheduled' && new Date(b.endAtUtc).getTime() > Date.now()
      );
      reply = {
        id: nextMsgId('k'),
        sender: 'kage',
        text: next
          ? `Next up: "${next.title}" at ${new Date(next.startAtUtc).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
          : 'No more upcoming blocks on this day!',
        time: nowTimeLabel(),
      };
    } else if (/(cancel|delete|drop)\s+/.test(lower)) {
      const targetQuery = lower.replace(/^(please\s+)?(cancel|delete|drop)\s+(my\s+|the\s+)?/, '').trim();
      const match = dayBlocks.find((b) =>
        b.title.toLowerCase().includes(targetQuery)
      );
      if (match) {
        await deleteCalendarBlock(match.blockId);
        onCalendarChanged();
        showToast({
          title: 'Block dropped!',
          message: `Cancelled "${match.title}".`,
          mood: 'angry',
        });
        reply = {
          id: nextMsgId('k'),
          sender: 'kage',
          text: `Cancelled "${match.title}" and freed up that slot.`,
          time: nowTimeLabel(),
        };
      } else {
        reply = {
          id: nextMsgId('k'),
          sender: 'kage',
          text: `I couldn't find a block matching "${targetQuery}" on this day.`,
          time: nowTimeLabel(),
        };
      }
    } else {
      setThinking(true);
      try {
        const history: AiHistoryMessage[] = messages.slice(-8).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          text: m.text,
        }));
        const aiRes = await runNeuroAiCommand(text, undefined, history);
        if (aiRes.executedActions.length > 0) {
          onCalendarChanged();
          const failed = aiRes.executedActions.some((a) => !a.ok);
          showToast({
            title: aiRes.executedActions[0].displayTitle || (failed ? 'Oops!' : 'Scheduled!'),
            message: aiRes.executedActions[0].spokenReply,
            mood: failed ? 'sad' : 'celebrate',
          });
        }
        reply = {
          id: nextMsgId('k'),
          sender: 'kage',
          text: aiRes.reply || 'Done! Anything else on your schedule?',
          time: nowTimeLabel(),
          pendingApprovals: aiRes.pendingApprovals,
        };
      } catch {
        showToast({
          title: 'Could not reach Kage',
          message: 'Please try again in a moment.',
          mood: 'sad',
        });
        reply = {
          id: nextMsgId('k'),
          sender: 'kage',
          text: 'Sorry, I hit a snag. Try "Find free 30m slot" or "Plan my day".',
          time: nowTimeLabel(),
        };
      } finally {
        setThinking(false);
      }
    }

    setMessages((prev) => [...prev, reply]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={handleOpen}
        style={styles.fab}
        accessibilityLabel="Chat with Kage about your schedule"
      >
        <Image
          source={resolveMascotSource('waving', 56)}
          style={styles.fabImg}
          contentFit="contain"
        />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.header}>
              <View style={styles.avatar}>
                <Image
                  source={resolveMascotSource('smiling', 40)}
                  style={styles.avatarImg}
                  contentFit="contain"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Kage</Text>
                <Text style={styles.sub}>Calendar Assistant · Slots & Meetings</Text>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setOpen(false)}>
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={styles.chatContent}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
            >
              {messages.map((m) => {
                const isUser = m.sender === 'user';
                return (
                  <View
                    key={m.id}
                    style={[styles.row, isUser ? styles.rowUser : styles.rowKage]}
                  >
                    <View
                      style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleKage]}
                    >
                      <Text style={styles.bubbleText}>{m.text}</Text>
                      {m.actionLabel && m.onAction ? (
                        <TouchableOpacity style={styles.actionBtn} onPress={m.onAction}>
                          <Text style={styles.actionBtnText}>{m.actionLabel}</Text>
                        </TouchableOpacity>
                      ) : null}
                      <AiPendingApprovalsBar
                        items={m.pendingApprovals}
                        onApprove={(item) => {
                          void approvePendingToolCall(item.intent).then((res) => {
                            if (res.ok) onCalendarChanged();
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
                                id: nextMsgId('k'),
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
                <View style={[styles.row, styles.rowKage]}>
                  <View style={[styles.bubble, styles.bubbleKage]}>
                    <Text style={[styles.bubbleText, { color: theme.textMuted }]}>
                      Checking your calendar...
                    </Text>
                  </View>
                </View>
              )}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipRow}
              contentContainerStyle={styles.chipContent}
            >
              {[
                'Plan my day',
                'Find free 30m slot',
                'Next meeting',
                'Share slots',
                'Fix conflicts',
              ].map((q) => (
                <TouchableOpacity key={q} style={styles.chip} onPress={() => void handleSend(q)}>
                  <Text style={styles.chipText}>{q}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder='e.g. "Find 30m slot tomorrow"'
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
                disabled={!draft.trim()}
                onPress={() => void handleSend()}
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
    fabImg: { width: 72, height: 72 },
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.32)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      maxHeight: '76%',
      minHeight: 380,
      paddingBottom: Platform.OS === 'ios' ? 24 : 14,
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: theme.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarImg: { width: 36, height: 36 },
    title: { fontSize: 16, fontWeight: '900', color: theme.textPrimary },
    sub: { fontSize: 11.5, fontWeight: '600', color: theme.primary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chatContent: { padding: 14, gap: 8 },
    row: { flexDirection: 'row' },
    rowUser: { justifyContent: 'flex-end' },
    rowKage: { justifyContent: 'flex-start' },
    bubble: {
      maxWidth: '84%',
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
    bubbleText: { fontSize: 13.5, lineHeight: 19, fontWeight: '600', color: theme.textPrimary },
    actionBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    actionBtnText: { fontSize: 11.5, fontWeight: '800', color: theme.primaryText },
    bubbleTime: { fontSize: 9.5, color: theme.textMuted, alignSelf: 'flex-end', fontWeight: '600' },
    chipRow: {
      flexGrow: 0,
      flexShrink: 0,
      maxHeight: 40,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
    },
    chipContent: { paddingHorizontal: 12, paddingVertical: 6, gap: 8, alignItems: 'center' },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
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
