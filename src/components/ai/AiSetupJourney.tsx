import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage } from '../voice/NinjaMascotStage';
import {
  saveAiProviderConfig,
  testAiProviderConnection,
  type AiProviderConfig,
  type AiProviderMode,
} from '../../services/ai/neuro-ai-router';
import {
  voicePackManager,
  type VoicePackModule,
} from '../../services/voice/voice-pack-manager';
import {
  formatCompactPackSize,
  getFriendlyPackMeta,
} from '../../services/voice/voice-pack-labels';
import { bootstrapCoreVoicePacks } from '../../services/voice/core-voice-bootstrap';
import { promptTurnOnInternet } from '../../services/network/network-guard';
import { voiceService } from '../../services/voice/voice-service';
import { assistantController } from '../../services/voice/assistant-controller';
import {
  getScopedPreferenceMemory,
  saveScopedPreferenceMemory,
  type CharacterMode,
} from '../../services/ai/ai-memory';
import {
  applyPersonalityPreset,
  PERSONALITY_PRESETS,
  resolvePersonalityPresetId,
  type CompanionPersonalityId,
} from '../../services/ai/neuro-ai-persona';
import { getConfiguredPersonalityMode } from '../../services/ai/roast-mode-service';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { usePersonalityLanguage } from '../../context/language-context';
import { AiOfflinePacksPanel } from './AiOfflinePacksPanel';
import { AiMicButton } from './AiMicButton';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface AiSetupJourneyProps {
  config: AiProviderConfig;
  initialStep?: 'language' | 'brain' | 'ears' | 'voice';
  onChangeConfig: (next: AiProviderConfig) => void;
  onFinish: () => void;
}

const STEP_META = [
  {
    id: 0,
    short: 'Brain',
    emoji: '🧠',
    title: 'Give Your AI a Brain',
    story: 'First, awaken my mind so I can plan your day, track habits, and reason.',
    mascotMode: 'thinking' as const,
  },
  {
    id: 1,
    short: 'Ears',
    emoji: '👂',
    title: 'Give Your AI Ears & "Hi Ninja" Wake',
    story: 'Give me ears so I can hear "Hi Ninja" and understand your voice — even offline.',
    mascotMode: 'listening' as const,
  },
  {
    id: 2,
    short: 'Voice',
    emoji: '🗣️',
    title: 'Give Your AI a Voice & Personality',
    story: 'Now give me a voice and pick the personality you want beside you.',
    mascotMode: 'speaking' as const,
  },
  {
    id: 3,
    short: 'Test',
    emoji: '✅',
    title: 'Ready & Test',
    story: "Everything is set! Call 'Hi Ninja' or try a quick command below.",
    mascotMode: 'idle' as const,
  },
];

const JOURNEY_LANGS = [
  { id: 'en-IN', label: 'English', sample: 'Hey Ninja! My voice and ears are ready.' },
  { id: 'ta-IN', label: 'தமிழ்', sample: 'வணக்கம்! என் குரல் தயாராக உள்ளது.' },
  { id: 'hi-IN', label: 'हिन्दी', sample: 'नमस्ते! मेरी आवाज़ तैयार है।' },
  { id: 'te-IN', label: 'తెలుగు', sample: 'నమస్కారం! నేను సిద్ధంగా ఉన్నాను.' },
  { id: 'ml-IN', label: 'മലയാളം', sample: 'നമസ്കാരം! ഞാൻ തയ്യാറാണ്.' },
  { id: 'kn-IN', label: 'ಕನ್ನಡ', sample: 'ನಮಸ್ಕಾರ! ನಾನು ಸಿದ್ಧವಾಗಿದ್ದೇನೆ.' },
];

export function AiSetupJourney({
  config,
  initialStep,
  onChangeConfig,
  onFinish,
}: AiSetupJourneyProps) {
  const { theme } = useNinjaTheme();
  const { language: vibeLang, setLanguage: setVibeLang } = usePersonalityLanguage();
  const styles = useThemedStyles(createStyles);
  const { showToast, showAlert } = useNinjaAlert();
  const startStep =
    initialStep === 'ears'
      ? 1
      : initialStep === 'voice'
        ? 2
        : 0;
  const [step, setStep] = useState(startStep);
  const [draft, setDraft] = useState<AiProviderConfig>(config);
  const [modules, setModules] = useState<VoicePackModule[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});

  // Brain test
  const [testingBrain, setTestingBrain] = useState(false);
  const [brainVerified, setBrainVerified] = useState<{ ok: boolean; msg: string } | null>(null);

  // Ears & Wake
  const [selectedLang, setSelectedLang] = useState('en-IN');
  const [bgWake, setBgWake] = useState(false);
  const [ignoreMedia, setIgnoreMedia] = useState(true);
  const [listening, setListening] = useState(false);
  const [micText, setMicText] = useState('');
  const [owwInstalled, setOwwInstalled] = useState(false);
  const [customPhrase, setCustomPhrase] = useState('Hi Ninja');
  const [customProfile, setCustomProfile] = useState<{
    phrase: string;
    sampleCount: number;
    hasNoiseCalibration?: boolean;
  } | null>(null);
  const [calibratingNoise, setCalibratingNoise] = useState(false);
  const [noiseCal, setNoiseCal] = useState<{ negSamplesJson: string; bgMeanJson: string } | null>(null);
  const [enrollRecording, setEnrollRecording] = useState(false);
  const [enrollSamples, setEnrollSamples] = useState<number[][]>([]);

  // Voice & Persona
  const [selectedPersonality, setSelectedPersonality] = useState<CompanionPersonalityId>('friendly');
  const [characterMode, setCharacterMode] = useState<CharacterMode>('friendly_companion');
  const [speaking, setSpeaking] = useState(false);

  // Final command check
  const [demoPrompt, setDemoPrompt] = useState('Give me a 1-sentence motivational ninja greeting.');
  const [demoReply, setDemoReply] = useState('');
  const [sttTestText, setSttTestText] = useState('');
  const [ttsTested, setTtsTested] = useState(false);
  const [testingDemo, setTestingDemo] = useState(false);

  const loadAll = useCallback(async () => {
    const [mods, bg, ignore, mem] = await Promise.all([
      voicePackManager.getModules(),
      assistantController.getBackgroundWakeEnabled(),
      assistantController.getIgnoreDeviceMediaEnabled(),
      getScopedPreferenceMemory(),
    ]);
    setModules(mods);
    setBgWake(bg);
    setIgnoreMedia(ignore);
    if (mem.preferredCharacterMode) {
      setCharacterMode(mem.preferredCharacterMode);
    }
    const activeMod = mods.find((m) => m.isActive && m.languageId !== 'shared' && m.languageId !== 'base');
    if (activeMod?.languageId) {
      setSelectedLang(activeMod.languageId);
    }
    const owwDir = await voicePackManager.getInstalledDir('oww-en-v1');
    setOwwInstalled(Boolean(owwDir));
    if (owwDir) {
      const prof = await voiceService.getCustomWakeProfile(owwDir);
      setCustomProfile(prof);
      if (prof?.phrase) setCustomPhrase(prof.phrase);
    } else {
      setCustomProfile(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([
      voicePackManager.resetStaleDownloads(),
      getConfiguredPersonalityMode(),
    ]).then(([, roastMode]) => {
      if (active) {
        setSelectedPersonality(resolvePersonalityPresetId(undefined, roastMode));
        void loadAll();
      }
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  useEffect(() => {
    if (step !== 1) return;
    let active = true;
    void bootstrapCoreVoicePacks().then((ok) => {
      if (active && ok) void loadAll();
    });
    return () => {
      active = false;
    };
  }, [step, loadAll]);

  const owwMod = useMemo(() => modules.find((m) => m.id === 'oww-en-v1'), [modules]);
  const localLlmMod = useMemo(() => modules.find((m) => m.capability === 'llm'), [modules]);
  const sttMod = useMemo(
    () => modules.find((m) => m.capability === 'stt' && m.languageId === selectedLang),
    [modules, selectedLang]
  );
  const ttsMod = useMemo(
    () => modules.find((m) => m.capability === 'tts' && m.languageId === selectedLang),
    [modules, selectedLang]
  );

  const brainReady =
    draft.mode === 'local'
      ? localLlmMod?.status === 'installed'
      : Boolean(
          draft.geminiApiKey.trim() ||
            draft.openrouterApiKey.trim() ||
            (draft.openaiBaseUrl.trim() && draft.openaiModel.trim())
        ) || Boolean(brainVerified?.ok);
  const earsReady = sttMod?.status === 'installed' || bgWake || Boolean(micText);
  const voiceReady = ttsMod?.status === 'installed';

  const handleInstallModule = async (mod: VoicePackModule) => {
    if (busyId === mod.id) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setBusyId(mod.id);
    setProgressMap((p) => ({ ...p, [mod.id]: 1 }));
    try {
      await voicePackManager.installModule(mod.id, undefined, (pct) => {
        setProgressMap((p) => ({ ...p, [mod.id]: pct }));
      });
      await loadAll();
      showToast({
        title: `${getFriendlyPackMeta(mod).title} Ready`,
        message: 'Installed for offline use.',
        type: 'success',
        icon: 'check-circle',
      });
    } catch (e: unknown) {
      if ((e as { code?: string })?.code === 'E_OFFLINE') {
        promptTurnOnInternet(`Downloading ${getFriendlyPackMeta(mod).title}`, () => {
          void handleInstallModule(mod);
        });
        return;
      }
      const raw = e instanceof Error ? e.message : 'Check connection or model CDN settings.';
      const cleanMsg = raw.includes('/data/user/')
        ? 'Download interrupted while finalizing files. Progress is saved — tap to resume.'
        : raw;
      showAlert({
        title: raw.toLowerCase().includes('paused') ? 'Download Paused' : 'Install Failed',
        message: cleanMsg,
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveProvider = async (mode: AiProviderMode) => {
    const next = await saveAiProviderConfig({ ...draft, mode });
    setDraft(next);
    onChangeConfig(next);
    return next;
  };

  const handleTestBrain = async () => {
    setTestingBrain(true);
    const saved = await handleSaveProvider(draft.mode);
    const res = await testAiProviderConnection(saved.mode, saved);
    setTestingBrain(false);
    setBrainVerified({
      ok: res.ok,
      msg: res.ok
        ? `✓ ${res.provider} responded in ${res.latencyMs}ms`
        : res.error || 'Could not reach provider',
    });
  };

  const handleSelectLanguage = async (langId: string) => {
    setSelectedLang(langId);
    await voicePackManager.setActiveLanguage(langId);
    await loadAll();
  };

  const handleTestMic = async () => {
    if (listening) {
      setListening(false);
      await voiceService.stopListening();
      return;
    }
    setListening(true);
    setMicText('');
    try {
      const res = await voiceService.startListening({
        lang: selectedLang,
        onPartial: (p) => setMicText(p),
      });
      setMicText(res.text || '(Heard you! No words detected)');
    } catch (e: any) {
      setMicText(e?.message || 'Mic check failed');
    } finally {
      setListening(false);
    }
  };

  const handleTestVoice = async () => {
    if (speaking) {
      setSpeaking(false);
      await voiceService.stopSpeaking();
      return;
    }
    const sample = JOURNEY_LANGS.find((l) => l.id === selectedLang)?.sample || JOURNEY_LANGS[0].sample;
    setSpeaking(true);
    try {
      await voiceService.speak(sample, { lang: selectedLang });
    } finally {
      setSpeaking(false);
    }
  };

  const handlePickPersona = async (presetId: CompanionPersonalityId) => {
    const preset = await applyPersonalityPreset(presetId);
    setSelectedPersonality(preset.id);
    setCharacterMode(preset.characterMode);
    await saveScopedPreferenceMemory({ preferredCharacterMode: preset.characterMode });
  };

  const handleRunDemo = async () => {
    setTestingDemo(true);
    const saved = await handleSaveProvider(draft.mode);
    const res = await testAiProviderConnection(saved.mode, saved, demoPrompt);
    setTestingDemo(false);
    setDemoReply(res.ok ? res.replyPreview || 'Ready!' : res.error || 'Failed');
  };

  const currentMeta = STEP_META[step];

  return (
    <View style={styles.root}>
      {/* Primary Language Quick Selector (Always accessible at top of Setup) */}
      <View
        style={{
          marginHorizontal: 16,
          marginBottom: 10,
          padding: 12,
          borderRadius: 18,
          backgroundColor: theme.glassSurface ?? theme.card,
          borderWidth: 1,
          borderColor: theme.cardBorder,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: theme.textPrimary, fontSize: 12.5, fontWeight: '800' }}>
            Primary Language &amp; Vibe
          </Text>
          <Text style={{ color: theme.primary, fontSize: 10.5, fontWeight: '700' }}>
            {vibeLang === 'tanglish' ? 'Tanglish' : vibeLang === 'ta' ? 'தமிழ்' : 'English'}
          </Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {(
            [
              { id: 'tanglish' as const, speech: 'en-IN', label: 'Tanglish' },
              { id: 'en' as const, speech: 'en-IN', label: 'English' },
              { id: 'ta' as const, speech: 'ta-IN', label: 'தமிழ்' },
            ] as const
          ).map((opt) => {
            const active = vibeLang === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: active ? theme.primary : theme.glassChipBg,
                  borderWidth: 1,
                  borderColor: active ? theme.primary : theme.cardBorder,
                }}
                onPress={() => {
                  void Haptics.selectionAsync();
                  void setVibeLang(opt.id);
                  setSelectedLang(opt.speech);
                }}
              >
                <Text
                  style={{
                    color: active ? theme.primaryText : theme.textSecondary,
                    fontSize: 11.5,
                    fontWeight: '800',
                  }}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          {JOURNEY_LANGS.filter((l) => l.id !== 'en-IN' && l.id !== 'ta-IN').map((l) => {
            const active = selectedLang === l.id;
            return (
              <TouchableOpacity
                key={l.id}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: active ? theme.primarySoft : theme.glassChipBg,
                  borderWidth: 1,
                  borderColor: active ? theme.primary : theme.cardBorder,
                }}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSelectedLang(l.id);
                }}
              >
                <Text
                  style={{
                    color: active ? theme.primary : theme.textSecondary,
                    fontSize: 11.5,
                    fontWeight: '700',
                  }}
                >
                  {l.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Stepper Header */}
      <View style={styles.stepperRow}>
        {STEP_META.map((s, idx) => {
          const active = idx === step;
          const done =
            (idx === 0 && brainReady) ||
            (idx === 1 && earsReady) ||
            (idx === 2 && voiceReady) ||
            idx < step;
          return (
            <TouchableOpacity
              key={s.id}
              style={[styles.stepPill, active && styles.stepPillActive, done && !active && styles.stepPillDone]}
              onPress={() => setStep(idx)}
            >
              <Text style={styles.stepEmoji}>{s.emoji}</Text>
              <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>
                {idx + 1}. {s.short}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Mascot Story Bubble */}
        <View style={styles.storyCard}>
          <NinjaMascotStage mode={currentMeta.mascotMode} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={styles.storyStepTag}>
              STEP {step + 1} OF 4 · {currentMeta.short.toUpperCase()}
            </Text>
            <Text style={styles.storyTitle}>{currentMeta.title}</Text>
            <Text style={styles.storyBubble}>&ldquo;{currentMeta.story}&rdquo;</Text>
          </View>
        </View>

        {/* STEP 1: BRAIN */}
        {step === 0 && (
          <View style={styles.bodyCard}>
            <Text style={styles.blockTitle}>1. Pick How Your AI Thinks</Text>
            <View style={styles.modeGrid}>
              {(
                [
                  { id: 'auto', label: 'Auto Smart', icon: 'auto-fix' },
                  { id: 'local', label: 'Local AI', icon: 'creation' },
                  { id: 'gemini', label: 'Gemini', icon: 'google' },
                  { id: 'openrouter', label: 'OpenRouter', icon: 'routes' },
                  { id: 'openai_compatible', label: 'Custom API', icon: 'api' },
                ] as { id: AiProviderMode; label: string; icon: any }[]
              ).map((m) => {
                const active = draft.mode === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.modeCard, active && styles.modeCardActive]}
                    onPress={() => void handleSaveProvider(m.id)}
                  >
                    <MaterialCommunityIcons
                      name={m.icon}
                      size={18}
                      color={active ? '#10B981' : '#94A3B8'}
                    />
                    <Text style={[styles.modeCardText, active && { color: '#10B981' }]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {(draft.mode === 'gemini' || draft.mode === 'auto') && (
              <TextInput
                style={styles.input}
                placeholder="Gemini API Key (AIza...)"
                placeholderTextColor="#64748B"
                secureTextEntry
                value={draft.geminiApiKey}
                onChangeText={(v) => setDraft({ ...draft, geminiApiKey: v })}
              />
            )}

            {draft.mode === 'openrouter' && (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="OpenRouter API Key (sk-or-...)"
                  placeholderTextColor="#64748B"
                  secureTextEntry
                  value={draft.openrouterApiKey}
                  onChangeText={(v) => setDraft({ ...draft, openrouterApiKey: v })}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Model (e.g. google/gemini-2.5-flash)"
                  placeholderTextColor="#64748B"
                  value={draft.openrouterModel}
                  onChangeText={(v) => setDraft({ ...draft, openrouterModel: v })}
                />
              </>
            )}

            {draft.mode === 'openai_compatible' && (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Base URL (https://api.openai.com/v1)"
                  placeholderTextColor="#64748B"
                  autoCapitalize="none"
                  value={draft.openaiBaseUrl}
                  onChangeText={(v) => setDraft({ ...draft, openaiBaseUrl: v })}
                />
                <TextInput
                  style={styles.input}
                  placeholder="API Key (sk-...)"
                  placeholderTextColor="#64748B"
                  secureTextEntry
                  value={draft.openaiApiKey}
                  onChangeText={(v) => setDraft({ ...draft, openaiApiKey: v })}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Model (e.g. gpt-4o-mini)"
                  placeholderTextColor="#64748B"
                  autoCapitalize="none"
                  value={draft.openaiModel}
                  onChangeText={(v) => setDraft({ ...draft, openaiModel: v })}
                />
              </>
            )}

            {localLlmMod && (() => {
              const meta = getFriendlyPackMeta(localLlmMod);
              const sizeLabel = formatCompactPackSize(localLlmMod.sizeBytes);
              return (
                <View style={styles.packRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={styles.packName}>{meta.title}</Text>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: '#94A3B8' }}>
                        {sizeLabel}
                      </Text>
                    </View>
                    <Text style={styles.packSub}>
                      {localLlmMod.status === 'installed' ? 'Installed & ready offline' : meta.subtitle}
                    </Text>
                  </View>
                  {localLlmMod.status === 'installed' ? (
                    <View style={styles.readyPill}>
                      <Text style={styles.readyPillText}>Ready ✓</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.installPill}
                      disabled={busyId === localLlmMod.id}
                      onPress={() => void handleInstallModule(localLlmMod)}
                    >
                      <Text style={styles.installPillText}>
                        {busyId === localLlmMod.id
                          ? `${progressMap[localLlmMod.id] ?? 0}%`
                          : 'Install'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })()}

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => void handleTestBrain()}
              disabled={testingBrain}
            >
              {testingBrain ? (
                <ActivityIndicator size="small" color="#070A11" />
              ) : (
                <Text style={styles.actionBtnText}>Save & Test Brain</Text>
              )}
            </TouchableOpacity>
            {brainVerified && (
              <Text
                style={[
                  styles.feedbackText,
                  { color: brainVerified.ok ? '#10B981' : '#EF4444' },
                ]}
              >
                {brainVerified.msg}
              </Text>
            )}
            <AiOfflinePacksPanel section="brain" />
          </View>
        )}

        {/* STEP 2: EARS & HI NINJA WAKE */}
        {step === 1 && (
          <View style={styles.bodyCard}>
            <Text style={styles.blockTitle}>1. Choose Your Language</Text>
            <View style={styles.modeGrid}>
              {JOURNEY_LANGS.map((l) => {
                const active = selectedLang === l.id;
                return (
                  <TouchableOpacity
                    key={l.id}
                    style={[styles.langChip, active && styles.modeCardActive]}
                    onPress={() => void handleSelectLanguage(l.id)}
                  >
                    <Text style={[styles.modeCardText, active && { color: '#10B981' }]}>
                      {l.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {sttMod && (
              <View style={styles.packRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.packName}>Offline Ears ({sttMod.displayName})</Text>
                  <Text style={styles.packSub}>Speech-to-text recognition without internet</Text>
                </View>
                {sttMod.status === 'installed' ? (
                  <View style={styles.readyPill}>
                    <Text style={styles.readyPillText}>READY</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.installPill}
                    disabled={busyId === sttMod.id}
                    onPress={() => void handleInstallModule(sttMod)}
                  >
                    <Text style={styles.installPillText}>
                      {busyId === sttMod.id ? `${progressMap[sttMod.id] ?? 0}%` : 'Install Ears'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <View style={styles.wakeCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.wakeRing, bgWake && styles.wakeRingActive]}>
                  <Ionicons name="mic" size={18} color={bgWake ? '#10B981' : '#94A3B8'} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.packName}>Call &ldquo;Hi Ninja&rdquo; Hands-Free</Text>
                  <Text style={styles.packSub}>Wake your AI assistant by voice</Text>
                </View>
                <Switch
                  value={bgWake}
                  onValueChange={(v) => {
                    setBgWake(v);
                    void assistantController.setBackgroundWakeEnabled(v);
                  }}
                  trackColor={{ false: '#334155', true: 'rgba(16,185,129,0.45)' }}
                  thumbColor={bgWake ? '#10B981' : '#94A3B8'}
                />
              </View>

              <View style={[styles.switchSubRow]}>
                <Text style={styles.packSub}>Pause listening during YouTube / Music</Text>
                <Switch
                  value={ignoreMedia}
                  onValueChange={(v) => {
                    setIgnoreMedia(v);
                    void assistantController.setIgnoreDeviceMediaEnabled(v);
                  }}
                  trackColor={{ false: '#334155', true: 'rgba(16,185,129,0.45)' }}
                  thumbColor={ignoreMedia ? '#10B981' : '#94A3B8'}
                />
              </View>
            </View>

            {/* Train Custom Wake Voice ("Hi Ninja" Audio Capture) */}
            <View style={styles.wakeCard}>
              <Text style={styles.packName}>Train &ldquo;Hi Ninja&rdquo; With Your Voice</Text>
              <Text style={styles.packSub}>
                {customProfile
                  ? `Trained "${customProfile.phrase}" (${customProfile.sampleCount}/30 samples${customProfile.hasNoiseCalibration ? ' · Noise Calibrated' : ''})`
                  : 'Capture quick voice samples so it recognizes only your voice.'}
              </Text>

              {!owwInstalled && owwMod ? (
                <TouchableOpacity
                  style={styles.actionBtn}
                  disabled={busyId === owwMod.id}
                  onPress={() => void handleInstallModule(owwMod)}
                >
                  <Text style={styles.actionBtnText}>
                    {busyId === owwMod.id
                      ? `Installing Wake Engine (${progressMap[owwMod.id] ?? 0}%)`
                      : 'Install Wake Engine to Train Voice'}
                  </Text>
                </TouchableOpacity>
              ) : owwInstalled ? (
                <>
                  <TextInput
                    style={styles.input}
                    value={customPhrase}
                    onChangeText={setCustomPhrase}
                    placeholder="Wake phrase (e.g. Hi Ninja)"
                    placeholderTextColor="#64748B"
                  />
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    disabled={calibratingNoise || enrollRecording}
                    onPress={async () => {
                      const owwDir = await voicePackManager.getInstalledDir('oww-en-v1');
                      if (!owwDir) return;
                      setCalibratingNoise(true);
                      try {
                        await assistantController.disarmWakeWord();
                        const cal = await voiceService.recordRoomNoiseCalibration(owwDir, 2000);
                        setNoiseCal(cal);
                        showToast({ title: 'Room Noise Calibrated', message: 'Ready to record samples.', type: 'success' });
                      } catch (e: any) {
                        showAlert({ title: 'Calibration', message: e?.message || 'Failed to calibrate room noise' });
                      } finally {
                        setCalibratingNoise(false);
                        void assistantController.armWakeWord();
                      }
                    }}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {calibratingNoise
                        ? 'Stay Silent (2s)...'
                        : noiseCal || customProfile?.hasNoiseCalibration
                        ? '1. Room Silence Calibrated ✓'
                        : '1. Calibrate Room Silence (2s)'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    disabled={enrollRecording || calibratingNoise || (customProfile?.sampleCount || 0) + enrollSamples.length >= 30}
                    onPress={async () => {
                      const owwDir = await voicePackManager.getInstalledDir('oww-en-v1');
                      if (!owwDir) return;
                      setEnrollRecording(true);
                      try {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        const res = await voiceService.recordCustomWakeSample(owwDir, 1900);
                        if (res.rmsPct < 4) {
                          showToast({ title: 'Too Quiet', message: 'Speak clearly near the mic.', type: 'warning' });
                        } else {
                          const vec = JSON.parse(res.embeddingJson) as number[];
                          setEnrollSamples((prev) => [...prev.slice(0, 29), vec]);
                          showToast({
                            title: `Sample ${(customProfile?.sampleCount || 0) + enrollSamples.length + 1}/30 Captured`,
                            message: `Mic energy ${res.rmsPct}%`,
                            type: 'success',
                          });
                        }
                      } catch (e: any) {
                        showAlert({ title: 'Mic Training', message: e?.message || 'Failed to record sample' });
                      } finally {
                        setEnrollRecording(false);
                        void assistantController.armWakeWord();
                      }
                    }}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {enrollRecording
                        ? 'Speak Now (1.9s)...'
                        : customProfile
                        ? `2. Add Sample (${customProfile.sampleCount + enrollSamples.length}/30)`
                        : `2. Record "${customPhrase || 'Hi Ninja'}" (${enrollSamples.length}/10 min)`}
                    </Text>
                  </TouchableOpacity>

                  {((!customProfile && enrollSamples.length >= 10) || (customProfile && enrollSamples.length >= 1)) && (
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={async () => {
                        const owwDir = await voicePackManager.getInstalledDir('oww-en-v1');
                        if (!owwDir) return;
                        const phrase = customPhrase.trim() || 'Hi Ninja';
                        const total = await voiceService.saveCustomWakeProfile(owwDir, phrase, enrollSamples, {
                          negSamplesJson: noiseCal?.negSamplesJson ?? null,
                          bgMeanJson: noiseCal?.bgMeanJson ?? null,
                          append: Boolean(customProfile),
                        });
                        setEnrollSamples([]);
                        await assistantController.disarmWakeWord();
                        await loadAll();
                        showToast({ title: `"${phrase}" Saved (${total}/30)`, message: 'Voice wake active!', type: 'success' });
                      }}
                    >
                      <Text style={styles.actionBtnText}>Save &amp; Activate Voice Wake</Text>
                    </TouchableOpacity>
                  )}
                </>
              ) : null}
            </View>

            <TouchableOpacity style={styles.actionBtn} onPress={() => void handleTestMic()}>
              <Text style={styles.actionBtnText}>
                {listening ? 'Stop Listening' : 'Test Ears (Speak Now)'}
              </Text>
            </TouchableOpacity>
            {micText ? <Text style={styles.feedbackText}>Heard: &ldquo;{micText}&rdquo;</Text> : null}
            <AiOfflinePacksPanel section="ears" />
          </View>
        )}

        {/* STEP 3: VOICE & PERSONALITY */}
        {step === 2 && (
          <View style={styles.bodyCard}>
            <Text style={styles.blockTitle}>1. Offline Voice Pack (TTS)</Text>
            {ttsMod ? (
              <View style={styles.packRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.packName}>{ttsMod.displayName}</Text>
                  <Text style={styles.packSub}>Natural voice synthesis for {selectedLang}</Text>
                </View>
                {ttsMod.status === 'installed' ? (
                  <View style={styles.readyPill}>
                    <Text style={styles.readyPillText}>READY</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.installPill}
                    disabled={busyId === ttsMod.id}
                    onPress={() => void handleInstallModule(ttsMod)}
                  >
                    <Text style={styles.installPillText}>
                      {busyId === ttsMod.id ? `${progressMap[ttsMod.id] ?? 0}%` : 'Install Voice'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <Text style={styles.packSub}>Using built-in device voice for {selectedLang}.</Text>
            )}

            <Text style={[styles.blockTitle, { marginTop: 14 }]}>2. Choose Companion Personality</Text>
            <View style={styles.modeGrid}>
              {PERSONALITY_PRESETS.map((preset) => {
                const active = selectedPersonality === preset.id;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    style={[styles.langChip, active && styles.modeCardActive]}
                    onPress={() => void handlePickPersona(preset.id)}
                  >
                    <Text style={[styles.modeCardText, active && { color: '#10B981' }]}>
                      {preset.emoji} {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {(() => {
              const activePreset =
                PERSONALITY_PRESETS.find((p) => p.id === selectedPersonality) ??
                PERSONALITY_PRESETS[0];
              return (
                <View style={[styles.packRow, { marginTop: 8 }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.packName}>
                      {activePreset.emoji} {activePreset.label} · {activePreset.badge}
                    </Text>
                    <Text style={styles.packSub}>&ldquo;{activePreset.sampleLine}&rdquo;</Text>
                    {activePreset.roastMode !== 'soft' ? (
                      <Text style={[styles.packSub, { fontSize: 10, opacity: 0.8 }]}>
                        Respects quiet hours &amp; you can switch anytime.
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })()}

            <TouchableOpacity style={styles.actionBtn} onPress={() => void handleTestVoice()}>
              <Text style={styles.actionBtnText}>
                {speaking ? 'Stop Speaking' : 'Hear My AI Voice'}
              </Text>
            </TouchableOpacity>
            <AiOfflinePacksPanel section="voice" />
          </View>
        )}

        {/* STEP 4: READY & TEST (Separate STT, TTS & Brain checks) */}
        {step === 3 && (
          <View style={styles.bodyCard}>
            <Text style={styles.blockTitle}>Setup Checklist</Text>
            <View style={styles.checkRow}>
              {[
                { label: '🧠 Brain', ok: brainReady || Boolean(demoReply) },
                { label: '👂 Hearing', ok: earsReady || Boolean(sttTestText) },
                { label: '🗣️ Voice', ok: voiceReady || ttsTested },
                { label: '🎙️ Hi Ninja', ok: bgWake },
              ].map((item) => (
                <View
                  key={item.label}
                  style={[styles.checkPill, item.ok && styles.checkPillOk]}
                >
                  <Text style={[styles.checkPillText, item.ok && { color: '#10B981' }]}>
                    {item.label} {item.ok ? '✓' : '·'}
                  </Text>
                </View>
              ))}
            </View>

            {/* 1. Test Hearing (STT) */}
            <View style={styles.packRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.packName}>
                  1. Test Hearing (STT) {sttTestText ? '✓' : ''}
                </Text>
                <Text style={styles.packSub}>
                  {sttTestText
                    ? `Heard: "${sttTestText}"`
                    : 'Tap the mic and speak (hold to pick language).'}
                </Text>
              </View>
              <AiMicButton
                size={40}
                onTranscript={(text) => {
                  setSttTestText(text);
                }}
              />
            </View>

            {/* 2. Test Voice (TTS) */}
            <View style={styles.packRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.packName}>
                  2. Test Voice (TTS) {ttsTested ? '✓' : ''}
                </Text>
                <Text style={styles.packSub}>
                  {speaking
                    ? 'Speaking sample phrase…'
                    : ttsTested
                      ? 'Voice check played.'
                      : 'Hear Kage speak in your selected language & vibe.'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.installPill}
                onPress={() => {
                  setTtsTested(true);
                  void handleTestVoice();
                }}
              >
                <Text style={styles.installPillText}>
                  {speaking ? 'Stop' : 'Play'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* 3. Test Brain (AI) */}
            <View style={{ gap: 8, marginTop: 4 }}>
              <Text style={styles.packName}>
                3. Test Brain (AI) {demoReply ? '✓' : ''}
              </Text>
              <TextInput
                style={styles.input}
                value={demoPrompt}
                onChangeText={setDemoPrompt}
                placeholder="Try a live command..."
                placeholderTextColor="#64748B"
              />
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => void handleRunDemo()}
                disabled={testingDemo}
              >
                {testingDemo ? (
                  <ActivityIndicator size="small" color="#10B981" />
                ) : (
                  <Text style={styles.secondaryBtnText}>Run Brain Test</Text>
                )}
              </TouchableOpacity>
              {demoReply ? <Text style={styles.feedbackText}>{demoReply}</Text> : null}
            </View>

            <TouchableOpacity
              style={[styles.summonBtn, { marginTop: 8 }]}
              onPress={() => assistantController.trigger('Journey Demo')}
            >
              <Ionicons name="mic" size={18} color="#070A11" />
              <Text style={styles.summonBtnText}>Call &ldquo;Hi Ninja&rdquo; Now</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Bottom Step Navigation */}
      <View style={styles.footerNav}>
        <TouchableOpacity
          style={[styles.navBtn, step === 0 && { opacity: 0.4 }]}
          disabled={step === 0}
          onPress={() => setStep((s) => Math.max(0, s - 1))}
        >
          <Text style={styles.navBtnText}>Back</Text>
        </TouchableOpacity>
        {step < 3 ? (
          <TouchableOpacity
            style={styles.nextBtn}
            onPress={() => setStep((s) => Math.min(3, s + 1))}
          >
            <Text style={styles.nextBtnText}>Next Step →</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.nextBtn} onPress={onFinish}>
            <Text style={styles.nextBtnText}>Enter AI Chat ✓</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1 },
  stepperRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  stepPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingVertical: 7,
    borderRadius: 10,
  },
  stepPillActive: {
    borderColor: theme.primary,
    backgroundColor: 'rgba(16,185,129,0.16)',
  },
  stepPillDone: {
    borderColor: theme.primaryGlow,
  },
  stepEmoji: { fontSize: 12 },
  stepLabel: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800' },
  stepLabelActive: { color: theme.primary },
  scroll: { paddingHorizontal: 16, paddingBottom: 24 },
  storyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  storyStepTag: { color: theme.primary, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  storyTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800', marginTop: 2 },
  storyBubble: { color: theme.textSecondary, fontSize: 12, marginTop: 4, lineHeight: 17 },
  bodyCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  blockTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '800', marginBottom: 10 },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 20,
  },
  langChip: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  modeCardActive: {
    borderColor: theme.primary,
    backgroundColor: theme.primarySoft,
  },
  modeCardText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: theme.bg,
    color: theme.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    marginTop: 10,
  },
  packRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  packName: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  packSub: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  readyPill: {
    backgroundColor: 'rgba(16,185,129,0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  readyPillText: { color: theme.primary, fontSize: 10, fontWeight: '900' },
  installPill: {
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  installPillText: { color: theme.bg, fontSize: 11.5, fontWeight: '900' },
  wakeCard: {
    backgroundColor: theme.bg,
    borderRadius: 24,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  wakeRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  wakeRingActive: {
    backgroundColor: theme.primarySoft,
    borderColor: theme.primary,
  },
  switchSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
  },
  actionBtn: {
    backgroundColor: theme.primary,
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 12,
  },
  actionBtnText: { color: theme.bg, fontSize: 13, fontWeight: '900' },
  feedbackText: { color: theme.textSecondary, fontSize: 12, marginTop: 8, lineHeight: 17 },
  checkRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  checkPill: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  checkPillOk: { borderColor: 'rgba(16,185,129,0.45)', backgroundColor: theme.primarySoft },
  checkPillText: { color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' },
  summonBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 13,
  },
  summonBtnText: { color: theme.bg, fontSize: 14, fontWeight: '900' },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.45)',
    borderRadius: 11,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryBtnText: { color: theme.primary, fontSize: 12.5, fontWeight: '800' },
  footerNav: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
  },
  navBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  navBtnText: { color: theme.textSecondary, fontSize: 13, fontWeight: '800' },
  nextBtn: {
    flex: 1,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  nextBtnText: { color: theme.bg, fontSize: 13.5, fontWeight: '900' },
});
