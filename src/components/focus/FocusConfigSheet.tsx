import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyDurationPicker, CozyCustomChipPicker } from '../ui/custom-inputs';
import type {
  FocusEngineConfig,
  FocusMode,
  PausePolicy,
} from '../../services/focus/focus-settings-service';
import {
  getActiveSeed,
  TREE_SPECIES_CATALOG,
  type TreeSpecies,
} from '../../services/focus/focus-forest-service';
import { FocusForestModal } from './FocusForestModal';

interface FocusConfigSheetProps {
  visible: boolean;
  config: FocusEngineConfig;
  onClose: () => void;
  onSave: (next: FocusEngineConfig) => void;
  onSelectSpecies?: (species: TreeSpecies) => void;
}

export function FocusConfigSheet(props: FocusConfigSheetProps) {
  if (!props.visible) return null;
  return <FocusConfigInner {...props} />;
}

function FocusConfigInner({ config, onClose, onSave, onSelectSpecies }: FocusConfigSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [draft, setDraft] = useState<FocusEngineConfig>(config);
  const [activeSpecies, setActiveSpecies] = useState<TreeSpecies>('bonsai');
  const [forestOpen, setForestOpen] = useState(false);

  React.useEffect(() => {
    void getActiveSeed().then(setActiveSpecies);
  }, []);

  const setMode = (mode: FocusMode) => setDraft((d) => ({ ...d, mode }));
  const setPolicy = (policy: PausePolicy) =>
    setDraft((d) => ({ ...d, pauseRules: { ...d.pauseRules, policy } }));

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>TIMER ENGINE</Text>
              <Text style={styles.title}>Mode, Cycles &amp; Pause Rules</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* Mode Switcher */}
            <Text style={styles.label}>FOCUS MODE</Text>
            <View style={styles.segment}>
              {(
                [
                  { id: 'pomodoro', label: 'Pomodoro' },
                  { id: 'timer', label: 'Timer' },
                  { id: 'stopwatch', label: 'Stopwatch' },
                ] as { id: FocusMode; label: string }[]
              ).map((m) => {
                const active = draft.mode === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.segBtn, active && styles.segBtnActive]}
                    onPress={() => setMode(m.id)}
                  >
                    <Text style={[styles.segText, active && styles.segTextActive]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {draft.mode === 'timer' && (
              <>
                <Text style={styles.label}>COUNTDOWN DURATION</Text>
                <CozyDurationPicker
                  valueMinutes={draft.customTimerMinutes}
                  presets={[15, 25, 45, 60, 90, 120]}
                  onChange={(v) => setDraft((d) => ({ ...d, customTimerMinutes: v }))}
                />
              </>
            )}

            {draft.mode === 'pomodoro' && (
              <View style={styles.card}>
                <Text style={styles.label}>CUSTOM POMODORO</Text>
                <Text style={styles.subLabel}>Work Duration</Text>
                <CozyDurationPicker
                  valueMinutes={draft.pomodoro.workMinutes}
                  presets={[20, 25, 35, 50]}
                  minMinutes={5}
                  maxMinutes={180}
                  onChange={(v) =>
                    setDraft((d) => ({ ...d, pomodoro: { ...d.pomodoro, workMinutes: v } }))
                  }
                />
                <Text style={styles.subLabel}>Short Break</Text>
                <CozyDurationPicker
                  valueMinutes={draft.pomodoro.shortBreakMinutes}
                  presets={[3, 5, 10]}
                  minMinutes={1}
                  maxMinutes={30}
                  minutesOnly
                  onChange={(v) =>
                    setDraft((d) => ({ ...d, pomodoro: { ...d.pomodoro, shortBreakMinutes: v } }))
                  }
                />
                <Text style={styles.subLabel}>Long Break</Text>
                <CozyDurationPicker
                  valueMinutes={draft.pomodoro.longBreakMinutes}
                  presets={[15, 20, 30]}
                  minMinutes={5}
                  maxMinutes={60}
                  minutesOnly
                  onChange={(v) =>
                    setDraft((d) => ({ ...d, pomodoro: { ...d.pomodoro, longBreakMinutes: v } }))
                  }
                />
                <Text style={styles.subLabel}>Rounds before Long Break</Text>
                <CozyCustomChipPicker
                  value={String(draft.pomodoro.roundsBeforeLongBreak)}
                  options={[
                    { value: '2', label: '2' },
                    { value: '3', label: '3' },
                    { value: '4', label: '4' },
                    { value: '6', label: '6' },
                  ]}
                  numeric
                  placeholder="Rounds..."
                  onChange={(val) => {
                    const n = parseInt(val.replace(/\D/g, ''), 10);
                    if (Number.isFinite(n)) {
                      setDraft((d) => ({
                        ...d,
                        pomodoro: {
                          ...d.pomodoro,
                          roundsBeforeLongBreak: Math.max(1, Math.min(12, n)),
                        },
                      }));
                    }
                  }}
                />
                <View style={styles.switchRow}>
                  <Text style={styles.switchText}>Auto-start breaks</Text>
                  <Switch
                    value={draft.pomodoro.autoStartBreak}
                    onValueChange={(v) =>
                      setDraft((d) => ({ ...d, pomodoro: { ...d.pomodoro, autoStartBreak: v } }))
                    }
                    thumbColor={draft.pomodoro.autoStartBreak ? theme.primary : theme.textMuted}
                    trackColor={{ false: theme.cardBorder, true: hexToRgba(theme.primary, 0.35) }}
                  />
                </View>
                <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.switchText}>Auto-start next focus round</Text>
                  <Switch
                    value={draft.pomodoro.autoStartWork}
                    onValueChange={(v) =>
                      setDraft((d) => ({ ...d, pomodoro: { ...d.pomodoro, autoStartWork: v } }))
                    }
                    thumbColor={draft.pomodoro.autoStartWork ? theme.primary : theme.textMuted}
                    trackColor={{ false: theme.cardBorder, true: hexToRgba(theme.primary, 0.35) }}
                  />
                </View>
              </View>
            )}

            {/* Seed & Focus Forest */}
            <TouchableOpacity
              style={[styles.card, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
              onPress={() => setForestOpen(true)}
            >
              <View style={{ gap: 2 }}>
                <Text style={styles.label}>SEED &amp; FOCUS FOREST</Text>
                <Text style={styles.switchText}>
                  Growing: {TREE_SPECIES_CATALOG[activeSpecies].name}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
            </TouchableOpacity>

            {/* Regain-Style Pause Rules */}
            <View style={styles.card}>
              <Text style={styles.label}>PAUSE &amp; RESUME RULES</Text>
              <View style={styles.segment}>
                {(
                  [
                    { id: 'free', label: 'Free' },
                    { id: 'limited', label: 'Limited' },
                    { id: 'locked', label: 'No Pause' },
                  ] as { id: PausePolicy; label: string }[]
                ).map((p) => {
                  const active = draft.pauseRules.policy === p.id;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.segBtn, active && styles.segBtnActive]}
                      onPress={() => setPolicy(p.id)}
                    >
                      <Text style={[styles.segText, active && styles.segTextActive]}>
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {draft.pauseRules.policy === 'limited' && (
                <>
                  <Text style={styles.subLabel}>Max Pauses per Session</Text>
                  <CozyCustomChipPicker
                    value={String(draft.pauseRules.maxPausesPerSession)}
                    options={[
                      { value: '1', label: '1' },
                      { value: '2', label: '2' },
                      { value: '3', label: '3' },
                      { value: '5', label: '5' },
                    ]}
                    numeric
                    placeholder="Max pauses..."
                    onChange={(val) => {
                      const n = parseInt(val.replace(/\D/g, ''), 10);
                      if (Number.isFinite(n)) {
                        setDraft((d) => ({
                          ...d,
                          pauseRules: {
                            ...d.pauseRules,
                            maxPausesPerSession: Math.max(1, Math.min(20, n)),
                          },
                        }));
                      }
                    }}
                  />
                  <Text style={styles.subLabel}>Max Pause Length</Text>
                  <CozyDurationPicker
                    valueMinutes={Math.max(1, Math.round(draft.pauseRules.maxPauseSeconds / 60))}
                    presets={[1, 2, 5, 10]}
                    minMinutes={1}
                    maxMinutes={30}
                    minutesOnly
                    onChange={(m) =>
                      setDraft((d) => ({
                        ...d,
                        pauseRules: { ...d.pauseRules, maxPauseSeconds: m * 60 },
                      }))
                    }
                  />
                </>
              )}
            </View>

            {/* Daily Focus Goal */}
            <Text style={styles.label}>DAILY FOCUS GOAL</Text>
            <CozyDurationPicker
              valueMinutes={draft.dailyGoalMinutes}
              presets={[60, 120, 180, 240]}
              minMinutes={15}
              maxMinutes={720}
              onChange={(v) => setDraft((d) => ({ ...d, dailyGoalMinutes: v }))}
            />
          </ScrollView>

          <TouchableOpacity
            style={styles.saveBtn}
            onPress={() => {
              onSave(draft);
              onClose();
            }}
          >
            <Text style={styles.saveBtnText}>Apply Settings</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FocusForestModal
        visible={forestOpen}
        initialTab="seeds"
        onClose={() => setForestOpen(false)}
        onSelectSpecies={(s) => {
          setActiveSpecies(s);
          onSelectSpecies?.(s);
        }}
      />
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 22,
      maxHeight: '88%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { gap: 12, paddingBottom: 14 },
    label: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    subLabel: { fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginTop: 4 },
    segment: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
    segBtnActive: { backgroundColor: theme.primary },
    segText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    segTextActive: { color: theme.primaryText, fontWeight: '800' },
    card: {
      backgroundColor: theme.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 8,
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
    },
    switchText: { fontSize: 13, fontWeight: '600', color: theme.textPrimary },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    saveBtnText: { fontSize: 14.5, fontWeight: '900', color: theme.primaryText },
  });
