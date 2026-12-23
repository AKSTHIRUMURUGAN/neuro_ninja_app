import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface GameHUDProps {
  score: number;
  timeLeft: number;
  timerMode?: 'countdown' | 'stopwatch';
  combo?: number;
  onPause?: () => void;
  onRestart?: () => void;
  onHint?: () => void;
  title: string;
  accentColor?: string;
  level?: number;
  mistakes?: number;
  maxMistakes?: number;
}

export function GameHUD({
  score,
  timeLeft,
  timerMode = 'countdown',
  combo = 1,
  onPause,
  onRestart,
  onHint,
  title,
  accentColor,
  level,
  mistakes = 0,
  maxMistakes,
}: GameHUDProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const accent = accentColor ?? theme.primary;
  const minutes = Math.floor(Math.max(0, timeLeft) / 60);
  const seconds = Math.max(0, timeLeft) % 60;
  const timeFormatted = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  const isLowTime = timerMode === 'countdown' && timeLeft <= 15 && timeLeft > 0;
  const dangerColor = '#E15B64';
  const goldColor = '#E09F3E';

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View
          style={[
            styles.titleBadge,
            {
              borderColor: hexToRgba(accent, 0.35),
              backgroundColor: hexToRgba(accent, theme.isDark ? 0.18 : 0.12),
            },
          ]}
        >
          <Text style={[styles.titleText, { color: accent }]} numberOfLines={1}>
            {title}
            {level ? ` · Lv.${level}` : ''}
          </Text>
        </View>

        <View style={styles.controlsRow}>
          {maxMistakes !== undefined && maxMistakes > 0 && (
            <View style={styles.heartsRow}>
              {Array.from({ length: maxMistakes }, (_, i) => {
                const alive = i < maxMistakes - mistakes;
                return (
                  <Ionicons
                    key={i}
                    name={alive ? 'heart' : 'heart-outline'}
                    size={15}
                    color={alive ? dangerColor : theme.textMuted}
                  />
                );
              })}
            </View>
          )}
          {onHint && (
            <TouchableOpacity style={styles.iconBtn} onPress={onHint} activeOpacity={0.75}>
              <Ionicons name="bulb-outline" size={18} color={goldColor} />
            </TouchableOpacity>
          )}
          {onRestart && (
            <TouchableOpacity style={styles.iconBtn} onPress={onRestart} activeOpacity={0.75}>
              <Ionicons name="refresh" size={18} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
          {onPause && (
            <TouchableOpacity style={styles.iconBtn} onPress={onPause} activeOpacity={0.75}>
              <Ionicons name="pause" size={18} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.statsRow}>
        {/* Timer Pill */}
        <View
          style={[
            styles.statBox,
            isLowTime && {
              borderColor: hexToRgba(dangerColor, 0.45),
              backgroundColor: hexToRgba(dangerColor, theme.isDark ? 0.16 : 0.08),
            },
          ]}
        >
          <Ionicons
            name="timer-outline"
            size={16}
            color={isLowTime ? dangerColor : theme.info ?? accent}
          />
          <View>
            <Text style={styles.statLabel}>{timerMode === 'stopwatch' ? 'TIME' : 'LEFT'}</Text>
            <Text
              style={[
                styles.statValue,
                { color: isLowTime ? dangerColor : theme.textPrimary },
              ]}
            >
              {timeFormatted}
            </Text>
          </View>
        </View>

        {/* Score Pill */}
        <View style={styles.statBox}>
          <Ionicons name="trophy-outline" size={16} color={goldColor} />
          <View>
            <Text style={styles.statLabel}>SCORE</Text>
            <Text style={[styles.statValue, { color: goldColor }]}>{score}</Text>
          </View>
        </View>

        {/* Combo Pill */}
        <View
          style={[
            styles.statBox,
            combo >= 3 && {
              borderColor: hexToRgba(accent, 0.45),
              backgroundColor: hexToRgba(accent, theme.isDark ? 0.16 : 0.1),
            },
          ]}
        >
          <Ionicons
            name={combo >= 3 ? 'flame' : 'flash-outline'}
            size={16}
            color={accent}
          />
          <View>
            <Text style={styles.statLabel}>COMBO</Text>
            <Text style={[styles.statValue, { color: accent }]}>{combo}x</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: {
      width: '100%',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 10,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    titleBadge: {
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1,
      flexShrink: 1,
    },
    titleText: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    controlsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    heartsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    iconBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    statBox: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      backgroundColor: theme.surface,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    statLabel: {
      fontSize: 8.5,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: theme.textMuted,
    },
    statValue: {
      fontSize: 14,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
    },
  });
