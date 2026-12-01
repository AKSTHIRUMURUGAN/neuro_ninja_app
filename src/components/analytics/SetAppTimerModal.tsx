import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { AppIcon } from '../ui/app-icon';

interface SetAppTimerModalProps {
  visible: boolean;
  packageName: string;
  appName: string;
  initialMinutes: number;
  onClose: () => void;
  onSave: (minutes: number) => void;
  onRemove?: () => void;
}

export function SetAppTimerModal({
  visible,
  packageName,
  appName,
  initialMinutes,
  onClose,
  onSave,
  onRemove,
}: SetAppTimerModalProps) {
  const startTotal = initialMinutes > 0 ? initialMinutes : 30;
  const [hours, setHours] = useState<number>(Math.floor(startTotal / 60));
  const [minutes, setMinutes] = useState<number>(startTotal % 60);

  const totalMinutes = hours * 60 + minutes;

  const adjustHours = (delta: number) => {
    void Haptics.selectionAsync();
    setHours((prev) => Math.max(0, Math.min(12, prev + delta)));
  };

  const adjustMinutes = (delta: number) => {
    void Haptics.selectionAsync();
    setMinutes((prev) => {
      const next = prev + delta;
      if (next >= 60) return 0;
      if (next < 0) return 55;
      return next;
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <TouchableOpacity onPress={onClose} style={styles.iconBtn}>
              <Ionicons name="arrow-back" size={22} color="#F8FAFC" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Set app timer</Text>
            <TouchableOpacity
              onPress={() => {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onSave(Math.max(5, totalMinutes));
              }}
              style={styles.saveBtn}
            >
              <Text style={styles.saveText}>SAVE</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.limitHeaderRow}>
            <Text style={styles.limitLabel}>Time limit</Text>
            <Text style={styles.limitValue}>
              {hours > 0 ? `${hours}h ` : ''}
              {minutes} mins
            </Text>
          </View>

          {/* HH : MM Stepper Picker (Digital Wellbeing Style) */}
          <View style={styles.pickerRow}>
            <View style={styles.wheelCol}>
              <TouchableOpacity onPress={() => adjustHours(1)} style={styles.stepBtn}>
                <Ionicons name="chevron-up" size={20} color="#94A3B8" />
              </TouchableOpacity>
              <View style={styles.wheelPill}>
                <Text style={styles.wheelDigits}>{String(hours).padStart(2, '0')}</Text>
                <Text style={styles.wheelUnit}>H</Text>
              </View>
              <TouchableOpacity onPress={() => adjustHours(-1)} style={styles.stepBtn}>
                <Ionicons name="chevron-down" size={20} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <Text style={styles.colon}>:</Text>

            <View style={styles.wheelCol}>
              <TouchableOpacity onPress={() => adjustMinutes(5)} style={styles.stepBtn}>
                <Ionicons name="chevron-up" size={20} color="#94A3B8" />
              </TouchableOpacity>
              <View style={styles.wheelPill}>
                <Text style={styles.wheelDigits}>{String(minutes).padStart(2, '0')}</Text>
                <Text style={styles.wheelUnit}>M</Text>
              </View>
              <TouchableOpacity onPress={() => adjustMinutes(-5)} style={styles.stepBtn}>
                <Ionicons name="chevron-down" size={20} color="#94A3B8" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Quick Presets */}
          <View style={styles.presetRow}>
            {[10, 15, 30, 45, 60].map((m) => {
              const active = totalMinutes === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setHours(Math.floor(m / 60));
                    setMinutes(m % 60);
                  }}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>
                    {m >= 60 ? '1h' : `${m}m`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Target App */}
          <Text style={styles.appsSectionLabel}>Apps</Text>
          <View style={styles.appRow}>
            <AppIcon packageName={packageName} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={styles.appName}>{appName}</Text>
              <Text style={styles.appSub}>
                Shows &ldquo;Time ended&rdquo; warning with +5 min or auto-close when limit hits
              </Text>
            </View>
          </View>

          {initialMinutes > 0 && onRemove && (
            <TouchableOpacity onPress={onRemove} style={styles.removeBtn}>
              <Text style={styles.removeText}>Delete timer</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0E1523',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  iconBtn: { padding: 4 },
  headerTitle: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
  saveBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  saveText: { color: '#06120E', fontSize: 12.5, fontWeight: '800' },
  limitHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  limitLabel: { color: '#F8FAFC', fontSize: 15, fontWeight: '700' },
  limitValue: {
    color: '#10B981',
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginBottom: 16,
  },
  wheelCol: { alignItems: 'center', gap: 6 },
  stepBtn: { padding: 6 },
  wheelPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 16,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  wheelDigits: {
    color: '#F8FAFC',
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  wheelUnit: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  colon: { color: '#F8FAFC', fontSize: 26, fontWeight: '800' },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 20,
  },
  presetChip: {
    backgroundColor: '#162033',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  presetChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderColor: '#10B981',
  },
  presetText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  presetTextActive: { color: '#10B981' },
  appsSectionLabel: { color: '#10B981', fontSize: 12, fontWeight: '700', marginBottom: 10 },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#162033',
    borderRadius: 12,
    padding: 12,
  },
  appName: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  appSub: { color: '#94A3B8', fontSize: 11, lineHeight: 15, marginTop: 2 },
  removeBtn: {
    marginTop: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  removeText: { color: '#EF4444', fontSize: 13, fontWeight: '700' },
});
