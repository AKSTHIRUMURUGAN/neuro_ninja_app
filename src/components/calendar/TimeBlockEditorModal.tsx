import React, { useEffect, useState } from 'react';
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
import { WheelTimePicker } from '../alarms/WheelTimePicker';
import {
  detectConflicts,
  findNextFreeSlot,
  type CalendarBlock,
} from '../../services/calendar/calendar-engine';
import type { LifeOSTask } from '../../services/tasks/task-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface TimeBlockEditorModalProps {
  visible: boolean;
  selectedDate: Date;
  initialTime?: string; // "HH:MM"
  initialDurationMin?: number;
  editingBlock?: CalendarBlock | null;
  pendingTasks: LifeOSTask[];
  onClose: () => void;
  onSave: (payload: {
    blockId?: string;
    title: string;
    notes: string;
    startDate: Date;
    endDate: Date;
    color: string;
    icon: string;
    category: string;
    taskId: string | null;
    mascotAlertMinutes: number;
    focusShieldEnabled: boolean;
  }) => Promise<void>;
}

const PRESETS = [
  { label: 'Deep Work', icon: 'flash-outline', color: '#10B981', category: 'deep_work', mins: 60 },
  { label: 'Study Session', icon: 'book-outline', color: '#818CF8', category: 'study', mins: 45 },
  { label: 'Workout', icon: 'barbell-outline', color: '#F59E0B', category: 'health', mins: 45 },
  { label: 'Meeting', icon: 'people-outline', color: '#38BDF8', category: 'meeting', mins: 30 },
  { label: 'Recharge', icon: 'cafe-outline', color: '#EC4899', category: 'break', mins: 20 },
];

const COLORS = ['#10B981', '#818CF8', '#38BDF8', '#F59E0B', '#EC4899', '#EF4444'];
const DURATIONS = [15, 25, 30, 45, 60, 90, 120];
const MASCOT_ALERTS = [
  { label: 'Off', value: -1 },
  { label: 'At Start', value: 0 },
  { label: '5m Before', value: 5 },
  { label: '10m Before', value: 10 },
];

function buildDateWithTime(baseDate: Date, hhmm: string): Date {
  const [hh, mm] = hhmm.split(':').map((n) => parseInt(n, 10) || 0);
  return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), hh, mm, 0, 0);
}

function formatHHMM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function TimeBlockEditorModal({
  visible,
  selectedDate,
  initialTime = '09:00',
  initialDurationMin = 60,
  editingBlock,
  pendingTasks,
  onClose,
  onSave,
}: TimeBlockEditorModalProps) {
  const styles = useThemedStyles(createStyles);
  const initialEditStart = editingBlock ? new Date(editingBlock.startAtUtc) : null;
  const initialEditEnd = editingBlock ? new Date(editingBlock.endAtUtc) : null;

  const [title, setTitle] = useState(editingBlock?.title ?? '');
  const [notes, setNotes] = useState(editingBlock?.notes ?? '');
  const [startTime, setStartTime] = useState(
    initialEditStart ? formatHHMM(initialEditStart) : initialTime
  );
  const [durationMin, setDurationMin] = useState(
    initialEditStart && initialEditEnd
      ? Math.max(15, Math.round((initialEditEnd.getTime() - initialEditStart.getTime()) / 60_000))
      : initialDurationMin
  );
  const [color, setColor] = useState(editingBlock?.color || '#10B981');
  const [icon, setIcon] = useState(editingBlock?.icon || 'flash-outline');
  const [category, setCategory] = useState(editingBlock?.category || 'deep_work');
  const [linkedTaskId, setLinkedTaskId] = useState<string | null>(editingBlock?.taskId ?? null);
  const [mascotAlertMinutes, setMascotAlertMinutes] = useState(
    editingBlock?.mascotAlertMinutes ?? 5
  );
  const [focusShieldEnabled, setFocusShieldEnabled] = useState(
    Boolean(editingBlock?.focusShieldEnabled)
  );
  const [conflicts, setConflicts] = useState<CalendarBlock[]>([]);
  const [saving, setSaving] = useState(false);

  const [hourStr, minStr] = startTime.split(':');
  const pickerHour24 = parseInt(hourStr, 10) || 0;
  const pickerMinute = parseInt(minStr, 10) || 0;

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const s = buildDateWithTime(selectedDate, startTime);
    const e = new Date(s.getTime() + durationMin * 60_000);
    void detectConflicts(s.toISOString(), e.toISOString(), editingBlock?.blockId).then((res) => {
      if (active) setConflicts(res);
    });
    return () => {
      active = false;
    };
  }, [visible, selectedDate, startTime, durationMin, editingBlock?.blockId]);

  const startDate = buildDateWithTime(selectedDate, startTime);
  const endDate = new Date(startDate.getTime() + durationMin * 60_000);

  const handleSnapToFree = async () => {
    const slot = await findNextFreeSlot(selectedDate, startDate, durationMin);
    if (slot) {
      setStartTime(formatHHMM(slot.startDate));
    }
  };

  const handleConfirm = async () => {
    const clean = title.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      await onSave({
        blockId: editingBlock?.blockId,
        title: clean,
        notes: notes.trim(),
        startDate,
        endDate,
        color,
        icon,
        category,
        taskId: linkedTaskId,
        mascotAlertMinutes,
        focusShieldEnabled,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.kicker}>
                {startTime} → {formatHHMM(endDate)} ({durationMin}m)
              </Text>
              <Text style={styles.sheetTitle}>
                {editingBlock ? 'Edit Time Block' : 'Create Time Block'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="What are you locking in on?"
              placeholderTextColor="#64748B"
            />

            {/* 1-Tap Presets */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap}>
              {PRESETS.map((p) => (
                <TouchableOpacity
                  key={p.label}
                  style={styles.presetChip}
                  onPress={() => {
                    if (!title.trim()) setTitle(p.label);
                    setIcon(p.icon);
                    setColor(p.color);
                    setCategory(p.category);
                    setDurationMin(p.mins);
                  }}
                >
                  <Ionicons name={p.icon as any} size={13} color={p.color} />
                  <Text style={styles.presetText}>{p.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Link Pending Task */}
            {pendingTasks.length > 0 && (
              <>
                <Text style={styles.label}>LINK TASK (OPTIONAL)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap}>
                  {pendingTasks.slice(0, 8).map((t) => {
                    const active = linkedTaskId === t.taskId;
                    return (
                      <TouchableOpacity
                        key={t.taskId}
                        style={[styles.taskChip, active && styles.taskChipActive]}
                        onPress={() => {
                          if (active) {
                            setLinkedTaskId(null);
                          } else {
                            setLinkedTaskId(t.taskId);
                            setTitle(t.title);
                            if (t.estimatedMinutes) setDurationMin(t.estimatedMinutes);
                          }
                        }}
                      >
                        <Ionicons
                          name="link-outline"
                          size={12}
                          color={active ? '#070A11' : '#38BDF8'}
                        />
                        <Text
                          style={[styles.taskChipText, active && { color: '#070A11' }]}
                          numberOfLines={1}
                        >
                          {t.title}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            )}

            {/* Precision Time Wheel */}
            <Text style={styles.label}>START TIME</Text>
            <View style={styles.pickerBox}>
              <WheelTimePicker
                hour24={pickerHour24}
                minute={pickerMinute}
                onChange={(h, m) =>
                  setStartTime(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
                }
              />
            </View>

            {/* Duration Chips */}
            <Text style={styles.label}>DURATION</Text>
            <View style={styles.wrapRow}>
              {DURATIONS.map((d) => {
                const active = durationMin === d;
                return (
                  <TouchableOpacity
                    key={d}
                    style={[styles.durChip, active && styles.durChipActive]}
                    onPress={() => setDurationMin(d)}
                  >
                    <Text style={[styles.durText, active && styles.durTextActive]}>
                      {d >= 60 ? `${d / 60}h` : `${d}m`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Conflict Warning + 1-Tap Auto Snap */}
            {conflicts.length > 0 && (
              <View style={styles.conflictBox}>
                <View style={styles.conflictTop}>
                  <Ionicons name="warning-outline" size={16} color="#FCA5A5" />
                  <Text style={styles.conflictText}>
                    Overlaps with: {conflicts.map((c) => c.title).join(', ')}
                  </Text>
                </View>
                <TouchableOpacity style={styles.snapBtn} onPress={() => void handleSnapToFree()}>
                  <Ionicons name="sparkles" size={13} color="#070A11" />
                  <Text style={styles.snapBtnText}>Auto-Snap to Next Free Slot</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Color Swatches */}
            <Text style={styles.label}>ACCENT COLOR</Text>
            <View style={styles.colorRow}>
              {COLORS.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.colorDot,
                    { backgroundColor: c },
                    color === c && styles.colorDotActive,
                  ]}
                  onPress={() => setColor(c)}
                />
              ))}
            </View>

            {/* Mascot Pre-Alert */}
            <Text style={styles.label}>NINJA MASCOT PRE-ALERT</Text>
            <View style={styles.wrapRow}>
              {MASCOT_ALERTS.map((opt) => {
                const active = mascotAlertMinutes === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.durChip, active && styles.durChipActive]}
                    onPress={() => setMascotAlertMinutes(opt.value)}
                  >
                    <Text style={[styles.durText, active && styles.durTextActive]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>🛡️ Focus Shield Prompt</Text>
                <Text style={styles.switchSub}>Show quick Focus Timer launcher on this block</Text>
              </View>
              <Switch
                value={focusShieldEnabled}
                onValueChange={setFocusShieldEnabled}
                thumbColor={focusShieldEnabled ? '#10B981' : '#64748B'}
                trackColor={{ false: '#334155', true: '#0F291E' }}
              />
            </View>

            <TextInput
              style={[styles.input, { minHeight: 52 }]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes or checklist..."
              placeholderTextColor="#64748B"
              multiline
            />
          </ScrollView>

          <TouchableOpacity
            style={[styles.saveBtn, (!title.trim() || saving) && { opacity: 0.5 }]}
            onPress={() => void handleConfirm()}
            disabled={!title.trim() || saving}
          >
            <Text style={styles.saveBtnText}>
              {saving ? 'Saving...' : editingBlock ? 'Update Time Block' : 'Save Time Block'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.82)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 22,
    maxHeight: '90%',
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  kicker: { fontSize: 11, fontWeight: '800', color: theme.primary, letterSpacing: 0.8 },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
  closeBtn: { padding: 4 },
  body: { gap: 10, paddingBottom: 14 },
  input: {
    backgroundColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: theme.textPrimary,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  rowGap: { gap: 8, paddingVertical: 2 },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  presetText: { fontSize: 11.5, fontWeight: '700', color: theme.textPrimary },
  label: {
    fontSize: 10.5,
    fontWeight: '800',
    color: theme.textSecondary,
    letterSpacing: 1,
    marginTop: 2,
  },
  taskChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 170,
    backgroundColor: theme.tabBarBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  taskChipActive: { backgroundColor: theme.info, borderColor: theme.info },
  taskChipText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
  pickerBox: {
    backgroundColor: theme.tabBarBg,
    borderRadius: 14,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  durChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
    borderWidth: 1,
    borderColor: '#334155',
  },
  durChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  durText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
  durTextActive: { color: theme.bg, fontWeight: '900' },
  conflictBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    gap: 8,
  },
  conflictTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  conflictText: { flex: 1, color: '#FCA5A5', fontSize: 11.5, fontWeight: '700' },
  snapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    borderRadius: 9,
    paddingVertical: 7,
  },
  snapBtnText: { fontSize: 12, fontWeight: '900', color: theme.bg },
  colorRow: { flexDirection: 'row', gap: 12, paddingVertical: 4 },
  colorDot: { width: 28, height: 28, borderRadius: 14 },
  colorDotActive: { borderWidth: 3, borderColor: theme.textPrimary },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBorder,
    borderRadius: 12,
    padding: 11,
  },
  switchTitle: { fontSize: 13, fontWeight: '700', color: theme.textPrimary },
  switchSub: { fontSize: 11, color: theme.textSecondary, marginTop: 2 },
  saveBtn: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: { fontSize: 15, fontWeight: '900', color: theme.bg },
});
