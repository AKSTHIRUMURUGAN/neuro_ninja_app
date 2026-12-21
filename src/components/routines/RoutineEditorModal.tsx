import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { WheelTimePicker } from '../alarms/WheelTimePicker';
import {
  CozyColorWheelPicker,
  CozyCustomChipPicker,
  CozyDurationPicker,
} from '../ui/custom-inputs';
import type {
  LinkedStepAction,
  RoutineCategory,
  RoutineDefinition,
} from '../../services/routines/routine-engine';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const CATEGORY_OPTIONS = [
  { value: 'morning', label: 'Morning', icon: 'sunny-outline' },
  { value: 'study', label: 'Study', icon: 'book-outline' },
  { value: 'work', label: 'Work', icon: 'briefcase-outline' },
  { value: 'exercise', label: 'Exercise', icon: 'barbell-outline' },
  { value: 'evening', label: 'Evening', icon: 'partly-sunny-outline' },
  { value: 'sleep', label: 'Sleep', icon: 'moon-outline' },
];

const ACTION_OPTIONS: { value: LinkedStepAction | ''; label: string }[] = [
  { value: '', label: 'None' },
  { value: 'start_focus', label: 'Focus Timer' },
  { value: 'activate_profile', label: 'Shield' },
  { value: 'show_task', label: 'Tasks' },
];

interface DraftStep {
  key: string;
  title: string;
  durationSeconds: number;
  linkedAction?: LinkedStepAction | null;
}

interface RoutineEditorModalProps {
  visible: boolean;
  editing?: RoutineDefinition | null;
  onClose: () => void;
  onSave: (payload: {
    routineId?: string;
    title: string;
    category: RoutineCategory;
    scheduleTime?: string;
    days: number[];
    color: string;
    icon: string;
    voiceCuesEnabled: boolean;
    chimeEnabled: boolean;
    autoAdvanceDefault: boolean;
    steps: { title: string; durationSeconds: number; linkedAction?: LinkedStepAction | null }[];
  }) => Promise<void>;
}

let draftStepSeq = 0;
function nextStepKey(): string {
  draftStepSeq += 1;
  return `dstep_${draftStepSeq}`;
}

export function RoutineEditorModal(props: RoutineEditorModalProps) {
  if (!props.visible) return null;
  return (
    <RoutineEditorInner
      key={props.editing?.routineId ?? 'new_routine'}
      {...props}
    />
  );
}

function RoutineEditorInner({
  visible,
  editing,
  onClose,
  onSave,
}: RoutineEditorModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [title, setTitle] = useState(editing?.title ?? '');
  const [category, setCategory] = useState<RoutineCategory>(editing?.category ?? 'morning');
  const [color, setColor] = useState(editing?.color ?? '#10B981');
  const [icon, setIcon] = useState(editing?.icon ?? 'sunny-outline');
  const [scheduleTime, setScheduleTime] = useState(editing?.scheduleTime ?? '07:00');
  const [days, setDays] = useState<number[]>(editing?.days ?? [0, 1, 2, 3, 4, 5, 6]);
  const [voiceCues, setVoiceCues] = useState(Boolean(editing?.voiceCuesEnabled));
  const [chimeEnabled, setChimeEnabled] = useState(editing?.chimeEnabled ?? true);
  const [autoAdvance, setAutoAdvance] = useState(Boolean(editing?.autoAdvanceDefault));
  const [saving, setSaving] = useState(false);

  const [steps, setSteps] = useState<DraftStep[]>(() =>
    editing && editing.steps.length > 0
      ? editing.steps.map((s) => ({
          key: s.stepId,
          title: s.title,
          durationSeconds: s.durationSeconds,
          linkedAction: s.linkedAction,
        }))
      : [
          { key: nextStepKey(), title: 'Drink water & stretch', durationSeconds: 180 },
          { key: nextStepKey(), title: 'Deep focus session', durationSeconds: 1500, linkedAction: 'start_focus' },
        ]
  );

  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepMinutes, setNewStepMinutes] = useState(5);
  const [newStepAction, setNewStepAction] = useState<LinkedStepAction | ''>('');

  const [hhStr, mmStr] = scheduleTime.split(':');
  const hour24 = parseInt(hhStr, 10) || 7;
  const minute = parseInt(mmStr, 10) || 0;

  const totalMinutes = Math.round(
    steps.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
  );

  const toggleDay = (idx: number) => {
    void Haptics.selectionAsync();
    setDays((prev) =>
      prev.includes(idx)
        ? prev.length > 1
          ? prev.filter((d) => d !== idx)
          : prev
        : [...prev, idx].sort()
    );
  };

  const addStep = () => {
    const clean = newStepTitle.trim();
    if (!clean) return;
    void Haptics.selectionAsync();
    setSteps((prev) => [
      ...prev,
      {
        key: nextStepKey(),
        title: clean,
        durationSeconds: Math.max(60, newStepMinutes * 60),
        linkedAction: newStepAction || null,
      },
    ]);
    setNewStepTitle('');
    setNewStepMinutes(5);
    setNewStepAction('');
  };

  const moveStep = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleSave = async () => {
    if (!title.trim() || steps.length === 0 || saving) return;
    setSaving(true);
    try {
      await onSave({
        routineId: editing?.routineId,
        title: title.trim(),
        category,
        scheduleTime,
        days,
        color,
        icon,
        voiceCuesEnabled: voiceCues,
        chimeEnabled,
        autoAdvanceDefault: autoAdvance,
        steps: steps.map((s) => ({
          title: s.title,
          durationSeconds: s.durationSeconds,
          linkedAction: s.linkedAction,
        })),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.kicker, { color }]}>
                {steps.length} STEP{steps.length === 1 ? '' : 'S'} · {totalMinutes}m TOTAL
              </Text>
              <Text style={styles.title}>
                {editing ? 'Edit Routine' : 'New Cozy Routine'}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Routine name (e.g. Calm Morning)"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>CATEGORY</Text>
            <CozyCustomChipPicker
              value={category}
              options={CATEGORY_OPTIONS}
              placeholder="Custom category..."
              onChange={(val) => {
                setCategory(val);
                const found = CATEGORY_OPTIONS.find((o) => o.value === val);
                if (found?.icon) setIcon(found.icon);
              }}
            />

            <Text style={styles.label}>ACCENT COLOR</Text>
            <CozyColorWheelPicker value={color} onChange={setColor} />

            <Text style={styles.label}>START TIME</Text>
            <View style={styles.pickerBox}>
              <WheelTimePicker
                hour24={hour24}
                minute={minute}
                onChange={(h, m) =>
                  setScheduleTime(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
                }
              />
            </View>

            <Text style={styles.label}>ACTIVE DAYS</Text>
            <View style={styles.daysRow}>
              {DAY_LABELS.map((lbl, idx) => {
                const active = days.includes(idx);
                return (
                  <TouchableOpacity
                    key={`${lbl}_${idx}`}
                    style={[
                      styles.dayPill,
                      active && { backgroundColor: color, borderColor: color },
                    ]}
                    onPress={() => toggleDay(idx)}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        active && { color: theme.primaryText, fontWeight: '900' },
                      ]}
                    >
                      {lbl}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>FLOW & AUDIO</Text>
            <View style={styles.toggleCard}>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleText}>Gentle transition chime</Text>
                <Switch
                  value={chimeEnabled}
                  onValueChange={setChimeEnabled}
                  thumbColor={chimeEnabled ? color : theme.textMuted}
                  trackColor={{ false: theme.cardBorder, true: hexToRgba(color, 0.35) }}
                />
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleText}>Voice step announcements</Text>
                <Switch
                  value={voiceCues}
                  onValueChange={setVoiceCues}
                  thumbColor={voiceCues ? color : theme.textMuted}
                  trackColor={{ false: theme.cardBorder, true: hexToRgba(color, 0.35) }}
                />
              </View>
              <View style={[styles.toggleRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.toggleText}>Auto-advance when step ends</Text>
                <Switch
                  value={autoAdvance}
                  onValueChange={setAutoAdvance}
                  thumbColor={autoAdvance ? color : theme.textMuted}
                  trackColor={{ false: theme.cardBorder, true: hexToRgba(color, 0.35) }}
                />
              </View>
            </View>

            <Text style={styles.label}>STEPS ({steps.length})</Text>
            <View style={styles.stepsCard}>
              {steps.map((st, idx) => (
                <View key={st.key} style={styles.stepRow}>
                  <View style={[styles.stepNum, { backgroundColor: hexToRgba(color, 0.16) }]}>
                    <Text style={[styles.stepNumText, { color }]}>{idx + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stepTitle}>{st.title}</Text>
                    <Text style={styles.stepMeta}>
                      {Math.round(st.durationSeconds / 60)}m
                      {st.linkedAction ? ` · ${st.linkedAction.replace('_', ' ')}` : ''}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => moveStep(idx, -1)} style={styles.miniBtn}>
                    <Ionicons name="chevron-up" size={16} color={theme.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => moveStep(idx, 1)} style={styles.miniBtn}>
                    <Ionicons name="chevron-down" size={16} color={theme.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setSteps((prev) => prev.filter((x) => x.key !== st.key))}
                    style={styles.miniBtn}
                  >
                    <Ionicons name="trash-outline" size={15} color="#E15B64" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            {/* Add New Step */}
            <View style={styles.addStepBox}>
              <Text style={styles.subLabel}>Add Step</Text>
              <TextInput
                style={styles.input}
                value={newStepTitle}
                onChangeText={setNewStepTitle}
                placeholder="Step title (e.g. 10 pages reading)"
                placeholderTextColor={theme.textMuted}
              />
              <CozyDurationPicker
                valueMinutes={newStepMinutes}
                presets={[2, 5, 10, 15, 25, 45]}
                minMinutes={1}
                maxMinutes={180}
                onChange={setNewStepMinutes}
              />
              <View style={styles.actionRow}>
                {ACTION_OPTIONS.map((a) => {
                  const active = newStepAction === a.value;
                  return (
                    <TouchableOpacity
                      key={a.label}
                      style={[
                        styles.actionPill,
                        active && { backgroundColor: color, borderColor: color },
                      ]}
                      onPress={() => setNewStepAction(a.value)}
                    >
                      <Text
                        style={[
                          styles.actionPillText,
                          active && { color: theme.primaryText, fontWeight: '800' },
                        ]}
                      >
                        {a.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity
                style={[styles.addStepBtn, !newStepTitle.trim() && { opacity: 0.45 }]}
                disabled={!newStepTitle.trim()}
                onPress={addStep}
              >
                <Ionicons name="add-circle-outline" size={16} color={theme.primary} />
                <Text style={styles.addStepBtnText}>Add Step to Routine</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>

          <TouchableOpacity
            style={[
              styles.saveBtn,
              { backgroundColor: color },
              (!title.trim() || steps.length === 0 || saving) && { opacity: 0.5 },
            ]}
            disabled={!title.trim() || steps.length === 0 || saving}
            onPress={() => void handleSave()}
          >
            <Text style={styles.saveBtnText}>
              {saving
                ? 'Saving...'
                : editing
                  ? 'Save Changes'
                  : `Create Routine (${totalMinutes}m)`}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.34)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 22,
      maxHeight: '92%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { gap: 11, paddingBottom: 16 },
    label: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1,
      color: theme.textMuted,
      marginTop: 2,
    },
    subLabel: { fontSize: 12, fontWeight: '800', color: theme.textPrimary },
    input: {
      backgroundColor: theme.surface,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 14,
      color: theme.textPrimary,
    },
    pickerBox: {
      backgroundColor: theme.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingVertical: 4,
    },
    daysRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
    dayPill: {
      flex: 1,
      height: 38,
      borderRadius: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    toggleCard: {
      backgroundColor: theme.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
    },
    toggleText: { fontSize: 13, fontWeight: '600', color: theme.textPrimary },
    stepsCard: {
      backgroundColor: theme.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 10,
      paddingVertical: 6,
      gap: 4,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
    },
    stepNum: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepNumText: { fontSize: 11, fontWeight: '900' },
    stepTitle: { fontSize: 13, fontWeight: '700', color: theme.textPrimary },
    stepMeta: { fontSize: 11, color: theme.textMuted },
    miniBtn: { padding: 4 },
    addStepBox: {
      backgroundColor: theme.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
      gap: 9,
    },
    actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    actionPill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    actionPillText: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
    addStepBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    addStepBtnText: { fontSize: 12.5, fontWeight: '800', color: theme.primary },
    saveBtn: {
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    saveBtnText: { fontSize: 15, fontWeight: '900', color: theme.primaryText },
  });
