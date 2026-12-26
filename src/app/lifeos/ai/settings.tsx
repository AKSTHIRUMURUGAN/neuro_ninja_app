import React, { useEffect, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import {
  clearAiActivityLog,
  getAiActivityLog,
  type AiActivityEntry,
} from '../../../services/ai/ai-activity-log';
import {
  addCustomPreferenceRule,
  clearScopedPreferenceMemory,
  getScopedPreferenceMemory,
  removeCustomPreferenceRule,
  saveScopedPreferenceMemory,
  type CharacterMode,
  type ScopedPreferenceMemory,
} from '../../../services/ai/ai-memory';
import {
  AI_MODULE_LABELS,
  getModuleAccessMap,
  saveModuleAccessMap,
  type AiModuleKey,
  type ModuleAccessLevel,
  type ModuleAccessMap,
} from '../../../services/ai/ai-permissions';
import { CHARACTER_MODE_META, saveMascotPersonaConfig } from '../../../services/ai/neuro-ai-persona';
import { undoAiActivityEntry } from '../../../services/ai/neuro-ai-router';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function NeuroAiSettingsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/lifeos/ai' });
  const [accessMap, setAccessMap] = useState<ModuleAccessMap | null>(null);
  const [memory, setMemory] = useState<ScopedPreferenceMemory | null>(null);
  const [activity, setActivity] = useState<AiActivityEntry[]>([]);
  const [newRule, setNewRule] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      const [acc, mem, act] = await Promise.all([
        getModuleAccessMap(),
        getScopedPreferenceMemory(),
        getAiActivityLog(),
      ]);
      if (!active) return;
      setAccessMap(acc);
      setMemory(mem);
      setActivity(act);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAccessChange = async (mod: AiModuleKey, level: ModuleAccessLevel) => {
    const next = await saveModuleAccessMap({ [mod]: level });
    setAccessMap(next);
  };

  const handleCharacterMode = async (mode: CharacterMode) => {
    const next = await saveScopedPreferenceMemory({ preferredCharacterMode: mode });
    await saveMascotPersonaConfig({ characterMode: mode });
    setMemory(next);
  };

  const handleAddRule = async () => {
    if (!newRule.trim()) return;
    const next = await addCustomPreferenceRule(newRule);
    setMemory(next);
    setNewRule('');
  };

  const handleUndo = async (entry: AiActivityEntry) => {
    const res = await undoAiActivityEntry(entry);
    Alert.alert('Undo', res.spokenReply);
    setActivity(await getAiActivityLog());
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Neuro AI Privacy &amp; Controls</Text>
          <Text style={styles.sub}>Module Permissions • Scoped Memory • 1-Tap Undo</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* 6 Character Modes */}
        {memory && (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>6 CHARACTER MODES</Text>
            <View style={styles.modeGrid}>
              {(Object.keys(CHARACTER_MODE_META) as CharacterMode[]).map((mode) => {
                const meta = CHARACTER_MODE_META[mode];
                const active = memory.preferredCharacterMode === mode;
                return (
                  <TouchableOpacity
                    key={mode}
                    style={[styles.modeCard, active && styles.modeCardActive]}
                    onPress={() => void handleCharacterMode(mode)}
                  >
                    <Text style={[styles.modeTitle, active && { color: '#10B981' }]}>
                      {meta.label}
                    </Text>
                    <Text style={styles.modeDesc}>{meta.description}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Proactive Briefings &amp; Nudges</Text>
              <Switch
                value={memory.proactiveSuggestionsEnabled}
                onValueChange={(v) =>
                  void saveScopedPreferenceMemory({ proactiveSuggestionsEnabled: v }).then(setMemory)
                }
                trackColor={{ true: '#10B981' }}
              />
            </View>
          </View>
        )}

        {/* Scoped Preference Memory */}
        {memory && (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionLabel}>SCOPED PREFERENCE MEMORY</Text>
              <TouchableOpacity
                onPress={() => void clearScopedPreferenceMemory().then(setMemory)}
              >
                <Text style={styles.clearText}>Reset Memory</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.helperText}>
              Wake: {memory.wakeTime} • Sleep: {memory.sleepTime} • Quiet: {memory.quietHoursStart}–{memory.quietHoursEnd}. Sensitive Health/Finance/Journal data is never stored here.
            </Text>
            <View style={styles.addRow}>
              <TextInput
                style={styles.input}
                placeholder="Add preference (e.g. Keep study blocks 45 mins)"
                placeholderTextColor="#64748B"
                value={newRule}
                onChangeText={setNewRule}
              />
              <TouchableOpacity style={styles.addBtn} onPress={() => void handleAddRule()}>
                <Text style={styles.addBtnText}>Add</Text>
              </TouchableOpacity>
            </View>
            {memory.customPreferences.map((pref, idx) => (
              <View key={`${pref}_${idx}`} style={styles.prefRow}>
                <Text style={styles.prefText}>• {pref}</Text>
                <TouchableOpacity
                  onPress={() => void removeCustomPreferenceRule(idx).then(setMemory)}
                >
                  <Ionicons name="trash-outline" size={16} color="#F87171" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Per-Module AI Access */}
        {accessMap && (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>PER-MODULE AI ACCESS</Text>
            {(Object.keys(AI_MODULE_LABELS) as AiModuleKey[]).map((mod) => (
              <View key={mod} style={styles.moduleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modTitle}>{AI_MODULE_LABELS[mod].label}</Text>
                  <Text style={styles.modSub}>{AI_MODULE_LABELS[mod].description}</Text>
                </View>
                <View style={styles.levelRow}>
                  {(['off', 'read', 'write'] as ModuleAccessLevel[]).map((lvl) => (
                    <TouchableOpacity
                      key={lvl}
                      style={[
                        styles.levelChip,
                        accessMap[mod] === lvl && styles.levelChipActive,
                      ]}
                      onPress={() => void handleAccessChange(mod, lvl)}
                    >
                      <Text
                        style={[
                          styles.levelText,
                          accessMap[mod] === lvl && { color: '#10B981' },
                        ]}
                      >
                        {lvl.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}

        {/* AI Activity History & Undo */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionLabel}>AI ACTIVITY &amp; UNDO LOG ({activity.length})</Text>
            {activity.length > 0 && (
              <TouchableOpacity
                onPress={() => void clearAiActivityLog().then(() => setActivity([]))}
              >
                <Text style={styles.clearText}>Clear Log</Text>
              </TouchableOpacity>
            )}
          </View>
          {activity.length === 0 ? (
            <Text style={styles.helperText}>No AI modifications recorded yet.</Text>
          ) : (
            activity.slice(0, 15).map((entry) => (
              <View key={entry.id} style={styles.actRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modTitle}>
                    [{entry.category}] {entry.actionLabel}
                  </Text>
                  <Text style={styles.modSub}>{entry.summary}</Text>
                </View>
                {!entry.undone ? (
                  <TouchableOpacity
                    style={styles.undoBtn}
                    onPress={() => void handleUndo(entry)}
                  >
                    <Text style={styles.undoText}>Undo</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.undoneLabel}>Undone</Text>
                )}
              </View>
            ))
          )}
        </View>
      </ScrollView>
      <LifeOSMascotChatFab buddy="kaval" domain="AI & Safety Settings" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  body: { padding: 16, gap: 14 },
  card: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  sectionLabel: { color: theme.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clearText: { color: '#F87171', fontSize: 12, fontWeight: '700' },
  helperText: { color: theme.textSecondary, fontSize: 12, lineHeight: 17 },
  modeGrid: { gap: 8 },
  modeCard: {
    padding: 10,
    borderRadius: 24,
    backgroundColor: theme.tabBarBg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  modeCardActive: { borderColor: theme.primary, backgroundColor: '#064E3B' },
  modeTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
  modeDesc: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  switchLabel: { color: theme.textPrimary, fontSize: 13, fontWeight: '600' },
  addRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: theme.tabBarBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: theme.textPrimary,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    fontSize: 12,
  },
  addBtn: {
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  addBtnText: { color: theme.bg, fontSize: 12, fontWeight: '800' },
  prefRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  prefText: { color: theme.textPrimary, fontSize: 12, flex: 1 },
  moduleRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
    gap: 8,
  },
  modTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  modSub: { color: theme.textSecondary, fontSize: 11, marginTop: 1 },
  levelRow: { flexDirection: 'row', gap: 6 },
  levelChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: theme.tabBarBg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  levelChipActive: { borderColor: theme.primary, backgroundColor: '#064E3B' },
  levelText: { color: theme.textSecondary, fontSize: 10, fontWeight: '800' },
  actRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  undoBtn: {
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  undoText: { color: theme.info, fontSize: 11, fontWeight: '800' },
  undoneLabel: { color: theme.textMuted, fontSize: 11, fontStyle: 'italic' },
});
