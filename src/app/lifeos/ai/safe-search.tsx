import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import {
  getSafeSearchHistory,
  getSafeSearchMode,
  runSafeSearch,
  saveSafeSearchToNotes,
  setSafeSearchMode,
  type SafeSearchMode,
  type SafeSearchResponse,
} from '../../../services/ai/safe-search-service';

export default function SafeSearchScreen() {
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/lifeos/ai' });
  const [mode, setMode] = useState<SafeSearchMode>('strict');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SafeSearchResponse | null>(null);
  const [history, setHistory] = useState<SafeSearchResponse[]>([]);

  useEffect(() => {
    void (async () => {
      const [m, h] = await Promise.all([getSafeSearchMode(), getSafeSearchHistory()]);
      setMode(m);
      setHistory(h);
    })();
  }, []);

  const handleModeChange = async (next: SafeSearchMode) => {
    setMode(next);
    await setSafeSearchMode(next);
  };

  const handleSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (!q || busy) return;
    setBusy(true);
    try {
      const res = await runSafeSearch(q, mode);
      setResult(res);
      setHistory(await getSafeSearchHistory());
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToNotes = async () => {
    if (!result) return;
    await saveSafeSearchToNotes(result);
    Alert.alert('Saved to Notes', `Saved "${result.query}" under Research notes.`);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color="#F8FAFC" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Safe Search &amp; Research</Text>
          <Text style={styles.sub}>Phishing guard • Prompt-injection safe • Save to Notes</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={styles.label}>SAFETY FILTER MODE</Text>
        <View style={styles.modeRow}>
          {(['strict', 'moderate', 'unrestricted'] as SafeSearchMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.modeChip, mode === m && styles.modeChipActive]}
              onPress={() => void handleModeChange(m)}
            >
              <Text style={[styles.modeText, mode === m && { color: '#10B981' }]}>
                {m.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.searchBar}>
          <TextInput
            style={styles.searchInput}
            placeholder="Research a topic safely..."
            placeholderTextColor="#64748B"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void handleSearch()}
          />
          <TouchableOpacity style={styles.searchBtn} onPress={() => void handleSearch()}>
            <Ionicons name="search" size={18} color="#070A11" />
          </TouchableOpacity>
        </View>

        {busy && (
          <View style={styles.card}>
            <ActivityIndicator size="small" color="#10B981" />
            <Text style={styles.summaryText}>Running safe web lookup...</Text>
          </View>
        )}

        {result && !busy && (
          <View style={[styles.card, result.blockedBySafety && styles.blockedCard]}>
            <View style={styles.resultHeader}>
              <Text style={styles.resultTitle}>
                {result.blockedBySafety ? 'Blocked by Safety Guard' : result.query}
              </Text>
              {!result.blockedBySafety && (
                <TouchableOpacity style={styles.saveBtn} onPress={() => void handleSaveToNotes()}>
                  <Ionicons name="bookmark-outline" size={14} color="#10B981" />
                  <Text style={styles.saveBtnText}>Save to Notes</Text>
                </TouchableOpacity>
              )}
            </View>
            <Text style={styles.summaryText}>{result.summary}</Text>

            {result.sources.length > 0 && (
              <View style={{ marginTop: 12, gap: 8 }}>
                <Text style={styles.label}>SOURCES</Text>
                {result.sources.map((src, idx) => (
                  <TouchableOpacity
                    key={`${src.url}_${idx}`}
                    style={styles.sourceCard}
                    onPress={() => void Linking.openURL(src.url)}
                  >
                    <Text style={styles.sourceTitle}>{src.title}</Text>
                    <Text style={styles.sourceUrl} numberOfLines={1}>
                      {src.url}
                    </Text>
                    {src.riskWarning && <Text style={styles.riskText}>{src.riskWarning}</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        {history.length > 0 && (
          <View style={{ marginTop: 16 }}>
            <Text style={styles.label}>RECENT SAFE RESEARCH</Text>
            {history.slice(0, 5).map((item, idx) => (
              <TouchableOpacity
                key={`${item.timestamp}_${idx}`}
                style={styles.historyRow}
                onPress={() => setResult(item)}
              >
                <Ionicons name="time-outline" size={16} color="#94A3B8" />
                <Text style={styles.historyText} numberOfLines={1}>
                  {item.query}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#070A11' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  sub: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  body: { padding: 16, gap: 12 },
  label: { color: '#94A3B8', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1F2937',
    alignItems: 'center',
  },
  modeChipActive: { borderColor: '#10B981', backgroundColor: '#064E3B' },
  modeText: { color: '#CBD5E1', fontSize: 11, fontWeight: '800' },
  searchBar: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchInput: {
    flex: 1,
    backgroundColor: '#111827',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  searchBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#111827',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 8,
  },
  blockedCard: { borderColor: '#EF4444', backgroundColor: '#2A0F14' },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  resultTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '800', flex: 1 },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#064E3B',
  },
  saveBtnText: { color: '#10B981', fontSize: 11, fontWeight: '700' },
  summaryText: { color: '#E2E8F0', fontSize: 13, lineHeight: 20 },
  sourceCard: {
    backgroundColor: '#0B1220',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  sourceTitle: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  sourceUrl: { color: '#38BDF8', fontSize: 11, marginTop: 2 },
  riskText: { color: '#FBBF24', fontSize: 11, marginTop: 4 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#111827',
  },
  historyText: { color: '#CBD5E1', fontSize: 13, flex: 1 },
});
