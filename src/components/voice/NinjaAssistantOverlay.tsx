import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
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
import { localLlmService, type AiLanguageMode } from '../../services/ai/local-llm-service';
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
import { KagePackInstallCard } from './KagePackInstallCard';
import {
  checkLanguageReadiness,
  LANGUAGE_GREETINGS,
  resolveLanguageGreeting,
  type LanguageReadinessReport,
} from '../../services/voice/language-readiness';
import { voicePackManager } from '../../services/voice/voice-pack-manager';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { translationService } from '../../services/translate/translation-service';
import { getTranslateLanguage, type TranslateLangCode } from '../../services/translate/translate-types';

type AssistantStage = 'greeting' | 'listening' | 'thinking' | 'speaking' | 'done';

// Play the 6-frame walk-in effect ONLY the first time Hi Ninja is summoned per app launch
let hasWalkedInThisLaunch = false;

const AI_LANG_OPTIONS: { id: AiLanguageMode; label: string; speechLang: string }[] = [
  { id: 'auto', label: 'AUTO', speechLang: 'en-IN' },
  { id: 'en-IN', label: 'EN', speechLang: 'en-IN' },
  { id: 'ta-IN', label: 'தமிழ்', speechLang: 'ta-IN' },
  { id: 'hi-IN', label: 'हिन्दी', speechLang: 'hi-IN' },
  { id: 'te-IN', label: 'తెలుగు', speechLang: 'te-IN' },
  { id: 'ml-IN', label: 'മലയാളം', speechLang: 'ml-IN' },
  { id: 'kn-IN', label: 'ಕನ್ನಡ', speechLang: 'kn-IN' },
];

export function NinjaAssistantOverlay() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { theme } = useNinjaTheme();
  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState<AssistantStage>('greeting');
  const [aiLang, setAiLang] = useState<AiLanguageMode>(() => localLlmService.getAiLanguageMode());
  const [typedInput, setTypedInput] = useState('');
  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [readinessReport, setReadinessReport] = useState<LanguageReadinessReport | null>(null);
  const [downloadingMlkitLang, setDownloadingMlkitLang] = useState<TranslateLangCode | null>(null);
  const [mlkitProgress, setMlkitProgress] = useState(0);
  const [mlkitStatusText, setMlkitStatusText] = useState<string | null>(null);
  const [mlkitErrorMsg, setMlkitErrorMsg] = useState<string | null>(null);
  const [mlkitAllowCellular, setMlkitAllowCellular] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [toolResult, setToolResult] = useState<VoiceToolResult | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [turns, setTurns] = useState<AiChatTurn[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApprovalItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [hintSeen, setHintSeen] = useState(false);
  const [threads, setThreads] = useState<AiConversationThread[]>([]);
  const [isPausingMidSpeech, setIsPausingMidSpeech] = useState(false);
  const [isWalkingIn, setIsWalkingIn] = useState(false);

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const activeSessionRef = useRef(false);
  const bargedInRef = useRef(false);
  const stopBargeInRef = useRef<(() => void) | null>(null);
  const ttsQueueRef = useRef<Promise<void>>(Promise.resolve());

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
      setReply('');
      setOptionsOpen(false);
      setToolResult(null);
      setPendingApprovals([]);
      setVisible(true);
      if (!hasWalkedInThisLaunch) {
        hasWalkedInThisLaunch = true;
        setIsWalkingIn(true);
        setTimeout(() => {
          setIsWalkingIn(false);
        }, 950);
      } else {
        setIsWalkingIn(false);
      }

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
    setOptionsOpen(false);
    setTranscript('');
    setReply('');
    setToolResult(null);
    setPendingApprovals([]);
    setStage('done');
    assistantController.setOverlayActive(false);
  }, [stopBargeIn]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeAssistant();
      return true;
    });
    return () => sub.remove();
  }, [closeAssistant, visible]);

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

  const handleSwitchLanguage = useCallback(
    async (newLang: AiLanguageMode) => {
      void Haptics.selectionAsync();
      setAiLang(newLang);
      setLangPickerOpen(false);
      await Promise.all([
        localLlmService.setAiLanguageMode(newLang),
        voiceService.setSttLanguageMode(newLang as any),
        voicePackManager.setActiveLanguage(resolveLanguageGreeting(newLang).packLangId),
      ]).catch(() => {});

      const report = await checkLanguageReadiness(newLang);
      setReadinessReport(report.isFullyReady ? null : report);
      setReply(report.meta.greetingText);
      setTranscript('');
      setToolResult(null);
      setPendingApprovals([]);
      setStage('speaking');
      if (report.hasTts || newLang === 'en-IN' || newLang === 'auto') {
        await voiceService.speak(report.meta.greetingSpeak, { lang: newLang === 'auto' ? 'en-IN' : newLang });
      }
      setStage('done');
    },
    []
  );

  const handleSubmitTyped = useCallback(async () => {
    const clean = typedInput.trim();
    if (!clean) return;
    setTypedInput('');
    bargedInRef.current = true;
    stopBargeIn();
    await voiceBridge.stopListening().catch(() => {});
    await voiceService.stopListening().catch(() => {});
    await voiceService.stopSpeaking().catch(() => {});
    activeSessionRef.current = true;
    assistantController.setOverlayActive(true);
    setVisible(true);
    await runDirectCommand(clean);
  }, [runDirectCommand, stopBargeIn, typedInput]);

  // Subscribe to single unified assistantController
  useEffect(() => {
    const unsub = assistantController.onTrigger((kw, opts) => {
      if (opts?.switchLanguage) {
        activeSessionRef.current = true;
        bargedInRef.current = false;
        assistantController.setOverlayActive(true);
        setVisible(true);
        setOptionsOpen(false);
        void handleSwitchLanguage(opts.switchLanguage as AiLanguageMode);
        return;
      }
      if (opts?.initialPrompt) {
        activeSessionRef.current = true;
        bargedInRef.current = false;
        assistantController.setOverlayActive(true);
        setVisible(true);
        setOptionsOpen(false);
        void runDirectCommand(opts.initialPrompt);
        return;
      }
      void startAssistantSession(kw);
    });
    void assistantController.armWakeWord();
    return () => {
      unsub();
      void assistantController.disarmWakeWord();
    };
  }, [handleSwitchLanguage, runDirectCommand, startAssistantSession]);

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

  // Strictly isolate live floating dock bubbles to the CURRENT open session (old chats stay in History!)
  const latestUserText = transcript.trim();

  const latestAiText = stage === 'thinking' ? '' : reply.trim();

  const starterPrompts = [
    'Start 25m focus',
    'Log water',
    'Add ₹50 coffee',
    'Remind me 7pm',
  ];

  if (!visible) return null;

  return (
    <View style={styles.overlayRoot} pointerEvents="box-none">
      <SafeAreaView style={styles.backdrop} pointerEvents="box-none">
        <View style={styles.dockContainer} pointerEvents="box-none">
          {/* Minimal Header: ONLY Close button visible by default */}
          <View style={styles.minimalHeader}>
            <TouchableOpacity onPress={closeAssistant} style={styles.iconBtn} accessibilityLabel="Close Assistant">
              <Ionicons name="close" size={18} color={theme.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Radial Half-Circle Accessibility Options (icon-only circles above Kage on hold) */}
          {optionsOpen && (
            <View style={styles.radialMenu}>
              <TouchableOpacity
                style={[styles.radialCircleBtn, { left: 4, top: 28 }]}
                onPress={() => {
                  setOptionsOpen(false);
                  void handleOpenHistory();
                }}
                accessibilityLabel="History"
              >
                <Ionicons name="time-outline" size={20} color={theme.textPrimary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.radialCircleBtn, { left: 48, top: 0 }]}
                onPress={() => {
                  setOptionsOpen(false);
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
                accessibilityLabel="New Chat"
              >
                <Ionicons name="create-outline" size={20} color={theme.primary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.radialCircleBtn, { left: 102, top: 0 }]}
                onPress={() => {
                  setOptionsOpen(false);
                  closeAssistant();
                  router.push('/lifeos/ai' as never);
                }}
                accessibilityLabel="Chat"
              >
                <Ionicons name="chatbubbles-outline" size={20} color={theme.info} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.radialCircleBtn, { left: 146, top: 28 }]}
                onPress={() => {
                  setOptionsOpen(false);
                  closeAssistant();
                  router.push('/lifeos/ai?tab=ears' as never);
                }}
                accessibilityLabel="Neuro AI Setup"
              >
                <Ionicons name="settings-outline" size={20} color={theme.warning} />
              </TouchableOpacity>
            </View>
          )}

          {/* Compact Language Chip Strip */}
          <View style={styles.langStripRow}>
            <TouchableOpacity
              onPress={() => setLangPickerOpen((v) => !v)}
              style={[
                styles.langActiveChip,
                { backgroundColor: theme.surface, borderColor: `${theme.primary}66` },
              ]}
            >
              <Ionicons name="language-outline" size={13} color={theme.primary} />
              <Text style={[styles.langActiveChipText, { color: theme.primary }]}>
                {(LANGUAGE_GREETINGS[aiLang] || LANGUAGE_GREETINGS.auto).shortLabel}
              </Text>
              <Ionicons
                name={langPickerOpen ? 'chevron-up' : 'chevron-down'}
                size={12}
                color={theme.primary}
              />
            </TouchableOpacity>
            {langPickerOpen ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, paddingLeft: 6 }}
              >
                {AI_LANG_OPTIONS.map((opt) => {
                  const active = opt.id === aiLang;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => void handleSwitchLanguage(opt.id)}
                      style={[
                        styles.langOptionChip,
                        {
                          backgroundColor: active ? theme.primary : theme.surface,
                          borderColor: active ? theme.primary : theme.cardBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '800',
                          color: active ? theme.primaryText : theme.textPrimary,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>

          {/* Side-by-Side Real Conversation: Pure Floating Larger Clay Kage Lower-Left, Bubble Lifted */}
          <View style={styles.sideRow}>
            <View style={styles.mascotCol}>
              <NinjaMascotStage
                buddy="kage"
                walkDirection="right"
                mode={
                  (isWalkingIn
                    ? 'walk'
                    : stage === 'done'
                      ? toolResult?.ok
                        ? 'celebrate'
                        : 'idle'
                      : stage === 'greeting'
                        ? 'speaking'
                        : stage) as NinjaStageMode
                }
                size={176}
                transparent
                onPress={() => void handleMascotPress()}
                onLongPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  setHintSeen(true);
                  setOptionsOpen((v) => !v);
                }}
              />
              <Text style={styles.mascotStatus} numberOfLines={1}>
                {mascotStatusText}
              </Text>
              {!hintSeen && !optionsOpen && (
                <Text style={styles.holdHint}>Hold Kage for options</Text>
              )}
            </View>

            <View style={styles.rightCol}>
              {/* Ninja Speech Bubble (Next to Ninja) */}
              {stage === 'thinking' ? (
                <View style={[styles.ninjaBubble, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                  <ActivityIndicator size="small" color={theme.primary} />
                  <Text style={styles.dialogueTextMuted}>Thinking…</Text>
                </View>
              ) : (
                <View style={styles.ninjaBubble}>
                  <Text style={styles.dialogueText} numberOfLines={6}>
                    {latestAiText || 'Hi! Tap me and speak anytime.'}
                  </Text>

                  {/* Inline ML Kit Translation Pack Card — lives inside the bubble so it is never hidden/clipped */}
                  {(() => {
                    const source = latestAiText || '';
                    const match = source.match(
                      /\b(?:download|install|missing|could not download)\b[\s\S]{0,60}\b(tamil|hindi|telugu|kannada|bengali)\b/i
                    );
                    if (!match) return null;
                    const nameMap: Record<string, TranslateLangCode> = {
                      tamil: 'ta',
                      hindi: 'hi',
                      telugu: 'te',
                      kannada: 'kn',
                      bengali: 'bn',
                    };
                    const code = nameMap[match[1].toLowerCase()];
                    if (!code) return null;
                    const info = getTranslateLanguage(code);
                    const busy = downloadingMlkitLang === code;
                    return (
                      <View style={{ marginTop: 10, gap: 8 }}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                          <TouchableOpacity
                            disabled={busy}
                            onPress={async () => {
                              setDownloadingMlkitLang(code);
                              setMlkitErrorMsg(null);
                              setMlkitProgress(8);
                              setMlkitStatusText(`Checking network for ${info.label}...`);
                              let pct = 8;
                              const tick = setInterval(() => {
                                pct = pct < 55 ? pct + 7 : pct < 88 ? pct + 3 : pct;
                                setMlkitProgress(pct);
                                setMlkitStatusText(
                                  pct < 35
                                    ? `Starting ${info.label} pack...`
                                    : pct < 85
                                      ? `Downloading ${info.label} (~${info.approxSizeMb} MB)...`
                                      : `Finalizing ${info.label} model...`
                                );
                              }, 650);
                              const dlPromise = translationService.downloadModel(
                                code,
                                'en',
                                mlkitAllowCellular
                              );
                              const timeoutPromise = new Promise<never>((_, reject) =>
                                setTimeout(
                                  () =>
                                    reject(
                                      new Error(
                                        mlkitAllowCellular
                                          ? 'Download timed out. Please check your internet and retry.'
                                          : 'Waiting for Wi-Fi. Check "Allow mobile data download" below and tap Download again.'
                                      )
                                    ),
                                  mlkitAllowCellular ? 45000 : 12000
                                )
                              );
                              try {
                                await Promise.race([dlPromise, timeoutPromise]);
                                setMlkitProgress(100);
                                setMlkitStatusText(`${info.label} pack installed!`);
                                setReply(`${info.label} offline translation pack is ready! Try asking me again.`);
                              } catch (err) {
                                const msg =
                                  err instanceof Error
                                    ? err.message
                                    : 'Download failed or waiting for Wi-Fi.';
                                setMlkitErrorMsg(msg);
                                setMlkitStatusText(null);
                                setMlkitProgress(0);
                              } finally {
                                clearInterval(tick);
                                setDownloadingMlkitLang(null);
                              }
                            }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              paddingHorizontal: 12,
                              paddingVertical: 8,
                              borderRadius: 999,
                              backgroundColor: theme.primary,
                            }}
                          >
                            {busy ? (
                              <ActivityIndicator size="small" color={theme.primaryText} />
                            ) : (
                              <Ionicons name="cloud-download-outline" size={15} color={theme.primaryText} />
                            )}
                            <Text style={{ color: theme.primaryText, fontSize: 12, fontWeight: '700' }}>
                              {busy
                                ? `${mlkitProgress}% Downloading...`
                                : `Download ${info.label} (~${info.approxSizeMb} MB)`}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => {
                              setVisible(false);
                              router.push('/tools/translate' as any);
                            }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 5,
                              paddingHorizontal: 12,
                              paddingVertical: 8,
                              borderRadius: 999,
                              backgroundColor: theme.surface,
                              borderWidth: 1,
                              borderColor: `${theme.primary}55`,
                            }}
                          >
                            <Ionicons name="open-outline" size={14} color={theme.primary} />
                            <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>
                              Open Translate
                            </Text>
                          </TouchableOpacity>
                        </View>
                        {busy && mlkitProgress > 0 ? (
                          <View style={{ gap: 4 }}>
                            <View
                              style={{
                                height: 6,
                                borderRadius: 999,
                                backgroundColor: theme.surface,
                                overflow: 'hidden',
                              }}
                            >
                              <View
                                style={{
                                  height: 6,
                                  borderRadius: 999,
                                  width: `${Math.min(100, Math.max(5, mlkitProgress))}%`,
                                  backgroundColor: theme.primary,
                                }}
                              />
                            </View>
                            <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                              {mlkitStatusText || `Downloading… ${mlkitProgress}%`}
                            </Text>
                          </View>
                        ) : null}
                        <TouchableOpacity
                          onPress={() => setMlkitAllowCellular((v) => !v)}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                        >
                          <Ionicons
                            name={mlkitAllowCellular ? 'checkbox' : 'square-outline'}
                            size={15}
                            color={mlkitAllowCellular ? theme.primary : theme.textMuted}
                          />
                          <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                            Allow mobile data download
                          </Text>
                        </TouchableOpacity>
                        {mlkitErrorMsg ? (
                          <Text style={{ fontSize: 11, color: theme.danger }}>
                            {mlkitErrorMsg}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })()}

                  {!latestAiText && stage !== 'listening' && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ marginTop: 8 }}
                      contentContainerStyle={{ gap: 6 }}
                    >
                      {starterPrompts.map((p) => (
                        <TouchableOpacity
                          key={p}
                          style={styles.starterChip}
                          onPress={() => {
                            void Haptics.selectionAsync();
                            setTranscript(p);
                            void startAssistantSession();
                          }}
                        >
                          <Text style={styles.starterChipText}>{p}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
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
                        <Ionicons name="arrow-undo" size={13} color={theme.warning} />
                        <Text style={styles.undoText}>Undo</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              )}

              {toolResult?.items && toolResult.items.length > 0 ? (
                <ScrollView style={styles.itemsBox} nestedScrollEnabled>
                  {toolResult.items.slice(0, 4).map((item) => (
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

              {/* Inline One-Click Offline Pack Install Card */}
              {readinessReport && !readinessReport.isFullyReady ? (
                <KagePackInstallCard
                  report={readinessReport}
                  onDismiss={() => setReadinessReport(null)}
                  onAllInstalled={(msg) => {
                    setReadinessReport(null);
                    setReply(msg);
                    void voiceService.speak(msg, { lang: aiLang === 'auto' ? 'en-IN' : aiLang });
                  }}
                />
              ) : null}

              {/* User's Spoken Line Below Ninja's Bubble */}
              {latestUserText ? (
                <View style={styles.userBelowPill}>
                  <Text style={styles.userBelowText} numberOfLines={2}>
                    {latestUserText}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Hybrid Voice + Type Input Bar (WhatsApp / Gemini style) */}
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.typeBarWrap}
          >
            <View
              style={[
                styles.typeBar,
                { backgroundColor: theme.surface, borderColor: `${theme.primary}55` },
              ]}
            >
              <TextInput
                style={[styles.typeInput, { color: theme.textPrimary }]}
                placeholder={(LANGUAGE_GREETINGS[aiLang] || LANGUAGE_GREETINGS.auto).placeholder}
                placeholderTextColor={theme.textMuted}
                value={typedInput}
                onChangeText={setTypedInput}
                returnKeyType="send"
                onFocus={() => {
                  if (stage === 'listening') {
                    void voiceBridge.stopListening().catch(() => {});
                    void voiceService.stopListening().catch(() => {});
                  }
                  if (stage === 'speaking' || stage === 'greeting') {
                    void voiceService.stopSpeaking().catch(() => {});
                  }
                }}
                onSubmitEditing={() => void handleSubmitTyped()}
              />
              {typedInput.trim().length > 0 ? (
                <TouchableOpacity
                  onPress={() => void handleSubmitTyped()}
                  style={[styles.typeActionBtn, { backgroundColor: theme.primary }]}
                  accessibilityLabel="Send message to Kage"
                >
                  <Ionicons name="send" size={16} color={theme.primaryText} />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => void handleMascotPress()}
                  style={[
                    styles.typeActionBtn,
                    {
                      backgroundColor:
                        stage === 'listening' ? '#EF4444' : theme.primarySoft,
                    },
                  ]}
                  accessibilityLabel="Tap to speak to Kage"
                >
                  <Ionicons
                    name={stage === 'listening' ? 'stop' : 'mic'}
                    size={17}
                    color={stage === 'listening' ? '#FFFFFF' : theme.primary}
                  />
                </TouchableOpacity>
              )}
            </View>
          </KeyboardAvoidingView>
        </View>

        {/* Full History Sheet */}
        <Modal visible={historyOpen} transparent animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
          <View style={styles.historyBackdrop}>
            <View style={styles.historySheet}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyTitle}>Conversation History</Text>
                <TouchableOpacity onPress={() => setHistoryOpen(false)}>
                  <Ionicons name="close" size={20} color="#CBD5E1" />
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 360 }}>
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
                        {th.title || 'Voice Chat'} ({th.messages.length})
                      </Text>
                      <Text style={styles.historyRowSub} numberOfLines={2}>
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
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  langStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginBottom: 8,
    paddingHorizontal: 14,
    maxWidth: '100%',
  },
  langActiveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  langActiveChipText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  langOptionChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  typeBarWrap: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
  },
  typeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingLeft: 14,
    paddingRight: 5,
    paddingVertical: 4,
  },
  typeInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 7,
  },
  typeActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayRoot: {
    ...StyleSheet.absoluteFill,
    zIndex: 999,
    elevation: 999,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
  },
  dockContainer: {
    paddingHorizontal: 10,
    paddingBottom: 6,
  },
  minimalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginBottom: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radialMenu: {
    width: 194,
    height: 76,
    position: 'relative',
    marginBottom: -12,
    marginLeft: -4,
  },
  radialCircleBtn: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.surface,
    borderWidth: 1.5,
    borderColor: theme.primaryGlow,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  sideRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
  },
  mascotCol: {
    alignItems: 'center',
    width: 164,
    marginBottom: -4,
    marginLeft: -8,
  },
  mascotStatus: {
    color: theme.textPrimary,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: -6,
    overflow: 'hidden',
    elevation: 2,
  },
  holdHint: {
    color: theme.textMuted,
    backgroundColor: theme.surface,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 999,
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 2,
    overflow: 'hidden',
  },
  rightCol: {
    flex: 1,
    gap: 8,
    marginBottom: 46,
  },
  ninjaBubble: {
    backgroundColor: theme.surface,
    borderWidth: 1.5,
    borderColor: theme.primaryGlow,
    borderRadius: 20,
    borderBottomLeftRadius: 5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    elevation: 4,
  },
  starterChip: {
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: hexToRgba(theme.primary, 0.35),
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  starterChipText: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  userBelowPill: {
    alignSelf: 'flex-end',
    maxWidth: '94%',
    backgroundColor: theme.surface,
    borderWidth: 1.25,
    borderColor: hexToRgba(theme.primary, 0.45),
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    elevation: 3,
  },
  userBelowText: {
    color: theme.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  dialogueText: {
    color: theme.textPrimary,
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  dialogueTextMuted: {
    color: theme.textSecondary,
    fontSize: 13.5,
  },
  itemsBox: {
    maxHeight: 150,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 16,
    padding: 10,
  },
  actionBar: { flexDirection: 'row', gap: 8, marginTop: 10 },
  confirmDangerBtn: {
    backgroundColor: theme.danger,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  confirmDangerText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  cancelActionBtn: {
    backgroundColor: theme.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  cancelActionText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: hexToRgba(theme.warning, 0.16),
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  undoText: { color: theme.warning, fontSize: 12, fontWeight: '800' },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  resultTitle: { color: theme.textPrimary, fontSize: 12.5, fontWeight: '700' },
  resultSub: { color: theme.textSecondary, fontSize: 11, marginTop: 1 },
  resultBadge: {
    backgroundColor: theme.primarySoft,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  resultBadgeText: { color: theme.primary, fontSize: 10, fontWeight: '800' },
  historyBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.72)',
    justifyContent: 'flex-end',
  },
  historySheet: {
    backgroundColor: theme.surface,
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
  historyTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  historyRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: theme.surfaceElevated,
  },
  historyRowActive: {
    borderWidth: 1,
    borderColor: theme.primary,
  },
  historyRowTitle: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' },
  historyRowSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
});
