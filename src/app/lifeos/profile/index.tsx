import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Share,
  Image,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { unifiedGamificationEngine } from '../../../services/gamification/unified-gamification-engine';
import { syncEngine } from '../../../services/sync/sync-engine';
import { walletService } from '../../../services/wallet/wallet-service';
import type { PlayerRpgState, DomainMastery, NinjaBadge } from '../../../services/gamification/gamification-types';
import type { WalletBalance } from '../../../services/wallet/wallet-types';
import { ShinobiRealmNav } from '../../../components/gamification/ShinobiRealmNav';
import { NINJA_ANIMATIONS } from '../../../assets/game-asset-registry';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const AVATAR_OPTIONS = [
  { id: 'ninja_master', label: 'Shadow Shinobi', source: NINJA_ANIMATIONS.master },
  { id: 'ninja_avatar', label: 'Dojo Ronin', source: require('../../../../assets/game/characters/ninja_avatar.png') },
  { id: 'wpn_golden', label: 'Golden Blade', source: require('../../../../assets/game/v2/weapons/wpn_golden_katana_sparkle.png') },
  { id: 'wpn_dragon', label: 'Dragon Spirit', source: require('../../../../assets/game/v2/weapons/wpn_dragon_katana.png') },
];

export default function NinjaProfileScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/focus/ghost-launcher' });
  const { showToast } = useNinjaAlert();

  const [player, setPlayer] = useState<PlayerRpgState | null>(null);
  const [balance, setBalance] = useState<WalletBalance | null>(null);
  const [domains, setDomains] = useState<DomainMastery[]>([]);
  const [badges, setBadges] = useState<NinjaBadge[]>([]);
  const [friendsCount, setFriendsCount] = useState<number>(0);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [draftName, setDraftName] = useState('Shadow Disciple');
  const [draftAvatar, setDraftAvatar] = useState('ninja_master');
  const [ninjaTag, setNinjaTag] = useState('#NINJA');

  const loadData = useCallback(async () => {
    try {
      const { realmSyncService } = await import('../../../services/shinobi-realm/realm-sync-service');
      const [p, b, d, bg, friends, boot] = await Promise.all([
        unifiedGamificationEngine.getPlayerRpgState(),
        walletService.getBalance(),
        unifiedGamificationEngine.getDomainMasteries(),
        unifiedGamificationEngine.getNinjaBadges(),
        unifiedGamificationEngine.getFriends(),
        realmSyncService.fetchBootstrap().catch(() => null),
      ]);
      setPlayer(p);
      setBalance(b);
      setDomains(d);
      setBadges(bg);
      setFriendsCount(friends.length);
      setDraftName(p.customName || 'Shadow Disciple');
      setDraftAvatar(p.customAvatar || 'ninja_master');
      if (boot?.profile?.ninjaTag) {
        setNinjaTag(boot.profile.ninjaTag);
      }
    } catch (e) {
      console.warn('[NinjaProfileScreen] load error:', e);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleCopyTag = async () => {
    await Clipboard.setStringAsync(ninjaTag);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: 'Ninja Tag Copied! 🥷',
      message: `${ninjaTag} copied to clipboard. Share with friends to form a Clan!`,
      type: 'success',
      icon: 'clipboard-check',
    });
  };

  const handleShareProfile = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const name = player?.customName || 'Shadow Disciple';
      const lv = player?.playerLevel || 1;
      const belt = player?.ninjaBelt || 'White Belt';
      const bosses = (player?.dailyDefeatedCount || 0) + (player?.weeklyDefeatedCount || 0);
      const status = await syncEngine.getStatus();
      const profileId = status.user?.id || ninjaTag;
      const profileUrl = `https://neuroninja.vercel.app/p/${encodeURIComponent(profileId)}`;
      const res = await Share.share({
        message: `🥷 ${name} (${belt} · Lv.${lv}) on NeuroNinja!\n⚔️ ${bosses} Bosses Slain | 🏅 ${badges.length} Badges\nView my Shinobi Card (${ninjaTag}): ${profileUrl}`,
      });
      if (res.action === Share.sharedAction) {
        const pulse = await unifiedGamificationEngine.claimSocialShareReward();
        if (pulse.awarded) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          showToast({
            title: 'Share Reward Pulse! ⚡',
            message: `+${pulse.xp} XP and +${pulse.coins} Coins earned for sharing your Shinobi Passport!`,
            type: 'success',
            icon: 'share-variant',
          });
          await loadData();
        }
      }
    } catch (e) {
      console.warn('Share error:', e);
    }
  };

  const xpPercent = player
    ? Math.min(100, Math.round((player.currentXp / player.xpToNextLevel) * 100))
    : 0;

  const hpPercent = player
    ? Math.min(100, Math.round((player.currentHp / player.maxHp) * 100))
    : 100;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.badge}>NINJA PASSPORT</Text>
          <Text style={styles.title}>Shinobi Profile</Text>
        </View>
        <TouchableOpacity style={styles.shareBtn} onPress={handleShareProfile} activeOpacity={0.7}>
          <Ionicons name="share-social" size={20} color="#00E699" />
        </TouchableOpacity>
      </View>

      <ShinobiRealmNav active="profile" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#00E699" />}
      >
        {/* Avatar Hero Card */}
        <View style={styles.avatarCard}>
          <TouchableOpacity
            style={styles.avatarRing}
            onPress={() => setEditModalOpen(true)}
            activeOpacity={0.8}
          >
            <Image
              source={
                (AVATAR_OPTIONS.find((a) => a.id === (player?.customAvatar || 'ninja_master')) ??
                  AVATAR_OPTIONS[0]).source
              }
              style={{ width: 68, height: 68, borderRadius: 34 }}
              resizeMode="contain"
            />
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.playerName}>{player?.customName || 'Shadow Disciple'}</Text>
            <TouchableOpacity onPress={() => setEditModalOpen(true)}>
              <Ionicons name="create-outline" size={18} color="#10B981" />
            </TouchableOpacity>
          </View>
          <Text style={styles.playerTitle}>{player?.equippedTitle || 'Dojo Initiate'}</Text>

          {/* Ninja Tag Pill */}
          <TouchableOpacity style={styles.tagPill} onPress={handleCopyTag} activeOpacity={0.7}>
            <Text style={styles.tagText}>{ninjaTag}</Text>
            <MaterialCommunityIcons name="content-copy" size={14} color="#00E699" />
          </TouchableOpacity>

          {/* Belt & Level Chips */}
          <View style={styles.beltChipRow}>
            <View style={styles.beltChip}>
              <MaterialCommunityIcons name="karate" size={16} color="#F59E0B" />
              <Text style={styles.beltChipText}>{player?.ninjaBelt || 'White Belt'}</Text>
            </View>
            <View style={styles.beltChip}>
              <MaterialCommunityIcons name="shield-account" size={16} color="#818CF8" />
              <Text style={styles.beltChipText}>Level {player?.playerLevel || 1}</Text>
            </View>
          </View>

          {/* Health Bar */}
          <View style={styles.barContainer}>
            <View style={styles.barLabelRow}>
              <Text style={styles.barLabel}>PLAYER HEALTH</Text>
              <Text style={[styles.barVal, { color: hpPercent < 30 ? '#EF4444' : '#00E699' }]}>
                {player?.currentHp || 100} / {player?.maxHp || 100} HP
              </Text>
            </View>
            <View style={styles.barBg}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${hpPercent}%`,
                    backgroundColor: hpPercent < 30 ? '#EF4444' : '#00E699',
                  },
                ]}
              />
            </View>
          </View>

          {/* XP Progress Bar */}
          <View style={styles.barContainer}>
            <View style={styles.barLabelRow}>
              <Text style={styles.barLabel}>KARMA XP TO LEVEL {(player?.playerLevel || 1) + 1}</Text>
              <Text style={styles.barVal}>
                {player?.currentXp || 0} / {player?.xpToNextLevel || 500} ({xpPercent}%)
              </Text>
            </View>
            <View style={styles.barBg}>
              <View style={[styles.barFill, { width: `${xpPercent}%`, backgroundColor: '#818CF8' }]} />
            </View>
          </View>
        </View>

        {/* Quick Nav Row (Castle & Friends & Forge) */}
        <View style={styles.navTilesRow}>
          <TouchableOpacity
            style={styles.navTile}
            onPress={() => router.push('/lifeos/castle' as any)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="castle" size={26} color="#00E699" />
            <Text style={styles.navTileTitle}>My Castle</Text>
            <Text style={styles.navTileSub}>Tier {player?.tenshuLevel || 1} Fortress</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navTile}
            onPress={() => router.push('/lifeos/forge' as any)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="anvil" size={26} color="#F59E0B" />
            <Text style={styles.navTileTitle}>Dojo Forge</Text>
            <Text style={styles.navTileSub}>{player?.equippedWeapon.name || 'Kunai'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navTile}
            onPress={() => router.push('/lifeos/friends' as any)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="account-group" size={26} color="#38BDF8" />
            <Text style={styles.navTileTitle}>Clan & Raids</Text>
            <Text style={styles.navTileSub}>
              {friendsCount} {friendsCount === 1 ? 'Ninja Buddy' : 'Ninja Buddies'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.navTilesRow, { marginTop: -4 }]}>
          <TouchableOpacity
            style={styles.navTile}
            onPress={() => router.push('/lifeos/villains' as any)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="sword-cross" size={24} color="#EF4444" />
            <Text style={styles.navTileTitle}>Bosses</Text>
            <Text style={styles.navTileSub}>Live Battle</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navTile}
            onPress={() => router.push('/lifeos/wallet' as any)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="cash-multiple" size={24} color="#10B981" />
            <Text style={styles.navTileTitle}>Wallet</Text>
            <Text style={styles.navTileSub}>{balance?.coins ?? 0} Coins</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navTile}
            onPress={() => router.push('/lifeos/billing' as any)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="crown-outline" size={24} color="#F59E0B" />
            <Text style={styles.navTileTitle}>Pro Plan</Text>
            <Text style={styles.navTileSub}>Membership</Text>
          </TouchableOpacity>
        </View>

        {/* Lifetime Shinobi Battle Record */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Domain Mastery & Badges</Text>
          <Text style={styles.sectionSubtitle}>Finance, Health, Mind & Focus progression</Text>
        </View>

        <View style={{ gap: 8, marginBottom: 16 }}>
          {domains.map((d) => (
            <View
              key={d.domain}
              style={{
                backgroundColor: theme.glassChipBg,
                borderRadius: 14,
                padding: 12,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.06)',
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={{ color: '#F8FAFC', fontSize: 13, fontWeight: '800', textTransform: 'capitalize' }}>
                  {d.domain} · {d.rankTitle}
                </Text>
                <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '700' }}>
                  Lv.{d.level} ({d.xp}/{d.xpToNext} XP)
                </Text>
              </View>
              <View style={styles.barBg}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.min(100, Math.round((d.xp / Math.max(1, d.xpToNext)) * 100))}%`,
                      backgroundColor: '#10B981',
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>

        {badges.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
            {badges.map((b) => (
              <View
                key={b.badgeId}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  borderWidth: 1,
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                }}
              >
                <MaterialCommunityIcons name={(b.icon as any) || 'medal'} size={14} color="#10B981" />
                <Text style={{ color: '#F8FAFC', fontSize: 12, fontWeight: '700' }}>{b.title}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Combat & Life Record</Text>
          <Text style={styles.sectionSubtitle}>Lifetime milestones achieved in NeuroNinja</Text>
        </View>

        <View style={styles.recordGrid}>
          <View style={styles.recordCard}>
            <MaterialCommunityIcons name="sword-cross" size={24} color="#EF4444" />
            <Text style={styles.recordVal}>{player?.dailyDefeatedCount || 0}</Text>
            <Text style={styles.recordLabel}>Daily Bosses Slain</Text>
          </View>

          <View style={styles.recordCard}>
            <MaterialCommunityIcons name="skull" size={24} color="#818CF8" />
            <Text style={styles.recordVal}>{player?.weeklyDefeatedCount || 0}</Text>
            <Text style={styles.recordLabel}>Raid Titans Conquered</Text>
          </View>

          <View style={styles.recordCard}>
            <MaterialCommunityIcons name="diamond-stone" size={24} color="#EC4899" />
            <Text style={styles.recordVal}>{player?.soulShards || 0}</Text>
            <Text style={styles.recordLabel}>Soul Shards</Text>
          </View>

          <View style={styles.recordCard}>
            <MaterialCommunityIcons name="wall" size={24} color="#F59E0B" />
            <Text style={styles.recordVal}>{player?.castleStone || 0}</Text>
            <Text style={styles.recordLabel}>Castle Stones Mined</Text>
          </View>

          <View style={styles.recordCard}>
            <MaterialCommunityIcons name="circle-multiple" size={24} color="#00E699" />
            <Text style={styles.recordVal}>{balance?.coins || 0}</Text>
            <Text style={styles.recordLabel}>Focus Coins in Vault</Text>
          </View>

          <View style={styles.recordCard}>
            <MaterialCommunityIcons name="shield-sun" size={24} color="#38BDF8" />
            <Text style={styles.recordVal}>{balance?.streakShields || 0}</Text>
            <Text style={styles.recordLabel}>Streak Freeze Shields</Text>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={editModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(4,7,13,0.85)',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: theme.glassChipBg,
              borderRadius: 20,
              padding: 20,
              borderWidth: 1,
              borderColor: 'rgba(16,185,129,0.35)',
            }}
          >
            <Text style={{ color: '#F8FAFC', fontSize: 18, fontWeight: '800', marginBottom: 12 }}>
              Customize Shinobi Passport
            </Text>
            <Text style={{ color: '#94A3B8', fontSize: 12, marginBottom: 6 }}>Ninja Name</Text>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Enter Ninja Name"
              placeholderTextColor="#64748B"
              style={{
                backgroundColor: theme.glassSurface,
                color: '#F8FAFC',
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.1)',
                marginBottom: 14,
                fontSize: 15,
                fontWeight: '700',
              }}
            />
            <Text style={{ color: '#94A3B8', fontSize: 12, marginBottom: 8 }}>Select Avatar</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 18 }}>
              {AVATAR_OPTIONS.map((av) => {
                const selected = draftAvatar === av.id;
                return (
                  <TouchableOpacity
                    key={av.id}
                    onPress={() => setDraftAvatar(av.id)}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      padding: 8,
                      borderRadius: 12,
                      backgroundColor: selected ? 'rgba(16,185,129,0.15)' : '#070A11',
                      borderWidth: 1.5,
                      borderColor: selected ? '#10B981' : 'rgba(255,255,255,0.08)',
                    }}
                  >
                    <Image source={av.source} style={{ width: 44, height: 44 }} resizeMode="contain" />
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setEditModalOpen(false)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 12,
                  backgroundColor: theme.glassChipBg,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#CBD5E1', fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  await unifiedGamificationEngine.updateCustomProfile(draftName, draftAvatar);
                  setEditModalOpen(false);
                  await loadData();
                }}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 12,
                  backgroundColor: '#10B981',
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#070A11', fontWeight: '800' }}>Save Passport</Text>
              </TouchableOpacity>
            </View>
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
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badge: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  shareBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  avatarCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  avatarRing: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: theme.primary,
    marginBottom: 12,
  },
  playerName: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  playerTitle: {
    fontSize: 13,
    color: theme.textSecondary,
    marginTop: 2,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
  },
  tagText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.primary,
    letterSpacing: 1,
  },
  beltChipRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    marginBottom: 18,
  },
  beltChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  beltChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  barContainer: {
    width: '100%',
    marginTop: 12,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  barLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 1,
  },
  barVal: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  barBg: {
    height: 7,
    backgroundColor: theme.cardBorder,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  navTilesRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  navTile: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 14,
    alignItems: 'center',
  },
  navTileTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 6,
  },
  navTileSub: {
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: theme.textMuted,
    marginTop: 2,
  },
  recordGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  recordCard: {
    width: '48%',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    padding: 14,
    alignItems: 'center',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  recordVal: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 6,
  },
  recordLabel: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
});
