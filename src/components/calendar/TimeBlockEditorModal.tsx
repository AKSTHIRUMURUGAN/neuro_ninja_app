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
  CozyAlertLeadPicker,
  CozyColorWheelPicker,
  CozyCustomChipPicker,
  CozyDurationPicker,
} from '../ui/custom-inputs';
import {
  detectConflicts,
  findNextFreeSlot,
  type CalendarBlock,
} from '../../services/calendar/calendar-engine';
import type { LifeOSTask } from '../../services/tasks/task-engine';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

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
  const { theme } = useNinjaTheme();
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
          <View style={styles.handle} />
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
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="What are you locking in on?"
              placeholderTextColor={theme.textMuted}
            />

            {/* 1-Tap Presets + Custom Category */}
            <Text style={styles.label}>TYPE / CATEGORY</Text>
            <CozyCustomChipPicker
              value={category}
              options={PRESETS.map((p) => ({
                value: p.category,
                label: p.label,
                icon: p.icon,
                color: p.color,
              }))}
              placeholder="Custom type (e.g. Exam Prep)"
              onChange={(val) => {
                setCategory(val);
                const match = PRESETS.find((p) => p.category === val);
                if (match) {
                  if (!title.trim()) setTitle(match.label);
                  setIcon(match.icon);
                  setColor(match.color);
                  setDurationMin(match.mins);
                }
              }}
            />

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
                          color={active ? theme.primaryText : theme.primary}
                        />
                        <Text
                          style={[styles.taskChipText, active && { color: theme.primaryText }]}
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

            {/* Duration (Presets + Custom Hours/Minutes) */}
            <Text style={styles.label}>DURATION</Text>
            <CozyDurationPicker
              valueMinutes={durationMin}
              presets={DURATIONS}
              onChange={setDurationMin}
            />

            {/* Conflict Warning + 1-Tap Auto Snap */}
            {conflicts.length > 0 && (
              <View style={styles.conflictBox}>
                <View style={styles.conflictTop}>
                  <Ionicons
                    name="warning-outline"
                    size={16}
                    color={theme.isDark ? '#FCA5A5' : '#B91C1C'}
                  />
                  <Text style={styles.conflictText}>
                    Overlaps with: {conflicts.map((c) => c.title).join(', ')}
                  </Text>
                </View>
                <TouchableOpacity style={styles.snapBtn} onPress={() => void handleSnapToFree()}>
                  <Ionicons name="sparkles" size={13} color={theme.primaryText} />
                  <Text style={styles.snapBtnText}>Auto-Snap to Next Free Slot</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Accent Color (Swatches + Hue/Brightness Wheel + Hex) */}
            <Text style={styles.label}>ACCENT COLOR</Text>
            <CozyColorWheelPicker
              value={color}
              presets={COLORS}
              onChange={setColor}
            />

            {/* Mascot Pre-Alert (Presets + Custom Minutes) */}
            <Text style={styles.label}>NINJA MASCOT PRE-ALERT</Text>
            <CozyAlertLeadPicker
              valueMinutes={mascotAlertMinutes}
              presets={MASCOT_ALERTS}
              onChange={setMascotAlertMinutes}
            />

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>🛡️ Focus Shield Prompt</Text>
                <Text style={styles.switchSub}>Show quick Focus Timer launcher on this block</Text>
              </View>
              <Switch
                value={focusShieldEnabled}
                onValueChange={setFocusShieldEnabled}
                thumbColor={focusShieldEnabled ? theme.primary : theme.textMuted}
                trackColor={{
                  false: theme.cardBorder,
                  true: hexToRgba(theme.primary, 0.35),
                }}
              />
            </View>

            <TextInput
              style={[styles.input, { minHeight: 58, textAlignVertical: 'top' }]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes or checklist..."
              placeholderTextColor={theme.textMuted}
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

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.34)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 22,
      maxHeight: '90%',
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    sheetHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    kicker: { fontSize: 10.5, fontWeight: '800', color: theme.primary, letterSpacing: 1 },
    sheetTitle: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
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
    body: { gap: 11, paddingBottom: 14 },
    input: {
      backgroundColor: theme.surface,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: theme.textPrimary,
      fontSize: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    rowGap: { gap: 8, paddingVertical: 2 },
    presetChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.surface,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    presetText: { fontSize: 11.5, fontWeight: '700', color: theme.textPrimary },
    label: {
      fontSize: 10,
      fontWeight: '800',
      color: theme.textMuted,
      letterSpacing: 1.1,
      marginTop: 2,
    },
    taskChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      maxWidth: 170,
      backgroundColor: theme.surface,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    taskChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    taskChipText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    pickerBox: {
      backgroundColor: theme.surface,
      borderRadius: 20,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    durChip: {
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    durChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    durText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    durTextActive: { color: theme.primaryText, fontWeight: '800' },
    conflictBox: {
      backgroundColor: hexToRgba('#EF4444', theme.isDark ? 0.16 : 0.08),
      borderRadius: 16,
      padding: 12,
      borderWidth: 1,
      borderColor: hexToRgba('#EF4444', theme.isDark ? 0.4 : 0.25),
      gap: 8,
    },
    conflictTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    conflictText: {
      flex: 1,
      color: theme.isDark ? '#FCA5A5' : '#B91C1C',
      fontSize: 11.5,
      fontWeight: '700',
    },
    snapBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 8,
    },
    snapBtnText: { fontSize: 12, fontWeight: '800', color: theme.primaryText },
    colorRow: { flexDirection: 'row', gap: 12, paddingVertical: 4 },
    colorDot: { width: 30, height: 30, borderRadius: 15 },
    colorDotActive: {
      borderWidth: 3,
      borderColor: theme.textPrimary,
      transform: [{ scale: 1.08 }],
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 13,
      paddingVertical: 11,
      gap: 10,
    },
    switchTitle: { fontSize: 13, fontWeight: '700', color: theme.textPrimary },
    switchSub: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    saveBtnText: { fontSize: 15, fontWeight: '900', color: theme.primaryText },
  });
