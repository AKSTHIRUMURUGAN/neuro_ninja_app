import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { voiceService } from '../../services/voice/voice-service';
import { findBestMatchingApp, normalizeVoiceTranscript } from '../../services/voice/voice-normalizer';
import { voiceBridge } from '../../services/finance/native-finance-bridge';
import { assistantController } from '../../services/voice/assistant-controller';
import { localLlmService, type AiLanguageMode, type NinjaVoiceIntent } from '../../services/ai/local-llm-service';
import {
  approvePendingToolCall,
  runNeuroAiCommand,
  type PendingApprovalItem,
} from '../../services/ai/neuro-ai-router';
import {
  appendTurnToConversation,
  createNewConversation,
  getOrCreateActiveConversation,
  listConversations,
  setActiveConversationId,
  type AiChatTurn,
  type AiConversationThread,
} from '../../services/ai/ai-conversation-store';
import { telemetry } from '../../services/telemetry/telemetry-service';
import {
  cancelPendingVoiceAction,
  confirmPendingVoiceAction,
  undoLastVoiceAction,
  type VoiceToolResult,
} from '../../services/ai/voice-agent-tools';
import {
  getRealtimeInstalledLauncherApps,
  launchApplication,
} from '../../services/launcher/launcher-service';
import { NinjaMascotStage, type NinjaStageMode } from './NinjaMascotStage';

type AssistantStage = 'greeting' | 'listening' | 'thinking' | 'speaking' | 'done';

const AI_LANG_OPTIONS: { id: AiLanguageMode; label: string; speechLang: string }[] = [
  { id: 'auto', label: 'Auto (EN+Indic)', speechLang: 'en-IN' },
  { id: 'en-IN', label: 'English', speechLang: 'en-IN' },
  { id: 'ta-IN', label: 'தமிழ்', speechLang: 'ta-IN' },
  { id: 'hi-IN', label: 'हिन्दी', speechLang: 'hi-IN' },
];

export function NinjaAssistantOverlay() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState<AssistantStage>('greeting');
  const [aiLang] = useState<AiLanguageMode>(() => localLlmService.getAiLanguageMode());
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [toolResult, setToolResult] = useState<VoiceToolResult | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [turns, setTurns] = useState<AiChatTurn[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApprovalItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [threads, setThreads] = useState<AiConversationThread[]>([]);
  const [draftInput, setDraftInput] = useState('');
  const [isPausingMidSpeech, setIsPausingMidSpeech] = useState(false);

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const activeSessionRef = useRef(false);
  const bargedInRef = useRef(false);
  const stopBargeInRef = useRef<(() => void) | null>(null);
  const ttsQueueRef = useRef<Promise<void>>(Promise.resolve());
  const chatScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      chatScrollRef.current?.scrollToEnd({ animated: true });
    }, 40);
    return () => clearTimeout(t);
  }, [turns.length, transcript, stage, reply]);

  const stopBargeIn = useCallback(() => {
    stopBargeInRef.current?.();
    stopBargeInRef.current = null;
  }, []);

  const speechLang = AI_LANG_OPTIONS.find((o) => o.id === aiLang)?.speechLang || 'en-IN';

  const enqueueSpeech = useCallback(
    (sentence: string) => {
      const clean = sentence.trim();
      if (!clean) return;
      ttsQueueRef.current = ttsQueueRef.current.then(async () => {
        if (!activeSessionRef.current || bargedInRef.current) return;
        await voiceService.speak(clean, { lang: speechLang });
      });
    },
    [speechLang]
  );

  const runNavigationOrLaunch = useCallback(
    async (res: VoiceToolResult) => {
      if (res.navigateTo) {
        setVisible(false);
        activeSessionRef.current = false;
        assistantController.setOverlayActive(false);
        void voiceService.abandonAudioFocus();
        router.push(res.navigateTo as never);
        return;
      }
      if (res.launchAppName && Platform.OS === 'android') {
        try {
          const apps = await getRealtimeInstalledLauncherApps();
          const match = findBestMatchingApp(res.launchAppName, apps);
          if (match) {
            setVisible(false);
            activeSessionRef.current = false;
            assistantController.setOverlayActive(false);
            void voiceService.abandonAudioFocus();
            await launchApplication(match.packageName);
          }
        } catch {}
      }
    },
    [router]
  );

  const runDirectCommand = useCallback(
    async (commandText: string) => {
      const conv = activeConvId ? { id: activeConvId, messages: turns } : await getOrCreateActiveConversation();
      if (!activeConvId) {
        setActiveConvId(conv.id);
        setTurns(conv.messages);
      }
      const history = conv.messages.map((m) => ({ role: m.role, text: m.text }));
      setTranscript(commandText);
      setStage('thinking');
      setToolResult(null);
      setPendingApprovals([]);
      const afterUser = await appendTurnToConversation(conv.id, { role: 'user', text: commandText });
      setTurns(afterUser.messages);

      const aiRes = await runNeuroAiCommand(commandText, undefined, history);
      const firstAction = aiRes.executedActions[0] || null;
      setToolResult(firstAction);
      setPendingApprovals(aiRes.pendingApprovals || []);
      setReply(aiRes.reply);
      const afterAi = await appendTurnToConversation(conv.id, {
        role: 'assistant',
        text: aiRes.reply,
        provider: aiRes.providerUsed,
      });
      setTurns(afterAi.messages);
      setStage('speaking');
      await voiceService.speak(aiRes.reply, { lang: speechLang });
      setStage('done');
      if (firstAction) {
        await runNavigationOrLaunch(firstAction);
      }
    },
    [activeConvId, runNavigationOrLaunch, speechLang, turns]
  );

  const startAssistantSession = useCallback(
    async (triggeredKeyword?: string, skipGreeting = false) => {
      if (activeSessionRef.current) return;
      activeSessionRef.current = true;
      bargedInRef.current = false;
      assistantController.setOverlayActive(true);
      await voiceService.requestAudioFocus();
      // Keep MODE_NORMAL + USAGE_ASSISTANT so TTS plays loudly through the loudspeaker (not earpiece)
      await voiceService.setCommunicationAudioMode(false);
      const headsetConnected = await voiceService.isHeadsetConnected();

      const conv = await getOrCreateActiveConversation();
      setActiveConvId(conv.id);
      setTurns(conv.messages);
      const hasHistory = conv.messages.length > 0;
      const shouldSkipGreeting = skipGreeting || hasHistory || triggeredKeyword === 'Ask Again';

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTranscript('');
      setToolResult(null);
      setPendingApprovals([]);
      setVisible(true);

      if (!shouldSkipGreeting) {
        setReply('Hi! I am NeuroNinja. What would you like to do?');
        setStage('greeting');
        await voiceService.speak("Hi! I'm NeuroNinja. What would you like to do?", {
          lang: speechLang,
        });
        if (!activeSessionRef.current) return;
        await new Promise((r) => setTimeout(r, 350));
      } else {
        setReply('Listening…');
        await new Promise((r) => setTimeout(r, 180));
      }
      if (!activeSessionRef.current) return;

      // Listen via 4-tier STT (now with AEC + isolated 512-sample Silero VAD)
      setStage('listening');
      setIsPausingMidSpeech(false);
      bargedInRef.current = false;
      const offlineEmitter = voiceService.getOfflineEmitter();
      const osEmitter = voiceBridge.getEmitter();
      const subOffline = offlineEmitter?.addListener(
        'NinjaOfflineSpeechPartial',
        (e: { value?: string }) => {
          setIsPausingMidSpeech(false);
          if (e?.value) setTranscript(normalizeVoiceTranscript(e.value));
        }
      );
      const subOfflinePause = offlineEmitter?.addListener(
        'NinjaOfflineSpeechPause',
        (paused: unknown) => {
          const val =
            typeof paused === 'object' && paused !== null && 'value' in paused
              ? (paused as { value?: unknown }).value
              : paused;
          setIsPausingMidSpeech(val === true || val === 'true');
        }
      );
      const subOs = osEmitter?.addListener('NinjaVoicePartial', (e: { value?: string }) => {
        setIsPausingMidSpeech(false);
        if (e?.value) setTranscript(normalizeVoiceTranscript(e.value));
      });

      let spoken = '';
      try {
        const res = await voiceService.startListening({
          lang: speechLang,
          onPartial: (p) => {
            setIsPausingMidSpeech(false);
            setTranscript(normalizeVoiceTranscript(p));
          },
        });
        spoken = normalizeVoiceTranscript(res.text || '');
        setTranscript(spoken || '');
      } catch (e: unknown) {
        setReply(e instanceof Error ? e.message : 'Microphone unavailable.');
        setStage('done');
        return;
      } finally {
        setIsPausingMidSpeech(false);
        subOffline?.remove();
        subOfflinePause?.remove();
        subOs?.remove();
      }

      if (!activeSessionRef.current || !spoken) {
        setStage('done');
        return;
      }

      // Stream Local LLM + Sentence-Chunked TTS + Headset Barge-In
      setStage('thinking');
      setReply('');
      ttsQueueRef.current = Promise.resolve();
      if (headsetConnected) {
        stopBargeInRef.current = await voiceService.startBargeInMonitor(() => {
          bargedInRef.current = true;
          void voiceService.stopSpeaking();
          activeSessionRef.current = false;
          assistantController.trigger('Listening');
        });
      }

      const voiceTrace = await telemetry.startTrace('voice_stt_to_intent');
      const historyForTurn = conv.messages.map((m) => ({ role: m.role, text: m.text }));
      const afterUser = await appendTurnToConversation(conv.id, { role: 'user', text: spoken });
      setTurns(afterUser.messages);

      const aiRes = await runNeuroAiCommand(spoken, undefined, historyForTurn);
      await voiceTrace.stop();

      if (!activeSessionRef.current || bargedInRef.current) {
        stopBargeIn();
        return;
      }

      const postSpeechRes = aiRes.executedActions[0] || null;
      if (postSpeechRes) {
        telemetry.trackEvent('voice_command_executed', {
          intent: aiRes.providerUsed,
          ok: postSpeechRes.ok,
        });
      }
      setToolResult(postSpeechRes);
      setPendingApprovals(aiRes.pendingApprovals || []);
      setReply(aiRes.reply);
      const afterAi = await appendTurnToConversation(conv.id, {
        role: 'assistant',
        text: aiRes.reply,
        provider: aiRes.providerUsed,
      });
      setTurns(afterAi.messages);
      setStage('speaking');
      enqueueSpeech(aiRes.reply);

      await ttsQueueRef.current;
      stopBargeIn();

      if (!activeSessionRef.current || bargedInRef.current) return;
      setStage('done');
      if (postSpeechRes) {
        await runNavigationOrLaunch(postSpeechRes);
      }
    },
    [enqueueSpeech, runNavigationOrLaunch, speechLang, stopBargeIn]
  );

  const closeAssistant = useCallback(() => {
    activeSessionRef.current = false;
    bargedInRef.current = false;
    stopBargeIn();
    void voiceService.stopListening();
    void voiceService.stopSpeaking();
    void voiceService.setCommunicationAudioMode(false);
    void voiceService.abandonAudioFocus();
    setVisible(false);
    assistantController.setOverlayActive(false);
  }, [stopBargeIn]);

  // Pulse animation while active
  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 650, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.0, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible, pulseAnim]);

  // Subscribe to single unified assistantController
  useEffect(() => {
    const unsub = assistantController.onTrigger((kw) => {
      void startAssistantSession(kw);
    });
    void assistantController.armWakeWord();
    return () => {
      unsub();
      void assistantController.disarmWakeWord();
    };
  }, [startAssistantSession]);

  const handleOpenHistory = useCallback(async () => {
    const list = await listConversations();
    setThreads(list);
    setHistoryOpen(true);
  }, []);

  const handleMascotPress = useCallback(async () => {
    if (stage === 'listening') {
      await voiceBridge.stopListening().catch(() => {});
      await voiceService.stopListening().catch(() => {});
      return;
    }
    const wasSpeaking = stage === 'greeting' || stage === 'speaking';
    activeSessionRef.current = false;
    bargedInRef.current = true;
    stopBargeIn();
    await voiceService.stopSpeaking();
    void startAssistantSession(wasSpeaking ? 'Interrupt' : 'Ask Again', true);
  }, [stage, startAssistantSession, stopBargeIn]);

  const handleSendTyped = useCallback(async () => {
    const trimmed = draftInput.trim();
    if (!trimmed) return;
    setDraftInput('');
    await runDirectCommand(trimmed);
  }, [draftInput, runDirectCommand]);

  const mascotStatusText =
    stage === 'listening'
      ? isPausingMidSpeech
        ? 'Still listening… take your time'
        : 'Listening… tap Ninja to send'
      : stage === 'thinking'
        ? 'Thinking…'
        : stage === 'speaking' || stage === 'greeting'
          ? 'Speaking… tap Ninja to interrupt'
          : 'Tap Ninja to speak';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={closeAssistant}>
      <SafeAreaView style={styles.backdrop}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Minimal Floating Header: History · New Chat · Close */}
          <View style={styles.minimalHeader}>
            <TouchableOpacity onPress={() => void handleOpenHistory()} style={styles.iconBtn}>
              <Ionicons name="time-outline" size={20} color="#CBD5E1" />
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity
                onPress={() => {
                  localLlmService.clearConversation();
                  void createNewConversation('Voice Chat').then((fresh) => {
                    setActiveConvId(fresh.id);
                    setTurns([]);
                    setTranscript('');
                    setToolResult(null);
                    setPendingApprovals([]);
                    setReply('');
                  });
                }}
                style={styles.iconBtn}
              >
                <Ionicons name="create-outline" size={20} color="#00E699" />
              </TouchableOpacity>
              <TouchableOpacity onPress={closeAssistant} style={styles.iconBtn}>
                <Ionicons name="close" size={20} color="#CBD5E1" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Transparent Mascot Hero (No Circle / No Card) */}
          <View style={styles.mascotHero}>
            <NinjaMascotStage
              mode={
                (stage === 'done'
                  ? toolResult?.ok
                    ? 'celebrate'
                    : 'idle'
                  : stage === 'greeting'
                    ? 'walk'
                    : stage) as NinjaStageMode
              }
              size={136}
              transparent
              onPress={() => void handleMascotPress()}
            />
            <Text style={styles.mascotStatus}>{mascotStatusText}</Text>
          </View>

          {/* WhatsApp-Style Chat Stream */}
          <ScrollView
            ref={chatScrollRef}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({ animated: true })}
          >
            {turns.length === 0 && stage !== 'listening' && stage !== 'thinking' && (
              <View style={styles.waRowLeft}>
                <View style={styles.waBubbleAi}>
                  <Text style={styles.waText}>{reply || 'Hi! Tap me and speak anytime.'}</Text>
                </View>
              </View>
            )}

            {turns.slice(-20).map((t, idx, arr) => {
              const isUser = t.role === 'user';
              const isLatestAssistant = !isUser && idx === arr.length - 1;
              return (
                <View key={t.id} style={isUser ? styles.waRowRight : styles.waRowLeft}>
                  <View style={isUser ? styles.waBubbleUser : styles.waBubbleAi}>
                    <Text style={styles.waText}>{t.text}</Text>
                    {isLatestAssistant && toolResult?.pendingConfirm ? (
                      <View style={styles.actionBar}>
                        <TouchableOpacity
                          style={styles.confirmDangerBtn}
                          onPress={() => {
                            void confirmPendingVoiceAction().then((res) => {
                              setToolResult(res);
                              setReply(res.spokenReply);
                            });
                          }}
                        >
                          <Text style={styles.confirmDangerText}>Confirm</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.cancelActionBtn}
                          onPress={() => {
                            const res = cancelPendingVoiceAction();
                            setToolResult(res);
                            setReply(res.spokenReply);
                          }}
                        >
                          <Text style={styles.cancelActionText}>Cancel</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                    {isLatestAssistant &&
                      pendingApprovals.map((apr) => (
                        <View key={apr.id} style={styles.actionBar}>
                          <TouchableOpacity
                            style={styles.confirmDangerBtn}
                            onPress={() => {
                              void approvePendingToolCall(apr.intent).then((res) => {
                                setPendingApprovals((prev) => prev.filter((p) => p.id !== apr.id));
                                setToolResult(res);
                                setReply(res.spokenReply);
                              });
                            }}
                          >
                            <Text style={styles.confirmDangerText}>Confirm</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.cancelActionBtn}
                            onPress={() => {
                              setPendingApprovals((prev) => prev.filter((p) => p.id !== apr.id));
                              setReply('Cancelled.');
                            }}
                          >
                            <Text style={styles.cancelActionText}>Cancel</Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    {isLatestAssistant && toolResult?.undoAvailable ? (
                      <View style={styles.actionBar}>
                        <TouchableOpacity
                          style={styles.undoBtn}
                          onPress={() => {
                            void undoLastVoiceAction().then((res) => {
                              setToolResult(res);
                              setReply(res.spokenReply);
                            });
                          }}
                        >
                          <Ionicons name="arrow-undo" size={13} color="#FBBF24" />
                          <Text style={styles.undoText}>Undo</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}

            {(stage === 'listening' || (stage === 'greeting' && transcript.trim().length > 0)) && (
              <View style={styles.waRowRight}>
                <View style={[styles.waBubbleUser, styles.waBubbleLive]}>
                  <Text style={styles.waText}>
                    {transcript.trim() ? transcript : 'Listening…'}
                  </Text>
                </View>
              </View>
            )}

            {stage === 'thinking' && (
              <View style={styles.waRowLeft}>
                <View style={[styles.waBubbleAi, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                  <ActivityIndicator size="small" color="#00E699" />
                  <Text style={styles.waTextMuted}>Thinking…</Text>
                </View>
              </View>
            )}

            {toolResult?.items && toolResult.items.length > 0 ? (
              <View style={styles.waRowLeft}>
                <View style={styles.waItemsBubble}>
                  {toolResult.items.slice(0, 6).map((item) => (
                    <View key={`${item.kind}_${item.id}`} style={styles.resultRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.resultTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        {item.subtitle ? (
                          <Text style={styles.resultSub} numberOfLines={1}>
                            {item.subtitle}
                          </Text>
                        ) : null}
                      </View>
                      {item.badge ? (
                        <View style={styles.resultBadge}>
                          <Text style={styles.resultBadgeText}>{item.badge}</Text>
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* Compact WhatsApp-Style Input Pill */}
          <View style={styles.inputBar}>
            <TextInput
              style={styles.textInput}
              value={draftInput}
              onChangeText={setDraftInput}
              placeholder="Message or tap Ninja above…"
              placeholderTextColor="#64748B"
              returnKeyType="send"
              onSubmitEditing={() => void handleSendTyped()}
            />
            {draftInput.trim().length > 0 ? (
              <TouchableOpacity style={styles.sendCircle} onPress={() => void handleSendTyped()}>
                <Ionicons name="send" size={16} color="#070A11" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.sendCircle} onPress={() => void handleMascotPress()}>
                <Ionicons
                  name={stage === 'listening' ? 'checkmark' : 'mic'}
                  size={18}
                  color="#070A11"
                />
              </TouchableOpacity>
            )}
          </View>
        </KeyboardAvoidingView>

        {/* Minimal History Sheet */}
        <Modal visible={historyOpen} transparent animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
          <View style={styles.historyBackdrop}>
            <View style={styles.historySheet}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyTitle}>Chat History</Text>
                <TouchableOpacity onPress={() => setHistoryOpen(false)}>
                  <Ionicons name="close" size={20} color="#CBD5E1" />
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 340 }}>
                {threads.map((th) => {
                  const active = th.id === activeConvId;
                  const lastMsg = th.messages[th.messages.length - 1]?.text || 'Empty chat';
                  return (
                    <TouchableOpacity
                      key={th.id}
                      style={[styles.historyRow, active && styles.historyRowActive]}
                      onPress={() => {
                        void setActiveConversationId(th.id);
                        setActiveConvId(th.id);
                        setTurns(th.messages);
                        setHistoryOpen(false);
                      }}
                    >
                      <Text style={styles.historyRowTitle} numberOfLines={1}>
                        {th.title || 'Voice Chat'}
                      </Text>
                      <Text style={styles.historyRowSub} numberOfLines={1}>
                        {lastMsg}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 10, 20, 0.94)',
  },
  container: {
    flex: 1,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  minimalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotHero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  mascotStatus: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  chatScroll: {
    flex: 1,
    marginTop: 8,
  },
  chatContent: {
    paddingVertical: 8,
    gap: 8,
  },
  waRowRight: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  waRowLeft: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  waBubbleUser: {
    maxWidth: '82%',
    backgroundColor: '#065F46',
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  waBubbleLive: {
    backgroundColor: '#047857',
  },
  waBubbleAi: {
    maxWidth: '84%',
    backgroundColor: '#162238',
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  waItemsBubble: {
    maxWidth: '88%',
    width: '88%',
    backgroundColor: '#111B2E',
    borderRadius: 14,
    padding: 10,
  },
  waText: {
    color: '#F8FAFC',
    fontSize: 14.5,
    lineHeight: 20,
  },
  waTextMuted: {
    color: '#CBD5E1',
    fontSize: 13.5,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  textInput: {
    flex: 1,
    backgroundColor: '#111B2E',
    color: '#F8FAFC',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14.5,
  },
  sendCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#00E699',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBar: { flexDirection: 'row', gap: 8, marginTop: 8 },
  confirmDangerBtn: {
    backgroundColor: '#EF4444',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  confirmDangerText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  cancelActionBtn: {
    backgroundColor: '#1E293B',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  cancelActionText: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(251,191,36,0.14)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  undoText: { color: '#FBBF24', fontSize: 12, fontWeight: '800' },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  resultTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
  resultSub: { color: '#94A3B8', fontSize: 11, marginTop: 1 },
  resultBadge: {
    backgroundColor: 'rgba(0,230,153,0.14)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  resultBadgeText: { color: '#00E699', fontSize: 10, fontWeight: '800' },
  historyBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.72)',
    justifyContent: 'flex-end',
  },
  historySheet: {
    backgroundColor: '#0F1829',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  historyTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  historyRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: '#162238',
  },
  historyRowActive: {
    borderWidth: 1,
    borderColor: '#00E699',
  },
  historyRowTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '700' },
  historyRowSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
});
