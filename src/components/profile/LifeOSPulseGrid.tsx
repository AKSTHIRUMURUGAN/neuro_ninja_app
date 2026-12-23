import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { ProfileSnapshot } from '../../services/profile/profile-snapshot-service';

interface LifeOSPulseGridProps {
  snapshot: ProfileSnapshot;
  onNavigate: (route: string) => void;
}

export function LifeOSPulseGrid({ snapshot, onNavigate }: LifeOSPulseGridProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [hideFinance, setHideFinance] = useState(false);

  const cards = [
    {
      id: 'health',
      label: 'Health & Vitals',
      value: `${snapshot.health.steps.toLocaleString()} steps`,
      sub: `${snapshot.health.activeMinutes}m active · Goal ${Math.round(snapshot.health.goalSteps / 1000)}k`,
      icon: 'heart-outline' as const,
      color: '#10B981',
      route: '/lifeos/vitals',
    },
    {
      id: 'finance',
      label: 'Finance (Month)',
      value: hideFinance
        ? '••••••'
        : `₹${Math.round(snapshot.finance.monthSpend).toLocaleString()}`,
      sub: hideFinance
        ? 'Tap eye to reveal'
        : `${snapshot.finance.txCount} tx · Net ${snapshot.finance.net >= 0 ? '+' : ''}₹${Math.round(snapshot.finance.net).toLocaleString()}`,
      icon: 'wallet-outline' as const,
      color: '#0EA5E9',
      route: '/lifeos/finance',
      isFinance: true,
    },
    {
      id: 'focus',
      label: 'Focus & Detox',
      value: `${snapshot.focus.todayMinutes}m today`,
      sub: `${snapshot.focus.totalMinutes}m total · ${snapshot.focus.currentStreak}d streak`,
      icon: 'timer-outline' as const,
      color: '#EC4899',
      route: '/focus/pomodoro',
    },
    {
      id: 'goals',
      label: 'Habits & Goals',
      value: `${snapshot.goals.activeCount} goals`,
      sub: `${snapshot.habits.active} habits · ${snapshot.goals.avgProgress}% avg`,
      icon: 'flag-outline' as const,
      color: '#F59E0B',
      route: '/lifeos/goals',
    },
    {
      id: 'dreams',
      label: 'Bucket & Manifest',
      value: `${snapshot.dreams.bucketAchieved}/${snapshot.dreams.bucketTotal} lived`,
      sub: `Ritual ${Math.min(18, snapshot.dreams.manifestRitualToday)}/18 today`,
      icon: 'sparkles-outline' as const,
      color: '#8B5CF6',
      route: '/lifeos/bucket-list',
    },
    {
      id: 'arena',
      label: 'Arena & Chess',
      value: `${snapshot.arena.chessElo} Elo`,
      sub: `Lv.${snapshot.arena.chessUnlockedLevel} · ${snapshot.arena.chessDailyStreak}d streak`,
      icon: 'trophy-outline' as const,
      color: '#F97316',
      route: '/lifeos/arena',
    },
  ];

  return (
    <View style={styles.grid}>
      {cards.map((c) => (
        <TouchableOpacity
          key={c.id}
          style={styles.card}
          activeOpacity={0.85}
          onPress={() => onNavigate(c.route)}
        >
          <View style={styles.topRow}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: hexToRgba(c.color, theme.isDark ? 0.22 : 0.12) },
              ]}
            >
              <Ionicons name={c.icon} size={16} color={c.color} />
            </View>
            {c.isFinance ? (
              <TouchableOpacity
                hitSlop={8}
                onPress={() => setHideFinance((prev) => !prev)}
              >
                <Ionicons
                  name={hideFinance ? 'eye-off-outline' : 'eye-outline'}
                  size={16}
                  color={theme.textMuted}
                />
              </TouchableOpacity>
            ) : (
              <Ionicons name="chevron-forward" size={14} color={theme.textMuted} />
            )}
          </View>
          <Text style={styles.label}>{c.label}</Text>
          <Text style={styles.value} numberOfLines={1}>
            {c.value}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {c.sub}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    card: {
      width: '48.4%',
      flexGrow: 1,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 13,
      gap: 4,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    iconCircle: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: { fontSize: 10.5, fontWeight: '700', color: theme.textMuted },
    value: { fontSize: 15.5, fontWeight: '900', color: theme.textPrimary },
    sub: { fontSize: 10.5, fontWeight: '600', color: theme.textSecondary },
  });
