import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  answerFinanceQuestion,
  evaluateBeforeYouBuy,
  generateDailyMoneyBriefing,
  type BuddyLanguage,
} from '../../services/finance/finance-ai-buddy';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export interface FinanceAiBuddyViewProps {
  currencySymbol: string;
}

const SAMPLE_QUESTIONS = [
  'Where did my money go this month?',
  'How much can I spend today?',
  'What subscriptions am I paying?',
  'Which debt should I pay first?',
];

export function FinanceAiBuddyView({ currencySymbol }: FinanceAiBuddyViewProps) {
  const styles = useThemedStyles(createStyles);
  const [lang, setLang] = useState<BuddyLanguage>('en');
  const [briefing, setBriefing] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');

  // Before You Buy state
  const [buyItem, setBuyItem] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [buyVerdict, setBuyVerdict] = useState<{
    verdict: 'AFFORDABLE' | 'WAIT' | 'RISK';
    explanation: string;
  } | null>(null);

  // Side-by-Side Purchase Comparison state
  const [cmpPrice, setCmpPrice] = useState('60000');
  const [cmpMonths, setCmpMonths] = useState('12');
  const [cmpRate, setCmpRate] = useState('14');

  useEffect(() => {
    let active = true;
    void (async () => {
      const msg = await generateDailyMoneyBriefing(lang);
      if (active) setBriefing(msg);
    })();
    return () => {
      active = false;
    };
  }, [lang]);

  const handleAsk = async (qText?: string) => {
    const query = (qText ?? question).trim();
    if (!query) return;
    const res = await answerFinanceQuestion(query, lang);
    setAnswer(res);
  };

  const handleBeforeBuy = async () => {
    const p = Number(buyPrice) || 0;
    if (!buyItem.trim() || p <= 0) return;
    const res = await evaluateBeforeYouBuy(buyItem.trim(), p, lang);
    setBuyVerdict(res);
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Header & Language Switch */}
      <View style={styles.briefCard}>
        <View style={styles.briefHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MaterialCommunityIcons name="robot-happy-outline" size={20} color="#10B981" />
            <Text style={styles.briefTitle}>Neuro Finance Buddy</Text>
          </View>
          <View style={styles.langRow}>
            {(['en', 'ta'] as BuddyLanguage[]).map((l) => (
              <TouchableOpacity
                key={l}
                onPress={() => setLang(l)}
                style={[styles.langChip, lang === l && styles.langChipActive]}
              >
                <Text style={[styles.langText, lang === l && { color: '#070A11' }]}>
                  {l === 'en' ? 'EN' : 'தமிழ்'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <Text style={styles.briefBody}>{briefing || 'Loading your daily briefing...'}</Text>
        <TouchableOpacity
          onPress={() => router.push('/lifeos/ai' as any)}
          style={{ marginTop: 10, alignSelf: 'flex-start' }}
        >
          <Text style={{ color: '#38BDF8', fontSize: 12, fontWeight: '800' }}>
            Open Full Neuro AI Command Center (Gemini / OpenRouter / Mascot) →
          </Text>
        </TouchableOpacity>
      </View>

      {/* Ask Neuro AI */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>ASK ABOUT YOUR MONEY</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          {SAMPLE_QUESTIONS.map((q) => (
            <TouchableOpacity
              key={q}
              style={styles.promptChip}
              onPress={() => {
                setQuestion(q);
                void handleAsk(q);
              }}
            >
              <Text style={styles.promptText}>{q}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Ask anything about your budget, goals, or bills..."
            placeholderTextColor="#475569"
            value={question}
            onChangeText={setQuestion}
          />
          <TouchableOpacity style={styles.askBtn} onPress={() => void handleAsk()}>
            <Text style={styles.askBtnText}>Ask</Text>
          </TouchableOpacity>
        </View>
        {Boolean(answer) && (
          <View style={styles.answerBox}>
            <Text style={styles.answerText}>{answer}</Text>
          </View>
        )}
      </View>

      {/* Before You Buy Simulator */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>BEFORE YOU BUY CHECK</Text>
        <Text style={styles.sub}>
          Test a big purchase against your liquid cash, emergency runway, and goals.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <TextInput
            style={[styles.input, { flex: 1.4 }]}
            placeholder="Item (e.g. Laptop)"
            placeholderTextColor="#475569"
            value={buyItem}
            onChangeText={setBuyItem}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder={`${currencySymbol} Price`}
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={buyPrice}
            onChangeText={setBuyPrice}
          />
          <TouchableOpacity style={styles.checkBtn} onPress={() => void handleBeforeBuy()}>
            <Text style={styles.checkBtnText}>Check</Text>
          </TouchableOpacity>
        </View>
        {buyVerdict && (
          <View
            style={[
              styles.verdictBox,
              {
                borderColor:
                  buyVerdict.verdict === 'AFFORDABLE'
                    ? '#10B981'
                    : buyVerdict.verdict === 'WAIT'
                      ? '#F59E0B'
                      : '#F43F5E',
              },
            ]}
          >
            <Text style={styles.verdictBadge}>{buyVerdict.verdict}</Text>
            <Text style={styles.verdictText}>{buyVerdict.explanation}</Text>
          </View>
        )}
      </View>

      {/* Side-by-Side Purchase Comparison (Cash vs EMI) */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>PURCHASE COMPARISON (CASH VS EMI)</Text>
        <Text style={[styles.sub, { marginBottom: 10 }]}>
          Compare upfront cash vs EMI interest cost before buying big-ticket items.
        </Text>
        <View style={[styles.inputRow, { marginBottom: 10 }]}>
          <TextInput
            style={styles.input}
            placeholder={`Price (${currencySymbol})`}
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={cmpPrice}
            onChangeText={setCmpPrice}
          />
          <TextInput
            style={[styles.input, { maxWidth: 80 }]}
            placeholder="Months"
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={cmpMonths}
            onChangeText={setCmpMonths}
          />
          <TextInput
            style={[styles.input, { maxWidth: 70 }]}
            placeholder="Rate %"
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={cmpRate}
            onChangeText={setCmpRate}
          />
        </View>
        {(() => {
          const p = Math.max(0, Number(cmpPrice) || 0);
          const n = Math.max(1, Number(cmpMonths) || 12);
          const r = Math.max(0, Number(cmpRate) || 0) / 12 / 100;
          const emi = r === 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
          const emiTotal = Math.round(emi * n);
          const interestCost = Math.max(0, emiTotal - p);
          return (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={[styles.cmpBox, { borderColor: 'rgba(16,185,129,0.35)' }]}>
                <Text style={styles.cmpTag}>OPTION A: CASH</Text>
                <Text style={[styles.cmpVal, { color: '#10B981' }]}>
                  {currencySymbol}{Math.round(p).toLocaleString()}
                </Text>
                <Text style={styles.cmpNote}>Zero interest paid</Text>
              </View>
              <View style={[styles.cmpBox, { borderColor: 'rgba(245,158,11,0.35)' }]}>
                <Text style={styles.cmpTag}>OPTION B: {n}M EMI</Text>
                <Text style={[styles.cmpVal, { color: '#F59E0B' }]}>
                  {currencySymbol}{emiTotal.toLocaleString()}
                </Text>
                <Text style={styles.cmpNote}>
                  {currencySymbol}{Math.round(emi).toLocaleString()}/mo (+{currencySymbol}{interestCost.toLocaleString()} interest)
                </Text>
              </View>
            </View>
          );
        })()}
      </View>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  briefCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
    marginBottom: 14,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  briefHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  briefTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  langRow: { flexDirection: 'row', gap: 6 },
  langChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  langChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  langText: { color: theme.textSecondary, fontSize: 11, fontWeight: '800' },
  briefBody: { color: theme.textPrimary, fontSize: 13, lineHeight: 20 },
  card: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 14,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cardTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 },
  sub: { color: theme.textMuted, fontSize: 12 },
  promptChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginRight: 8,
  },
  promptText: { color: theme.info, fontSize: 11.5, fontWeight: '700' },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: theme.textPrimary,
    fontSize: 13,
  },
  askBtn: {
    backgroundColor: theme.primary,
    borderRadius: 11,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  askBtnText: { color: theme.bg, fontWeight: '900', fontSize: 13 },
  answerBox: {
    marginTop: 12,
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  answerText: { color: theme.textPrimary, fontSize: 13, lineHeight: 19 },
  checkBtn: {
    backgroundColor: theme.info,
    borderRadius: 11,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  checkBtnText: { color: theme.bg, fontWeight: '900', fontSize: 12 },
  verdictBox: {
    marginTop: 12,
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
  },
  verdictBadge: { color: theme.textPrimary, fontSize: 11, fontWeight: '900', marginBottom: 4 },
  verdictText: { color: theme.textSecondary, fontSize: 12.5, lineHeight: 18 },
  cmpBox: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
  },
  cmpTag: { color: theme.textSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  cmpVal: { fontSize: 15, fontWeight: '900', marginTop: 4 },
  cmpNote: { color: theme.textMuted, fontSize: 10.5, marginTop: 3 },
});
