import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import {
  saveAiProviderConfig,
  testAiProviderConnection,
  type AiProviderConfig,
  type AiProviderMode,
} from '../../services/ai/neuro-ai-router';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface AiProvidersPanelProps {
  config: AiProviderConfig;
  onChangeConfig: (next: AiProviderConfig) => void;
}

const OPENAI_PRESETS = [
  {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
  },
  {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    label: 'Ollama (LAN)',
    baseUrl: 'http://192.168.1.100:11434/v1',
    model: 'llama3.2',
  },
];

export function AiProvidersPanel({ config, onChangeConfig }: AiProvidersPanelProps) {
  const styles = useThemedStyles(createStyles);
  const [draft, setDraft] = useState<AiProviderConfig>(config);
  const [testingMode, setTestingMode] = useState<AiProviderMode | null>(null);
  const [testBanner, setTestBanner] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleSelectMode = async (mode: AiProviderMode) => {
    const next = await saveAiProviderConfig({ ...draft, mode });
    setDraft(next);
    onChangeConfig(next);
  };

  const handleSaveAndTest = async (mode: AiProviderMode) => {
    setTestingMode(mode);
    setTestBanner(null);
    const saved = await saveAiProviderConfig({ ...draft, mode });
    setDraft(saved);
    onChangeConfig(saved);

    const result = await testAiProviderConnection(mode, saved);
    setTestingMode(null);
    setTestBanner({
      ok: result.ok,
      message: result.ok
        ? `${result.provider} verified in ${result.latencyMs}ms: "${(result.replyPreview || 'Ready').slice(0, 80)}"`
        : `${result.provider} check failed: ${result.error || 'Verify key/endpoint'}`,
    });
  };

  const renderStatusPill = (active: boolean, ready: boolean) => {
    const label = active ? 'ACTIVE' : ready ? 'READY' : 'NOT SET';
    const color = active ? '#10B981' : ready ? '#60A5FA' : '#64748B';
    return (
      <View style={[styles.statusPill, { borderColor: `${color}55`, backgroundColor: `${color}1A` }]}>
        <View style={[styles.statusDot, { backgroundColor: color }]} />
        <Text style={[styles.statusText, { color }]}>{label}</Text>
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.sectionHeader}>CHOOSE YOUR AI BRAIN</Text>
      <Text style={styles.sectionSub}>
        Tap any provider card to activate it, enter your key, and test the connection in one tap.
      </Text>

      {testBanner && (
        <View
          style={[
            styles.testBanner,
            {
              borderColor: testBanner.ok ? 'rgba(16,185,129,0.5)' : 'rgba(239,68,68,0.5)',
              backgroundColor: testBanner.ok ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
            },
          ]}
        >
          <Ionicons
            name={testBanner.ok ? 'checkmark-circle' : 'alert-circle'}
            size={18}
            color={testBanner.ok ? '#10B981' : '#EF4444'}
          />
          <Text style={styles.testBannerText}>{testBanner.message}</Text>
        </View>
      )}

      {/* Auto Smart Router */}
      <TouchableOpacity
        style={[styles.card, draft.mode === 'auto' && styles.cardActive]}
        activeOpacity={0.85}
        onPress={() => void handleSelectMode('auto')}
      >
        <View style={styles.cardTop}>
          <View style={[styles.iconBox, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
            <MaterialCommunityIcons name="auto-fix" size={20} color="#10B981" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Auto Smart Router</Text>
            <Text style={styles.cardDesc}>Uses your configured Cloud AI first, then Local Offline fallback.</Text>
          </View>
          {renderStatusPill(draft.mode === 'auto', true)}
        </View>
      </TouchableOpacity>

      {/* Google Gemini */}
      <View style={[styles.card, draft.mode === 'gemini' && styles.cardActive]}>
        <TouchableOpacity style={styles.cardTop} onPress={() => void handleSelectMode('gemini')}>
          <View style={[styles.iconBox, { backgroundColor: 'rgba(56,189,248,0.14)' }]}>
            <MaterialCommunityIcons name="creation" size={20} color="#38BDF8" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Google Gemini</Text>
            <Text style={styles.cardDesc}>Fast multimodal cloud reasoning with your Gemini API key.</Text>
          </View>
          {renderStatusPill(draft.mode === 'gemini', Boolean(draft.geminiApiKey.trim()))}
        </TouchableOpacity>

        <TextInput
          style={styles.input}
          placeholder="Gemini API Key (AIza...)"
          placeholderTextColor="#64748B"
          secureTextEntry
          value={draft.geminiApiKey}
          onChangeText={(v) => setDraft({ ...draft, geminiApiKey: v })}
        />
        <View style={styles.presetRow}>
          {['gemini-2.5-flash', 'gemini-2.5-pro'].map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.presetChip, draft.geminiModel === m && styles.presetChipActive]}
              onPress={() => setDraft({ ...draft, geminiModel: m })}
            >
              <Text style={[styles.presetText, draft.geminiModel === m && styles.presetTextActive]}>
                {m}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity
          style={styles.testBtn}
          onPress={() => void handleSaveAndTest('gemini')}
          disabled={testingMode === 'gemini'}
        >
          {testingMode === 'gemini' ? (
            <ActivityIndicator size="small" color="#070A11" />
          ) : (
            <Text style={styles.testBtnText}>Save & Verify Gemini</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* OpenRouter */}
      <View style={[styles.card, draft.mode === 'openrouter' && styles.cardActive]}>
        <TouchableOpacity style={styles.cardTop} onPress={() => void handleSelectMode('openrouter')}>
          <View style={[styles.iconBox, { backgroundColor: 'rgba(167,139,250,0.14)' }]}>
            <MaterialCommunityIcons name="routes" size={20} color="#A78BFA" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>OpenRouter</Text>
            <Text style={styles.cardDesc}>Access Claude, Llama, Gemini & 100+ models via one key.</Text>
          </View>
          {renderStatusPill(draft.mode === 'openrouter', Boolean(draft.openrouterApiKey.trim()))}
        </TouchableOpacity>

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
        <TouchableOpacity
          style={styles.testBtn}
          onPress={() => void handleSaveAndTest('openrouter')}
          disabled={testingMode === 'openrouter'}
        >
          {testingMode === 'openrouter' ? (
            <ActivityIndicator size="small" color="#070A11" />
          ) : (
            <Text style={styles.testBtnText}>Save & Verify OpenRouter</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* OpenAI-Compatible API */}
      <View style={[styles.card, draft.mode === 'openai_compatible' && styles.cardActive]}>
        <TouchableOpacity
          style={styles.cardTop}
          onPress={() => void handleSelectMode('openai_compatible')}
        >
          <View style={[styles.iconBox, { backgroundColor: 'rgba(245,158,11,0.14)' }]}>
            <MaterialCommunityIcons name="api" size={20} color="#F59E0B" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>OpenAI-Compatible API</Text>
            <Text style={styles.cardDesc}>OpenAI, Groq, DeepSeek, Together, Ollama, or custom endpoint.</Text>
          </View>
          {renderStatusPill(
            draft.mode === 'openai_compatible',
            Boolean(draft.openaiBaseUrl.trim() && draft.openaiModel.trim())
          )}
        </TouchableOpacity>

        <View style={styles.presetRow}>
          {OPENAI_PRESETS.map((p) => (
            <TouchableOpacity
              key={p.label}
              style={[styles.presetChip, draft.openaiLabel === p.label && styles.presetChipActive]}
              onPress={() =>
                setDraft({
                  ...draft,
                  openaiLabel: p.label,
                  openaiBaseUrl: p.baseUrl,
                  openaiModel: p.model,
                })
              }
            >
              <Text
                style={[styles.presetText, draft.openaiLabel === p.label && styles.presetTextActive]}
              >
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={styles.input}
          placeholder="Base URL (e.g. https://api.openai.com/v1)"
          placeholderTextColor="#64748B"
          autoCapitalize="none"
          value={draft.openaiBaseUrl}
          onChangeText={(v) => setDraft({ ...draft, openaiBaseUrl: v })}
        />
        <TextInput
          style={styles.input}
          placeholder="API Key (sk-... or blank for local Ollama)"
          placeholderTextColor="#64748B"
          secureTextEntry
          value={draft.openaiApiKey}
          onChangeText={(v) => setDraft({ ...draft, openaiApiKey: v })}
        />
        <TextInput
          style={styles.input}
          placeholder="Model Name (e.g. gpt-4o-mini)"
          placeholderTextColor="#64748B"
          autoCapitalize="none"
          value={draft.openaiModel}
          onChangeText={(v) => setDraft({ ...draft, openaiModel: v })}
        />
        <TouchableOpacity
          style={styles.testBtn}
          onPress={() => void handleSaveAndTest('openai_compatible')}
          disabled={testingMode === 'openai_compatible'}
        >
          {testingMode === 'openai_compatible' ? (
            <ActivityIndicator size="small" color="#070A11" />
          ) : (
            <Text style={styles.testBtnText}>Save & Verify Endpoint</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Offline Local Brain */}
      <TouchableOpacity
        style={[styles.card, draft.mode === 'local' && styles.cardActive]}
        activeOpacity={0.85}
        onPress={() => void handleSelectMode('local')}
      >
        <View style={styles.cardTop}>
          <View style={[styles.iconBox, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
            <MaterialCommunityIcons name="chip" size={20} color="#10B981" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Offline On-Device Brain</Text>
            <Text style={styles.cardDesc}>Zero internet mode. Uses your downloaded Local LLM & rule engine.</Text>
          </View>
          {renderStatusPill(draft.mode === 'local', true)}
        </View>
      </TouchableOpacity>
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
  },
  sectionSub: {
    color: theme.textSecondary,
    fontSize: 12.5,
    marginTop: 4,
    marginBottom: 14,
  },
  testBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  testBannerText: {
    color: theme.textPrimary,
    fontSize: 12,
    flex: 1,
  },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    marginBottom: 12,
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
  cardActive: {
    borderColor: 'rgba(16,185,129,0.55)',
    backgroundColor: 'rgba(16,185,129,0.06)',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: theme.textPrimary,
    fontSize: 14.5,
    fontWeight: '800',
  },
  cardDesc: {
    color: theme.textSecondary,
    fontSize: 11.5,
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 9.5,
    fontWeight: '900',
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
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  presetChipActive: {
    backgroundColor: 'rgba(16,185,129,0.16)',
    borderColor: theme.primary,
  },
  presetText: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  presetTextActive: {
    color: theme.primary,
  },
  testBtn: {
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  testBtnText: {
    color: theme.bg,
    fontSize: 12.5,
    fontWeight: '900',
  },
});
