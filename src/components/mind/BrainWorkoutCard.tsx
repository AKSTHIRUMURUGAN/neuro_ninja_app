import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  getDailyBrainWorkout,
  type MoodQuadrant,
} from '../../services/health/mind-catalog';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyGlassCard } from '../ui/CozyGlassKit';

interface BrainWorkoutCardProps {
  quadrant?: MoodQuadrant | null;
  onLaunchGame: (slug: string) => void;
  onOpenArena: () => void;
}

export function BrainWorkoutCard({
  quadrant,
  onLaunchGame,
  onOpenArena,
}: BrainWorkoutCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const games = getDailyBrainWorkout(quadrant);
  const isGentle = quadrant === 'charged' || quadrant === 'heavy';

  return (
    <CozyGlassCard moduleColor="#818CF8" style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>
            {isGentle ? 'GENTLE COGNITIVE RESET' : 'DAILY 3-GAME BRAIN WORKOUT'}
          </Text>
          <Text style={styles.title}>
            {isGentle ? 'Soft visual clarity' : 'Sharpen focus & memory'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.allBtn}
          onPress={() => {
            void Haptics.selectionAsync();
            onOpenArena();
          }}
        >
          <Text style={styles.allBtnText}>All 32+</Text>
          <Ionicons name="chevron-forward" size={13} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      <View style={styles.gamesCol}>
        {games.map((g, idx) => (
          <TouchableOpacity
            key={g.slug}
            activeOpacity={0.82}
            style={styles.gameRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onLaunchGame(g.slug);
            }}
          >
            <View
              style={[
                styles.iconBox,
                { backgroundColor: hexToRgba(g.color, theme.isDark ? 0.22 : 0.16) },
              ]}
            >
              <Ionicons name={g.icon as any} size={18} color={g.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gameTitle}>
                {idx + 1}. {g.title}
              </Text>
              <Text style={styles.gameSub}>
                {g.skill} · {g.duration}
              </Text>
            </View>
            <View style={styles.playPill}>
              <Ionicons name="play" size={12} color={theme.primary} />
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </CozyGlassCard>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      padding: 16,
      gap: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    kicker: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: '#818CF8',
    },
    title: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.textPrimary,
      marginTop: 2,
    },
    allBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    allBtnText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    gamesCol: {
      gap: 8,
    },
    gameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      padding: 10,
      borderRadius: 16,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gameTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    gameSub: {
      fontSize: 11.5,
      color: theme.textSecondary,
      marginTop: 1,
    },
    playPill: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: hexToRgba(theme.primary, 0.14),
    },
  });
