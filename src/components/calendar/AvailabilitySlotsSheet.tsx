import React, { useEffect, useState, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import {
  findAvailableSlotsAcrossDays,
  formatShareableSlotsText,
  getAvailabilityRules,
  saveAvailabilityRules,
  type AvailabilityRules,
  type BookableSlot,
  type SlotTemplate,
} from '../../services/calendar/availability-service';
import { createCalendarBlock } from '../../services/calendar/calendar-engine';

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface AvailabilitySlotsSheetProps {
  visible: boolean;
  onClose: () => void;
  onBooked: () => void;
}

export function AvailabilitySlotsSheet({
  visible,
  onClose,
  onBooked,
}: AvailabilitySlotsSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [tab, setTab] = useState<'slots' | 'rules'>('slots');
  const [rules, setRules] = useState<AvailabilityRules | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('tpl_30m');
  const [grouped, setGrouped] = useState<
    { date: Date; dayLabel: string; slots: BookableSlot[] }[]
  >([]);

  const loadData = useCallback(async () => {
    const r = await getAvailabilityRules();
    setRules(r);
    const tpl =
      r.slotTemplates.find((t) => t.id === selectedTemplateId) ?? r.slotTemplates[0];
    const groups = await findAvailableSlotsAcrossDays(new Date(), 5, tpl.durationMinutes, 5);
    setGrouped(groups);
  }, [selectedTemplateId]);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => void loadData(), 0);
    return () => clearTimeout(t);
  }, [visible, loadData]);

  const activeTemplate: SlotTemplate | undefined =
    rules?.slotTemplates.find((t) => t.id === selectedTemplateId) ?? rules?.slotTemplates[0];

  const handleBookSlot = async (slot: BookableSlot) => {
    if (!activeTemplate) return;
    await createCalendarBlock({
      title: activeTemplate.label,
      startDate: new Date(slot.startAtUtc),
      endDate: new Date(slot.endAtUtc),
      color: activeTemplate.color,
      icon: activeTemplate.icon,
      eventType: activeTemplate.defaultEventType,
      flexibility: activeTemplate.defaultEventType === 'meeting' ? 'locked' : 'flexible',
      bufferBeforeMinutes: activeTemplate.bufferBeforeMinutes,
      bufferAfterMinutes: activeTemplate.bufferAfterMinutes,
      source: 'manual',
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: 'Slot booked!',
      message: `${activeTemplate.label} · ${slot.dayLabel} at ${slot.timeLabel}`,
      mood: 'celebrate',
    });
    onBooked();
    void loadData();
  };

  const handleShareSlots = async () => {
    if (!activeTemplate) return;
    const text = formatShareableSlotsText(
      grouped,
      activeTemplate.durationMinutes,
      activeTemplate.label
    );
    await Clipboard.setStringAsync(text).catch(() => {});
    try {
      await Share.share({ message: text });
    } catch {
      // clipboard already populated
    }
    showToast({
      title: 'Free slots ready!',
      message: 'Copied to clipboard for WhatsApp or Email.',
      mood: 'happy',
    });
  };

  const toggleDay = async (dayOfWeek: number) => {
    if (!rules) return;
    const nextDays = rules.days.map((d) =>
      d.dayOfWeek === dayOfWeek ? { ...d, enabled: !d.enabled } : d
    );
    const updated = await saveAvailabilityRules({ days: nextDays });
    setRules(updated);
    void loadData();
  };

  const toggleProtected = async (id: string) => {
    if (!rules) return;
    const nextPw = rules.protectedWindows.map((p) =>
      p.id === id ? { ...p, enabled: !p.enabled } : p
    );
    const updated = await saveAvailabilityRules({ protectedWindows: nextPw });
    setRules(updated);
    void loadData();
  };

  const adjustCap = async (delta: number) => {
    if (!rules) return;
    const nextCap = Math.max(1, Math.min(12, rules.maxMeetingsPerDay + delta));
    const updated = await saveAvailabilityRules({ maxMeetingsPerDay: nextCap });
    setRules(updated);
    void loadData();
  };

  const adjustBuffer = async (delta: number) => {
    if (!rules) return;
    const nextBuf = Math.max(0, Math.min(30, rules.defaultBufferAfter + delta));
    const updated = await saveAvailabilityRules({ defaultBufferAfter: nextBuf });
    setRules(updated);
    void loadData();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>CALENDLY-STYLE</Text>
              <Text style={styles.title}>Availability & Slots</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Cozy Segmented Pill */}
          <View style={styles.segmentWrap}>
            {(['slots', 'rules'] as const).map((t) => {
              const active = tab === t;
              return (
                <TouchableOpacity
                  key={t}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => setTab(t)}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {t === 'slots' ? 'Open Slots' : 'Hours & Rules'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {tab === 'slots' ? (
            <ScrollView contentContainerStyle={styles.scrollContent}>
              {/* Booking Templates */}
              <Text style={styles.sectionLabel}>SLOT TYPE</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0, flexShrink: 0 }}
                contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
              >
                {rules?.slotTemplates.map((tpl) => {
                  const active = tpl.id === activeTemplate?.id;
                  return (
                    <TouchableOpacity
                      key={tpl.id}
                      style={[
                        styles.tplChip,
                        active && {
                          backgroundColor: hexToRgba(tpl.color, theme.isDark ? 0.24 : 0.14),
                          borderColor: tpl.color,
                        },
                      ]}
                      onPress={() => setSelectedTemplateId(tpl.id)}
                    >
                      <Ionicons
                        name={tpl.icon as any}
                        size={14}
                        color={active ? tpl.color : theme.textSecondary}
                      />
                      <Text
                        style={[
                          styles.tplChipText,
                          active && { color: tpl.color },
                        ]}
                      >
                        {tpl.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Share Button */}
              <TouchableOpacity
                style={styles.shareBtn}
                activeOpacity={0.86}
                onPress={() => void handleShareSlots()}
              >
                <Ionicons name="share-social-outline" size={16} color={theme.primaryText} />
                <Text style={styles.shareBtnText}>Share My Open Slots (WhatsApp / Email)</Text>
              </TouchableOpacity>

              {/* Slots Grouped by Day */}
              {grouped.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="calendar-clear-outline" size={32} color={theme.textMuted} />
                  <Text style={styles.emptyText}>No open slots in the next 5 days.</Text>
                  <Text style={styles.emptySub}>Adjust your working hours or buffers in Rules.</Text>
                </View>
              ) : (
                grouped.map((g) => (
                  <View key={g.dayLabel} style={styles.dayGroup}>
                    <Text style={styles.dayHeading}>{g.dayLabel}</Text>
                    <View style={styles.slotGrid}>
                      {g.slots.map((s) => (
                        <TouchableOpacity
                          key={s.id}
                          style={styles.slotPill}
                          activeOpacity={0.82}
                          onPress={() => void handleBookSlot(s)}
                        >
                          <Text style={styles.slotTime}>{s.timeLabel}</Text>
                          <Text style={styles.slotBookHint}>Book</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          ) : (
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <Text style={styles.sectionLabel}>WORKING DAYS</Text>
              <View style={styles.card}>
                {rules?.days.map((d) => (
                  <View key={d.dayOfWeek} style={styles.ruleRow}>
                    <Text style={styles.ruleTitle}>{DAY_SHORT[d.dayOfWeek]}</Text>
                    <Text style={styles.ruleSub}>
                      {d.enabled
                        ? `${String(d.startHour).padStart(2, '0')}:00 – ${String(d.endHour).padStart(2, '0')}:00`
                        : 'Day off'}
                    </Text>
                    <Switch
                      value={d.enabled}
                      onValueChange={() => void toggleDay(d.dayOfWeek)}
                      trackColor={{ false: theme.cardBorder, true: theme.primary }}
                    />
                  </View>
                ))}
              </View>

              <Text style={styles.sectionLabel}>PROTECTED WINDOWS</Text>
              <View style={styles.card}>
                {rules?.protectedWindows.map((pw) => (
                  <View key={pw.id} style={styles.ruleRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ruleTitle}>{pw.label}</Text>
                      <Text style={styles.ruleSub}>
                        {String(pw.startHour).padStart(2, '0')}:00 – {String(pw.endHour).padStart(2, '0')}:00
                      </Text>
                    </View>
                    <Switch
                      value={pw.enabled}
                      onValueChange={() => void toggleProtected(pw.id)}
                      trackColor={{ false: theme.cardBorder, true: theme.primary }}
                    />
                  </View>
                ))}
              </View>

              <Text style={styles.sectionLabel}>MEETING LIMITS & BUFFERS</Text>
              <View style={styles.card}>
                <View style={styles.ruleRow}>
                  <Text style={styles.ruleTitle}>Buffer after meeting</Text>
                  <View style={styles.stepper}>
                    <TouchableOpacity style={styles.stepBtn} onPress={() => void adjustBuffer(-5)}>
                      <Ionicons name="remove" size={16} color={theme.textPrimary} />
                    </TouchableOpacity>
                    <Text style={styles.stepVal}>{rules?.defaultBufferAfter ?? 10}m</Text>
                    <TouchableOpacity style={styles.stepBtn} onPress={() => void adjustBuffer(5)}>
                      <Ionicons name="add" size={16} color={theme.textPrimary} />
                    </TouchableOpacity>
                  </View>
                </View>
                <View style={styles.ruleRow}>
                  <Text style={styles.ruleTitle}>Max meetings / day</Text>
                  <View style={styles.stepper}>
                    <TouchableOpacity style={styles.stepBtn} onPress={() => void adjustCap(-1)}>
                      <Ionicons name="remove" size={16} color={theme.textPrimary} />
                    </TouchableOpacity>
                    <Text style={styles.stepVal}>{rules?.maxMeetingsPerDay ?? 5}</Text>
                    <TouchableOpacity style={styles.stepBtn} onPress={() => void adjustCap(1)}>
                      <Ionicons name="add" size={16} color={theme.textPrimary} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </ScrollView>
          )}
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
      maxHeight: '84%',
      paddingBottom: 22,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginTop: 10,
      marginBottom: 6,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingVertical: 8,
    },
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
    segmentWrap: {
      flexDirection: 'row',
      marginHorizontal: 18,
      marginBottom: 10,
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 999,
      alignItems: 'center',
    },
    segmentBtnActive: { backgroundColor: theme.primary },
    segmentText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    segmentTextActive: { color: theme.primaryText, fontWeight: '800' },
    scrollContent: { paddingHorizontal: 18, paddingBottom: 28, gap: 12 },
    sectionLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1,
      color: theme.textMuted,
      marginTop: 4,
    },
    tplChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    tplChipText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    shareBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 12,
      borderRadius: 16,
      backgroundColor: theme.primary,
    },
    shareBtnText: { fontSize: 13, fontWeight: '800', color: theme.primaryText },
    dayGroup: { gap: 8 },
    dayHeading: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
    slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    slotPill: {
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
      alignItems: 'center',
      minWidth: 88,
    },
    slotTime: { fontSize: 12.5, fontWeight: '800', color: theme.textPrimary },
    slotBookHint: { fontSize: 9.5, fontWeight: '700', color: theme.primary, marginTop: 1 },
    emptyBox: { alignItems: 'center', paddingVertical: 30, gap: 6 },
    emptyText: { fontSize: 14, fontWeight: '800', color: theme.textSecondary },
    emptySub: { fontSize: 12, color: theme.textMuted, textAlign: 'center' },
    card: {
      backgroundColor: theme.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 6,
    },
    ruleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
      gap: 10,
    },
    ruleTitle: { fontSize: 13.5, fontWeight: '700', color: theme.textPrimary },
    ruleSub: { fontSize: 12, color: theme.textMuted, flex: 1 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepVal: { fontSize: 13, fontWeight: '800', color: theme.textPrimary, minWidth: 32, textAlign: 'center' },
  });
