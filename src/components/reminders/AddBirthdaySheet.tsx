import React, { useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { resolveBirthdayColor } from './BirthdayCard';
import {
  MONTH_SHORT,
  RELATIONSHIP_LABELS,
  type BirthdayColorKey,
  type BirthdayEntry,
  type BirthdayRelationship,
  type UpsertBirthdayInput,
} from '../../services/reminders/birthday-service';

const RELATIONSHIPS: BirthdayRelationship[] = [
  'family',
  'best_friend',
  'partner',
  'college',
  'work',
  'other',
];

const COLOR_KEYS: BirthdayColorKey[] = [
  'primary',
  'secondary',
  'accent',
  'warning',
  'info',
  'danger',
];

interface AddBirthdaySheetProps {
  visible: boolean;
  initial?: BirthdayEntry | null;
  onClose: () => void;
  onSave: (input: UpsertBirthdayInput) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function AddBirthdaySheet(props: AddBirthdaySheetProps) {
  if (!props.visible) return null;
  return <AddBirthdaySheetInner key={props.initial?.id ?? 'new'} {...props} />;
}

function AddBirthdaySheetInner({
  visible,
  initial,
  onClose,
  onSave,
  onDelete,
}: AddBirthdaySheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [name, setName] = useState(initial?.name ?? '');
  const [relationship, setRelationship] = useState<BirthdayRelationship>(
    initial?.relationship ?? 'best_friend'
  );
  const [birthMonth, setBirthMonth] = useState(initial?.birthMonth ?? new Date().getMonth() + 1);
  const [birthDay, setBirthDay] = useState(String(initial?.birthDay ?? new Date().getDate()));
  const [birthYear, setBirthYear] = useState(initial?.birthYear ? String(initial.birthYear) : '');
  const [colorKey, setColorKey] = useState<BirthdayColorKey>(initial?.colorKey ?? 'primary');
  const [giftIdea, setGiftIdea] = useState(initial?.giftIdea ?? '');
  const [wishMessage, setWishMessage] = useState(initial?.wishMessage ?? '');
  const [remind7dBefore, setRemind7dBefore] = useState(initial?.remind7dBefore ?? false);
  const [remind1dBefore, setRemind1dBefore] = useState(initial?.remind1dBefore ?? true);
  const [remindDayOf, setRemindDayOf] = useState(initial?.remindDayOf ?? true);
  const [midnightAlarmEnabled, setMidnightAlarmEnabled] = useState(
    initial?.midnightAlarmEnabled ?? false
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Name Required', 'Please enter the birthday person’s name.');
      return;
    }
    const dayNum = parseInt(birthDay, 10);
    if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) {
      Alert.alert('Invalid Day', 'Enter a valid day between 1 and 31.');
      return;
    }
    const yearNum = birthYear.trim() ? parseInt(birthYear.trim(), 10) : null;
    if (yearNum != null && (yearNum < 1900 || yearNum > new Date().getFullYear())) {
      Alert.alert('Invalid Year', 'Enter a valid birth year (or leave blank).');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: initial?.id,
        name: name.trim(),
        relationship,
        birthMonth,
        birthDay: dayNum,
        birthYear: yearNum,
        colorKey,
        giftIdea: giftIdea.trim(),
        wishMessage: wishMessage.trim(),
        remind7dBefore,
        remind1dBefore,
        remind1dTime: initial?.remind1dTime ?? '09:00',
        remindDayOf,
        remindDayTime: initial?.remindDayTime ?? '08:00',
        midnightAlarmEnabled,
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
            <Text style={styles.title}>{initial ? 'Edit Birthday' : 'Add Birthday 🎂'}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <Ionicons name="close" size={22} color={theme.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <Text style={styles.label}>Person Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Arun, Amma, Priya"
              placeholderTextColor={theme.textMuted}
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.label}>Relationship</Text>
            <View style={styles.chipWrap}>
              {RELATIONSHIPS.map((rel) => {
                const active = relationship === rel;
                return (
                  <TouchableOpacity
                    key={rel}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setRelationship(rel);
                    }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {RELATIONSHIP_LABELS[rel]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Month</Text>
            <View style={styles.chipWrap}>
              {MONTH_SHORT.map((m, idx) => {
                const active = birthMonth === idx + 1;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[styles.monthChip, active && styles.chipActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setBirthMonth(idx + 1);
                    }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{m}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.rowGap}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Day (1–31)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  maxLength={2}
                  value={birthDay}
                  onChangeText={setBirthDay}
                  placeholder="14"
                  placeholderTextColor={theme.textMuted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Birth Year (optional)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  maxLength={4}
                  value={birthYear}
                  onChangeText={setBirthYear}
                  placeholder="2002"
                  placeholderTextColor={theme.textMuted}
                />
              </View>
            </View>

            <Text style={styles.label}>Card Color</Text>
            <View style={styles.colorRow}>
              {COLOR_KEYS.map((ck) => {
                const c = resolveBirthdayColor(theme, ck);
                const selected = colorKey === ck;
                return (
                  <TouchableOpacity
                    key={ck}
                    style={[
                      styles.colorDot,
                      { backgroundColor: c },
                      selected && { borderWidth: 3, borderColor: theme.textPrimary },
                    ]}
                    onPress={() => setColorKey(ck)}
                  />
                );
              })}
            </View>

            <Text style={styles.label}>Reminders &amp; 12:00 AM Wish Alarm</Text>
            <View style={styles.toggleCard}>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>1 day before reminder</Text>
                  <Text style={styles.switchSub}>Nudges you tomorrow to set 12 AM alarm</Text>
                </View>
                <Switch
                  value={remind1dBefore}
                  onValueChange={setRemind1dBefore}
                  thumbColor={remind1dBefore ? theme.primary : theme.textMuted}
                  trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>12:00 AM Midnight Wish Alarm</Text>
                  <Text style={styles.switchSub}>Ping right at midnight to wish first!</Text>
                </View>
                <Switch
                  value={midnightAlarmEnabled}
                  onValueChange={setMidnightAlarmEnabled}
                  thumbColor={midnightAlarmEnabled ? theme.primary : theme.textMuted}
                  trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Birthday morning alert (8:00 AM)</Text>
                  <Text style={styles.switchSub}>&ldquo;Today is their birthday!&rdquo;</Text>
                </View>
                <Switch
                  value={remindDayOf}
                  onValueChange={setRemindDayOf}
                  thumbColor={remindDayOf ? theme.primary : theme.textMuted}
                  trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>7 days before gift nudge</Text>
                  <Text style={styles.switchSub}>Early reminder to plan a gift or surprise</Text>
                </View>
                <Switch
                  value={remind7dBefore}
                  onValueChange={setRemind7dBefore}
                  thumbColor={remind7dBefore ? theme.primary : theme.textMuted}
                  trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
                />
              </View>
            </View>

            <Text style={styles.label}>Gift Idea (optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Headphones, Perfume, Cake"
              placeholderTextColor={theme.textMuted}
              value={giftIdea}
              onChangeText={setGiftIdea}
            />

            <Text style={styles.label}>Custom Wish Message (optional)</Text>
            <TextInput
              style={[styles.input, { minHeight: 64, textAlignVertical: 'top', paddingTop: 12 }]}
              multiline
              placeholder="Happy Birthday! Wishing you the best year ahead 🎂"
              placeholderTextColor={theme.textMuted}
              value={wishMessage}
              onChangeText={setWishMessage}
            />

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.65 }]}
              onPress={() => void handleSave()}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Saving...' : initial ? 'Save Changes' : 'Save Birthday'}
              </Text>
            </TouchableOpacity>

            {initial && onDelete && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => {
                  Alert.alert(
                    'Delete Birthday?',
                    `Remove ${initial.name}'s birthday and alerts?`,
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
                <Text style={styles.deleteBtnText}>Delete Birthday</Text>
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
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    monthChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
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
    rowGap: {
      flexDirection: 'row',
      gap: 10,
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
    toggleCard: {
      backgroundColor: theme.glassChipBg,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 4,
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.cardBorder,
    },
    switchTitle: {
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '700',
    },
    switchSub: {
      color: theme.textMuted,
      fontSize: 11.5,
      marginTop: 1,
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
