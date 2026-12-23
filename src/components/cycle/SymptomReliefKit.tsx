import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '../../context/theme-context';
import { getCyclePalette } from './cycle-theme';

interface SymptomReliefKitProps {
  selectedSymptoms: string[];
  onUseRelief: (reliefLabel: string) => void;
}

interface ReliefCardDef {
  id: 'hot_bag' | 'tea' | 'rest';
  title: string;
  target: string;
  desc: string;
  icon: 'flame-outline' | 'cafe-outline' | 'moon-outline';
  accent: string;
  bgLight: string;
}

const RELIEF_CARDS: ReliefCardDef[] = [
  {
    id: 'hot_bag',
    title: 'Hot Water Bag',
    target: 'For Cramps',
    desc: 'Warmth eases muscle tension and brings soothing relief.',
    icon: 'flame-outline',
    accent: '#E8617B',
    bgLight: '#FFE3E6',
  },
  {
    id: 'tea',
    title: 'Chamomile Herbal Tea',
    target: 'For Bloating & Headache',
    desc: 'Warm ginger or chamomile calms tummy & head tension.',
    icon: 'cafe-outline',
    accent: '#2B9B64',
    bgLight: '#E2F5E9',
  },
  {
    id: 'rest',
    title: 'Rest Blanket & Nap',
    target: 'For Fatigue & Low Mood',
    desc: '20 minutes of cozy horizontal rest resets your energy.',
    icon: 'moon-outline',
    accent: '#8B5CF6',
    bgLight: '#EFE9FE',
  },
];

export function SymptomReliefKit({ selectedSymptoms, onUseRelief }: SymptomReliefKitProps) {
  const { theme } = useNinjaTheme();
  const c = getCyclePalette(theme);
  const [activated, setActivated] = useState<string[]>([]);

  // Auto-sort the most helpful relief card first based on logged symptoms
  const orderedCards = useMemo(() => {
    const score = (id: ReliefCardDef['id']) => {
      if (id === 'hot_bag' && selectedSymptoms.includes('cramps')) return 3;
      if (
        id === 'tea' &&
        (selectedSymptoms.includes('bloating') || selectedSymptoms.includes('headache'))
      )
        return 3;
      if (id === 'rest' && selectedSymptoms.includes('fatigue')) return 3;
      return 0;
    };
    return [...RELIEF_CARDS].sort((a, b) => score(b.id) - score(a.id));
  }, [selectedSymptoms]);

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.title, { color: c.ink }]}>Symptom Relief Care Kit</Text>
      <Text style={[styles.sub, { color: c.muted }]}>
        Tap a care ritual — Kage stays right beside you.
      </Text>

      <View style={{ gap: 10 }}>
        {orderedCards.map((item) => {
          const done = activated.includes(item.id);
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.86}
              onPress={() => {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setActivated((prev) =>
                  prev.includes(item.id) ? prev : [...prev, item.id]
                );
                onUseRelief(item.title);
              }}
              style={[
                styles.reliefRow,
                {
                  backgroundColor: theme.isDark ? theme.surface : item.bgLight,
                  borderColor: done ? item.accent : c.border,
                },
              ]}
            >
              <View style={[styles.iconCircle, { backgroundColor: `${item.accent}22` }]}>
                <Ionicons name={item.icon} size={22} color={item.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rTitle, { color: c.ink }]}>{item.title}</Text>
                <Text style={[styles.rTarget, { color: item.accent }]}>{item.target}</Text>
                <Text style={[styles.rDesc, { color: c.muted }]}>{item.desc}</Text>
              </View>
              <View
                style={[
                  styles.actionPill,
                  { backgroundColor: done ? item.accent : '#FFFFFF' },
                ]}
              >
                <Text
                  style={[
                    styles.actionText,
                    { color: done ? '#FFFFFF' : item.accent },
                  ]}
                >
                  {done ? 'Done' : 'Use'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  title: { fontSize: 16, fontWeight: '800' },
  sub: { fontSize: 12 },
  reliefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 12,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rTitle: { fontSize: 14, fontWeight: '800' },
  rTarget: { fontSize: 10.5, fontWeight: '800', marginTop: 1 },
  rDesc: { fontSize: 11.5, lineHeight: 15, marginTop: 2 },
  actionPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  actionText: { fontSize: 11.5, fontWeight: '900' },
});
