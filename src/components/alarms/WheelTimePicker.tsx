import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface WheelTimePickerProps {
  hour24: number;
  minute: number;
  onChange: (nextHour24: number, nextMinute: number) => void;
}

const ITEM_H = 44;
const VISIBLE_ITEMS = 3;
const WHEEL_H = ITEM_H * VISIBLE_ITEMS;

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1); // 1..12
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => i); // 0..59
const PERIODS = ['AM', 'PM'] as const;

export function WheelTimePicker({ hour24, minute, onChange }: WheelTimePickerProps) {
  const styles = useThemedStyles(createStyles);
  const isPm = hour24 >= 12;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  const hourRef = useRef<any>(null);
  const minRef = useRef<any>(null);
  const periodRef = useRef<any>(null);

  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [typedHour, setTypedHour] = useState(String(hour12).padStart(2, '0'));
  const [typedMin, setTypedMin] = useState(String(minute).padStart(2, '0'));
  const [typedPm, setTypedPm] = useState(isPm);

  useEffect(() => {
    const hIdx = HOURS_12.indexOf(hour12);
    const mIdx = Math.max(0, Math.min(59, minute));
    const pIdx = isPm ? 1 : 0;
    const t = setTimeout(() => {
      hourRef.current?.scrollTo({ y: hIdx * ITEM_H, animated: false });
      minRef.current?.scrollTo({ y: mIdx * ITEM_H, animated: false });
      periodRef.current?.scrollTo({ y: pIdx * ITEM_H, animated: false });
    }, 40);
    return () => clearTimeout(t);
  }, [hour12, minute, isPm]);

  const to24Hour = (h12: number, pm: boolean): number => {
    if (h12 === 12) return pm ? 12 : 0;
    return pm ? h12 + 12 : h12;
  };

  const handleHourSnap = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.max(0, Math.min(11, Math.round(e.nativeEvent.contentOffset.y / ITEM_H)));
    const nextH12 = HOURS_12[idx];
    if (nextH12 !== hour12) {
      void Haptics.selectionAsync();
      onChange(to24Hour(nextH12, isPm), minute);
    }
  };

  const handleMinuteSnap = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.max(0, Math.min(59, Math.round(e.nativeEvent.contentOffset.y / ITEM_H)));
    if (idx !== minute) {
      void Haptics.selectionAsync();
      onChange(hour24, idx);
    }
  };

  const handlePeriodSnap = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.max(0, Math.min(1, Math.round(e.nativeEvent.contentOffset.y / ITEM_H)));
    const nextPm = idx === 1;
    if (nextPm !== isPm) {
      void Haptics.selectionAsync();
      onChange(to24Hour(hour12, nextPm), minute);
    }
  };

  const applyTypedTime = () => {
    const h = Math.max(1, Math.min(12, parseInt(typedHour, 10) || hour12));
    const m = Math.max(0, Math.min(59, parseInt(typedMin, 10) || 0));
    onChange(to24Hour(h, typedPm), m);
    setTypeModalOpen(false);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.wheelBox}>
        <View style={styles.highlightBand} pointerEvents="none" />

        {/* Hours Drum */}
        <ScrollView
          ref={hourRef}
          style={styles.col}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_H}
          decelerationRate="fast"
          nestedScrollEnabled
          onMomentumScrollEnd={handleHourSnap}
          onScrollEndDrag={handleHourSnap}
          contentContainerStyle={{ paddingVertical: ITEM_H }}
        >
          {HOURS_12.map((h) => {
            const active = h === hour12;
            return (
              <TouchableOpacity
                key={h}
                style={styles.item}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onChange(to24Hour(h, isPm), minute);
                }}
              >
                <Text style={[styles.digit, active && styles.digitActive]}>
                  {String(h).padStart(2, '0')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={styles.colon}>:</Text>

        {/* Exact Minutes Drum (00-59) */}
        <ScrollView
          ref={minRef}
          style={styles.col}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_H}
          decelerationRate="fast"
          nestedScrollEnabled
          onMomentumScrollEnd={handleMinuteSnap}
          onScrollEndDrag={handleMinuteSnap}
          contentContainerStyle={{ paddingVertical: ITEM_H }}
        >
          {MINUTES_60.map((m) => {
            const active = m === minute;
            return (
              <TouchableOpacity
                key={m}
                style={styles.item}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onChange(hour24, m);
                }}
              >
                <Text style={[styles.digit, active && styles.digitActive]}>
                  {String(m).padStart(2, '0')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* AM / PM Drum */}
        <ScrollView
          ref={periodRef}
          style={[styles.col, { maxWidth: 68 }]}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_H}
          decelerationRate="fast"
          nestedScrollEnabled
          onMomentumScrollEnd={handlePeriodSnap}
          onScrollEndDrag={handlePeriodSnap}
          contentContainerStyle={{ paddingVertical: ITEM_H }}
        >
          {PERIODS.map((p) => {
            const active = (p === 'PM') === isPm;
            return (
              <TouchableOpacity
                key={p}
                style={styles.item}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onChange(to24Hour(hour12, p === 'PM'), minute);
                }}
              >
                <Text style={[styles.periodText, active && styles.periodActive]}>{p}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <TouchableOpacity
        style={styles.typeBtn}
        onPress={() => {
          setTypedHour(String(hour12).padStart(2, '0'));
          setTypedMin(String(minute).padStart(2, '0'));
          setTypedPm(isPm);
          setTypeModalOpen(true);
        }}
      >
        <Ionicons name="keypad-outline" size={14} color="#38BDF8" />
        <Text style={styles.typeBtnText}>Tap to Type Exact Time</Text>
      </TouchableOpacity>

      <Modal visible={typeModalOpen} transparent animationType="fade" onRequestClose={() => setTypeModalOpen(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Enter Exact Time</Text>
            <View style={styles.typeRow}>
              <TextInput
                style={styles.typeInput}
                keyboardType="number-pad"
                maxLength={2}
                value={typedHour}
                onChangeText={setTypedHour}
                placeholder="HH"
                placeholderTextColor="#64748B"
              />
              <Text style={styles.colon}>:</Text>
              <TextInput
                style={styles.typeInput}
                keyboardType="number-pad"
                maxLength={2}
                value={typedMin}
                onChangeText={setTypedMin}
                placeholder="MM"
                placeholderTextColor="#64748B"
              />
              <TouchableOpacity
                style={styles.amPmToggle}
                onPress={() => setTypedPm((p) => !p)}
              >
                <Text style={styles.amPmToggleText}>{typedPm ? 'PM' : 'AM'}</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setTypeModalOpen(false)}>
                <Text style={{ color: '#94A3B8', fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalOk} onPress={applyTypedTime}>
                <Text style={{ color: '#070A11', fontWeight: '800' }}>Set Time</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  wrapper: { alignItems: 'center', gap: 8 },
  wheelBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: WHEEL_H,
    width: '100%',
    backgroundColor: theme.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    overflow: 'hidden',
    paddingHorizontal: 12,
  },
  highlightBand: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: ITEM_H,
    height: ITEM_H,
    borderRadius: 10,
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  col: { flex: 1, maxWidth: 88, height: WHEEL_H },
  item: { height: ITEM_H, alignItems: 'center', justifyContent: 'center' },
  digit: { color: theme.textMuted, fontSize: 26, fontWeight: '700' },
  digitActive: { color: theme.textPrimary, fontSize: 32, fontWeight: '900' },
  colon: { color: theme.primary, fontSize: 28, fontWeight: '900', marginHorizontal: 4 },
  periodText: { color: theme.textMuted, fontSize: 16, fontWeight: '700' },
  periodActive: { color: theme.primary, fontSize: 19, fontWeight: '900' },
  typeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  typeBtnText: { color: theme.info, fontSize: 11.5, fontWeight: '700' },
  modalBg: { flex: 1, backgroundColor: 'rgba(2,6,23,0.8)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 320, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderRadius: 24, padding: 18, borderWidth: 1, borderColor: theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  modalTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800', textAlign: 'center', marginBottom: 12 },
  typeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  typeInput: {
    width: 68,
    height: 54,
    borderRadius: 12,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: '#334155',
    color: theme.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  amPmToggle: {
    height: 54,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#064E3B',
    borderWidth: 1,
    borderColor: theme.primary,
    justifyContent: 'center',
  },
  amPmToggleText: { color: theme.primary, fontSize: 16, fontWeight: '900' },
  modalCancel: { flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: theme.cardBorder, alignItems: 'center' },
  modalOk: { flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: theme.primary, alignItems: 'center' },
});
