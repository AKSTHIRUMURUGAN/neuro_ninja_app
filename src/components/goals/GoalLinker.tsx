import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface LinkableOption {
  id: string;
  label: string;
}

type LinkTab = 'habits' | 'tasks' | 'challenges';

interface GoalLinkerProps {
  habits: LinkableOption[];
  tasks: LinkableOption[];
  challenges: LinkableOption[];
  linkedHabits: string[];
  linkedTasks: string[];
  linkedChallenges: string[];
  onChangeHabits: (ids: string[]) => void;
  onChangeTasks: (ids: string[]) => void;
  onChangeChallenges: (ids: string[]) => void;
}

export function GoalLinker({
  habits,
  tasks,
  challenges,
  linkedHabits,
  linkedTasks,
  linkedChallenges,
  onChangeHabits,
  onChangeTasks,
  onChangeChallenges,
}: GoalLinkerProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [tab, setTab] = useState<LinkTab>('habits');

  const options =
    tab === 'habits' ? habits : tab === 'tasks' ? tasks : challenges;
  const selected =
    tab === 'habits'
      ? linkedHabits
      : tab === 'tasks'
        ? linkedTasks
        : linkedChallenges;
  const onChange =
    tab === 'habits'
      ? onChangeHabits
      : tab === 'tasks'
        ? onChangeTasks
        : onChangeChallenges;

  const toggle = (id: string) => {
    onChange(
      selected.includes(id)
        ? selected.filter((x) => x !== id)
        : [...selected, id]
    );
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>LINK SUPPORTING ITEMS (OPTIONAL)</Text>

      <View style={styles.tabRow}>
        {(
          [
            { id: 'habits', label: 'Habits', count: linkedHabits.length, icon: 'repeat-outline' },
            { id: 'tasks', label: 'Tasks', count: linkedTasks.length, icon: 'checkbox-outline' },
            { id: 'challenges', label: 'Challenges', count: linkedChallenges.length, icon: 'flame-outline' },
          ] as { id: LinkTab; label: string; count: number; icon: keyof typeof Ionicons.glyphMap }[]
        ).map((t) => {
          const active = tab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={[styles.tabPill, active && styles.tabPillActive]}
              onPress={() => setTab(t.id)}
            >
              <Ionicons
                name={t.icon}
                size={12}
                color={active ? theme.primaryText : theme.textSecondary}
              />
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {t.label}
                {t.count > 0 ? ` (${t.count})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {options.length === 0 ? (
        <Text style={styles.emptyText}>No {tab} available to link yet.</Text>
      ) : (
        <View style={styles.chipsWrap}>
          {options.slice(0, 14).map((opt) => {
            const active = selected.includes(opt.id);
            return (
              <TouchableOpacity
                key={opt.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => toggle(opt.id)}
              >
                <Ionicons
                  name={active ? 'checkmark-circle' : 'add-circle-outline'}
                  size={13}
                  color={active ? theme.primary : theme.textMuted}
                />
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                  numberOfLines={1}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: { gap: 8, marginTop: 2 },
    label: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    tabRow: { flexDirection: 'row', gap: 6 },
    tabPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    tabPillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    tabText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    tabTextActive: { color: theme.primaryText, fontWeight: '800' },
    chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      maxWidth: '100%',
    },
    chipActive: {
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.2 : 0.12),
      borderColor: theme.primary,
    },
    chipText: { fontSize: 11.5, fontWeight: '600', color: theme.textSecondary, flexShrink: 1 },
    chipTextActive: { color: theme.primary, fontWeight: '800' },
    emptyText: { fontSize: 11.5, color: theme.textMuted, fontStyle: 'italic' },
  });
