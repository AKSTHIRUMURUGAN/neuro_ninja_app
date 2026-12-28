import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '../../../context/theme-context';
import { buildUnlockIso, toLocalDateIso } from '../../../types/future-letter';

interface LetterUnlockPickerModalProps {
  visible: boolean;
  initialDate: string; // YYYY-MM-DD
  initialHour24: number;
  initialMinute: number;
  onClose: () => void;
  onConfirm: (dateIso: string, hour24: number, minute: number, unlockAtIso: string) => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MINUTE_STEPS = [0, 15, 30, 45];

export function LetterUnlockPickerModal(props: LetterUnlockPickerModalProps) {
  if (!props.visible) return null;
  return (
    <LetterUnlockPickerInner
      key={`${props.initialDate}_${props.initialHour24}_${props.initialMinute}`}
      {...props}
    />
  );
}

function LetterUnlockPickerInner({
  visible,
  initialDate,
  initialHour24,
  initialMinute,
  onClose,
  onConfirm,
}: LetterUnlockPickerModalProps) {
  const { theme } = useNinjaTheme();
  const [todayIso] = useState(() => toLocalDateIso());
  const startDate = initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) ? initialDate : todayIso;

  const [selectedDate, setSelectedDate] = useState(startDate);
  const [viewMonth, setViewMonth] = useState(startDate.slice(0, 7));
  const [hour24, setHour24] = useState(initialHour24);
  const [minute, setMinute] = useState(initialMinute);

  const monthCells = useMemo(() => {
    const [y, m] = viewMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: (string | null)[] = Array(first.getDay()).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${viewMonth}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [viewMonth]);

  const monthLabel = useMemo(() => {
    const [y, m] = viewMonth.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }, [viewMonth]);

  const shiftMonth = (delta: number) => {
    const [y, m] = viewMonth.split('-').map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    setViewMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  };

  const isPm = hour24 >= 12;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  const setHour12 = (h12: number, pm: boolean) => {
    const next24 = pm ? (h12 === 12 ? 12 : h12 + 12) : h12 === 12 ? 0 : h12;
    setHour24(next24);
  };

  const previewText = useMemo(() => {
    const iso = buildUnlockIso(selectedDate, hour24, minute);
    return new Date(iso).toLocaleString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }, [selectedDate, hour24, minute]);

  const paperBg = theme.isDark ? theme.surfaceElevated : '#FFFDF7';
  const chipBg = theme.isDark ? theme.card : '#F6EFE2';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismiss} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: paperBg, borderColor: theme.cardBorder }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.textPrimary }]}>Choose Delivery Date &amp; Time</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Month Nav */}
            <View style={styles.monthBar}>
              <TouchableOpacity onPress={() => shiftMonth(-1)} style={styles.arrowBtn}>
                <Ionicons name="chevron-back" size={18} color={theme.textPrimary} />
              </TouchableOpacity>
              <Text style={[styles.monthTitle, { color: theme.textPrimary }]}>{monthLabel}</Text>
              <TouchableOpacity onPress={() => shiftMonth(1)} style={styles.arrowBtn}>
                <Ionicons name="chevron-forward" size={18} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={[styles.weekLbl, { color: theme.textMuted }]}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.grid}>
              {monthCells.map((cell, idx) => {
                if (!cell) return <View key={`pad_${idx}`} style={styles.cell} />;
                const isPast = cell < todayIso;
                const active = cell === selectedDate;
                return (
                  <TouchableOpacity
                    key={cell}
                    disabled={isPast}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSelectedDate(cell);
                    }}
                    style={[
                      styles.cell,
                      active && { backgroundColor: theme.primary, borderRadius: 10 },
                      isPast && { opacity: 0.3 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.cellText,
                        { color: active ? theme.primaryText || '#FFFFFF' : theme.textPrimary },
                      ]}
                    >
                      {Number(cell.slice(8))}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Time Selector */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>DELIVERY TIME</Text>
            <View style={styles.timeQuickRow}>
              <TouchableOpacity
                onPress={() => {
                  setHour24(9);
                  setMinute(0);
                }}
                style={[styles.quickPill, { backgroundColor: chipBg, borderColor: theme.cardBorder }]}
              >
                <Text style={[styles.quickText, { color: theme.textSecondary }]}>Morning 9:00 AM</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setHour24(20);
                  setMinute(0);
                }}
                style={[styles.quickPill, { backgroundColor: chipBg, borderColor: theme.cardBorder }]}
              >
                <Text style={[styles.quickText, { color: theme.textSecondary }]}>Evening 8:00 PM</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.hourGrid}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => {
                const active = hour12 === h;
                return (
                  <TouchableOpacity
                    key={h}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setHour12(h, isPm);
                    }}
                    style={[
                      styles.timeChip,
                      {
                        backgroundColor: active ? theme.primary : chipBg,
                        borderColor: active ? theme.primary : theme.cardBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeChipText,
                        { color: active ? theme.primaryText || '#FFFFFF' : theme.textPrimary },
                      ]}
                    >
                      {h}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.minAmRow}>
              <View style={styles.minRow}>
                {MINUTE_STEPS.map((m) => {
                  const active = minute === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setMinute(m);
                      }}
                      style={[
                        styles.timeChip,
                        {
                          backgroundColor: active ? theme.primary : chipBg,
                          borderColor: active ? theme.primary : theme.cardBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.timeChipText,
                          { color: active ? theme.primaryText || '#FFFFFF' : theme.textPrimary },
                        ]}
                      >
                        :{String(m).padStart(2, '0')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.minRow}>
                {(['AM', 'PM'] as const).map((period) => {
                  const active = (period === 'PM') === isPm;
                  return (
                    <TouchableOpacity
                      key={period}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setHour12(hour12, period === 'PM');
                      }}
                      style={[
                        styles.timeChip,
                        {
                          backgroundColor: active ? theme.primary : chipBg,
                          borderColor: active ? theme.primary : theme.cardBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.timeChipText,
                          { color: active ? theme.primaryText || '#FFFFFF' : theme.textPrimary },
                        ]}
                      >
                        {period}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={[styles.previewBox, { backgroundColor: chipBg, borderColor: theme.cardBorder }]}>
              <Ionicons name="calendar-outline" size={16} color={theme.primary} />
              <Text style={[styles.previewText, { color: theme.textPrimary }]}>
                Delivers {previewText}
              </Text>
            </View>
          </ScrollView>

          <TouchableOpacity
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onConfirm(selectedDate, hour24, minute, buildUnlockIso(selectedDate, hour24, minute));
              onClose();
            }}
            style={[styles.confirmBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={[styles.confirmText, { color: theme.primaryText || '#FFFFFF' }]}>
              Set Delivery Date &amp; Time
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.58)', justifyContent: 'flex-end' },
  dismiss: { flex: 1 },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 18,
    maxHeight: '86%',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { fontSize: 16, fontWeight: '800' },
  closeBtn: { padding: 4 },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  arrowBtn: { padding: 6 },
  monthTitle: { fontSize: 15, fontWeight: '800' },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  weekLbl: { width: '14.28%', textAlign: 'center', fontSize: 11, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  cell: { width: '14.28%', height: 38, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontSize: 13, fontWeight: '700' },
  sectionLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginBottom: 8 },
  timeQuickRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  quickPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  quickText: { fontSize: 11, fontWeight: '700' },
  hourGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  minAmRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  minRow: { flexDirection: 'row', gap: 6 },
  timeChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 36,
    alignItems: 'center',
  },
  timeChipText: { fontSize: 12, fontWeight: '700' },
  previewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  previewText: { fontSize: 13, fontWeight: '700', flex: 1 },
  confirmBtn: { paddingVertical: 13, borderRadius: 14, alignItems: 'center' },
  confirmText: { fontSize: 14, fontWeight: '800' },
});
