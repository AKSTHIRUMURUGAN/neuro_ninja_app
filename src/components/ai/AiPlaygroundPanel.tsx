import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  testAiProviderConnection,
  type AiProviderConfig,
  type AiProviderMode,
} from '../../services/ai/neuro-ai-router';
import { voiceService } from '../../services/voice/voice-service';
import {
  addCustomPreferenceRule,
  getScopedPreferenceMemory,
  removeCustomPreferenceRule,
  saveScopedPreferenceMemory,
  type CharacterMode,
  type ScopedPreferenceMemory,
} from '../../services/ai/ai-memory';
import { CHARACTER_MODE_META, saveMascotPersonaConfig } from '../../services/ai/neuro-ai-persona';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface AiPlaygroundPanelProps {
  config: AiProviderConfig;
}

const LANGS = [
  { id: 'en-IN', label: 'English', sample: 'NeuroNinja voice is online and ready.' },
  { id: 'ta-IN', label: 'தமிழ்', sample: 'வணக்கம்! NeuroNinja குரல் தயாராக உள்ளது.' },
  { id: 'hi-IN', label: 'हिन्दी', sample: 'नमस्ते! NeuroNinja वॉइस तैयार है।' },
];

export function AiPlaygroundPanel({ config }: AiPlaygroundPanelProps) {
  const styles = useThemedStyles(createStyles);
  const [testMode, setTestMode] = useState<AiProviderMode>(config.mode);
  const [prompt, setPrompt] = useState('Give me a 1-sentence focus tip for today.');
  const [testingLlm, setTestingLlm] = useState(false);
  const [llmResult, setLlmResult] = useState<{
    ok: boolean;
    provider: string;
    latencyMs: number;
    text: string;
  } | null>(null);

  const [lang, setLang] = useState('en-IN');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [sttMeta, setSttMeta] = useState('');
  const [speaking, setSpeaking] = useState(false);

  const [memory, setMemory] = useState<ScopedPreferenceMemory | null>(null);
  const [newRule, setNewRule] = useState('');

  useEffect(() => {
    let active = true;
    void getScopedPreferenceMemory().then((m) => {
      if (active) setMemory(m);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleVerifyLlm = async () => {
    setTestingLlm(true);
    const res = await testAiProviderConnection(testMode, config, prompt.trim() || 'Hello');
    setTestingLlm(false);
    setLlmResult({
      ok: res.ok,
      provider: res.provider,
      latencyMs: res.latencyMs,
      text: res.ok ? res.replyPreview || 'OK' : res.error || 'Failed',
    });
  };

  const handleToggleMic = async () => {
    if (listening) {
      setListening(false);
      await voiceService.stopListening();
      return;
    }
    setListening(true);
    setTranscript('');
    setSttMeta('');
    try {
      const res = await voiceService.startListening({
        lang,
        onPartial: (p) => setTranscript(p),
      });
      setTranscript(res.text || '(No speech detected)');
      setSttMeta(`${res.engine} · ${res.latencyMs}ms`);
    } catch (e: any) {
      setTranscript(e?.message || 'Mic test failed');
    } finally {
      setListening(false);
    }
  };

  const handleTestSpeak = async () => {
    if (speaking) {
      setSpeaking(false);
      await voiceService.stopSpeaking();
      return;
    }
    const sample = LANGS.find((l) => l.id === lang)?.sample || LANGS[0].sample;
    setSpeaking(true);
    try {
      await voiceService.speak(sample, { lang });
    } finally {
      setSpeaking(false);
    }
  };

  const handleCharacterMode = async (mode: CharacterMode) => {
    const next = await saveScopedPreferenceMemory({ preferredCharacterMode: mode });
    await saveMascotPersonaConfig({ characterMode: mode });
    setMemory(next);
  };

  const handleAddRule = async () => {
    if (!newRule.trim()) return;
    const next = await addCustomPreferenceRule(newRule.trim());
    setMemory(next);
    setNewRule('');
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* AI Brain Verification Playground */}
      <Text style={styles.sectionHeader}>AI BRAIN PLAYGROUND (VERIFY)</Text>
      <View style={styles.card}>
        <View style={styles.modeRow}>
          {(
            [
              { id: 'auto', label: 'Auto' },
              { id: 'gemini', label: 'Gemini' },
              { id: 'openrouter', label: 'OpenRouter' },
              { id: 'openai_compatible', label: 'OpenAI API' },
              { id: 'local', label: 'Local' },
            ] as { id: AiProviderMode; label: string }[]
          ).map((m) => (
            <TouchableOpacity
              key={m.id}
              style={[styles.chip, testMode === m.id && styles.chipActive]}
              onPress={() => setTestMode(m.id)}
            >
              <Text style={[styles.chipText, testMode === m.id && styles.chipTextActive]}>
                {m.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={styles.input}
          value={prompt}
          onChangeText={setPrompt}
          placeholder="Test prompt..."
          placeholderTextColor="#64748B"
        />

        <TouchableOpacity
          style={styles.verifyBtn}
          onPress={() => void handleVerifyLlm()}
          disabled={testingLlm}
        >
          {testingLlm ? (
            <ActivityIndicator size="small" color="#070A11" />
          ) : (
            <>
              <MaterialCommunityIcons name="play-circle-outline" size={16} color="#070A11" />
              <Text style={styles.verifyBtnText}>Verify AI Brain</Text>
            </>
          )}
        </TouchableOpacity>

        {llmResult && (
          <View
            style={[
              styles.resultBox,
              {
                borderColor: llmResult.ok ? 'rgba(16,185,129,0.45)' : 'rgba(239,68,68,0.45)',
              },
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
              <Text
                style={{
                  color: llmResult.ok ? '#10B981' : '#EF4444',
                  fontSize: 11,
                  fontWeight: '900',
                }}
              >
                {llmResult.ok ? 'PASS' : 'FAIL'} · {llmResult.provider}
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 11 }}>{llmResult.latencyMs}ms</Text>
            </View>
            <Text style={styles.resultText}>{llmResult.text}</Text>
          </View>
        )}
      </View>

      {/* Voice STT & TTS Verification */}
      <Text style={styles.sectionHeader}>VOICE & SPEECH PLAYGROUND (STT + TTS)</Text>
      <View style={styles.card}>
        <View style={styles.modeRow}>
          {LANGS.map((l) => (
            <TouchableOpacity
              key={l.id}
              style={[styles.chip, lang === l.id && styles.chipActive]}
              onPress={() => setLang(l.id)}
            >
              <Text style={[styles.chipText, lang === l.id && styles.chipTextActive]}>{l.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.voiceBtnRow}>
          <TouchableOpacity
            style={[styles.voiceBtn, listening && { borderColor: '#EF4444', backgroundColor: 'rgba(239,68,68,0.14)' }]}
            onPress={() => void handleToggleMic()}
          >
            <Ionicons name={listening ? 'stop-circle' : 'mic'} size={16} color={listening ? '#EF4444' : '#10B981'} />
            <Text style={styles.voiceBtnText}>{listening ? 'Stop Mic' : 'Test Mic (STT)'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.voiceBtn, speaking && { borderColor: '#60A5FA', backgroundColor: 'rgba(96,165,250,0.14)' }]}
            onPress={() => void handleTestSpeak()}
          >
            <Ionicons name={speaking ? 'volume-mute' : 'volume-high'} size={16} color="#60A5FA" />
            <Text style={styles.voiceBtnText}>{speaking ? 'Stop' : 'Test Voice (TTS)'}</Text>
          </TouchableOpacity>
        </View>

        {(transcript || sttMeta) && (
          <View style={styles.resultBox}>
            {sttMeta ? <Text style={{ color: '#60A5FA', fontSize: 10.5, fontWeight: '800', marginBottom: 3 }}>{sttMeta}</Text> : null}
            <Text style={styles.resultText}>{transcript}</Text>
          </View>
        )}
      </View>

      {/* Persona & Custom AI Rules */}
      <Text style={styles.sectionHeader}>PERSONA & MEMORY RULES</Text>
      <View style={styles.card}>
        <View style={styles.modeRow}>
          {(Object.keys(CHARACTER_MODE_META) as CharacterMode[]).map((mode) => {
            const meta = CHARACTER_MODE_META[mode];
            const active = memory?.preferredCharacterMode === mode;
            return (
              <TouchableOpacity
                key={mode}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => void handleCharacterMode(mode)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {meta.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TextInput
            style={[styles.input, { flex: 1, marginTop: 0 }]}
            placeholder="Add rule (e.g. Never schedule after 9 PM)"
            placeholderTextColor="#64748B"
            value={newRule}
            onChangeText={setNewRule}
          />
          <TouchableOpacity style={styles.addRuleBtn} onPress={() => void handleAddRule()}>
            <Ionicons name="add" size={18} color="#070A11" />
          </TouchableOpacity>
        </View>

        {memory?.customPreferences?.map((rule: string, idx: number) => (
          <View key={idx} style={styles.ruleRow}>
            <Text style={styles.ruleText}>{rule}</Text>
            <TouchableOpacity
              onPress={() =>
                void removeCustomPreferenceRule(idx).then((next) => setMemory(next))
              }
            >
              <Ionicons name="close-circle" size={16} color="#64748B" />
            </TouchableOpacity>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 36,
  },
  sectionHeader: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 4,
    marginBottom: 8,
  },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    marginBottom: 14,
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
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  chipActive: {
    backgroundColor: 'rgba(16,185,129,0.18)',
    borderColor: theme.primary,
  },
  chipText: {
    color: theme.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  chipTextActive: {
    color: theme.primary,
  },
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
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 10,
  },
  verifyBtnText: {
    color: theme.bg,
    fontSize: 12.5,
    fontWeight: '900',
  },
  resultBox: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  resultText: {
    color: theme.textPrimary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  voiceBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  voiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10,
    paddingVertical: 10,
  },
  voiceBtnText: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  addRuleBtn: {
    width: 40,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
  },
  ruleText: {
    color: theme.textSecondary,
    fontSize: 12,
    flex: 1,
    paddingRight: 8,
  },
});
