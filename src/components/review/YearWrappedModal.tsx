import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme } from '@/context/theme-context';
import type { ReviewRecords } from '@/types/review';

interface YearWrappedModalProps {
  visible: boolean;
  onClose: () => void;
  year: number;
  tagline: string;
  daysActive: number;
  habitsCompleted: number;
  tasksFinished: number;
  daysJournaled: number;
  records: ReviewRecords;
  topWin?: string;
}

export function YearWrappedModal({
  visible,
  onClose,
  year,
  tagline,
  daysActive,
  habitsCompleted,
  tasksFinished,
  daysJournaled,
  records,
  topWin,
}: YearWrappedModalProps) {
  const { theme } = useNinjaTheme();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const slides = [
    { kicker: `YOUR ${year}`, stat: String(daysActive), unit: 'days active this year', quote: tagline || 'Every quiet day added up.' },
    { kicker: 'CONSISTENCY', stat: String(habitsCompleted), unit: 'habits completed', quote: 'Small promises kept again and again.' },
    { kicker: 'FOLLOW-THROUGH', stat: String(tasksFinished), unit: 'tasks finished', quote: 'Real things finished, one at a time.' },
    { kicker: 'LONGEST RUN', stat: String(records.longestRunDays), unit: 'days in a row', quote: records.longestRunRange },
    { kicker: 'REFLECTION', stat: String(daysJournaled), unit: 'days journaled', quote: topWin ? `“${topWin}”` : 'You kept showing up to notice your days.' },
  ];

  useEffect(() => {
    if (!visible || paused) return;
    const t = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 4200);
    return () => clearInterval(t);
  }, [visible, paused, slides.length]);

  const slide = slides[index] ?? slides[0];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <View style={styles.progressRow}>
            {slides.map((_, i) => (
              <View key={i} style={[styles.barTrack, { backgroundColor: theme.surfaceElevated }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      backgroundColor: theme.accent,
                      width: i <= index ? '100%' : '0%',
                    },
                  ]}
                />
              </View>
            ))}
          </View>

          <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: theme.surfaceElevated }]}>
            <Ionicons name="close" size={18} color={theme.textPrimary} />
          </Pressable>

          <View style={styles.center}>
            <Text style={[styles.kicker, { color: theme.accent }]}>{slide.kicker}</Text>
            <Text style={[styles.stat, { color: theme.textPrimary }]}>{slide.stat}</Text>
            <Text style={[styles.unit, { color: theme.textMuted }]}>{slide.unit}</Text>
            <Text style={[styles.quote, { color: theme.textPrimary }]}>{slide.quote}</Text>
          </View>

          <View style={styles.controls}>
            <Pressable
              onPress={() => setIndex((prev) => (prev - 1 + slides.length) % slides.length)}
              style={[styles.ctrlBtn, { backgroundColor: theme.surfaceElevated }]}
            >
              <Ionicons name="chevron-back" size={18} color={theme.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => setPaused((p) => !p)}
              style={[styles.playBtn, { backgroundColor: theme.accent }]}
            >
              <Ionicons name={paused ? 'play' : 'pause'} size={18} color="#fff" />
            </Pressable>
            <Pressable
              onPress={() => setIndex((prev) => (prev + 1) % slides.length)}
              style={[styles.ctrlBtn, { backgroundColor: theme.surfaceElevated }]}
            >
              <Ionicons name="chevron-forward" size={18} color={theme.textPrimary} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    height: 460,
    borderRadius: 28,
    borderWidth: 1,
    padding: 22,
    justifyContent: 'space-between',
  },
  progressRow: { flexDirection: 'row', gap: 5 },
  barTrack: { flex: 1, height: 3.5, borderRadius: 2, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 2 },
  closeBtn: {
    position: 'absolute',
    right: 16,
    top: 34,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { alignItems: 'center', gap: 10, paddingHorizontal: 10 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  stat: { fontSize: 56, fontWeight: '800', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 13, fontWeight: '600' },
  quote: { fontSize: 16, fontStyle: 'italic', textAlign: 'center', marginTop: 6 },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14 },
  ctrlBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
