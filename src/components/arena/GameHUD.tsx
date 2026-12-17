import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface GameHUDProps {
  score: number;
  timeLeft: number;
  timerMode?: 'countdown' | 'stopwatch';
  combo?: number;
  onPause?: () => void;
  onRestart?: () => void;
  title: string;
  accentColor?: string;
}

export function GameHUD({
  score,
  timeLeft,
  timerMode = 'countdown',
  combo = 1,
  onPause,
  onRestart,
  title,
  accentColor = '#00E699',
}: GameHUDProps) {
  const styles = useThemedStyles(createStyles);
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const timeFormatted = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;

  const isLowTime = timerMode === 'countdown' && timeLeft <= 15;

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={[styles.titleBadge, { borderColor: `${accentColor}55`, backgroundColor: `${accentColor}1E` }]}>
          <Text style={[styles.titleText, { color: accentColor }]}>{title}</Text>
        </View>

        <View style={styles.controlsRow}>
          {onRestart && (
            <TouchableOpacity style={styles.iconBtn} onPress={onRestart} activeOpacity={0.7}>
              <Ionicons name="refresh" size={20} color="#94A3B8" />
            </TouchableOpacity>
          )}
          {onPause && (
            <TouchableOpacity style={styles.iconBtn} onPress={onPause} activeOpacity={0.7}>
              <Ionicons name="pause" size={20} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.statsRow}>
        {/* Timer Card */}
        <View style={[styles.statBox, isLowTime && styles.statBoxDanger]}>
          <Ionicons
            name="timer-outline"
            size={18}
            color={isLowTime ? '#EF4444' : '#38BDF8'}
            style={styles.statIcon}
          />
          <View>
            <Text style={styles.statLabel}>{timerMode === 'stopwatch' ? 'ELAPSED' : 'TIME'}</Text>
            <Text style={[styles.statValue, isLowTime && styles.statValueDanger]}>
              {timeFormatted}
            </Text>
          </View>
        </View>

        {/* Score Card */}
        <View style={styles.statBox}>
          <Ionicons name="trophy-outline" size={18} color="#F59E0B" style={styles.statIcon} />
          <View>
            <Text style={styles.statLabel}>SCORE</Text>
            <Text style={[styles.statValue, { color: '#F59E0B' }]}>{score}</Text>
          </View>
        </View>

        {/* Combo Multiplier */}
        <View style={[styles.statBox, combo >= 3 && { borderColor: 'rgba(0, 230, 153, 0.45)', backgroundColor: 'rgba(0, 230, 153, 0.08)' }]}>
          <Ionicons name={combo >= 3 ? 'flame' : 'flash-outline'} size={18} color="#00E699" style={styles.statIcon} />
          <View>
            <Text style={styles.statLabel}>COMBO</Text>
            <Text style={[styles.statValue, { color: '#00E699' }]}>{combo}x</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleBadge: {
    backgroundColor: theme.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
  },
  titleText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.surfaceElevated,
  },
  statBoxDanger: {
    borderColor: 'rgba(239, 68, 68, 0.4)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  statIcon: {
    marginRight: 8,
  },
  statLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  statValue: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statValueDanger: {
    color: theme.danger,
  },
});
