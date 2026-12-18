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
import { WheelTimePicker } from '../alarms/WheelTimePicker';
import type {
  NagInterval,
  ReminderCategory,
  ReminderDelivery,
  SmartReminder,
} from '../../services/reminders/reminder-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface CreateReminderModalProps {
  visible: boolean;
  editingReminder: SmartReminder | null;
  onClose: () => void;
  onSave: (payload: Omit<SmartReminder, 'id' | 'isCustom' | 'streakCount'>, editId?: string) => Promise<void>;
  onDelete?: (reminder: SmartReminder) => Promise<void>;
}

const CATEGORIES: { id: ReminderCategory; label: string; icon: string }[] = [
  { id: 'custom', label: 'Custom', icon: 'notifications-outline' },
  { id: 'medicine', label: 'Medicine', icon: 'medkit-outline' },
  { id: 'water', label: 'Water', icon: 'water-outline' },
  { id: 'study', label: 'Study', icon: 'book-outline' },
  { id: 'movement', label: 'Move', icon: 'walk-outline' },
  { id: 'break', label: 'Eye Break', icon: 'eye-outline' },
  { id: 'bill', label: 'Bill/EMI', icon: 'card-outline' },
  { id: 'sleep', label: 'Sleep', icon: 'moon-outline' },
];

const INTERVALS = [30, 45, 60, 90, 120, 180];
const NAG_OPTIONS: { value: NagInterval; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 5, label: '5m Nag' },
  { value: 10, label: '10m Nag' },
  { value: 15, label: '15m Nag' },
];

export function CreateReminderModal({
  visible,
  editingReminder,
  onClose,
  onSave,
  onDelete,
}: CreateReminderModalProps) {
  const styles = useThemedStyles(createStyles);
  const [title, setTitle] = useState(editingReminder?.title ?? '');
  const [description, setDescription] = useState(editingReminder?.description ?? '');
  const [category, setCategory] = useState<ReminderCategory>(editingReminder?.category ?? 'custom');
  const [icon, setIcon] = useState(editingReminder?.icon ?? 'notifications-outline');
  const [scheduleMode, setScheduleMode] = useState<'time' | 'interval'>(
    editingReminder ? (editingReminder.time ? 'time' : 'interval') : 'time'
  );
  const [timeStr, setTimeStr] = useState(editingReminder?.time ?? '09:00');
  const [intervalMinutes, setIntervalMinutes] = useState(editingReminder?.intervalMinutes ?? 60);
  const [delivery, setDelivery] = useState<ReminderDelivery>(editingReminder?.delivery ?? 'both');
  const [nagMinutes, setNagMinutes] = useState<NagInterval>(editingReminder?.nagMinutes ?? 0);
  const [quietHoursRespect, setQuietHoursRespect] = useState(editingReminder?.quietHoursRespect ?? true);
  const [saving, setSaving] = useState(false);

  const [hourStr, minStr] = timeStr.split(':');
  const pickerHour24 = parseInt(hourStr, 10) || 0;
  const pickerMinute = parseInt(minStr, 10) || 0;

  const handleConfirm = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle || saving) return;
    setSaving(true);
    try {
      await onSave(
        {
          title: cleanTitle,
          description:
            description.trim() ||
            (scheduleMode === 'time'
              ? `Daily Ninja reminder at ${timeStr}`
              : `Proactive alert every ${intervalMinutes} minutes`),
          category,
          icon,
          time: scheduleMode === 'time' ? timeStr : undefined,
          intervalMinutes: scheduleMode === 'interval' ? intervalMinutes : undefined,
          isEnabled: editingReminder ? editingReminder.isEnabled : true,
          delivery,
          nagMinutes,
          quietHoursRespect,
        },
        editingReminder?.id
      );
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
            <Text style={styles.sheetTitle}>
              {editingReminder ? 'Edit Reminder' : 'Create Smart Reminder'}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Reminder title (e.g. Take Vitamin D)"
              placeholderTextColor="#64748B"
            />
            <TextInput
              style={[styles.input, { minHeight: 54 }]}
              value={description}
              onChangeText={setDescription}
              placeholder="Optional note or Ninja prompt..."
              placeholderTextColor="#64748B"
              multiline
            />

            <Text style={styles.sectionLabel}>CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap}>
              {CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      setCategory(cat.id);
                      setIcon(cat.icon);
                    }}
                  >
                    <Ionicons name={cat.icon as any} size={14} color={active ? '#070A11' : '#94A3B8'} />
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.sectionLabel}>SCHEDULE</Text>
            <View style={styles.segment}>
              <TouchableOpacity
                style={[styles.segBtn, scheduleMode === 'time' && styles.segBtnActive]}
                onPress={() => setScheduleMode('time')}
              >
                <Text style={[styles.segText, scheduleMode === 'time' && styles.segTextActive]}>
                  Specific Time
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segBtn, scheduleMode === 'interval' && styles.segBtnActive]}
                onPress={() => setScheduleMode('interval')}
              >
                <Text style={[styles.segText, scheduleMode === 'interval' && styles.segTextActive]}>
                  Repeat Interval
                </Text>
              </TouchableOpacity>
            </View>

            {scheduleMode === 'time' ? (
              <View style={styles.pickerBox}>
                <WheelTimePicker
                  hour24={pickerHour24}
                  minute={pickerMinute}
                  onChange={(h, m) =>
                    setTimeStr(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
                  }
                />
              </View>
            ) : (
              <View style={styles.wrapRow}>
                {INTERVALS.map((m) => {
                  const active = intervalMinutes === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setIntervalMinutes(m)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        Every {m >= 60 ? `${m / 60}h` : `${m}m`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <Text style={styles.sectionLabel}>DELIVERY CHANNEL</Text>
            <View style={styles.wrapRow}>
              {(
                [
                  { id: 'both', label: '⚡ Mascot + Alert' },
                  { id: 'mascot', label: '🥷 Mascot Popup' },
                  { id: 'notification', label: '🔔 Notification' },
                ] as { id: ReminderDelivery; label: string }[]
              ).map((opt) => {
                const active = delivery === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setDelivery(opt.id)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>PERSISTENT NAG MODE (DUE-STYLE)</Text>
            <View style={styles.wrapRow}>
              {NAG_OPTIONS.map((opt) => {
                const active = nagMinutes === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.chip, active && styles.chipActiveAmber]}
                    onPress={() => setNagMinutes(opt.value)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Respect Quiet Hours</Text>
                <Text style={styles.switchSub}>Pause Mascot popups during your sleep window</Text>
              </View>
              <Switch
                value={quietHoursRespect}
                onValueChange={setQuietHoursRespect}
                thumbColor={quietHoursRespect ? '#00E699' : '#64748B'}
                trackColor={{ false: '#334155', true: '#0F291E' }}
              />
            </View>
          </ScrollView>

          <View style={styles.footerBtns}>
            {editingReminder && onDelete && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => {
                  void onDelete(editingReminder).then(onClose);
                }}
              >
                <Ionicons name="trash-outline" size={18} color="#EF4444" />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.saveBtn, { flex: 1 }, (!title.trim() || saving) && { opacity: 0.5 }]}
              onPress={() => void handleConfirm()}
              disabled={!title.trim() || saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Saving...' : editingReminder ? 'Update Reminder' : 'Save Reminder'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
  closeBtn: { padding: 4 },
  body: { gap: 12, paddingBottom: 14 },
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
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: theme.textSecondary,
    letterSpacing: 1.1,
    marginTop: 4,
  },
  rowGap: { gap: 8, paddingVertical: 2 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
    borderWidth: 1,
    borderColor: '#334155',
  },
  chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  chipActiveAmber: { backgroundColor: theme.warning, borderColor: theme.warning },
  chipText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
  chipTextActive: { color: theme.bg, fontWeight: '800' },
  segment: {
    flexDirection: 'row',
    backgroundColor: theme.cardBorder,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  segBtnActive: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated },
  segText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
  segTextActive: { color: theme.primary, fontWeight: '800' },
  pickerBox: {
    backgroundColor: theme.tabBarBg,
    borderRadius: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBorder,
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
  },
  switchTitle: { fontSize: 13.5, fontWeight: '700', color: theme.textPrimary },
  switchSub: { fontSize: 11, color: theme.textSecondary, marginTop: 2 },
  footerBtns: { flexDirection: 'row', gap: 10, marginTop: 8, alignItems: 'center' },
  deleteBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 15, fontWeight: '900', color: theme.bg },
});
