import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme } from '../../context/theme-context';
import { getActiveAutophagyStage, getFastingPalette } from './fasting-theme';

interface BreakFastSummarySheetProps {
  visible: boolean;
  elapsedHours: number;
  onClose: () => void;
  onConfirmEnd?: (mood: string, note: string) => void;
}

const MOODS = ['Energized', 'Calm', 'Hungry', 'Tired'];

export function BreakFastSummarySheet({
  visible,
  elapsedHours,
  onClose,
  onConfirmEnd,
}: BreakFastSummarySheetProps) {
  const { theme } = useNinjaTheme();
  const c = getFastingPalette(theme);
  const peakStage = getActiveAutophagyStage(elapsedHours);
  const [mood, setMood] = useState('Energized');
  const [note, setNote] = useState('');

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: c.canvas, borderColor: c.border }]}>
          <View style={styles.handle} />
          <Image
            source={resolveMascotSource('proud', 100)}
            style={styles.kage}
            contentFit="contain"
          />
          <Text style={[styles.title, { color: c.ink }]}>Complete Fast</Text>
          <Text style={[styles.sub, { color: c.muted }]}>
            You stayed steady for{' '}
            <Text style={{ fontWeight: '900', color: '#14B8A6' }}>
              {elapsedHours.toFixed(1)} hours
            </Text>
            . Re-feed gently with water, protein &amp; fiber.
          </Text>

          <View style={[styles.stageCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <Ionicons name={peakStage.icon} size={20} color={peakStage.accent} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.sLbl, { color: c.muted }]}>PEAK STAGE REACHED</Text>
              <Text style={[styles.sTitle, { color: c.ink }]}>
                {peakStage.rangeLabel} · {peakStage.title}
              </Text>
            </View>
          </View>

          <View style={styles.moodRow}>
            {MOODS.map((m) => {
              const active = mood === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => setMood(m)}
                  style={[
                    styles.moodChip,
                    {
                      backgroundColor: active ? '#14B8A6' : c.card,
                      borderColor: active ? '#14B8A6' : c.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.moodText,
                      { color: active ? '#FFFFFF' : c.ink },
                    ]}
                  >
                    {m}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: c.card,
                borderColor: c.border,
                color: c.ink,
              },
            ]}
            value={note}
            onChangeText={setNote}
            placeholder="How did this fast feel? (optional)"
            placeholderTextColor={c.muted}
          />

          <TouchableOpacity
            style={styles.doneBtn}
            onPress={() => {
              onConfirmEnd?.(mood, note.trim());
              setNote('');
              onClose();
            }}
          >
            <Text style={styles.doneText}>Save &amp; End Fast</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D8D2C8',
  },
  kage: { width: 76, height: 76 },
  title: { fontSize: 21, fontWeight: '900' },
  sub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  stageCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  sLbl: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1 },
  sTitle: { fontSize: 14, fontWeight: '900', marginTop: 1 },
  moodRow: { flexDirection: 'row', gap: 7, width: '100%' },
  moodChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
  },
  moodText: { fontSize: 11.5, fontWeight: '800' },
  input: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 13,
  },
  doneBtn: {
    width: '100%',
    backgroundColor: '#14B8A6',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 2,
  },
  doneText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
});
