import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';

const STORAGE_KEY = '@nn_cozy_automations_v1';

interface RuleSpec {
  id: 'focus_habit' | 'task_villain' | 'night_rollover';
  title: string;
  subtitle: string;
}

const RULES: RuleSpec[] = [
  {
    id: 'focus_habit',
    title: 'Focus Complete → Deep Work',
    subtitle: 'Auto-log Deep Work habit + +25 XP',
  },
  {
    id: 'task_villain',
    title: 'Task Done → Strike Boss',
    subtitle: 'Deal automatic damage to Daily Villain',
  },
  {
    id: 'night_rollover',
    title: 'Overdue → Gentle Rollover',
    subtitle: 'Move unfinished tasks cleanly to tomorrow',
  },
];

export function CozyAutomationsCard() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({
    focus_habit: true,
    task_villain: true,
    night_rollover: false,
  });

  useEffect(() => {
    void AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        setEnabled((prev) => ({ ...prev, ...parsed }));
      } catch {}
    });
  }, []);

  const toggleRule = (id: string) => {
    void Haptics.selectionAsync();
    setEnabled((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="flash-outline" size={16} color={theme.primary} />
        <Text style={styles.kicker}>COZY AUTOMATIONS</Text>
      </View>
      {RULES.map((rule) => {
        const val = Boolean(enabled[rule.id]);
        return (
          <View key={rule.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{rule.title}</Text>
              <Text style={styles.sub}>{rule.subtitle}</Text>
            </View>
            <Switch
              value={val}
              onValueChange={() => toggleRule(rule.id)}
              thumbColor={val ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.cardBorder, true: `${theme.primary}44` }}
            />
          </View>
        );
      })}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      marginTop: 14,
      borderRadius: 16,
      padding: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 10,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    kicker: {
      fontSize: 10.5,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: theme.primary,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 2,
    },
    title: {
      fontSize: 13,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    sub: {
      fontSize: 11,
      color: theme.textSecondary,
      marginTop: 1,
    },
  });
