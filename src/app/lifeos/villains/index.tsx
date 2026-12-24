import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Image,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { villainEngine } from '../../../services/villains/villain-engine';
import { unifiedGamificationEngine } from '../../../services/gamification/unified-gamification-engine';
import { gameAudio } from '../../../services/audio/game-audio-engine';
import { BattleArenaView } from '../../../components/gamification/BattleArenaView';
import { LevelUpCelebrationModal } from '../../../components/gamification/LevelUpCelebrationModal';
import { getStoryChapterForLevel, UI_GAME_ICONS, getBossMasterSprite } from '../../../assets/game-asset-registry';
import { COZY_BOSS_LIST } from '../../../assets/cozy-boss-registry';
import { SpriteSheetAnimator } from '../../../components/gamification/SpriteSheetAnimator';
import { ShinobiRealmNav } from '../../../components/gamification/ShinobiRealmNav';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { COZY_DETAIL_ICONS } from '../../../constants/cozy-icons';
import type { PlayerChest } from '../../../services/gamification/gamification-types';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import type {
  DailyVillain,
  WeeklyVillain,
  CombatLog,
  PlayerRpgProfile,
  BestiaryEntry,
} from '../../../services/villains/villain-types';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function VillainsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({
    fallbackRoute: '/focus/ghost-launcher',
  });
  const router = useRouter();
  const { showToast } = useNinjaAlert();

  const [activeTab, setActiveTab] = useState<'daily' | 'weekly' | 'bestiary' | 'profile' | 'logs'>('daily');
  const [previewBossId, setPreviewBossId] = useState<string | null>(null);
  const [staminaInfo, setStaminaInfo] = useState<{ stamina: number; maxStamina: number }>({
    stamina: 50,
    maxStamina: 100,
  });
  const [daily, setDaily] = useState<DailyVillain | null>(null);
  const [weekly, setWeekly] = useState<WeeklyVillain | null>(null);
  const [player, setPlayer] = useState<PlayerRpgProfile | null>(null);
  const [logs, setLogs] = useState<CombatLog[]>([]);
  const [bestiary, setBestiary] = useState<BestiaryEntry[]>([]);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [victoryModal, setVictoryModal] = useState<{
    visible: boolean;
    bossName: string;
    coins: number;
    xp: number;
    isWeekly: boolean;
  }>({ visible: false, bossName: '', coins: 0, xp: 0, isWeekly: false });
  const [levelUpData, setLevelUpData] = useState<{
    visible: boolean;
    newLevel: number;
    ninjaBelt: string;
    chestAwarded?: PlayerChest;
  }>({ visible: false, newLevel: 1, ninjaBelt: 'White Belt' });

  const loadVillainData = useCallback(async () => {
    try {
      const [d, w, p, l, b, rpg] = await Promise.all([
        villainEngine.getActiveDailyVillain(),
        villainEngine.getActiveWeeklyVillain(),
        villainEngine.getPlayerRpgProfile(),
        villainEngine.getCombatLogs(30),
        villainEngine.getVanquishedBestiary(),
        unifiedGamificationEngine.getPlayerRpgState(),
      ]);
      setDaily(d);
      setWeekly(w);
      setPlayer(p);
      setLogs(l);
      setBestiary(b);
      setStaminaInfo({ stamina: rpg.stamina, maxStamina: rpg.maxStamina });
    } catch (e) {
      console.warn('[VillainsScreen] Load error:', e);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadVillainData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadVillainData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadVillainData();
    setRefreshing(false);
  };

  const handleDirectAttack = async (damage: number, isCrit: boolean) => {
    try {
      const stamRes = await unifiedGamificationEngine.consumeStaminaForStrike(15);
      if (!stamRes.ok) {
        showToast({
          title: 'Low Strike Stamina ⚡',
          message: stamRes.message || 'Complete a Focus, Habit, Task, or Finance action to recharge.',
          type: 'warning',
          icon: 'flash-off',
        });
        return;
      }
      setStaminaInfo({ stamina: stamRes.stamina, maxStamina: stamRes.maxStamina });
      const baseDmg = Math.max(1, Math.round(damage / (player?.equippedWeapon.multiplier || 1)));
      const res = await unifiedGamificationEngine.dealActionDamage(
        'pomodoro',
        baseDmg,
        isCrit ? 'Shinobi Critical Slash' : 'Shinobi Katana Strike'
      );
      if (res.dailyDefeated || res.weeklyDefeated) {
        void gameAudio.playBossDeath();
        void gameAudio.playFanfare();
        setVictoryModal({
          visible: true,
          bossName: res.weeklyDefeated ? weekly?.name || 'Raid Titan' : daily?.name || 'Daily Villain',
          coins: res.coinsEarned,
          xp: res.xpEarned,
          isWeekly: res.weeklyDefeated,
        });
      }
      if (res.leveledUp && res.newLevel) {
        const updatedRpg = await unifiedGamificationEngine.getPlayerRpgState();
        setLevelUpData({
          visible: true,
          newLevel: res.newLevel,
          ninjaBelt: updatedRpg.ninjaBelt,
          chestAwarded: res.chestAwarded,
        });
      }
      await loadVillainData();
    } catch (e) {
      console.warn('[VillainsScreen] Attack error:', e);
    }
  };

  const dailyHpPercent =
    daily && daily.maxHp > 0
      ? Math.max(0, Math.min(100, Math.round((daily.currentHp / daily.maxHp) * 100)))
      : 0;

  const weeklyHpPercent =
    weekly && weekly.maxHp > 0
      ? Math.max(0, Math.min(100, Math.round((weekly.currentHp / weekly.maxHp) * 100)))
      : 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor="#E57373" />
      {/* Screen Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <Image
          source={COZY_DETAIL_ICONS.boss}
          style={{ width: 34, height: 34, marginLeft: 10 }}
          resizeMode="contain"
        />
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.badge}>GAMIFIED FOCUS ARENA</Text>
          <Text style={styles.title}>Villains & Raid Titans</Text>
        </View>
        <TouchableOpacity
          style={styles.walletBtn}
          onPress={() => router.push('/lifeos/wallet' as any)}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons name="wallet" size={18} color="#10B981" />
        </TouchableOpacity>
      </View>

      <ShinobiRealmNav active="villains" />

      {/* Player RPG HUD Card */}
      {player && (
        <View style={styles.hudCard}>
          <View style={styles.hudTopRow}>
            <View style={styles.weaponBadge}>
              <MaterialCommunityIcons
                name={(player.equippedWeapon.icon as any) || 'sword'}
                size={16}
                color="#00E699"
              />
              <Text style={styles.weaponText}>
                {player.equippedWeapon.name} ({player.equippedWeapon.multiplier}x DMG)
              </Text>
            </View>
            <View style={styles.shardBadge}>
              <MaterialCommunityIcons name="flash" size={14} color="#FBBF24" />
              <Text style={[styles.shardText, { color: '#FBBF24' }]}>
                {staminaInfo.stamina}/{staminaInfo.maxStamina} ⚡
              </Text>
            </View>
            <View style={styles.shardBadge}>
              <Image source={UI_GAME_ICONS.icon_soul_shard} style={{ width: 16, height: 16 }} resizeMode="contain" />
              <Text style={styles.shardText}>{player.soulShards} Shards</Text>
            </View>
          </View>

          {/* Shield HP */}
          <View style={styles.shieldRow}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Image source={UI_GAME_ICONS.icon_shield_aura} style={{ width: 16, height: 16 }} resizeMode="contain" />
                <Text style={styles.shieldTitle}>FOCUS SHIELD DURABILITY</Text>
              </View>
              <Text style={styles.shieldNumbers}>
                {player.shieldHp} / {player.maxShieldHp} HP
              </Text>
            </View>
            <View style={styles.shieldTrack}>
              <View
                style={[
                  styles.shieldFill,
                  {
                    width: `${Math.max(0, player.shieldHp)}%`,
                    backgroundColor: player.shieldHp > 40 ? '#00E699' : '#EF4444',
                  },
                ]}
              />
            </View>
            {player.shieldHp < player.maxShieldHp && (
              <TouchableOpacity
                onPress={async () => {
                  const res = await villainEngine.repairShieldWithShards(2, 50);
                  if (res.success) {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    await loadVillainData();
                  }
                }}
                disabled={player.soulShards < 2}
                style={{
                  marginTop: 8,
                  alignSelf: 'flex-start',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: player.soulShards >= 2 ? 'rgba(0, 230, 153, 0.14)' : 'rgba(100, 116, 139, 0.14)',
                  borderWidth: 1,
                  borderColor: player.soulShards >= 2 ? 'rgba(0, 230, 153, 0.4)' : 'rgba(100, 116, 139, 0.25)',
                }}
              >
                <Text style={{ color: player.soulShards >= 2 ? '#00E699' : '#64748B', fontSize: 11, fontWeight: '700' }}>
                  {player.soulShards >= 2 ? 'Repair Shield (+50 HP · 2 Shards)' : 'Need 2 Soul Shards to Repair'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* Ninja World Quick Shortcuts */}
      <View style={styles.realmShortcutsRow}>
        <TouchableOpacity
          style={styles.realmShortcutBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push('/realm/land' as any);
          }}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="castle" size={16} color="#F59E0B" />
          <Text style={styles.realmShortcutText}>Citadel</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.realmShortcutBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push('/realm/armory' as any);
          }}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="anvil" size={16} color="#00E699" />
          <Text style={styles.realmShortcutText}>Forge</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.realmShortcutBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push('/lifeos/friends' as any);
          }}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="account-group" size={16} color="#38BDF8" />
          <Text style={styles.realmShortcutText}>Clan Raids</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.realmShortcutBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push('/lifeos/profile' as any);
          }}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="account-badge-outline" size={16} color="#A855F7" />
          <Text style={styles.realmShortcutText}>Profile</Text>
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'daily' && styles.tabItemActive]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setActiveTab('daily');
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabText, activeTab === 'daily' && styles.tabTextActive]}>
            Daily Villain
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'weekly' && styles.tabItemActive]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setActiveTab('weekly');
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabText, activeTab === 'weekly' && styles.tabTextActive]}>
            Raid Titan
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'bestiary' && styles.tabItemActive]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setActiveTab('bestiary');
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabText, activeTab === 'bestiary' && styles.tabTextActive]}>
            Bestiary
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'profile' && styles.tabItemActive]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setActiveTab('profile');
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabText, activeTab === 'profile' && styles.tabTextActive]}>
            Hall of Slayers
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'logs' && styles.tabItemActive]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setActiveTab('logs');
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabText, activeTab === 'logs' && styles.tabTextActive]}>
            Logs
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#00E699" />}
      >
        {/* Storyline Chapter Lore Pill */}
        {(() => {
          const ch = getStoryChapterForLevel(levelUpData.newLevel || 1);
          return (
            <View
              style={{
                backgroundColor: '#0D131F',
                borderRadius: 14,
                borderWidth: 1,
                borderColor: '#1E293B',
                paddingHorizontal: 14,
                paddingVertical: 10,
                marginBottom: 12,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <MaterialCommunityIcons name="book-open-page-variant" size={20} color="#F59E0B" />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ color: '#F59E0B', fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>
                  {ch.chapter}: {ch.title.toUpperCase()}
                </Text>
                <Text style={{ color: '#94A3B8', fontSize: 11, marginTop: 2 }}>{ch.lore}</Text>
              </View>
            </View>
          );
        })()}
        {/* Daily Villain View */}
        {activeTab === 'daily' && daily && (
          <View>
            {/* Enrage Warning Banner */}
            {daily.isEnraged && (
              <View style={styles.enrageBanner}>
                <MaterialCommunityIcons name="fire-alert" size={20} color="#EF4444" />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.enrageTitle}>🔥 ENRAGE MODE ACTIVE (AFTER 8 PM)</Text>
                  <Text style={styles.enrageSub}>
                    Villain attacks with 2x fury! Defeat before midnight to claim DOUBLED bounties!
                  </Text>
                </View>
              </View>
            )}

            {/* 2D Real Fighting Battle Arena */}
            <BattleArenaView
              bossName={daily.name}
              bossTitle={daily.title}
              bossElement={daily.element}
              currentHp={daily.currentHp}
              maxHp={daily.maxHp}
              themeColor={daily.themeColor}
              isWeekly={false}
              isEnraged={daily.isEnraged}
              isDefeated={daily.status === 'defeated'}
              playerWeaponName={player?.equippedWeapon.name}
              playerWeaponMultiplier={player?.equippedWeapon.multiplier}
              stamina={staminaInfo.stamina}
              maxStamina={staminaInfo.maxStamina}
              onAttack={handleDirectAttack}
            />

            {/* Boss Lore & Defeat Bounty */}
            <View style={[styles.bossCard, { borderColor: daily.themeColor }]}>
              <View style={[styles.elementTag, { backgroundColor: `${daily.themeColor}25` }]}>
                <Text style={[styles.elementText, { color: daily.themeColor }]}>
                  {daily.element.toUpperCase()} ARCH-DEMON LORE
                </Text>
              </View>

              <Text style={styles.bossDesc}>{daily.description}</Text>

              {/* Defeat Bounty */}
              <View style={styles.bountyBox}>
                <Text style={styles.bountyHeading}>DEFEAT BOUNTY</Text>
                <View style={styles.bountyRow}>
                  <View style={styles.bountyItem}>
                    <MaterialCommunityIcons name="circle-multiple" size={16} color="#00E699" />
                    <Text style={styles.bountyVal}>+{daily.coinsBounty} Coins</Text>
                  </View>
                  <View style={styles.bountyItem}>
                    <MaterialCommunityIcons name="star-four-points" size={16} color="#818CF8" />
                    <Text style={styles.bountyVal}>+{daily.xpBounty} XP</Text>
                  </View>
                  <View style={styles.bountyItem}>
                    <MaterialCommunityIcons name="rhombus-split" size={16} color="#38BDF8" />
                    <Text style={styles.bountyVal}>+1 Soul Shard</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Real Focus Combat Actions Card (Zero Mocks) */}
            <View style={styles.actionCard}>
              <Text style={styles.actionCardTitle}>ENGAGE IN COMBAT VIA REAL FOCUS</Text>
              <Text style={styles.actionCardSub}>
                Every real productive action in NeuroNinja deals massive damage to the villain:
              </Text>

              <TouchableOpacity
                style={styles.focusActionBtn}
                onPress={() => router.push('/focus/pomodoro' as any)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="timer-sand" size={20} color="#00E699" />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.focusActionTitle}>Launch Pomodoro Session</Text>
                  <Text style={styles.focusActionSub}>25m Deep Work deals 250 DMG with equipped weapon</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748B" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.focusActionBtn}
                onPress={() => router.push('/(tabs)/lifeos' as any)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="check-circle" size={20} color="#38BDF8" />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.focusActionTitle}>Complete Today&apos;s Habits</Text>
                  <Text style={styles.focusActionSub}>Each checked habit deals 50 Holy Strike DMG</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748B" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.focusActionBtn}
                onPress={() => router.push('/lifeos/arena' as any)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="sword-cross" size={20} color="#F59E0B" />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.focusActionTitle}>Neuro Arena</Text>
                  <Text style={styles.focusActionSub}>Sharp cognitive reflexes deal 60 Critical DMG</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Weekly Titan Raid View */}
        {activeTab === 'weekly' && weekly && (
          <View>
            {/* 2D Real Fighting Battle Arena for Weekly Titan */}
            <BattleArenaView
              bossName={weekly.name}
              bossTitle={weekly.title}
              currentHp={weekly.currentHp}
              maxHp={weekly.maxHp}
              themeColor={weekly.themeColor}
              isWeekly={true}
              isEnraged={false}
              isDefeated={weekly.status === 'defeated'}
              playerWeaponName={player?.equippedWeapon.name}
              playerWeaponMultiplier={player?.equippedWeapon.multiplier}
              stamina={staminaInfo.stamina}
              maxStamina={staminaInfo.maxStamina}
              onAttack={handleDirectAttack}
            />

            <View style={[styles.bossCard, { borderColor: '#818CF8' }]}>
              <View style={[styles.elementTag, { backgroundColor: 'rgba(129, 140, 248, 0.2)' }]}>
                <Text style={[styles.elementText, { color: '#818CF8' }]}>WEEKLY WORLD RAID TITAN LORE</Text>
              </View>

              <Text style={styles.bossDesc}>{weekly.description}</Text>

              {/* Phase Indicator */}
              <View style={styles.phaseContainer}>
                <Text style={styles.phaseHeading}>TITAN BATTLE PHASE: {weekly.phase} / 3</Text>
                <View style={styles.phaseDots}>
                  <View style={[styles.phaseDot, weekly.phase >= 1 && styles.phaseDotActive]} />
                  <View style={[styles.phaseDot, weekly.phase >= 2 && styles.phaseDotActive]} />
                  <View style={[styles.phaseDot, weekly.phase >= 3 && styles.phaseDotActive]} />
                </View>
              </View>

              {/* Bounty */}
              <View style={styles.bountyBox}>
                <Text style={styles.bountyHeading}>TITAN VANQUISH REWARDS</Text>
                <View style={styles.bountyRow}>
                  <View style={styles.bountyItem}>
                    <MaterialCommunityIcons name="circle-multiple" size={16} color="#00E699" />
                    <Text style={styles.bountyVal}>+{weekly.coinsBounty} Coins</Text>
                  </View>
                  <View style={styles.bountyItem}>
                    <MaterialCommunityIcons name="star-four-points" size={16} color="#818CF8" />
                    <Text style={styles.bountyVal}>+{weekly.xpBounty} XP</Text>
                  </View>
                  <View style={styles.bountyItem}>
                    <MaterialCommunityIcons name="trophy-award" size={16} color="#F59E0B" />
                    <Text style={styles.bountyVal}>{weekly.trophyTitle}</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Hall of Slayers / Profile View */}
        {activeTab === 'profile' && player && (
          <View>
            <View style={styles.trophyHeroCard}>
              <MaterialCommunityIcons name="trophy" size={44} color="#F59E0B" />
              <Text style={styles.trophyHeroTitle}>Hall of Slayers</Text>
              <Text style={styles.trophyHeroSub}>Your permanent combat record against dopamine arch-demons</Text>

              <View style={styles.trophyStatsGrid}>
                <View style={styles.trophyStatBox}>
                  <Text style={styles.trophyStatNum}>{player.vanquishedDailyCount}</Text>
                  <Text style={styles.trophyStatLabel}>Daily Bosses Slayed</Text>
                </View>
                <View style={styles.trophyStatBox}>
                  <Text style={styles.trophyStatNum}>{player.vanquishedWeeklyCount}</Text>
                  <Text style={styles.trophyStatLabel}>World Titans Vanquished</Text>
                </View>
                <View style={styles.trophyStatBox}>
                  <Text style={styles.trophyStatNum}>{player.soulShards}</Text>
                  <Text style={styles.trophyStatLabel}>Soul Shards Kept</Text>
                </View>
              </View>
            </View>

            <View style={styles.armoryCard}>
              <Text style={styles.armoryTitle}>EQUIPPED WEAPONRY</Text>
              <View style={styles.weaponRow}>
                <View style={styles.weaponIconBox}>
                  <MaterialCommunityIcons
                    name={(player.equippedWeapon.icon as any) || 'sword'}
                    size={28}
                    color="#00E699"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.weaponMainName}>{player.equippedWeapon.name}</Text>
                  <Text style={styles.weaponMainDesc}>
                    Focus damage multiplier: {player.equippedWeapon.multiplier}x damage per focus action.
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Bestiary & Trophy Hall */}
        {activeTab === 'bestiary' && (
          <View>
            {/* Cozy 10-Boss & Raid Titan Animated Roster */}
            <Text style={[styles.inboxTitle, { marginTop: 14, marginBottom: 8 }]}>
              Cozy Bosses &amp; Raid Titans (10 · Tap to Animate)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              {COZY_BOSS_LIST.map((b) => {
                const playing = previewBossId === b.id;
                return (
                  <TouchableOpacity
                    key={b.id}
                    activeOpacity={0.82}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setPreviewBossId(playing ? null : b.id);
                    }}
                    style={{
                      width: '48%',
                      backgroundColor: theme.glassSurface ?? theme.card,
                      borderRadius: 20,
                      padding: 12,
                      borderWidth: 1,
                      borderColor: playing ? b.color : theme.cardBorder,
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {playing ? (
                      <SpriteSheetAnimator frames={b.allFrames} fps={6} loop size={80} />
                    ) : (
                      <Image source={b.portrait} style={{ width: 80, height: 80 }} resizeMode="contain" />
                    )}
                    <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '800' }} numberOfLines={1}>
                      {b.name}
                    </Text>
                    <Text style={{ color: b.color, fontSize: 10.5, fontWeight: '800' }}>
                      {playing ? 'Playing 8f…' : b.isWeekly ? `RAID · ${b.element}` : `DAILY · ${b.element}`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.inboxHeader}>
              <Text style={styles.inboxTitle}>Vanquished Bestiary ({bestiary.length})</Text>
            </View>
            {bestiary.length > 0 ? (
              bestiary.map((entry) => (
                <View
                  key={entry.name}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    backgroundColor: theme.glassSurface ?? theme.card,
                    borderRadius: 18,
                    padding: 12,
                    marginBottom: 10,
                    borderWidth: 1,
                    borderColor: `${entry.themeColor}44`,
                  }}
                >
                  <Image
                    source={getBossMasterSprite(entry.name, entry.isWeekly)}
                    style={{ width: 54, height: 54 }}
                    resizeMode="contain"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '800' }}>{entry.name}</Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{entry.title}</Text>
                    {entry.trophyTitle ? (
                      <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '700', marginTop: 3 }}>
                        🏆 {entry.trophyTitle}
                      </Text>
                    ) : null}
                  </View>
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: 'rgba(0, 230, 153, 0.14)',
                    }}
                  >
                    <Text style={{ color: '#00E699', fontSize: 12, fontWeight: '800' }}>
                      {entry.defeatsCount}× Slain
                    </Text>
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.emptyCard}>
                <MaterialCommunityIcons name="trophy-outline" size={40} color="#334155" />
                <Text style={styles.emptyTitle}>No Vanquished Bosses Yet</Text>
                <Text style={styles.emptySub}>Defeat today&apos;s Villain or the Weekly Raid Titan to unlock its Bestiary Trophy!</Text>
              </View>
            )}
          </View>
        )}

        {/* Combat History Logs */}
        {activeTab === 'logs' && (
          <View>
            <View style={styles.inboxHeader}>
              <Text style={styles.inboxTitle}>Combat History ({logs.length})</Text>
            </View>
            {logs.length > 0 ? (
              logs.map((log) => (
                <View key={log.id} style={styles.logCard}>
                  <View style={styles.logIcon}>
                    <MaterialCommunityIcons
                      name={log.damageDealt > 0 ? 'sword' : 'shield-alert'}
                      size={18}
                      color={log.damageDealt > 0 ? '#00E699' : '#EF4444'}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logText}>{log.logText}</Text>
                    <Text style={styles.logDate}>
                      {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.emptyCard}>
                <MaterialCommunityIcons name="sword-cross" size={40} color="#334155" />
                <Text style={styles.emptyTitle}>No Combat Logs Yet</Text>
                <Text style={styles.emptySub}>Complete a Pomodoro session or habit to strike your first blow!</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <LevelUpCelebrationModal
        visible={levelUpData.visible}
        newLevel={levelUpData.newLevel}
        ninjaBelt={levelUpData.ninjaBelt}
        chestAwarded={levelUpData.chestAwarded}
        onClose={() => setLevelUpData((prev) => ({ ...prev, visible: false }))}
      />

      <Modal
        visible={victoryModal.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVictoryModal((p) => ({ ...p, visible: false }))}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(4, 7, 13, 0.85)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          <View
            style={{
              width: '100%',
              backgroundColor: '#0F1829',
              borderRadius: 24,
              padding: 24,
              alignItems: 'center',
              borderWidth: 1.5,
              borderColor: '#00E699',
            }}
          >
            <Image
              source={require('../../../../assets/game/items/chest_jade.png')}
              style={{ width: 92, height: 92, marginBottom: 12 }}
              resizeMode="contain"
            />
            <Text style={{ color: '#00E699', fontSize: 12, fontWeight: '800', letterSpacing: 1.2 }}>
              {victoryModal.isWeekly ? 'RAID TITAN VANQUISHED!' : 'DAILY VILLAIN DEFEATED!'}
            </Text>
            <Text style={{ color: '#F8FAFC', fontSize: 20, fontWeight: '900', marginTop: 4, textAlign: 'center' }}>
              {victoryModal.bossName}
            </Text>
            <View style={{ flexDirection: 'row', gap: 14, marginTop: 16, marginBottom: 20 }}>
              <Text style={{ color: '#FBBF24', fontSize: 14, fontWeight: '800' }}>
                +{victoryModal.coins} Coins
              </Text>
              <Text style={{ color: '#818CF8', fontSize: 14, fontWeight: '800' }}>
                +{victoryModal.xp} XP
              </Text>
              <Text style={{ color: '#38BDF8', fontSize: 14, fontWeight: '800' }}>
                +1 Soul Shard
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setVictoryModal((p) => ({ ...p, visible: false }))}
              style={{
                backgroundColor: '#00E699',
                paddingHorizontal: 28,
                paddingVertical: 12,
                borderRadius: 12,
              }}
            >
              <Text style={{ color: '#060A13', fontSize: 14, fontWeight: '900' }}>CLAIM BOUNTY</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.glassSurface ?? theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: theme.textPrimary,
    fontSize: 18,
    fontWeight: '900',
  },
  walletBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hudCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  hudTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  weaponBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  weaponText: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  shardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  shardText: {
    color: theme.info,
    fontSize: 12,
    fontWeight: '700',
  },
  shieldRow: {
    marginTop: 4,
  },
  shieldTitle: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  shieldNumbers: {
    color: theme.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  shieldTrack: {
    height: 6,
    backgroundColor: theme.cardBorder,
    borderRadius: 3,
    overflow: 'hidden',
  },
  shieldFill: {
    height: '100%',
    borderRadius: 3,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: theme.glassSurface ?? theme.surface,
    marginHorizontal: 14,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 6,
  },
  tabItem: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  tabItemActive: {
    backgroundColor: theme.primarySoft,
  },
  tabText: {
    color: theme.textMuted,
    fontSize: 13,
    fontWeight: '700',
  },
  tabTextActive: {
    color: theme.primary,
    fontWeight: '800',
  },
  scroll: {
    padding: 16,
    paddingBottom: 40,
  },
  enrageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: theme.danger,
    padding: 12,
    borderRadius: 14,
    marginBottom: 16,
  },
  enrageTitle: {
    color: theme.danger,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  enrageSub: {
    color: '#FCA5A5',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  bossCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  bossAvatarCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  elementTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  elementText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  bossName: {
    color: theme.textPrimary,
    fontSize: 22,
    fontWeight: '900',
  },
  bossTitle: {
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  bossDesc: {
    color: theme.textMuted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 8,
    paddingHorizontal: 12,
  },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
    marginTop: 12,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  hpSection: {
    width: '100%',
    marginTop: 18,
  },
  hpLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  hpTitle: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  hpNumbers: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  hpTrack: {
    height: 10,
    backgroundColor: theme.cardBorder,
    borderRadius: 5,
    overflow: 'hidden',
  },
  hpFill: {
    height: '100%',
    borderRadius: 5,
  },
  bountyBox: {
    width: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
  },
  bountyHeading: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 8,
    textAlign: 'center',
  },
  bountyRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  bountyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bountyVal: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  actionCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  actionCardTitle: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  actionCardSub: {
    color: theme.textSecondary,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 18,
  },
  focusActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 10,
  },
  focusActionTitle: {
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  focusActionSub: {
    color: theme.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  phaseContainer: {
    marginTop: 14,
    alignItems: 'center',
  },
  phaseHeading: {
    color: '#818CF8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  phaseDots: {
    flexDirection: 'row',
    gap: 8,
  },
  phaseDot: {
    width: 24,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.cardBorder,
  },
  phaseDotActive: {
    backgroundColor: '#818CF8',
  },
  trophyHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  trophyHeroTitle: {
    color: theme.textPrimary,
    fontSize: 22,
    fontWeight: '900',
    marginTop: 10,
  },
  trophyHeroSub: {
    color: theme.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  trophyStatsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
    width: '100%',
  },
  trophyStatBox: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  trophyStatNum: {
    color: theme.warning,
    fontSize: 20,
    fontWeight: '900',
  },
  trophyStatLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  armoryCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  armoryTitle: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 12,
  },
  weaponRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.2)',
  },
  weaponIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  weaponMainName: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  weaponMainDesc: {
    color: theme.textSecondary,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  inboxHeader: {
    marginBottom: 12,
  },
  inboxTitle: {
    color: theme.textMuted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  logCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.surfaceElevated,
    marginBottom: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  logIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  logText: {
    color: theme.textPrimary,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  logDate: {
    color: theme.textMuted,
    fontSize: 11,
    marginTop: 3,
  },
  emptyCard: {
    alignItems: 'center',
    padding: 32,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.surfaceElevated,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  emptyTitle: {
    color: theme.textSecondary,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
  },
  emptySub: {
    color: theme.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  realmShortcutsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  realmShortcutBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.glassSurface ?? theme.surface,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  realmShortcutText: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
});
