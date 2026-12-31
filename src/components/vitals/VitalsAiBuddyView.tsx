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
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { runNeuroAiCommand } from '../../services/ai/neuro-ai-router';
import { getHealthPatternInsights } from '../../services/health/vitals-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';
import { AiMicButton } from '../ai/AiMicButton';

const HEALTH_PROMPTS = [
  'I feel tired today. What gentle wellness steps can I take?',
  'Suggest a balanced Indian meal plan for today',
  'Create a 20-minute beginner home workout plan',
  'I slept 5 hours last night — how should I pace today?',
  'Give me my weekly wellness review and recovery plan',
  'Explain common blood report terms (HbA1c, TSH, LDL)',
];

export function VitalsAiBuddyView() {
  const styles = useThemedStyles(createStyles);
  const [lang, setLang] = useState<'en' | 'ta' | 'hi'>('en');
  const [aiAccessEnabled, setAiAccessEnabled] = useState(true);
  const [patterns, setPatterns] = useState<string[]>([]);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState(
    'Good day! I am your Neuro Health Buddy — here to support your sleep, hydration, movement, and nutrition habits. (General wellness guidance only, not medical advice.)'
  );
  const [provider, setProvider] = useState('Local');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const ins = await getHealthPatternInsights();
      if (active) setPatterns(ins);
    })();
    return () => {
      active = false;
    };
  }, []);

  const ask = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q || busy) return;
    if (!aiAccessEnabled) {
      setReply('AI Health Data Access is currently paused in your privacy toggle above.');
      return;
    }
    if (!promptText) setQuestion('');
    setBusy(true);
    try {
      const langHint = lang === 'ta' ? 'Reply in simple Tamil + English.' : lang === 'hi' ? 'Reply in simple Hindi + English.' : 'Reply in clear English.';
      const res = await runNeuroAiCommand(
        `[HEALTH BUDDY MODE - non-diagnostic, warm wellness coach. ${langHint}] ${q}`
      );
      setReply(res.reply);
      setProvider(res.providerUsed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      <View style={styles.heroCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MaterialCommunityIcons name="heart-pulse" size={20} color="#10B981" />
            <Text style={styles.heroTitle}>Neuro Health AI Buddy</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            {(['en', 'ta', 'hi'] as const).map((l) => (
              <TouchableOpacity
                key={l}
                onPress={() => setLang(l)}
                style={{
                  paddingHorizontal: 7,
                  paddingVertical: 3,
                  borderRadius: 6,
                  backgroundColor: lang === l ? '#10B981' : '#070A11',
                }}
              >
                <Text style={{ color: lang === l ? '#070A11' : '#94A3B8', fontSize: 10, fontWeight: '800' }}>
                  {l === 'ta' ? 'தமிழ்' : l.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
            <Text style={styles.providerBadge}>{provider}</Text>
          </View>
        </View>
        <Text style={styles.replyText}>{reply}</Text>
        {busy && <ActivityIndicator size="small" color="#10B981" style={{ marginTop: 8 }} />}
      </View>

      {/* Health Pattern Discovery */}
      {patterns.length > 0 && (
        <View style={styles.linkCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ color: '#94A3B8', fontSize: 10, fontWeight: '800' }}>HEALTH PATTERN DISCOVERY</Text>
            <TouchableOpacity onPress={() => setAiAccessEnabled(!aiAccessEnabled)}>
              <Text style={{ color: aiAccessEnabled ? '#10B981' : '#F43F5E', fontSize: 10.5, fontWeight: '800' }}>
                AI Access: {aiAccessEnabled ? 'ON' : 'OFF'}
              </Text>
            </TouchableOpacity>
          </View>
          {patterns.map((pt) => (
            <Text key={pt} style={{ color: '#CBD5E1', fontSize: 11.5, lineHeight: 17 }}>
              • {pt}
            </Text>
          ))}
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 40 }}>
        {HEALTH_PROMPTS.map((p) => (
          <TouchableOpacity key={p} style={styles.promptChip} onPress={() => void ask(p)}>
            <Text style={styles.promptText}>{p}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Ask about sleep, workouts, Indian meals, or log water..."
          placeholderTextColor="#475569"
          value={question}
          onChangeText={setQuestion}
          onSubmitEditing={() => void ask()}
        />
        <AiMicButton
          size={42}
          onTranscript={(text) => {
            setQuestion(text);
            void ask(text);
          }}
        />
        <TouchableOpacity style={styles.askBtn} onPress={() => void ask()}>
          <Text style={styles.askBtnText}>Ask</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.linkCard} onPress={() => router.push('/lifeos/ai' as any)}>
        <Text style={styles.linkText}>
          Configure Gemini / OpenRouter API Keys &amp; Mascot Overlay →
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 12 },
  heroCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  heroTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  providerBadge: { color: theme.primary, fontSize: 10.5, fontWeight: '800' },
  replyText: { color: theme.textPrimary, fontSize: 13, lineHeight: 20, marginTop: 10 },
  promptChip: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginRight: 8,
  },
  promptText: { color: theme.info, fontSize: 11.5, fontWeight: '700' },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.textPrimary,
    fontSize: 13,
  },
  askBtn: { backgroundColor: theme.primary, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
  askBtnText: { color: theme.bg, fontWeight: '900', fontSize: 13 },
  linkCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  linkText: { color: theme.info, fontSize: 12, fontWeight: '800', textAlign: 'center' },
});
