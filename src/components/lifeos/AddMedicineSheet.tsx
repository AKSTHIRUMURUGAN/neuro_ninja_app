import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { resolveMedColor } from './MedicineDoseCard';
import {
  findDuplicateIngredients,
  formatTime12h,
  getDateKey,
} from '../../services/medicine/medicine-service';
import {
  FOOD_TIMING_LABELS,
  MEDICATION_FORM_META,
  type CreateMedicationInput,
  type FoodTiming,
  type Medication,
  type MedicationColorKey,
  type MedicationForm,
  type MedicationUnit,
  type ScheduleType,
} from '../../services/medicine/medicine-types';

const COLOR_KEYS: MedicationColorKey[] = [
  'primary',
  'secondary',
  'accent',
  'warning',
  'info',
  'danger',
];

const FORMS: MedicationForm[] = [
  'tablet',
  'capsule',
  'vitamin',
  'syrup',
  'drops',
  'inhaler',
  'injection',
  'other',
];

const UNITS: MedicationUnit[] = ['tab', 'cap', 'mg', 'ml', 'drops', 'puffs', 'unit'];

const FOOD_OPTIONS: FoodTiming[] = [
  'after_food',
  'before_food',
  'with_food',
  'empty_stomach',
  'anytime',
];

const TIME_PRESETS = ['07:00', '08:00', '13:00', '18:00', '20:00', '22:00'];
const DAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface AddMedicineSheetProps {
  visible: boolean;
  initial?: Medication | null;
  existingMeds: Medication[];
  onClose: () => void;
  onSave: (input: CreateMedicationInput) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function AddMedicineSheet(props: AddMedicineSheetProps) {
  if (!props.visible) return null;
  const formKey = props.initial?.id ?? 'new';
  return <AddMedicineSheetInner key={formKey} {...props} />;
}

function AddMedicineSheetInner({
  visible,
  initial,
  existingMeds,
  onClose,
  onSave,
  onDelete,
}: AddMedicineSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [name, setName] = useState(initial?.name ?? '');
  const [activeIngredient, setActiveIngredient] = useState(initial?.activeIngredient ?? '');
  const [form, setForm] = useState<MedicationForm>(initial?.form ?? 'tablet');
  const [colorKey, setColorKey] = useState<MedicationColorKey>(initial?.colorKey ?? 'primary');
  const [dosageAmount, setDosageAmount] = useState(initial ? String(initial.dosageAmount) : '1');
  const [dosageUnit, setDosageUnit] = useState<MedicationUnit>(initial?.dosageUnit ?? 'tab');
  const [foodTiming, setFoodTiming] = useState<FoodTiming>(initial?.foodTiming ?? 'after_food');
  const [scheduleType, setScheduleType] = useState<ScheduleType>(initial?.scheduleType ?? 'daily_times');
  const [times, setTimes] = useState<string[]>(initial && initial.times.length > 0 ? initial.times : ['08:00']);
  const [customTime, setCustomTime] = useState('');
  const [days, setDays] = useState<number[]>(initial?.days ?? [0, 1, 2, 3, 4, 5, 6]);
  const [intervalHours, setIntervalHours] = useState(String(initial?.intervalHours ?? 8));
  const [inventoryCount, setInventoryCount] = useState(
    initial?.inventoryCount != null ? String(initial.inventoryCount) : ''
  );
  const [refillAlertAt, setRefillAlertAt] = useState(
    initial?.refillAlertAt != null ? String(initial.refillAlertAt) : '5'
  );
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [followUpNudge, setFollowUpNudge] = useState(initial?.followUpNudge ?? true);
  const [courseDays, setCourseDays] = useState<number | null>(() => {
    if (!initial?.endDate || !initial?.startDate) return null;
    const diff = Math.round(
      (new Date(initial.endDate).getTime() - new Date(initial.startDate).getTime()) /
        (1000 * 60 * 60 * 24)
    );
    return diff > 0 ? diff : null;
  });
  const [saving, setSaving] = useState(false);

  const duplicates = useMemo(
    () => findDuplicateIngredients(name, activeIngredient, existingMeds, initial?.id),
    [name, activeIngredient, existingMeds, initial?.id]
  );

  const toggleTime = (t: string) => {
    void Haptics.selectionAsync();
    setTimes((prev) =>
      prev.includes(t)
        ? prev.length > 1
          ? prev.filter((x) => x !== t)
          : prev
        : [...prev, t].sort()
    );
  };

  const addCustomTime = () => {
    const cleaned = customTime.trim();
    const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(cleaned);
    if (!match) {
      Alert.alert('Invalid Time', 'Enter time in 24-hour HH:MM format, e.g. 09:30 or 21:15.');
      return;
    }
    const hhmm = `${match[1].padStart(2, '0')}:${match[2]}`;
    if (!times.includes(hhmm)) {
      setTimes((prev) => [...prev, hhmm].sort());
    }
    setCustomTime('');
  };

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

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert('Name Required', 'Please enter a medicine or supplement name.');
      return;
    }
    setSaving(true);
    try {
      const inv = inventoryCount.trim() ? parseFloat(inventoryCount) : null;
      const alertAt = refillAlertAt.trim() ? parseFloat(refillAlertAt) : null;
      const todayStr = getDateKey();
      const computedEnd =
        courseDays != null
          ? (() => {
              const d = new Date();
              d.setDate(d.getDate() + courseDays);
              return getDateKey(d);
            })()
          : null;
      await onSave({
        id: initial?.id,
        name: name.trim(),
        activeIngredient: activeIngredient.trim() || null,
        form,
        colorKey,
        dosageAmount: Math.max(0.25, parseFloat(dosageAmount) || 1),
        dosageUnit,
        foodTiming,
        scheduleType,
        times: scheduleType === 'as_needed' ? [] : times,
        days: scheduleType === 'specific_days' ? days : null,
        intervalHours: scheduleType === 'interval_hours' ? Math.max(1, parseInt(intervalHours, 10) || 8) : null,
        inventoryCount: inv != null && Number.isFinite(inv) ? inv : null,
        refillAlertAt: alertAt != null && Number.isFinite(alertAt) ? alertAt : null,
        notes: notes.trim(),
        followUpNudge,
        startDate: courseDays != null ? (initial?.startDate ?? todayStr) : null,
        endDate: computedEnd,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{initial ? 'Edit Medicine' : 'Add Medicine'}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <Ionicons name="close" size={22} color={theme.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* Name & Ingredient */}
            <Text style={styles.label}>Medicine or Supplement Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Vitamin D3, Paracetamol"
              placeholderTextColor={theme.textMuted}
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.label}>Active Ingredient (optional — duplicate check)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Cholecalciferol, Acetaminophen"
              placeholderTextColor={theme.textMuted}
              value={activeIngredient}
              onChangeText={setActiveIngredient}
            />

            {duplicates.length > 0 && (
              <View style={styles.warningBanner}>
                <MaterialCommunityIcons name="alert-outline" size={18} color={theme.warning} />
                <Text style={styles.warningText}>
                  Possible duplicate with {duplicates.map((d) => d.name).join(', ')}. Double-check with your doctor or pharmacist.
                </Text>
              </View>
            )}

            {/* Form */}
            <Text style={styles.label}>Form</Text>
            <View style={styles.chipWrap}>
              {FORMS.map((f) => {
                const active = form === f;
                const meta = MEDICATION_FORM_META[f];
                return (
                  <TouchableOpacity
                    key={f}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setForm(f);
                      setDosageUnit(meta.defaultUnit);
                    }}
                  >
                    <MaterialCommunityIcons
                      name={meta.icon as any}
                      size={14}
                      color={active ? theme.primaryText : theme.textSecondary}
                    />
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {meta.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Color Dot */}
            <Text style={styles.label}>Pill Tag Color</Text>
            <View style={styles.colorRow}>
              {COLOR_KEYS.map((ck) => {
                const c = resolveMedColor(theme, ck);
                const selected = colorKey === ck;
                return (
                  <TouchableOpacity
                    key={ck}
                    style={[
                      styles.colorDot,
                      { backgroundColor: c },
                      selected && { borderWidth: 3, borderColor: theme.textPrimary },
                    ]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setColorKey(ck);
                    }}
                  />
                );
              })}
            </View>

            {/* Dosage */}
            <Text style={styles.label}>Dosage</Text>
            <View style={styles.rowGap}>
              <TextInput
                style={[styles.input, { width: 92 }]}
                keyboardType="decimal-pad"
                value={dosageAmount}
                onChangeText={setDosageAmount}
                placeholder="1"
                placeholderTextColor={theme.textMuted}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {UNITS.map((u) => {
                  const active = dosageUnit === u;
                  return (
                    <TouchableOpacity
                      key={u}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setDosageUnit(u)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{u}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Food Timing */}
            <Text style={styles.label}>Food Timing</Text>
            <View style={styles.chipWrap}>
              {FOOD_OPTIONS.map((ft) => {
                const active = foodTiming === ft;
                return (
                  <TouchableOpacity
                    key={ft}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setFoodTiming(ft)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {FOOD_TIMING_LABELS[ft]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Schedule */}
            <Text style={styles.label}>Schedule</Text>
            <View style={styles.chipWrap}>
              {(
                [
                  { id: 'daily_times', label: 'Daily' },
                  { id: 'specific_days', label: 'Specific days' },
                  { id: 'interval_hours', label: 'Every X hrs' },
                  { id: 'as_needed', label: 'As needed' },
                ] as const
              ).map((s) => {
                const active = scheduleType === s.id;
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setScheduleType(s.id)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{s.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {scheduleType === 'specific_days' && (
              <View style={styles.daysRow}>
                {DAY_SHORT.map((lbl, idx) => {
                  const active = days.includes(idx);
                  return (
                    <TouchableOpacity
                      key={`${lbl}-${idx}`}
                      style={[styles.dayCircle, active && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                      onPress={() => toggleDay(idx)}
                    >
                      <Text style={[styles.dayText, active && { color: theme.primaryText }]}>{lbl}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {scheduleType === 'interval_hours' && (
              <View style={styles.rowGap}>
                <Text style={styles.inlineLabel}>Repeat every</Text>
                <TextInput
                  style={[styles.input, { width: 70 }]}
                  keyboardType="number-pad"
                  value={intervalHours}
                  onChangeText={setIntervalHours}
                />
                <Text style={styles.inlineLabel}>hours from first time</Text>
              </View>
            )}

            {scheduleType !== 'as_needed' && (
              <>
                <Text style={styles.label}>Reminder Times</Text>
                <View style={styles.chipWrap}>
                  {Array.from(new Set([...TIME_PRESETS, ...times]))
                    .sort()
                    .map((t) => {
                      const active = times.includes(t);
                      return (
                        <TouchableOpacity
                          key={t}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => toggleTime(t)}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {formatTime12h(t)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                </View>
                <View style={styles.rowGap}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Custom HH:MM (e.g. 21:30)"
                    placeholderTextColor={theme.textMuted}
                    value={customTime}
                    onChangeText={setCustomTime}
                  />
                  <TouchableOpacity style={styles.addTimeBtn} onPress={addCustomTime}>
                    <Text style={styles.addTimeText}>+ Add</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* Course Duration */}
            {scheduleType !== 'as_needed' && (
              <>
                <Text style={styles.label}>Course Length (optional)</Text>
                <View style={styles.chipWrap}>
                  {[
                    { label: 'Ongoing', days: null as number | null },
                    { label: '7 days', days: 7 },
                    { label: '14 days', days: 14 },
                    { label: '30 days', days: 30 },
                  ].map((opt) => {
                    const active = courseDays === opt.days;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setCourseDays(opt.days);
                        }}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {/* Inventory & Refill */}
            <Text style={styles.label}>Stock &amp; Refill Alert (optional)</Text>
            <View style={styles.rowGap}>
              <View style={{ flex: 1 }}>
                <TextInput
                  style={styles.input}
                  placeholder="Current count (e.g. 30)"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="number-pad"
                  value={inventoryCount}
                  onChangeText={setInventoryCount}
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextInput
                  style={styles.input}
                  placeholder="Alert at (e.g. 5)"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="number-pad"
                  value={refillAlertAt}
                  onChangeText={setRefillAlertAt}
                />
              </View>
            </View>

            {/* Follow-up */}
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Gentle follow-up nudge</Text>
                <Text style={styles.switchSub}>Soft reminder if dose isn’t logged yet</Text>
              </View>
              <Switch
                value={followUpNudge}
                onValueChange={setFollowUpNudge}
                thumbColor={followUpNudge ? theme.primary : theme.textMuted}
                trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
              />
            </View>

            {/* Notes */}
            <Text style={styles.label}>Doctor / Pharmacy Notes</Text>
            <TextInput
              style={[styles.input, { minHeight: 68, textAlignVertical: 'top', paddingTop: 12 }]}
              multiline
              placeholder="e.g. Take with warm water, avoid caffeine"
              placeholderTextColor={theme.textMuted}
              value={notes}
              onChangeText={setNotes}
            />

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.65 }]}
              onPress={() => void handleSubmit()}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Saving...' : initial ? 'Save Changes' : 'Add to Cabinet'}
              </Text>
            </TouchableOpacity>

            {initial && onDelete && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => {
                  Alert.alert(
                    'Delete Medicine?',
                    `Remove ${initial.name} and its reminder logs?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => {
                          void onDelete(initial.id).then(onClose);
                        },
                      },
                    ]
                  );
                }}
              >
                <Text style={styles.deleteBtnText}>Delete Medicine</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      justifyContent: 'flex-end',
    },
    sheet: {
      maxHeight: '90%',
      backgroundColor: theme.surface,
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingTop: 10,
    },
    handle: {
      width: 44,
      height: 5,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      alignSelf: 'center',
      marginBottom: 8,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
    },
    title: {
      color: theme.textPrimary,
      fontSize: 19,
      fontWeight: '800',
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      padding: 20,
      paddingBottom: 40,
      gap: 10,
    },
    label: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '800',
      marginTop: 6,
    },
    inlineLabel: {
      color: theme.textSecondary,
      fontSize: 13,
      fontWeight: '600',
    },
    input: {
      backgroundColor: theme.glassChipBg,
      color: theme.textPrimary,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 14,
      fontWeight: '600',
    },
    warningBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: hexToRgba(theme.warning, 0.14),
      borderColor: hexToRgba(theme.warning, 0.35),
      borderWidth: 1,
      borderRadius: 14,
      padding: 10,
    },
    warningText: {
      flex: 1,
      color: theme.warning,
      fontSize: 12,
      fontWeight: '700',
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    chipText: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '700',
    },
    chipTextActive: {
      color: theme.primaryText,
      fontWeight: '800',
    },
    colorRow: {
      flexDirection: 'row',
      gap: 12,
      paddingVertical: 4,
    },
    colorDot: {
      width: 30,
      height: 30,
      borderRadius: 999,
    },
    rowGap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    daysRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginVertical: 4,
    },
    dayCircle: {
      width: 36,
      height: 36,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.glassChipBg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    dayText: {
      color: theme.textSecondary,
      fontSize: 13,
      fontWeight: '800',
    },
    addTimeBtn: {
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 16,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primary,
    },
    addTimeText: {
      color: theme.primary,
      fontSize: 13,
      fontWeight: '800',
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 6,
      paddingVertical: 8,
    },
    switchTitle: {
      color: theme.textPrimary,
      fontSize: 14,
      fontWeight: '700',
    },
    switchSub: {
      color: theme.textMuted,
      fontSize: 12,
      marginTop: 2,
    },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 999,
      height: 54,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 14,
    },
    saveBtnText: {
      color: theme.primaryText,
      fontSize: 15.5,
      fontWeight: '800',
    },
    deleteBtn: {
      borderRadius: 999,
      height: 46,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: hexToRgba(theme.danger, 0.4),
      backgroundColor: hexToRgba(theme.danger, 0.1),
      marginTop: 6,
    },
    deleteBtnText: {
      color: theme.danger,
      fontSize: 14,
      fontWeight: '800',
    },
  });
