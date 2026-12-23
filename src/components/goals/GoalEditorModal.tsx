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
import type {
  CreateGoalInput,
  GoalCategory,
  GoalItem,
  GoalMeasureType,
  GoalMilestone,
  GoalPriority,
  GoalType,
  UpdateGoalInput,
} from '../../services/goals/goal-types';
import type { HabitItemV3 } from '../../services/habits/habit-service';
import { GoalLinker, type LinkableOption } from './GoalLinker';

const LIFE_AREAS: { value: GoalCategory; label: string; icon: string }[] = [
  { value: 'personal', label: 'Personal', icon: 'sparkles-outline' },
  { value: 'career', label: 'Career', icon: 'briefcase-outline' },
  { value: 'health', label: 'Health', icon: 'heart-outline' },
  { value: 'education', label: 'Study', icon: 'book-outline' },
  { value: 'financial', label: 'Finance', icon: 'wallet-outline' },
  { value: 'relationships', label: 'People', icon: 'people-outline' },
];

const HORIZON_PRESETS = [
  { label: '7d', days: 7 },
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: '6m', days: 180 },
  { label: '1y', days: 365 },
];

interface GoalEditorModalProps {
  visible: boolean;
  defaultType?: GoalType;
  editingGoal?: GoalItem | null;
  habits: HabitItemV3[];
  tasks?: LinkableOption[];
  challenges?: LinkableOption[];
  onClose: () => void;
  onCreate: (input: CreateGoalInput) => Promise<void>;
  onUpdate?: (goalId: string, patch: UpdateGoalInput) => Promise<void>;
}

let msSeq = 0;
function nextMsId(): string {
  msSeq += 1;
  return `ms_${msSeq}`;
}

export function GoalEditorModal({
  visible,
  defaultType = 'short-term',
  editingGoal = null,
  habits,
  tasks = [],
  challenges = [],
  onClose,
  onCreate,
  onUpdate,
}: GoalEditorModalProps) {
  if (!visible) return null;
  return (
    <GoalEditorInner
      key={editingGoal ? `edit_${editingGoal.id}` : `new_${defaultType}`}
      defaultType={defaultType}
      editingGoal={editingGoal}
      habits={habits}
      tasks={tasks}
      challenges={challenges}
      onClose={onClose}
      onCreate={onCreate}
      onUpdate={onUpdate}
    />
  );
}

function calcInitialDays(targetDate?: string, type: GoalType = 'short-term'): string {
  if (targetDate) {
    const diff = Math.round(
      (new Date(targetDate + 'T23:59:59').getTime() - Date.now()) / 86_400_000
    );
    if (Number.isFinite(diff) && diff > 0) return String(diff);
  }
  return type === 'long-term' ? '180' : '30';
}

function GoalEditorInner({
  defaultType,
  editingGoal,
  habits,
  tasks = [],
  challenges = [],
  onClose,
  onCreate,
  onUpdate,
}: Omit<GoalEditorModalProps, 'visible'>) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const isEditing = Boolean(editingGoal);
  const [type, setType] = useState<GoalType>(editingGoal?.type ?? defaultType ?? 'short-term');
  const [title, setTitle] = useState(editingGoal?.title ?? '');
  const [whyText, setWhyText] = useState(editingGoal?.whyText ?? '');
  const [category, setCategory] = useState<GoalCategory>(editingGoal?.category ?? 'personal');
  const [priority, setPriority] = useState<GoalPriority>(editingGoal?.priority ?? 'high');
  const [measureType, setMeasureType] = useState<GoalMeasureType>(
    editingGoal?.measureType ?? 'milestones'
  );
  const [targetValue, setTargetValue] = useState(
    String(editingGoal?.targetValue ?? 100)
  );
  const [unit, setUnit] = useState(editingGoal?.unit ?? 'pages');
  const [daysDraft, setDaysDraft] = useState(() =>
    calcInitialDays(editingGoal?.targetDate, editingGoal?.type ?? defaultType ?? 'short-term')
  );
  const [msInput, setMsInput] = useState('');
  const [milestones, setMilestones] = useState<GoalMilestone[]>(
    editingGoal?.milestones ?? []
  );
  const [linkedHabits, setLinkedHabits] = useState<string[]>(
    editingGoal?.linkedHabits ?? []
  );
  const [linkedTasks, setLinkedTasks] = useState<string[]>(
    editingGoal?.linkedTasks ?? []
  );
  const [linkedChallenges, setLinkedChallenges] = useState<string[]>(
    editingGoal?.linkedChallenges ?? []
  );
  const [isActiveBoss, setIsActiveBoss] = useState(editingGoal?.isActiveBoss ?? true);
  const [saving, setSaving] = useState(false);

  const addMilestone = () => {
    const clean = msInput.trim();
    if (!clean) return;
    void Haptics.selectionAsync();
    setMilestones((prev) => [...prev, { id: nextMsId(), title: clean, done: false }]);
    setMsInput('');
  };

  const handleSave = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const days = Math.max(1, parseInt(daysDraft.replace(/\D/g, ''), 10) || 30);
      const dt = new Date();
      dt.setDate(dt.getDate() + days);
      const targetDate = dt.toISOString().slice(0, 10);

      const payload: CreateGoalInput = {
        title: title.trim(),
        whyText: whyText.trim(),
        type,
        category,
        priority,
        measureType,
        targetValue: Math.max(1, parseFloat(targetValue) || 100),
        unit: unit.trim() || 'units',
        milestones: measureType === 'milestones' ? milestones : [],
        linkedHabits,
        linkedTasks,
        linkedChallenges,
        isActiveBoss,
        targetDate,
      };
      if (editingGoal && onUpdate) {
        await onUpdate(editingGoal.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>
                {type === 'short-term' ? 'SHORT-TERM SPRINT' : 'LONG-TERM VISION'}
              </Text>
              <Text style={styles.title}>{isEditing ? 'Edit Goal' : 'New Goal'}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* Horizon Toggle */}
            <View style={styles.segment}>
              {(
                [
                  { id: 'short-term', label: 'Short-Term' },
                  { id: 'long-term', label: 'Long-Term' },
                ] as { id: GoalType; label: string }[]
              ).map((h) => {
                const active = type === h.id;
                return (
                  <TouchableOpacity
                    key={h.id}
                    style={[styles.segBtn, active && styles.segBtnActive]}
                    onPress={() => {
                      setType(h.id);
                      setDaysDraft(h.id === 'long-term' ? '180' : '30');
                    }}
                  >
                    <Text style={[styles.segText, active && styles.segTextActive]}>
                      {h.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Goal title (e.g. Ship MVP app, Run 100km)"
              placeholderTextColor={theme.textMuted}
            />
            <TextInput
              style={styles.input}
              value={whyText}
              onChangeText={setWhyText}
              placeholder="Your WHY — why does this matter to you?"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>LIFE AREA</Text>
            <View style={styles.wrapRow}>
              {LIFE_AREAS.map((area) => {
                const active = category === area.value;
                return (
                  <TouchableOpacity
                    key={area.value}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setCategory(area.value)}
                  >
                    <Ionicons
                      name={area.icon as any}
                      size={13}
                      color={active ? theme.primaryText : theme.textSecondary}
                    />
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {area.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>PRIORITY</Text>
            <View style={styles.wrapRow}>
              {(['low', 'medium', 'high'] as GoalPriority[]).map((p) => {
                const active = priority === p;
                return (
                  <TouchableOpacity
                    key={p}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setPriority(p)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {p.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>TARGET HORIZON (DAYS)</Text>
            <View style={styles.wrapRow}>
              {HORIZON_PRESETS.map((hp) => {
                const active = daysDraft === String(hp.days);
                return (
                  <TouchableOpacity
                    key={hp.label}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      setDaysDraft(String(hp.days));
                      setType(hp.days > 90 ? 'long-term' : 'short-term');
                    }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {hp.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TextInput
                style={styles.daysInput}
                keyboardType="number-pad"
                value={daysDraft}
                onChangeText={(t) => setDaysDraft(t.replace(/\D/g, ''))}
                placeholder="Days"
                placeholderTextColor={theme.textMuted}
              />
            </View>

            <Text style={styles.label}>HOW TO MEASURE</Text>
            <View style={styles.segment}>
              {(
                [
                  { id: 'milestones', label: 'Milestones' },
                  { id: 'number', label: 'Number Target' },
                ] as { id: GoalMeasureType; label: string }[]
              ).map((m) => {
                const active = measureType === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.segBtn, active && styles.segBtnActive]}
                    onPress={() => setMeasureType(m.id)}
                  >
                    <Text style={[styles.segText, active && styles.segTextActive]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {measureType === 'number' ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  keyboardType="numeric"
                  value={targetValue}
                  onChangeText={setTargetValue}
                  placeholder="Target (e.g. 100)"
                  placeholderTextColor={theme.textMuted}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={unit}
                  onChangeText={setUnit}
                  placeholder="Unit (e.g. km, pages)"
                  placeholderTextColor={theme.textMuted}
                />
              </View>
            ) : (
              <View style={styles.msBox}>
                {milestones.map((m, i) => (
                  <View key={m.id} style={styles.msRow}>
                    <Text style={styles.msNum}>{i + 1}.</Text>
                    <Text style={styles.msTitle}>{m.title}</Text>
                    <TouchableOpacity
                      onPress={() => setMilestones((prev) => prev.filter((x) => x.id !== m.id))}
                    >
                      <Ionicons name="close-circle-outline" size={18} color="#E15B64" />
                    </TouchableOpacity>
                  </View>
                ))}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={msInput}
                    onChangeText={setMsInput}
                    placeholder="Add a milestone step..."
                    placeholderTextColor={theme.textMuted}
                    onSubmitEditing={addMilestone}
                    returnKeyType="done"
                  />
                  <TouchableOpacity style={styles.addMsBtn} onPress={addMilestone}>
                    <Ionicons name="add" size={20} color={theme.primaryText} />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <GoalLinker
              habits={habits.map((h) => ({ id: h.id, label: h.title }))}
              tasks={tasks}
              challenges={challenges}
              linkedHabits={linkedHabits}
              linkedTasks={linkedTasks}
              linkedChallenges={linkedChallenges}
              onChangeHabits={setLinkedHabits}
              onChangeTasks={setLinkedTasks}
              onChangeChallenges={setLinkedChallenges}
            />

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Pin as Mountain Boss</Text>
                <Text style={styles.switchSub}>Show Kage climbing this goal at the top</Text>
              </View>
              <Switch
                value={isActiveBoss}
                onValueChange={setIsActiveBoss}
                thumbColor={isActiveBoss ? theme.primary : theme.textMuted}
                trackColor={{ false: theme.cardBorder, true: hexToRgba(theme.primary, 0.35) }}
              />
            </View>
          </ScrollView>

          <TouchableOpacity
            style={[styles.saveBtn, (!title.trim() || saving) && { opacity: 0.5 }]}
            disabled={!title.trim() || saving}
            onPress={() => void handleSave()}
          >
            <Text style={styles.saveBtnText}>
              {saving
                ? isEditing
                  ? 'Saving...'
                  : 'Creating...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Goal'}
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
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 24,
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
    body: { gap: 11, paddingBottom: 14 },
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
    segText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    segTextActive: { color: theme.primaryText, fontWeight: '800' },
    input: {
      backgroundColor: theme.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 13.5,
      color: theme.textPrimary,
    },
    label: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted, marginTop: 2 },
    wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    chipTextActive: { color: theme.primaryText, fontWeight: '800' },
    daysInput: {
      width: 66,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 6,
      textAlign: 'center',
      fontSize: 12.5,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    msBox: { gap: 8 },
    msRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.surface,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    msNum: { fontSize: 12, fontWeight: '800', color: theme.primary },
    msTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: theme.textPrimary },
    addMsBtn: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
    },
    switchTitle: { fontSize: 13, fontWeight: '700', color: theme.textPrimary },
    switchSub: { fontSize: 11, color: theme.textMuted },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    saveBtnText: { fontSize: 15, fontWeight: '900', color: theme.primaryText },
  });
