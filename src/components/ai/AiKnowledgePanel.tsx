import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  addKnowledgeEntry,
  deleteKnowledgeEntry,
  getUserCallingPreference,
  listKnowledgeEntries,
  saveUserCallingPreference,
  type KnowledgeCategory,
  type KnowledgeEntry,
  type UserCallingPreference,
} from '../../services/ai/ai-knowledge-store';
import {
  getScopedPreferenceMemory,
  saveScopedPreferenceMemory,
  type CharacterMode,
} from '../../services/ai/ai-memory';
import { CHARACTER_MODE_META, saveMascotPersonaConfig } from '../../services/ai/neuro-ai-persona';

const CATEGORIES: { id: KnowledgeCategory; label: string }[] = [
  { id: 'identity', label: 'Identity' },
  { id: 'routine', label: 'Routine' },
  { id: 'goal', label: 'Goal' },
  { id: 'preference', label: 'Preference' },
  { id: 'fact', label: 'Fact' },
];

export function AiKnowledgePanel() {
  const [callPref, setCallPref] = useState<UserCallingPreference>({
    preferredUserName: '',
    responseStyle: 'concise',
  });
  const [characterMode, setCharacterMode] = useState<CharacterMode>('friendly_companion');
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [category, setCategory] = useState<KnowledgeCategory>('fact');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([
      getUserCallingPreference(),
      listKnowledgeEntries(),
      getScopedPreferenceMemory(),
    ]).then(([pref, kb, mem]) => {
      if (!active) return;
      setCallPref(pref);
      setEntries(kb);
      if (mem.preferredCharacterMode) {
        setCharacterMode(mem.preferredCharacterMode);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveCalling = async (patch?: Partial<UserCallingPreference>) => {
    const next = await saveUserCallingPreference({ ...callPref, ...patch });
    setCallPref(next);
    setSavedNotice('Preferences saved');
    setTimeout(() => setSavedNotice(''), 2000);
  };

  const handlePickPersona = async (mode: CharacterMode) => {
    setCharacterMode(mode);
    await saveScopedPreferenceMemory({ preferredCharacterMode: mode });
    await saveMascotPersonaConfig({ characterMode: mode });
  };

  const handleAddEntry = async () => {
    if (!title.trim() && !content.trim()) return;
    const next = await addKnowledgeEntry({
      category,
      title: title.trim() || category.toUpperCase(),
      content: content.trim() || title.trim(),
    });
    setEntries(next);
    setTitle('');
    setContent('');
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* How AI Calls You & Style */}
      <Text style={styles.sectionHeader}>PERSONALIZATION &amp; CALLING</Text>
      <View style={styles.card}>
        <Text style={styles.label}>HOW SHOULD NEURO AI CALL YOU?</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            style={[styles.input, { flex: 1, marginTop: 0 }]}
            placeholder="e.g. Boss, Alex, Sensei..."
            placeholderTextColor="#64748B"
            value={callPref.preferredUserName}
            onChangeText={(v) => setCallPref({ ...callPref, preferredUserName: v })}
          />
          <TouchableOpacity style={styles.saveBtn} onPress={() => void handleSaveCalling()}>
            <Text style={styles.saveBtnText}>Save</Text>
          </TouchableOpacity>
        </View>
        {savedNotice ? <Text style={styles.savedText}>{savedNotice}</Text> : null}

        <Text style={[styles.label, { marginTop: 14 }]}>RESPONSE STYLE</Text>
        <View style={styles.chipRow}>
          {(
            [
              { id: 'concise', label: 'Concise' },
              { id: 'detailed', label: 'Detailed' },
              { id: 'coaching', label: 'Coaching' },
            ] as const
          ).map((st) => (
            <TouchableOpacity
              key={st.id}
              style={[styles.chip, callPref.responseStyle === st.id && styles.chipActive]}
              onPress={() => void handleSaveCalling({ responseStyle: st.id })}
            >
              <Text style={[styles.chipText, callPref.responseStyle === st.id && styles.chipTextActive]}>
                {st.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { marginTop: 14 }]}>AI PERSONALITY TONE</Text>
        <View style={styles.chipRow}>
          {(Object.keys(CHARACTER_MODE_META) as CharacterMode[]).map((mode) => {
            const meta = CHARACTER_MODE_META[mode];
            const active = characterMode === mode;
            return (
              <TouchableOpacity
                key={mode}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => void handlePickPersona(mode)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{meta.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Personal Knowledge Base */}
      <Text style={styles.sectionHeader}>PERSONAL KNOWLEDGE BASE</Text>
      <View style={styles.card}>
        <Text style={styles.sub}>
          Facts, routines, and goals stored here are remembered across every voice &amp; text chat.
        </Text>

        <View style={[styles.chipRow, { marginTop: 10 }]}>
          {CATEGORIES.map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[styles.chip, category === c.id && styles.chipActive]}
              onPress={() => setCategory(c.id)}
            >
              <Text style={[styles.chipText, category === c.id && styles.chipTextActive]}>{c.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={styles.input}
          placeholder="Title (e.g. Exam Date, Wake-up Routine)"
          placeholderTextColor="#64748B"
          value={title}
          onChangeText={setTitle}
        />
        <TextInput
          style={styles.input}
          placeholder="Details (e.g. Gate exam on May 12, study 6–9 AM)"
          placeholderTextColor="#64748B"
          value={content}
          onChangeText={setContent}
        />
        <TouchableOpacity style={styles.addBtn} onPress={() => void handleAddEntry()}>
          <MaterialCommunityIcons name="brain" size={16} color="#070A11" />
          <Text style={styles.addBtnText}>Add to Knowledge Base</Text>
        </TouchableOpacity>

        {entries.length === 0 ? (
          <Text style={styles.emptyText}>
            No knowledge entries yet. Add one above or tell the AI &ldquo;Remember that...&rdquo;.
          </Text>
        ) : (
          entries.map((item) => (
            <View key={item.id} style={styles.entryRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.entryTitle}>
                  [{item.category.toUpperCase()}] {item.title}
                </Text>
                <Text style={styles.entryContent}>{item.content}</Text>
              </View>
              <TouchableOpacity
                onPress={() => void deleteKnowledgeEntry(item.id).then(setEntries)}
              >
                <Ionicons name="trash-outline" size={16} color="#64748B" />
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40 },
  sectionHeader: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#0E1523',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  label: { color: '#94A3B8', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8, marginBottom: 6 },
  sub: { color: '#94A3B8', fontSize: 12 },
  input: {
    backgroundColor: '#070A11',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    marginTop: 10,
  },
  saveBtn: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  saveBtnText: { color: '#070A11', fontSize: 12.5, fontWeight: '900' },
  savedText: { color: '#10B981', fontSize: 11, marginTop: 6, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#070A11',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  chipActive: { backgroundColor: 'rgba(16,185,129,0.16)', borderColor: '#10B981' },
  chipText: { color: '#94A3B8', fontSize: 11.5, fontWeight: '700' },
  chipTextActive: { color: '#10B981' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 10,
  },
  addBtnText: { color: '#070A11', fontSize: 12.5, fontWeight: '900' },
  emptyText: { color: '#64748B', fontSize: 12, marginTop: 12, textAlign: 'center' },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  entryTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '800' },
  entryContent: { color: '#CBD5E1', fontSize: 12, marginTop: 2 },
});
