import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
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
  type AiChatTurn,
} from '../../services/ai/ai-conversation-store';
import { telemetry } from '../../services/telemetry/telemetry-service';
import {
  cancelPendingVoiceAction,
  confirmPendingVoiceAction,
  executeVoiceAgentTool,
  undoLastVoiceAction,
  type VoiceToolResult,
} from '../../services/ai/voice-agent-tools';
import {
  getRealtimeInstalledLauncherApps,
  launchApplication,
} from '../../services/launcher/launcher-service';

type AssistantStage = 'greeting' | 'listening' | 'thinking' | 'speaking' | 'done';

import { NinjaMascotStage, type NinjaStageMode } from './NinjaMascotStage';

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
  const [wakeLabel, setWakeLabel] = useState('Hi NeuroNinja');
  const [aiLang, setAiLang] = useState<AiLanguageMode>(() => localLlmService.getAiLanguageMode());
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [intentInfo, setIntentInfo] = useState<NinjaVoiceIntent | null>(null);
  const [toolResult, setToolResult] = useState<VoiceToolResult | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [turns, setTurns] = useState<AiChatTurn[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApprovalItem[]>([]);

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
      setIntentInfo({
        intent: firstAction ? 'DAILY_BRIEFING' : 'CHAT',
        reply: aiRes.reply,
        modelId: aiRes.providerUsed,
      });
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
      setWakeLabel(triggeredKeyword ? triggeredKeyword.replace(/_/g, ' ') : 'NeuroNinja');
      setTranscript('');
      setIntentInfo(null);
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
      bargedInRef.current = false;
      const offlineEmitter = voiceService.getOfflineEmitter();
      const osEmitter = voiceBridge.getEmitter();
      const subOffline = offlineEmitter?.addListener(
        'NinjaOfflineSpeechPartial',
        (e: { value?: string }) => {
          if (e?.value) setTranscript(normalizeVoiceTranscript(e.value));
        }
      );
      const subOs = osEmitter?.addListener('NinjaVoicePartial', (e: { value?: string }) => {
        if (e?.value) setTranscript(normalizeVoiceTranscript(e.value));
      });

      let spoken = '';
      try {
        const res = await voiceService.startListening({
          lang: speechLang,
          onPartial: (p) => setTranscript(normalizeVoiceTranscript(p)),
        });
        spoken = normalizeVoiceTranscript(res.text || '');
        setTranscript(spoken || '(No speech detected)');
      } catch (e: unknown) {
        setReply(e instanceof Error ? e.message : 'Microphone unavailable.');
        setStage('done');
        return;
      } finally {
        subOffline?.remove();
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
      setIntentInfo({
        intent: postSpeechRes ? 'DAILY_BRIEFING' : 'CHAT',
        reply: aiRes.reply,
        modelId: aiRes.providerUsed,
      });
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
    [aiLang, enqueueSpeech, runNavigationOrLaunch, speechLang, stopBargeIn]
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

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={closeAssistant}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.topRow}>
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
              size={88}
              onPress={async () => {
                if (stage === 'listening') {
                  await voiceBridge.stopListening().catch(() => {});
                  return;
                }
                const wasSpeaking = stage === 'greeting' || stage === 'speaking';
                activeSessionRef.current = false;
                bargedInRef.current = true;
                stopBargeIn();
                await voiceService.stopSpeaking();
                void startAssistantSession(wasSpeaking ? 'Interrupt' : 'Ask Again', true);
              }}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTag}>NEURONINJA · {wakeLabel}</Text>
              <Text style={styles.stageTitle}>
                {stage === 'greeting'
                  ? 'Ninja is here! Speak anytime…'
                  : stage === 'listening'
                    ? 'Listening to you… (tap Ninja to send)'
                    : stage === 'thinking'
                      ? 'Ninja is thinking…'
                      : stage === 'speaking'
                        ? 'Speaking… (tap Ninja to interrupt)'
                        : 'Ready for your next command'}
              </Text>
            </View>
            <TouchableOpacity onPress={closeAssistant} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <View style={styles.langRow}>
            {AI_LANG_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.id}
                style={[styles.langChip, aiLang === opt.id && styles.langChipActive]}
                onPress={() => {
                  setAiLang(opt.id);
                  localLlmService.setAiLanguageMode(opt.id);
                }}
              >
                <Text style={[styles.langChipText, aiLang === opt.id && { color: '#070A11' }]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={styles.resetChip}
              onPress={() => {
                localLlmService.clearConversation();
                void createNewConversation('Voice Chat').then((fresh) => {
                  setActiveConvId(fresh.id);
                  setTurns([]);
                  setTranscript('');
                  setPendingApprovals([]);
                  setReply('New conversation started. How can I help?');
                });
              }}
            >
              <Text style={styles.resetChipText}>+ New Chat</Text>
            </TouchableOpacity>
          </View>

          {(turns.length > 0 || stage === 'listening' || Boolean(transcript.trim())) && (
            <ScrollView
              ref={chatScrollRef}
              style={{ maxHeight: 220, marginBottom: 8 }}
              contentContainerStyle={{ paddingBottom: 4 }}
              nestedScrollEnabled
              onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({ animated: true })}
            >
              {turns.slice(-8).map((t, idx, arr) => {
                const isLatestAssistant = t.role === 'assistant' && idx === arr.length - 1;
                return (
                  <View
                    key={t.id}
                    style={t.role === 'user' ? styles.bubbleUser : styles.bubbleAi}
                  >
                    <Text style={t.role === 'user' ? styles.bubbleLabel : styles.bubbleAiLabel}>
                      {t.role === 'user' ? 'YOU' : 'NEURONINJA'}
                    </Text>
                    <Text style={styles.bubbleText}>{t.text}</Text>
                    {isLatestAssistant && intentInfo?.modelId ? (
                      <Text style={styles.metaText}>
                        {intentInfo.intent} · {intentInfo.modelId}
                        {intentInfo.tokensPerSec ? ` · ${intentInfo.tokensPerSec.toFixed(1)} tok/s` : ''}
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              {(stage === 'listening' || (stage === 'greeting' && transcript.trim().length > 0)) && (
                <View style={styles.liveSttCard}>
                  <View style={styles.liveSttHeader}>
                    <View style={styles.liveSttDot} />
                    <Text style={styles.liveSttBadge}>LIVE STT · LISTENING</Text>
                  </View>
                  <Text style={styles.liveSttText}>
                    {transcript.trim() ? transcript : 'Listening… speak your command now'}
                  </Text>
                </View>
              )}
            </ScrollView>
          )}

          {(turns.length === 0 ||
            stage === 'thinking' ||
            Boolean(toolResult?.pendingConfirm) ||
            pendingApprovals.length > 0 ||
            Boolean(toolResult?.undoAvailable)) && (
            <View style={styles.bubbleAi}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.bubbleAiLabel}>NEURONINJA</Text>
                {stage === 'thinking' ? <ActivityIndicator size="small" color="#00E699" /> : null}
              </View>
              {(turns.length === 0 || stage === 'thinking') && (
                <Text style={styles.bubbleText}>
                  {stage === 'thinking'
                    ? 'Thinking & preparing response…'
                    : reply || 'Hi! How can I help you today?'}
                </Text>
              )}

            {toolResult?.pendingConfirm ? (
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
                  <Text style={styles.confirmDangerText}>Confirm Delete</Text>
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

            {pendingApprovals.map((apr) => (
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

            {toolResult?.undoAvailable ? (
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
                  <Ionicons name="arrow-undo" size={14} color="#FBBF24" />
                  <Text style={styles.undoText}>Undo</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
          )}

          {toolResult?.items && toolResult.items.length > 0 ? (
            <ScrollView style={styles.resultsScroll} nestedScrollEnabled>
              {toolResult.items.map((item) => (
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
            </ScrollView>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickChipRow}
          >
            {[
              'Brief me',
              'Show priority tasks',
              'Show pending habits',
              'Start 25m Pomodoro',
              'Health summary',
              'Finance summary',
            ].map((cmd) => (
              <TouchableOpacity
                key={cmd}
                style={styles.quickChip}
                onPress={() => void runDirectCommand(cmd)}
              >
                <Text style={styles.quickChipText}>{cmd}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.footerRow}>
            <TouchableOpacity
              style={[
                styles.micAgainBtn,
                (stage === 'greeting' || stage === 'speaking') && { backgroundColor: '#F59E0B' },
                stage === 'listening' && { backgroundColor: '#38BDF8' },
              ]}
              onPress={async () => {
                if (stage === 'listening') {
                  await voiceBridge.stopListening().catch(() => {});
                  return;
                }
                const wasSpeaking = stage === 'greeting' || stage === 'speaking';
                activeSessionRef.current = false;
                bargedInRef.current = true;
                stopBargeIn();
                await voiceService.stopSpeaking();
                void startAssistantSession(wasSpeaking ? 'Interrupt' : 'Ask Again', true);
              }}
            >
              <Ionicons
                name={
                  stage === 'listening'
                    ? 'checkmark-circle'
                    : stage === 'greeting' || stage === 'speaking'
                      ? 'hand-left'
                      : 'mic'
                }
                size={16}
                color="#070A11"
              />
              <Text style={styles.micAgainText}>
                {stage === 'listening'
                  ? 'Send Now'
                  : stage === 'greeting' || stage === 'speaking'
                    ? 'Interrupt & Speak'
                    : 'Ask Again'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.dismissBtn} onPress={closeAssistant}>
              <Text style={styles.dismissText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.78)',
    justifyContent: 'flex-end',
    padding: 14,
  },
  sheet: {
    backgroundColor: '#0F1829',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(0,230,153,0.4)',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  logoRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1F5F9',
    borderWidth: 2,
    borderColor: '#00E699',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  logoImg: { width: 32, height: 32 },
  brandTag: { color: '#00E699', fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  stageTitle: { color: '#F8FAFC', fontSize: 15.5, fontWeight: '800', marginTop: 2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#162238',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleUser: {
    backgroundColor: '#070A11',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
  },
  bubbleAi: {
    backgroundColor: '#09111E',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(0,230,153,0.25)',
  },
  bubbleLabel: { color: '#38BDF8', fontSize: 9.5, fontWeight: '800', marginBottom: 3 },
  bubbleAiLabel: { color: '#00E699', fontSize: 9.5, fontWeight: '800', marginBottom: 3 },
  bubbleText: { color: '#F8FAFC', fontSize: 14, lineHeight: 20 },
  metaText: { color: '#475569', fontSize: 8.5, fontWeight: '600', marginTop: 6, textAlign: 'right' },
  footerRow: { flexDirection: 'row', gap: 10 },
  micAgainBtn: {
    flex: 1.4,
    backgroundColor: '#00E699',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  micAgainText: { color: '#070A11', fontWeight: '800', fontSize: 13 },
  dismissBtn: {
    flex: 0.8,
    backgroundColor: '#162238',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: { color: '#CBD5E1', fontWeight: '700', fontSize: 13 },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
    alignItems: 'center',
  },
  langChip: {
    backgroundColor: '#162238',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  langChipActive: { backgroundColor: '#38BDF8' },
  langChipText: { color: '#CBD5E1', fontSize: 11, fontWeight: '800' },
  resetChip: {
    marginLeft: 'auto',
    backgroundColor: 'rgba(0,230,153,0.12)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(0,230,153,0.3)',
  },
  resetChipText: { color: '#00E699', fontSize: 10.5, fontWeight: '800' },
  actionBar: { flexDirection: 'row', gap: 8, marginTop: 10 },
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
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.35)',
  },
  undoText: { color: '#FBBF24', fontSize: 12, fontWeight: '800' },
  resultsScroll: {
    maxHeight: 155,
    marginBottom: 10,
    backgroundColor: '#070A11',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  resultTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
  resultSub: { color: '#94A3B8', fontSize: 11, marginTop: 1 },
  resultBadge: {
    backgroundColor: 'rgba(0,230,153,0.12)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  resultBadgeText: { color: '#00E699', fontSize: 10, fontWeight: '800' },
  quickChipRow: { flexDirection: 'row', gap: 6, paddingBottom: 10 },
  quickChip: {
    backgroundColor: '#162238',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#26354F',
  },
  quickChipText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  liveSttCard: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#38BDF8',
    marginTop: 2,
    marginBottom: 4,
  },
  liveSttHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
  },
  liveSttDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#38BDF8',
  },
  liveSttBadge: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  liveSttText: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
  },
});
