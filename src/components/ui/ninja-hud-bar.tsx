import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { NINJA_EMOJIS, UI_GAME_ICONS } from '../../assets/game-asset-registry';
import { NinjaPalette } from '../../constants/theme';
import { unifiedGamificationEngine } from '../../services/gamification/unified-gamification-engine';
import type { PlayerRpgState } from '../../services/gamification/gamification-types';
import { walletService } from '../../services/wallet/wallet-service';
import type { WalletBalance } from '../../services/wallet/wallet-types';
import { NinjaPressable } from './ninja-pressable';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface NinjaHudBarProps {
  compact?: boolean;
}

export function NinjaHudBar({ compact = false }: NinjaHudBarProps) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [player, setPlayer] = useState<PlayerRpgState | null>(null);
  const [balance, setBalance] = useState<WalletBalance | null>(null);

  const loadHud = useCallback(() => {
    let active = true;
    Promise.all([
      unifiedGamificationEngine.getPlayerRpgState(),
      walletService.getBalance(),
    ])
      .then(([p, b]) => {
        if (active) {
          setPlayer(p);
          setBalance(b);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(loadHud);

  const level = player?.playerLevel ?? 1;
  const currentXp = player?.currentXp ?? 0;
  const nextXp = Math.max(1, player?.xpToNextLevel ?? 100);
  const xpPct = Math.min(100, Math.round((currentXp / nextXp) * 100));
  const coins = balance?.coins ?? 0;
  const stones = player?.castleStone ?? 0;

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      {/* Left: Clickable Shinobi Profile Card */}
      <NinjaPressable
        style={styles.profilePill}
        onPress={() => router.push('/lifeos/profile' as any)}
        accessibilityLabel="Open Shinobi Profile"
      >
        <View style={styles.avatarWrap}>
          <Image source={NINJA_EMOJIS[0]} style={styles.avatarImg} resizeMode="contain" />
          <View style={styles.levelBadge}>
            <Text style={styles.levelBadgeText}>{level}</Text>
          </View>
        </View>
        <View style={styles.profileMeta}>
          <Text style={styles.rankTitle} numberOfLines={1}>
            {player?.equippedTitle || balance?.ninjaRank || 'Dojo Initiate'}
          </Text>
          <View style={styles.xpRow}>
            <View style={styles.xpTrack}>
              <View style={[styles.xpFill, { width: `${xpPct}%` }]} />
            </View>
            <Text style={styles.xpText}>
              {currentXp}/{nextXp}
            </Text>
          </View>
        </View>
      </NinjaPressable>

      {/* Right: Coins -> Wallet, Stones -> Citadel, Bosses -> Villains */}
      <View style={styles.metricsRow}>
        <NinjaPressable
          style={styles.metricPill}
          onPress={() => router.push('/lifeos/wallet' as any)}
          accessibilityLabel="Open Focus Wallet"
        >
          <Image source={UI_GAME_ICONS.res_gold} style={styles.metricIcon} resizeMode="contain" />
          <Text style={styles.metricVal}>{coins}</Text>
        </NinjaPressable>

        <NinjaPressable
          style={styles.metricPill}
          onPress={() => router.push('/lifeos/castle' as any)}
          accessibilityLabel="Open Ninja Citadel"
        >
          <Image source={UI_GAME_ICONS.res_stone} style={styles.metricIcon} resizeMode="contain" />
          <Text style={styles.metricVal}>{stones}</Text>
        </NinjaPressable>

        <NinjaPressable
          style={[styles.metricPill, styles.bossPill]}
          onPress={() => router.push('/lifeos/villains' as any)}
          accessibilityLabel="Open Boss Battles"
        >
          <MaterialCommunityIcons name="sword-cross" size={14} color={NinjaPalette.emerald} />
        </NinjaPressable>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 14,
  },
  containerCompact: {
    marginBottom: 10,
  },
  profilePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  avatarWrap: {
    position: 'relative',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1.5,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  levelBadge: {
    position: 'absolute',
    bottom: -3,
    right: -4,
    backgroundColor: theme.primary,
    borderRadius: 7,
    minWidth: 16,
    height: 15,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.bgAlt,
  },
  levelBadgeText: {
    color: '#06120E',
    fontSize: 9,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  profileMeta: {
    flex: 1,
    minWidth: 0,
  },
  rankTitle: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 3,
  },
  xpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  xpTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.surfaceElevated,
    overflow: 'hidden',
  },
  xpFill: {
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.primary,
  },
  xpText: {
    color: theme.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  bossPill: {
    borderColor: theme.primaryGlow,
    backgroundColor: theme.primarySoft,
  },
  metricIcon: {
    width: 14,
    height: 14,
  },
  metricVal: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
