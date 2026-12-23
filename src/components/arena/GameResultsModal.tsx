import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface GameResultsModalProps {
  visible: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  score: number;
  stars: number; // 0, 1, 2, or 3
  coinsEarned: number;
  xpEarned: number;
  durationSeconds: number;
  onPlayAgain: () => void;
  onExit: () => void;
  title: string;
  subtitle?: string;
  shareText?: string;
}

export function GameResultsModal({
  visible,
  outcome = 'win',
  score,
  stars,
  coinsEarned,
  xpEarned,
  durationSeconds,
  onPlayAgain,
  onExit,
  title,
  subtitle,
  shareText,
}: GameResultsModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const effectiveStars = outcome === 'loss' ? 0 : stars;
  const headerTitle =
    outcome === 'loss' ? 'ROUND ENDED' : outcome === 'draw' ? 'DRAW MATCH!' : 'VICTORY!';
  const headerIcon =
    outcome === 'loss' ? 'close-circle' : outcome === 'draw' ? 'swap-horizontal' : 'trophy';
  const headerColor =
    outcome === 'loss' ? '#EF4444' : outcome === 'draw' ? '#38BDF8' : '#F59E0B';
  const headerBg =
    outcome === 'loss'
      ? 'rgba(239, 68, 68, 0.14)'
      : outcome === 'draw'
        ? 'rgba(56, 189, 248, 0.14)'
        : 'rgba(245, 158, 11, 0.15)';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header Trophy Banner */}
          <View style={[styles.headerBadge, { backgroundColor: headerBg, borderColor: headerColor }]}>
            <Ionicons name={headerIcon} size={32} color={headerColor} />
          </View>

          <Text style={[styles.congratsTitle, outcome === 'loss' && { color: '#F87171' }]}>
            {headerTitle}
          </Text>
          <Text style={styles.gameSubtitle}>{title}</Text>
          {subtitle ? (
            <Text style={{ color: '#94A3B8', fontSize: 12, fontWeight: '700', marginBottom: 10, textAlign: 'center' }}>
              {subtitle}
            </Text>
          ) : null}

          {/* Star Rating Display */}
          <View style={styles.starsRow}>
            {[1, 2, 3].map(s => (
              <Ionicons
                key={s}
                name={s <= effectiveStars ? 'star' : 'star-outline'}
                size={34}
                color={s <= effectiveStars ? '#F59E0B' : '#334155'}
                style={styles.starIcon}
              />
            ))}
          </View>

          {/* Metric Highlights */}
          <View style={styles.metricGrid}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>SCORE</Text>
              <Text style={[styles.metricVal, { color: '#F59E0B' }]}>{score}</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>TIME</Text>
              <Text style={styles.metricVal}>{durationSeconds}s</Text>
            </View>
          </View>

          {/* Rewards Banner */}
          <View style={styles.rewardsBox}>
            <View style={styles.rewardItem}>
              <Text style={styles.rewardIcon}>🪙</Text>
              <Text style={styles.rewardText}>+{coinsEarned} Focus Coins</Text>
            </View>
            <View style={styles.rewardDivider} />
            <View style={styles.rewardItem}>
              <Text style={styles.rewardIcon}>🥋</Text>
              <Text style={styles.rewardText}>+{xpEarned} Karma XP</Text>
            </View>
          </View>

          {shareText ? (
            <TouchableOpacity
              style={{ width: '100%', paddingVertical: 10, borderRadius: 10, backgroundColor: theme.surfaceElevated, alignItems: 'center', marginBottom: 10 }}
              onPress={() => void Share.share({ message: shareText })}
            >
              <Text style={{ color: '#38BDF8', fontWeight: '800', fontSize: 13 }}>Share Result Grid</Text>
            </TouchableOpacity>
          ) : null}

          {/* Action Buttons */}
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onExit} activeOpacity={0.75}>
              <Text style={styles.secondaryBtnText}>Arena Hub</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.primaryBtn} onPress={onPlayAgain} activeOpacity={0.85}>
              <Ionicons name="play" size={18} color={theme.primaryText} style={{ marginRight: 6 }} />
              <Text style={styles.primaryBtnText}>Play Again</Text>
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
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    backgroundColor: theme.bg,
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    shadowColor: theme.isDark ? '#000' : theme.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: theme.isDark ? 0.45 : 0.16,
    shadowRadius: 24,
    elevation: 16,
  },
  headerBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  congratsTitle: {
    color: theme.textPrimary,
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  gameSubtitle: {
    color: theme.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
    marginBottom: 16,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  starIcon: {
    marginHorizontal: 4,
  },
  metricGrid: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
    marginBottom: 16,
  },
  metricCell: {
    flex: 1,
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  metricLabel: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  metricVal: {
    color: theme.textPrimary,
    fontSize: 20,
    fontWeight: '900',
  },
  rewardsBox: {
    width: '100%',
    backgroundColor: theme.primarySoft,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 20,
  },
  rewardItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rewardIcon: {
    fontSize: 18,
    marginRight: 6,
  },
  rewardText: {
    color: theme.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  rewardDivider: {
    width: 1,
    height: 24,
    backgroundColor: theme.cardBorder,
  },
  btnRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  primaryBtn: {
    flex: 1.4,
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: theme.primaryText,
    fontSize: 14,
    fontWeight: '900',
  },
});
