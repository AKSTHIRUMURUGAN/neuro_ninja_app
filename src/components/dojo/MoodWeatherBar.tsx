import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useQuickAdd } from '../../context/quickadd-context';
import {
  getTodayMoodWeather,
  revertRoughDayMode,
  setMoodWeather,
  type MoodWeather,
} from '../../services/lifeos/rough-day-service';
import type { NinjaThemeTokens } from '../../constants/theme';

const MOOD_OPTIONS: {
  id: MoodWeather;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'sunny', label: 'Sunny', icon: 'sunny' },
  { id: 'breezy', label: 'Steady', icon: 'partly-sunny' },
  { id: 'cloudy', label: 'Low', icon: 'cloud' },
  { id: 'stormy', label: 'Rough', icon: 'thunderstorm' },
];

export function MoodWeatherBar() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { tPersona } = usePersonalityLanguage();
  const { showToast } = useNinjaAlert();
  const { flashDojoBubble } = useQuickAdd();
  const [mood, setMood] = useState<MoodWeather>('sunny');

  useEffect(() => {
    void getTodayMoodWeather().then(setMood);
  }, []);

  const handleSelect = async (next: MoodWeather) => {
    void Haptics.selectionAsync();
    setMood(next);
    const res = await setMoodWeather(next);

    if (next === 'cloudy' || next === 'stormy') {
      flashDojoBubble(tPersona('miss.habit'), 4000);
      showToast({
        title: res.movedCount > 0 ? `Gentle Day: Top ${res.keptCount} kept` : 'Gentle Day Active',
        message:
          res.movedCount > 0
            ? `Moved ${res.movedCount} tasks to tomorrow. Streak protected!`
            : 'Focus on just 3 small things today. No guilt.',
        type: 'info',
        icon: 'weather-partly-cloudy',
        duration: 5000,
        actionLabel: res.movedCount > 0 ? 'Undo' : undefined,
        onAction:
          res.movedCount > 0
            ? () => {
                setMood('sunny');
                void revertRoughDayMode(res.undoEntries);
              }
            : undefined,
      });
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Mood</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillsRow}
        style={{ flex: 1 }}
      >
        {MOOD_OPTIONS.map((opt) => {
          const active = mood === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              activeOpacity={0.8}
              onPress={() => void handleSelect(opt.id)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Ionicons
                name={opt.icon}
                size={14}
                color={active ? theme.primary : theme.textMuted}
              />
              <Text style={[styles.pillText, active && styles.pillTextActive]} numberOfLines={1}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 12,
      gap: 8,
    },
    label: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.textSecondary,
      flexShrink: 0,
      marginRight: 4,
    },
    pillsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingRight: 2,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: `${theme.bg}AA`,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    pillActive: {
      backgroundColor: `${theme.primary}1F`,
      borderColor: theme.primary,
    },
    pillText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textMuted,
    },
    pillTextActive: {
      color: theme.primary,
      fontWeight: '800',
    },
  });
