import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Dimensions,
  Image,
  Platform,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withRepeat,
  withSpring,
  Easing,
} from 'react-native-reanimated';
import { MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { PlayerChest } from '../../services/gamification/gamification-types';
import { unifiedGamificationEngine } from '../../services/gamification/unified-gamification-engine';
import { gameAudio } from '../../services/audio/game-audio-engine';
import { SpriteSheetAnimator } from './SpriteSheetAnimator';
import {
  COZY_CHEST_TIERS_6,
  COZY_FORGE_ICONS,
  getChestFramesForTier,
  UI_GAME_ICONS,
} from '../../assets/game-asset-registry';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface ChestOpeningModalProps {
  visible: boolean;
  chest: PlayerChest | null;
  onClose: () => void;
  onOpened: () => void;
}

const { width } = Dimensions.get('window');

const CHEST_SPRITES = {
  bamboo: COZY_CHEST_TIERS_6.bamboo.closed,
  sakura: COZY_CHEST_TIERS_6.sakura.closed,
  jade: COZY_CHEST_TIERS_6.jade.closed,
  shadow: COZY_CHEST_TIERS_6.shadow.closed,
  sun: COZY_CHEST_TIERS_6.sun.closed,
  mythic: COZY_CHEST_TIERS_6.mythic.closed,
};

const CHEST_OPENED_SPRITES = {
  bamboo: COZY_CHEST_TIERS_6.bamboo.opened,
  sakura: COZY_CHEST_TIERS_6.sakura.opened,
  jade: COZY_CHEST_TIERS_6.jade.opened,
  shadow: COZY_CHEST_TIERS_6.shadow.opened,
  sun: COZY_CHEST_TIERS_6.sun.opened,
  mythic: COZY_CHEST_TIERS_6.mythic.opened,
};

const COIN_GOLD_IMG = UI_GAME_ICONS.res_gold;

const CHEST_THEMES = {
  bamboo: {
    title: 'Bamboo Novice Chest',
    color: '#10B981',
    glowColor: 'rgba(16, 185, 129, 0.25)',
  },
  sakura: {
    title: 'Sakura Iron Chest',
    color: '#F472B6',
    glowColor: 'rgba(244, 114, 182, 0.30)',
  },
  jade: {
    title: 'Jade Dragon Chest',
    color: '#00E699',
    glowColor: 'rgba(0, 230, 153, 0.35)',
  },
  shadow: {
    title: 'Shadow Shinobi Vault',
    color: '#818CF8',
    glowColor: 'rgba(129, 140, 248, 0.35)',
  },
  sun: {
    title: 'Celestial Sun Chest',
    color: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.38)',
  },
  mythic: {
    title: 'Mythic Akuma Emperor Vault',
    color: '#F59E0B',
    glowColor: 'rgba(245, 158, 11, 0.45)',
  },
};

export default function ChestOpeningModal({
  visible,
  chest,
  onClose,
  onOpened,
}: ChestOpeningModalProps) {
  const styles = useThemedStyles(createStyles);
  const [isOpening, setIsOpening] = useState(false);
  const [loot, setLoot] = useState<PlayerChest['lootSummary'] | null>(null);

  // Reanimated values for chest rumble and light bursts
  const chestShakeX = useSharedValue(0);
  const chestScale = useSharedValue(1);
  const rayRotate = useSharedValue(0);
  const lootScale = useSharedValue(0.5);
  const lootOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => {
        setLoot(null);
        setIsOpening(false);
      }, 0);
      chestScale.set(1);
      chestShakeX.set(0);
      return () => clearTimeout(t);
    }
  }, [visible, chestScale, chestShakeX]);

  const theme = (chest && CHEST_THEMES[chest.tier]) || CHEST_THEMES.bamboo;
  const chestSprite = (chest && CHEST_SPRITES[chest.tier]) || CHEST_SPRITES.bamboo;
  const chestOpenedSprite = (chest && CHEST_OPENED_SPRITES[chest.tier]) || CHEST_OPENED_SPRITES.bamboo;
  const chestFrames = getChestFramesForTier(chest?.tier);

  const handleOpen = async () => {
    if (!chest || isOpening || loot) return;
    setIsOpening(true);

    // Audio & Rumble
    void gameAudio.playChestUnlock();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

    // Chest rumble animation
    chestShakeX.set(
      withRepeat(
        withSequence(
          withTiming(-8, { duration: 40 }),
          withTiming(8, { duration: 40 })
        ),
        10,
        true
      )
    );
    chestScale.set(
      withSequence(
        withTiming(0.9, { duration: 200 }),
        withTiming(1.15, { duration: 400 })
      )
    );

    try {
      const result = await unifiedGamificationEngine.openChest(chest.chestId);

      // Stop rumble
      chestShakeX.set(0);

      // Play reveal sound & coin chime
      void gameAudio.playChestReveal();
      setTimeout(() => {
        void gameAudio.playCoinJingle();
      }, 250);

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setLoot(result);

      // Animate loot reveal
      lootScale.value = withSpring(1, { damping: 12, stiffness: 150 });
      lootOpacity.value = withTiming(1, { duration: 400 });

      // Start spinning rays
      rayRotate.value = withRepeat(
        withTiming(360, { duration: 8000, easing: Easing.linear }),
        -1,
        false
      );
    } catch (e) {
      console.warn('[ChestOpeningModal] open error:', e);
    } finally {
      setIsOpening(false);
    }
  };

  const handleClaim = () => {
    void gameAudio.playCoinJingle();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLoot(null);
    onOpened();
    onClose();
  };

  const chestAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: chestShakeX.value },
      { scale: chestScale.value },
    ],
  }));

  const rayAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rayRotate.value}deg` }],
  }));

  const lootAnimStyle = useAnimatedStyle(() => ({
    opacity: lootOpacity.value,
    transform: [{ scale: lootScale.value }],
  }));

  if (!chest) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, { borderColor: theme.color }]}>
          {/* Header */}
          <Text style={[styles.badge, { color: theme.color }]}>
            {chest.tier.toUpperCase()} TREASURE VAULT
          </Text>
          <Text style={styles.title}>{theme.title}</Text>
          <Text style={styles.subtitle}>Sourced from: {chest.sourceAction}</Text>

          {/* Chest Sprite or Loot Reveal */}
          {!loot ? (
            <View style={styles.chestContainer}>
              <View style={[styles.chestHalo, { backgroundColor: theme.glowColor }]}>
                <Animated.View style={chestAnimStyle}>
                  {isOpening ? (
                    <SpriteSheetAnimator
                      frames={chestFrames}
                      fps={8}
                      loop={false}
                      size={165}
                    />
                  ) : (
                    <Image source={chestSprite} style={styles.chestSprite} resizeMode="contain" />
                  )}
                </Animated.View>
              </View>

              <Text style={styles.instruction}>
                {isOpening ? 'Breaking ninja seal...' : 'Tap below to unlock mystery treasure!'}
              </Text>

              <TouchableOpacity
                style={[styles.openBtn, { backgroundColor: theme.color }]}
                onPress={handleOpen}
                disabled={isOpening}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="key-variant" size={20} color="#070A11" />
                <Text style={styles.openBtnText}>
                  {isOpening ? 'UNLOCKING...' : 'OPEN CHEST'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Animated.View style={[styles.lootContainer, lootAnimStyle]}>
              <View style={[styles.openedHalo, { backgroundColor: theme.glowColor }]}>
                <Image
                  source={chestOpenedSprite}
                  style={{ width: 98, height: 98 }}
                  resizeMode="contain"
                />
              </View>

              <Text style={styles.lootCelebration}>Treasure Claimed</Text>
              <Text style={styles.lootSubtitle}>Added safely to your Realm inventory</Text>

              <View style={styles.lootGrid}>
                <View style={styles.lootTile}>
                  <Image source={COIN_GOLD_IMG} style={styles.coinSprite} resizeMode="contain" />
                  <Text style={styles.lootTileVal}>+{loot.coins}</Text>
                  <Text style={styles.lootTileLbl}>Coins</Text>
                </View>

                <View style={styles.lootTile}>
                  <Image source={UI_GAME_ICONS.res_energy} style={styles.coinSprite} resizeMode="contain" />
                  <Text style={styles.lootTileVal}>+{loot.xp}</Text>
                  <Text style={styles.lootTileLbl}>Karma XP</Text>
                </View>

                <View style={styles.lootTile}>
                  <Image source={COZY_FORGE_ICONS.forge_stone} style={styles.coinSprite} resizeMode="contain" />
                  <Text style={styles.lootTileVal}>+{loot.castleStone}</Text>
                  <Text style={styles.lootTileLbl}>Stone</Text>
                </View>

                {loot.soulShards ? (
                  <View style={styles.lootTile}>
                    <Image source={COZY_FORGE_ICONS.soul_shard} style={styles.coinSprite} resizeMode="contain" />
                    <Text style={styles.lootTileVal}>+{loot.soulShards}</Text>
                    <Text style={styles.lootTileLbl}>Shards</Text>
                  </View>
                ) : null}
              </View>

              {loot.itemTitle ? (
                <View style={styles.specialItemCard}>
                  <FontAwesome5 name="award" size={18} color="#F59E0B" />
                  <Text style={styles.specialItemText}>{loot.itemTitle}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.openBtn, { backgroundColor: theme.color }]}
                onPress={handleClaim}
                activeOpacity={0.85}
              >
                <Text style={styles.openBtnText}>Claim Rewards</Text>
              </TouchableOpacity>
            </Animated.View>
          )}

          {!loot && (
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.7}>
              <Text style={styles.closeBtnText}>Open Later</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    width: width - 40,
    backgroundColor: theme.bg,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 22,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: theme.isDark ? 0.45 : 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  badge: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: theme.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: theme.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  chestContainer: {
    alignItems: 'center',
    width: '100%',
  },
  chestHalo: {
    width: 170,
    height: 170,
    borderRadius: 85,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 14,
  },
  chestSprite: {
    width: 136,
    height: 136,
  },
  instruction: {
    fontSize: 13,
    color: theme.textSecondary,
    marginBottom: 14,
    textAlign: 'center',
  },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    paddingVertical: 14,
    borderRadius: 999,
    marginTop: 8,
  },
  openBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: theme.primaryText,
    letterSpacing: 0.4,
  },
  closeBtn: {
    marginTop: 12,
    padding: 8,
  },
  closeBtnText: {
    color: theme.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  lootContainer: {
    width: '100%',
    alignItems: 'center',
    position: 'relative',
  },
  openedHalo: {
    width: 124,
    height: 124,
    borderRadius: 62,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  lootCelebration: {
    fontSize: 20,
    fontWeight: '900',
    color: theme.textPrimary,
  },
  lootSubtitle: {
    fontSize: 12.5,
    color: theme.textSecondary,
    marginTop: 2,
    marginBottom: 14,
  },
  lootGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    width: '100%',
    marginBottom: 8,
    justifyContent: 'center',
  },
  lootTile: {
    width: '47%',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 20,
    paddingVertical: 12,
    gap: 2,
  },
  coinSprite: {
    width: 30,
    height: 30,
    marginBottom: 2,
  },
  lootTileVal: {
    color: theme.textPrimary,
    fontSize: 17,
    fontWeight: '900',
  },
  lootTileLbl: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  specialItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderColor: theme.warning,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 18,
    width: '100%',
    marginVertical: 8,
  },
  specialItemText: {
    color: theme.warning,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
});
