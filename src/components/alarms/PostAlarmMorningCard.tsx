import React, { useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { neuroHealthEngine } from '../../services/health/neurohealth-engine';
import type { MoodRating } from '../../services/health/health-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface PostAlarmMorningCardProps {
  visible: boolean;
  alarmLabel: string;
  streakDays: number;
  fallbackUsed: boolean;
  hasLinkedRoutine: boolean;
  onStartRoutine?: () => void;
  onEnterDojo: () => void;
}

const FEELINGS: readonly {
  id: string;
  emoji: string;
  label: string;
  moodRating: MoodRating;
  moodScore: number;
  score: number;
}[] = [
  { id: 'refreshed', emoji: '⚡', label: 'Refreshed', moodRating: 'great', moodScore: 5, score: 9 },
  { id: 'okay', emoji: '🙂', label: 'Okay', moodRating: 'good', moodScore: 4, score: 7 },
  { id: 'groggy', emoji: '😴', label: 'Groggy', moodRating: 'okay', moodScore: 3, score: 4 },
  { id: 'exhausted', emoji: '😫', label: 'Tired', moodRating: 'bad', moodScore: 2, score: 2 },
];

export function PostAlarmMorningCard({
  visible,
  alarmLabel,
  streakDays,
  fallbackUsed,
  hasLinkedRoutine,
  onStartRoutine,
  onEnterDojo,
}: PostAlarmMorningCardProps) {
  const styles = useThemedStyles(createStyles);
  const [selectedFeeling, setSelectedFeeling] = useState<string | null>(null);

  const handleSelectFeeling = async (item: (typeof FEELINGS)[number]) => {
    void Haptics.selectionAsync();
    setSelectedFeeling(item.id);
    try {
      await neuroHealthEngine.saveLog(
        item.moodRating,
        item.moodScore,
        {
          stress: Math.max(1, 10 - item.score),
          anxiety: Math.max(1, 10 - item.score),
          energy: item.score,
          motivation: item.score,
          focus: item.score,
          happiness: item.score,
        },
        ['morning_wakeup'],
        undefined,
        [`Woke up for ${alarmLabel}`]
      );
    } catch {}
  };

  const currentHour = new Date().getHours();
  const timeGreeting =
    currentHour >= 4 && currentHour < 12
      ? 'GOOD MORNING, NINJA!'
      : currentHour >= 12 && currentHour < 17
        ? 'GOOD AFTERNOON, NINJA!'
        : currentHour >= 17 && currentHour < 21
          ? 'GOOD EVENING, NINJA!'
          : 'TIME FOR YOUR MISSION!';
  const feelingPrompt =
    currentHour >= 4 && currentHour < 12
      ? 'HOW DO YOU FEEL THIS MORNING?'
      : 'HOW DO YOU FEEL RIGHT NOW?';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.topBadge}>
            <MaterialCommunityIcons
              name={fallbackUsed ? 'shield-alert' : 'trophy-award'}
              size={22}
              color={fallbackUsed ? '#F59E0B' : '#10B981'}
            />
            <Text style={styles.badgeText}>
              {fallbackUsed ? 'ALARM SILENCED' : timeGreeting}
            </Text>
          </View>

          <Text style={styles.title}>{alarmLabel}</Text>

          <View style={styles.streakPill}>
            <Text style={styles.streakText}>
              🔥 {streakDays} {streakDays === 1 ? 'Day' : 'Days'} Wake Streak
            </Text>
          </View>

          <Text style={styles.sectionLabel}>{feelingPrompt}</Text>
          <View style={styles.feelingRow}>
            {FEELINGS.map((f) => {
              const active = selectedFeeling === f.id;
              const currentHour = new Date().getHours();
  const timeGreeting =
    currentHour >= 4 && currentHour < 12
      ? 'GOOD MORNING, NINJA!'
      : currentHour >= 12 && currentHour < 17
        ? 'GOOD AFTERNOON, NINJA!'
        : currentHour >= 17 && currentHour < 21
          ? 'GOOD EVENING, NINJA!'
          : 'TIME FOR YOUR MISSION!';
  const feelingPrompt =
    currentHour >= 4 && currentHour < 12
      ? 'HOW DO YOU FEEL THIS MORNING?'
      : 'HOW DO YOU FEEL RIGHT NOW?';

  return (
                <TouchableOpacity
                  key={f.id}
                  style={[styles.feelingChip, active && styles.feelingChipActive]}
                  onPress={() => void handleSelectFeeling(f)}
                >
                  <Text style={styles.feelingEmoji}>{f.emoji}</Text>
                  <Text style={[styles.feelingLabel, active && { color: '#10B981' }]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {selectedFeeling && (
            <Text style={styles.savedNote}>✓ Logged to NeuroHealth Mind</Text>
          )}

          <View style={styles.actions}>
            {hasLinkedRoutine && onStartRoutine && (
              <TouchableOpacity style={styles.routineBtn} onPress={onStartRoutine}>
                <Ionicons name="play" size={16} color="#070A11" />
                <Text style={styles.routineBtnText}>Start Morning Routine</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={hasLinkedRoutine ? styles.secondaryBtn : styles.routineBtn}
              onPress={onEnterDojo}
            >
              <Text style={hasLinkedRoutine ? styles.secondaryBtnText : styles.routineBtnText}>
                Enter Dojo (+15 XP)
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
    backgroundColor: 'rgba(2,6,23,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    alignItems: 'center',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  topBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badgeText: { color: theme.primary, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  streakPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: theme.warning,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  streakText: { color: theme.warning, fontSize: 13, fontWeight: '800' },
  sectionLabel: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 6,
  },
  feelingRow: { flexDirection: 'row', gap: 8, width: '100%' },
  feelingChip: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 4,
  },
  feelingChipActive: { borderColor: theme.primary, backgroundColor: '#064E3B' },
  feelingEmoji: { fontSize: 22 },
  feelingLabel: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '700' },
  savedNote: { color: theme.primary, fontSize: 11, fontWeight: '700' },
  actions: { width: '100%', gap: 8, marginTop: 8 },
  routineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 13,
  },
  routineBtnText: { color: theme.bg, fontSize: 14, fontWeight: '900' },
  secondaryBtn: {
    backgroundColor: theme.cardBorder,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
});
