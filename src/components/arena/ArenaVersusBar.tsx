import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface ArenaVersusBarProps {
  leftName: string;
  leftScore: number;
  leftColor?: string;
  leftActive?: boolean;
  rightName: string;
  rightScore: number;
  rightColor?: string;
  rightActive?: boolean;
  syncTimeLeftSec?: number | null;
  statusLabel?: string;
}

export function ArenaVersusBar({
  leftName,
  leftScore,
  leftColor = '#10B981',
  leftActive = false,
  rightName,
  rightScore,
  rightColor = '#38BDF8',
  rightActive = false,
  syncTimeLeftSec,
  statusLabel,
}: ArenaVersusBarProps) {
  const styles = useThemedStyles(createStyles);
  const total = Math.max(1, leftScore + rightScore);
  const leftPct = Math.round((leftScore / total) * 100);
  const isNeutral = leftScore === 0 && rightScore === 0;
  const barPct = isNeutral ? 50 : Math.max(12, Math.min(88, leftPct));

  const timeFormatted =
    syncTimeLeftSec !== null && syncTimeLeftSec !== undefined
      ? `${Math.floor(syncTimeLeftSec / 60)}:${String(syncTimeLeftSec % 60).padStart(2, '0')}`
      : null;
  const lowTime = syncTimeLeftSec !== null && syncTimeLeftSec !== undefined && syncTimeLeftSec <= 15;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {/* Left Player */}
        <View style={[styles.playerBox, leftActive && { borderColor: leftColor, backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}>
          <View style={[styles.dot, { backgroundColor: leftColor }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>
              {leftName} {leftActive ? '●' : ''}
            </Text>
            <Text style={[styles.score, { color: leftColor }]}>{leftScore} pts</Text>
          </View>
        </View>

        {/* Center Sync Timer or VS */}
        <View style={[styles.centerPill, lowTime && styles.centerPillDanger]}>
          {timeFormatted ? (
            <>
              <Ionicons name="timer-outline" size={12} color={lowTime ? '#FCA5A5' : '#F8FAFC'} />
              <Text style={[styles.centerTime, lowTime && { color: '#FCA5A5' }]}>{timeFormatted}</Text>
            </>
          ) : (
            <Text style={styles.vsTxt}>{statusLabel || 'VS'}</Text>
          )}
        </View>

        {/* Right Player */}
        <View style={[styles.playerBox, styles.playerBoxRight, rightActive && { borderColor: rightColor, backgroundColor: 'rgba(56, 189, 248, 0.1)' }]}>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={styles.name} numberOfLines={1}>
              {rightActive ? '● ' : ''}{rightName}
            </Text>
            <Text style={[styles.score, { color: rightColor }]}>{rightScore} pts</Text>
          </View>
          <View style={[styles.dot, { backgroundColor: rightColor }]} />
        </View>
      </View>

      {/* Tug-of-War Score Split Bar */}
      <View style={styles.tugTrack}>
        <View style={[styles.tugLeft, { width: `${barPct}%`, backgroundColor: leftColor }]} />
        <View style={[styles.tugRight, { flex: 1, backgroundColor: rightColor }]} />
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  wrap: {
    backgroundColor: theme.tabBarBg,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
    gap: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  playerBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.surface,
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  playerBoxRight: { justifyContent: 'flex-end' },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  name: { fontSize: 11.5, fontWeight: '800', color: theme.textPrimary },
  score: { fontSize: 12.5, fontWeight: '900' },
  centerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  centerPillDanger: { backgroundColor: 'rgba(239, 68, 68, 0.25)', borderWidth: 1, borderColor: theme.danger },
  centerTime: { fontSize: 12.5, fontWeight: '900', color: theme.textPrimary, fontVariant: ['tabular-nums'] },
  vsTxt: { fontSize: 11, fontWeight: '900', color: theme.warning },
  tugTrack: {
    height: 4,
    borderRadius: 99,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: theme.cardBorder,
  },
  tugLeft: { height: '100%' },
  tugRight: { height: '100%' },
});
