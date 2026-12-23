import React from 'react';
import { Modal, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface VersusPlayerSummary {
  name: string;
  score: number;
  durationSeconds?: number;
  color: string;
  isLocal?: boolean;
}

interface VersusResultsModalProps {
  visible: boolean;
  gameTitle: string;
  leftPlayer: VersusPlayerSummary;
  rightPlayer: VersusPlayerSummary;
  xpEarned?: number;
  coinsEarned?: number;
  rematchPending?: boolean;
  onRematch?: () => void;
  onExit: () => void;
}

export function VersusResultsModal({
  visible,
  gameTitle,
  leftPlayer,
  rightPlayer,
  xpEarned = 25,
  coinsEarned = 15,
  rematchPending = false,
  onRematch,
  onExit,
}: VersusResultsModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const isDraw = leftPlayer.score === rightPlayer.score;
  const leftWon = leftPlayer.score > rightPlayer.score;
  const winnerName = isDraw ? 'Draw Match!' : leftWon ? `${leftPlayer.name} Wins!` : `${rightPlayer.name} Wins!`;
  const diff = Math.abs(leftPlayer.score - rightPlayer.score);

  const localLost = Boolean(leftPlayer.isLocal && !isDraw && !leftWon);
  const bannerEmoji = isDraw ? '🤝' : localLost ? '⚔️' : '🏆';
  const bannerColor = isDraw ? '#38BDF8' : localLost ? '#F87171' : '#F59E0B';

  const handleShare = async () => {
    await Share.share({
      message: `NeuroNinja Arena — ${gameTitle}\n${leftPlayer.name}: ${leftPlayer.score} pts vs ${rightPlayer.name}: ${rightPlayer.score} pts\nResult: ${winnerName}`,
    }).catch(() => {});
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={[styles.badgeCircle, { borderColor: bannerColor }]}>
            <Text style={styles.bigEmoji}>{bannerEmoji}</Text>
          </View>
          <Text style={[styles.outcomeTitle, { color: bannerColor }]}>{winnerName}</Text>
          <Text style={styles.subtitle}>
            {gameTitle} · {isDraw ? 'Exact Tie!' : `Won by ${diff} pts`}
          </Text>

          {/* Split Podium Comparison */}
          <View style={styles.splitRow}>
            {[
              { p: leftPlayer, won: !isDraw && leftWon },
              { p: rightPlayer, won: !isDraw && !leftWon },
            ].map(({ p, won }, idx) => (
              <View
                key={idx}
                style={[
                  styles.playerCard,
                  { borderColor: won ? p.color : theme.cardBorder },
                  won && { backgroundColor: 'rgba(16, 185, 129, 0.08)' },
                ]}
              >
                <Text style={styles.crown}>{won ? '👑 WINNER' : isDraw ? '🤝 TIE' : 'CHALLENGER'}</Text>
                <Text style={styles.pName} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={[styles.pScore, { color: p.color }]}>{p.score}</Text>
                <Text style={styles.pMeta}>
                  {p.durationSeconds !== undefined ? `${p.durationSeconds}s` : 'pts'}
                </Text>
              </View>
            ))}
          </View>

          {/* Rewards Strip */}
          <View style={styles.rewardsBox}>
            <Text style={styles.rewardText}>🪙 +{coinsEarned} Coins</Text>
            <View style={styles.divider} />
            <Text style={styles.rewardText}>🥋 +{xpEarned} Karma XP</Text>
          </View>

          {rematchPending && (
            <Text style={styles.rematchHint}>⚡ Opponent wants a rematch!</Text>
          )}

          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.shareBtn} onPress={() => void handleShare()}>
              <Ionicons name="share-outline" size={18} color="#38BDF8" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.exitBtn} onPress={onExit}>
              <Text style={styles.exitText}>Arena Hub</Text>
            </TouchableOpacity>
            {onRematch && (
              <TouchableOpacity style={styles.rematchBtn} onPress={onRematch}>
                <Ionicons name="refresh" size={16} color={theme.primaryText} />
                <Text style={styles.rematchText}>Rematch</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.86)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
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
  badgeCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: theme.tabBarBg,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigEmoji: { fontSize: 32 },
  outcomeTitle: { fontSize: 22, fontWeight: '900', textAlign: 'center' },
  subtitle: { fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginTop: -4 },
  splitRow: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
  playerCard: {
    flex: 1,
    backgroundColor: theme.tabBarBg,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 3,
  },
  crown: { fontSize: 9.5, fontWeight: '900', color: theme.warning, letterSpacing: 0.8 },
  pName: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
  pScore: { fontSize: 24, fontWeight: '900' },
  pMeta: { fontSize: 11, color: theme.textMuted, fontWeight: '700' },
  rewardsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: theme.tabBarBg,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    width: '100%',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  rewardText: { fontSize: 12.5, fontWeight: '800', color: theme.textPrimary },
  divider: { width: 1, height: 14, backgroundColor: '#334155' },
  rematchHint: { fontSize: 12, fontWeight: '800', color: theme.primary },
  btnRow: { flexDirection: 'row', gap: 8, width: '100%', marginTop: 4 },
  shareBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitText: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
  rematchBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: theme.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  rematchText: { fontSize: 13.5, fontWeight: '900', color: theme.bg },
});
