import React, { useCallback, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useRouter } from 'expo-router';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { unifiedGamificationEngine } from '../../../services/gamification/unified-gamification-engine';
import { syncEngine } from '../../../services/sync/sync-engine';
import {
  loadProfileSnapshot,
  type ProfileSnapshot,
} from '../../../services/profile/profile-snapshot-service';
import { ShinobiRealmNav } from '../../../components/gamification/ShinobiRealmNav';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { ProfileHeroCard } from '../../../components/profile/ProfileHeroCard';
import { AccountSyncCard } from '../../../components/profile/AccountSyncCard';
import { LifeOSPulseGrid } from '../../../components/profile/LifeOSPulseGrid';
import { ProfileEditSheet } from '../../../components/profile/ProfileEditSheet';
import { SyncAuthModal } from '../../../components/sync/SyncAuthModal';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const EMPTY_SNAPSHOT: ProfileSnapshot = {
  player: null,
  balance: null,
  domains: [],
  badges: [],
  friendsCount: 0,
  ninjaTag: '#NINJA',
  auth: {
    isAuthenticated: false,
    user: null,
    pendingCount: 0,
    lastSyncedAt: null,
    state: 'idle',
  },
  health: { steps: 0, goalSteps: 8000, activeMinutes: 0 },
  finance: { monthSpend: 0, monthIncome: 0, net: 0, txCount: 0 },
  focus: { todayMinutes: 0, totalMinutes: 0, currentStreak: 0, completedSessions: 0 },
  habits: { total: 0, active: 0 },
  goals: { activeCount: 0, completedCount: 0, avgProgress: 0 },
  dreams: { bucketTotal: 0, bucketAchieved: 0, manifestAffirmations: 0, manifestRitualToday: 0 },
  arena: { chessElo: 1000, chessUnlockedLevel: 1, chessDailyStreak: 0 },
};

export default function NinjaProfileScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/focus/ghost-launcher' });
  const { showToast, showAlert } = useNinjaAlert();

  const [snapshot, setSnapshot] = useState<ProfileSnapshot>(EMPTY_SNAPSHOT);
  const [refreshing, setRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    const next = await loadProfileSnapshot();
    setSnapshot(next);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleCopyTag = async () => {
    await Clipboard.setStringAsync(snapshot.ninjaTag);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: 'Ninja Tag copied!',
      message: `${snapshot.ninjaTag} ready to share with your clan.`,
      mood: 'happy',
    });
  };

  const handleShareProfile = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const name =
        snapshot.player?.customName || snapshot.auth.user?.name || 'Shadow Disciple';
      const lv = snapshot.player?.playerLevel || 1;
      const belt = snapshot.player?.ninjaBelt || 'White Belt';
      const bosses =
        (snapshot.player?.dailyDefeatedCount || 0) +
        (snapshot.player?.weeklyDefeatedCount || 0);
      const profileId = snapshot.auth.user?.id || snapshot.ninjaTag;
      const profileUrl = `https://neuroninja.vercel.app/p/${encodeURIComponent(profileId)}`;
      const res = await Share.share({
        message: `${name} (${belt} · Lv.${lv}) on NeuroNinja\n${bosses} Bosses Slain · ${snapshot.arena.chessElo} Chess Elo · ${snapshot.badges.length} Badges\n${profileUrl}`,
      });
      if (res.action === Share.sharedAction) {
        const pulse = await unifiedGamificationEngine.claimSocialShareReward();
        if (pulse.awarded) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          showToast({
            title: 'Share reward unlocked!',
            message: `+${pulse.xp} XP · +${pulse.coins} coins`,
            mood: 'celebrate',
          });
          await loadData();
        }
      }
    } catch (e) {
      console.warn('Share error:', e);
    }
  };

  const handleSyncNow = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const res = await syncEngine.syncNow();
    setIsSyncing(false);
    if (res.success) {
      showToast({
        title: 'Synced!',
        message: `${res.syncedItems} changes backed up.`,
        mood: 'celebrate',
      });
    } else {
      showToast({
        title: 'Sync deferred',
        message: res.error || 'Offline — local data is safe.',
        mood: 'protective',
      });
    }
    await loadData();
  };

  const handleSignOut = () => {
    showAlert({
      title: 'Sign out of Cloud Sync?',
      message: 'Your local data stays safely on this device.',
      type: 'warning',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            void syncEngine.logout().then(() => {
              showToast({ title: 'Signed out', mood: 'happy' });
              void loadData();
            });
          },
        },
      ],
    });
  };

  const { player, balance, domains, badges, auth, focus } = snapshot;

  const combatStats = [
    {
      label: 'Daily Bosses',
      value: player?.dailyDefeatedCount ?? 0,
      icon: 'sword-cross',
      color: '#EF4444',
    },
    {
      label: 'Raid Titans',
      value: player?.weeklyDefeatedCount ?? 0,
      icon: 'skull-outline',
      color: '#818CF8',
    },
    {
      label: 'Soul Shards',
      value: player?.soulShards ?? 0,
      icon: 'diamond-stone',
      color: '#EC4899',
    },
    {
      label: 'Castle Stones',
      value: player?.castleStone ?? 0,
      icon: 'wall',
      color: '#F59E0B',
    },
    {
      label: 'Focus Coins',
      value: balance?.coins ?? 0,
      icon: 'circle-multiple-outline',
      color: '#10B981',
    },
    {
      label: 'Freeze Shields',
      value: balance?.streakShields ?? 0,
      icon: 'shield-sun-outline',
      color: '#0EA5E9',
    },
  ];

  const realmLinks = [
    { label: 'Castle', icon: 'castle', color: theme.primary, route: '/lifeos/castle' },
    { label: 'Forge', icon: 'anvil', color: '#F59E0B', route: '/lifeos/forge' },
    { label: 'Clan', icon: 'account-group-outline', color: '#0EA5E9', route: '/lifeos/friends' },
    { label: 'Bosses', icon: 'sword-cross', color: '#EF4444', route: '/lifeos/villains' },
    { label: 'Wallet', icon: 'cash-multiple', color: '#10B981', route: '/lifeos/wallet' },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.primary} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconCircle} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>NINJA PASSPORT</Text>
          <Text style={styles.headerTitle}>Profile</Text>
        </View>
        <TouchableOpacity style={styles.iconCircle} onPress={handleShareProfile}>
          <Ionicons name="share-social-outline" size={19} color={theme.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconCircle}
          onPress={() => router.push('/(tabs)/settings' as any)}
        >
          <Ionicons name="settings-outline" size={19} color={theme.textPrimary} />
        </TouchableOpacity>
      </View>

      <ShinobiRealmNav active="profile" />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={theme.primary}
          />
        }
      >
        <ProfileHeroCard
          player={player}
          authUser={auth.user}
          ninjaTag={snapshot.ninjaTag}
          streakDays={focus.currentStreak}
          onEditPress={() => setEditOpen(true)}
          onCopyTag={() => void handleCopyTag()}
          onGuestPress={() => setAuthModalOpen(true)}
        />

        <AccountSyncCard
          isAuthenticated={auth.isAuthenticated}
          user={auth.user}
          pendingCount={auth.pendingCount}
          lastSyncedAt={auth.lastSyncedAt}
          isSyncing={isSyncing}
          onConnectPress={() => setAuthModalOpen(true)}
          onSyncNow={() => void handleSyncNow()}
          onManagePress={() => router.push('/settings/cloud-sync' as any)}
          onSignOut={handleSignOut}
        />

        {/* Compact Realm Dock */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.realmRow}
        >
          {realmLinks.map((rl) => (
            <TouchableOpacity
              key={rl.label}
              style={styles.realmPill}
              onPress={() => router.push(rl.route as any)}
            >
              <MaterialCommunityIcons
                name={rl.icon as any}
                size={16}
                color={rl.color}
              />
              <Text style={styles.realmText}>{rl.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* LifeOS Pulse Bento Grid */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>LifeOS Pulse</Text>
          <Text style={styles.sectionSub}>Live snapshots across your day</Text>
        </View>
        <LifeOSPulseGrid
          snapshot={snapshot}
          onNavigate={(route) => router.push(route as any)}
        />

        {/* Combat & Life Record */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Combat &amp; Life Record</Text>
          <Text style={styles.sectionSub}>Lifetime achievements &amp; vault</Text>
        </View>
        <View style={styles.recordGrid}>
          {combatStats.map((st) => (
            <View key={st.label} style={styles.recordCard}>
              <View
                style={[
                  styles.recordIcon,
                  { backgroundColor: hexToRgba(st.color, theme.isDark ? 0.2 : 0.12) },
                ]}
              >
                <MaterialCommunityIcons
                  name={st.icon as any}
                  size={18}
                  color={st.color}
                />
              </View>
              <Text style={styles.recordVal}>{st.value.toLocaleString()}</Text>
              <Text style={styles.recordLbl}>{st.label}</Text>
            </View>
          ))}
        </View>

        {/* Domain Mastery */}
        {domains.length > 0 && (
          <>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Domain Mastery</Text>
              <Text style={styles.sectionSub}>Finance, Health, Mind &amp; Focus XP</Text>
            </View>
            <View style={{ gap: 8 }}>
              {domains.map((d) => {
                const pct = Math.min(
                  100,
                  Math.round((d.xp / Math.max(1, d.xpToNext)) * 100)
                );
                return (
                  <View key={d.domain} style={styles.domainCard}>
                    <View style={styles.domainTop}>
                      <Text style={styles.domainName}>
                        {d.domain} · {d.rankTitle}
                      </Text>
                      <Text style={styles.domainLv}>
                        Lv.{d.level} ({d.xp}/{d.xpToNext})
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${pct}%` }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* Badges Shelf */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Badges ({badges.length})</Text>
        </View>
        {badges.length === 0 ? (
          <View style={styles.emptyBadges}>
            <Ionicons name="ribbon-outline" size={20} color={theme.textMuted} />
            <Text style={styles.emptyBadgeText}>
              Complete streaks or defeat your first boss to unlock badges.
            </Text>
          </View>
        ) : (
          <View style={styles.badgeWrap}>
            {badges.map((b) => (
              <View key={b.badgeId} style={styles.badgePill}>
                <MaterialCommunityIcons
                  name={(b.icon as any) || 'medal'}
                  size={14}
                  color={theme.primary}
                />
                <Text style={styles.badgeText}>{b.title}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Cozy Preferences Footer */}
        <View style={styles.prefCard}>
          {[
            { label: 'Membership & Pro Plan', icon: 'star-outline', color: '#F59E0B', route: '/lifeos/billing' },
            { label: 'Cloud Sync & Backup', icon: 'cloud-outline', color: '#0EA5E9', route: '/settings/cloud-sync' },
            { label: 'Theme & Appearance', icon: 'color-palette-outline', color: '#8B5CF6', route: '/(tabs)/settings' },
            { label: 'Notification Preferences', icon: 'notifications-outline', color: theme.primary, route: '/notifications' },
          ].map((row, idx, arr) => (
            <TouchableOpacity
              key={row.label}
              style={[
                styles.prefRow,
                idx < arr.length - 1 && styles.prefDivider,
              ]}
              onPress={() => router.push(row.route as any)}
            >
              <Ionicons name={row.icon as any} size={18} color={row.color} />
              <Text style={styles.prefLabel}>{row.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <ProfileEditSheet
        visible={editOpen}
        initialName={player?.customName || auth.user?.name || 'Shadow Disciple'}
        initialAvatar={
          player?.customAvatar || (auth.user?.photoURL ? 'google_photo' : 'ninja_master')
        }
        googlePhotoUrl={auth.user?.photoURL}
        onClose={() => setEditOpen(false)}
        onSave={async (nextName, nextAvatar) => {
          await unifiedGamificationEngine.updateCustomProfile(nextName, nextAvatar);
          showToast({ title: 'Passport updated!', mood: 'celebrate' });
          await loadData();
        }}
      />

      <SyncAuthModal
        visible={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => {
          setAuthModalOpen(false);
          showToast({ title: 'Account connected!', mood: 'celebrate' });
          void loadData();
        }}
      />
      <LifeOSMascotChatFab buddy="kage" domain="Ninja Profile" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 10,
    },
    iconCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    headerTitle: { fontSize: 22, fontWeight: '900', color: theme.textPrimary },
    scroll: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 38, gap: 12 },
    realmRow: { gap: 8, paddingVertical: 2 },
    realmPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    realmText: { fontSize: 12, fontWeight: '800', color: theme.textPrimary },
    sectionHead: { marginTop: 4, gap: 1 },
    sectionTitle: { fontSize: 16, fontWeight: '900', color: theme.textPrimary },
    sectionSub: { fontSize: 11.5, color: theme.textMuted },
    recordGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
    recordCard: {
      width: '31%',
      flexGrow: 1,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingVertical: 12,
      paddingHorizontal: 8,
      alignItems: 'center',
      gap: 4,
    },
    recordIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    recordVal: { fontSize: 16, fontWeight: '900', color: theme.textPrimary },
    recordLbl: { fontSize: 10, fontWeight: '600', color: theme.textMuted, textAlign: 'center' },
    domainCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
      gap: 7,
    },
    domainTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    domainName: {
      fontSize: 13,
      fontWeight: '800',
      color: theme.textPrimary,
      textTransform: 'capitalize',
    },
    domainLv: { fontSize: 11.5, fontWeight: '700', color: theme.primary },
    barTrack: {
      height: 7,
      borderRadius: 4,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    barFill: { height: '100%', backgroundColor: theme.primary, borderRadius: 4 },
    emptyBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
    },
    emptyBadgeText: { flex: 1, fontSize: 12, color: theme.textMuted, lineHeight: 17 },
    badgeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    badgePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.2 : 0.12),
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    badgeText: { fontSize: 11.5, fontWeight: '700', color: theme.textPrimary },
    prefCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      marginTop: 4,
    },
    prefRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      paddingVertical: 14,
    },
    prefDivider: {
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    prefLabel: { flex: 1, fontSize: 13.5, fontWeight: '700', color: theme.textPrimary },
  });
