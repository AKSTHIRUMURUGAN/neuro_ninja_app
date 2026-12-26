import React, { useState, useEffect, useCallback } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { ShinobiRealmNav } from '../../../components/gamification/ShinobiRealmNav';
import { unifiedGamificationEngine } from '../../../services/gamification/unified-gamification-engine';
import { villainEngine } from '../../../services/villains/villain-engine';
import { FriendCastleDuelModal } from '../../../components/gamification/FriendCastleDuelModal';
import { OnlinePlayerModal } from '../../../components/gamification/OnlinePlayerModal';
import { arenaMultiplayerService } from '../../../services/games/arena-multiplayer-service';
import {
  onlineArenaService,
  type ClanMemberSummary,
  type OnlineLeaderboardEntry,
  type OnlineClan,
  type OnlineBattleLog,
} from '../../../services/gamification/online-arena-service';
import type {
  NinjaFriend,
  ClanRaidContribution,
  PlayerRpgState,
} from '../../../services/gamification/gamification-types';
import type { WeeklyVillain } from '../../../services/villains/villain-types';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function FriendsClanScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/lifeos/profile' });
  const { showToast } = useNinjaAlert();

  const [friends, setFriends] = useState<NinjaFriend[]>([]);
  const [contributions, setContributions] = useState<ClanRaidContribution[]>([]);
  const [weeklyTitan, setWeeklyTitan] = useState<WeeklyVillain | null>(null);
  const [playerState, setPlayerState] = useState<PlayerRpgState | null>(null);
  const [selectedDuelFriend, setSelectedDuelFriend] = useState<NinjaFriend | null>(null);
  const [showDuelModal, setShowDuelModal] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [friendTagInput, setFriendTagInput] = useState<string>('');
  const [clanNameInput, setClanNameInput] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'clan' | 'raid' | 'defense' | 'buddies'>('leaderboard');
  const [leaderboard, setLeaderboard] = useState<OnlineLeaderboardEntry[]>([]);
  const [myLeagueInfo, setMyLeagueInfo] = useState<{ rank: number | null; trophies: number; league: string; isOnlineMode: boolean }>({
    rank: 1,
    trophies: 100,
    league: 'Bronze League',
    isOnlineMode: false,
  });
  const [clansData, setClansData] = useState<{
    myClanId: string | null;
    myClanMembers: ClanMemberSummary[];
    clans: OnlineClan[];
  }>({
    myClanId: null,
    myClanMembers: [],
    clans: [],
  });
  const [onlineFriends, setOnlineFriends] = useState<OnlineLeaderboardEntry[]>([]);
  const [battleLogs, setBattleLogs] = useState<OnlineBattleLog[]>([]);
  const [scoutUserId, setScoutUserId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      void onlineArenaService.syncMyRpgProfile();
      const [f, c, w, p, lb, fLb, cl, bl] = await Promise.all([
        unifiedGamificationEngine.getFriends(),
        unifiedGamificationEngine.getClanRaidContributions(),
        villainEngine.getActiveWeeklyVillain(),
        unifiedGamificationEngine.getPlayerRpgState(),
        onlineArenaService.fetchLeaderboard('global'),
        onlineArenaService.fetchLeaderboard('friends'),
        onlineArenaService.fetchClans(),
        onlineArenaService.fetchBattleLogs(),
      ]);
      setFriends(f);
      setContributions(c);
      setWeeklyTitan(w);
      setPlayerState(p);
      setLeaderboard(lb.entries);
      setOnlineFriends(fLb.entries.filter((e) => !e.isSelf));
      setMyLeagueInfo({
        rank: lb.myRank,
        trophies: lb.myTrophies,
        league: lb.myLeague,
        isOnlineMode: lb.isOnlineMode,
      });
      setClansData(cl);
      setBattleLogs(bl);
    } catch (e) {
      console.warn('[FriendsClanScreen] load error:', e);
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

  const handleSendSmokeBomb = async (friend: NinjaFriend) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await unifiedGamificationEngine.sendBuddySmokeBomb(friend.friendId);
    showToast({
      title: 'Smoke Bomb Thrown! 💨',
      message: `Sent a stealth smoke bomb rescue alert to ${friend.displayName}.`,
      type: 'success',
      icon: 'fire',
    });
    await loadData();
  };

  const handleAddFriend = async () => {
    if (!friendTagInput.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const res = await onlineArenaService.addFriendOnline(friendTagInput);
    showToast({
      title: res.ok ? 'Clan Invite Dispatched! ✉️' : 'Invite Info',
      message: res.message,
      type: res.ok ? 'success' : 'info',
      icon: 'account-plus',
    });
    if (res.ok) setFriendTagInput('');
  };

  const titanHpPercent =
    weeklyTitan && weeklyTitan.maxHp > 0
      ? Math.max(0, Math.min(100, Math.round((weeklyTitan.currentHp / weeklyTitan.maxHp) * 100)))
      : 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.badge}>DOJO ALLIANCE</Text>
          <Text style={styles.title}>Shadow Clan & Raids</Text>
        </View>
        <TouchableOpacity
          style={styles.profileBtn}
          onPress={() => router.push('/lifeos/profile' as any)}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons name="shield-account" size={20} color="#10B981" />
        </TouchableOpacity>
      </View>

      <ShinobiRealmNav active="friends" />

      {/* Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 54, borderBottomWidth: 1, borderBottomColor: '#1E293B' }}
        contentContainerStyle={[styles.tabsRow, { borderBottomWidth: 0 }]}
      >
        <TouchableOpacity
          style={[styles.tabBtn, { flex: 0, paddingHorizontal: 12 }, activeTab === 'leaderboard' && styles.tabBtnActive]}
          onPress={() => setActiveTab('leaderboard')}
        >
          <Text style={[styles.tabText, activeTab === 'leaderboard' && styles.tabTextActive]}>Leaderboard</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, { flex: 0, paddingHorizontal: 12 }, activeTab === 'clan' && styles.tabBtnActive]}
          onPress={() => setActiveTab('clan')}
        >
          <Text style={[styles.tabText, activeTab === 'clan' && styles.tabTextActive]}>Clans</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, { flex: 0, paddingHorizontal: 12 }, activeTab === 'raid' && styles.tabBtnActive]}
          onPress={() => setActiveTab('raid')}
        >
          <Text style={[styles.tabText, activeTab === 'raid' && styles.tabTextActive]}>Raid Titan</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, { flex: 0, paddingHorizontal: 12 }, activeTab === 'defense' && styles.tabBtnActive]}
          onPress={() => setActiveTab('defense')}
        >
          <Text style={[styles.tabText, activeTab === 'defense' && styles.tabTextActive]}>Defense Log</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, { flex: 0, paddingHorizontal: 12 }, activeTab === 'buddies' && styles.tabBtnActive]}
          onPress={() => setActiveTab('buddies')}
        >
          <Text style={[styles.tabText, activeTab === 'buddies' && styles.tabTextActive]}>Add Shinobi</Text>
        </TouchableOpacity>
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#00E699" />}
      >
        {/* Global / League Leaderboard Tab */}
        {activeTab === 'leaderboard' && (
          <View style={{ marginBottom: 18 }}>
            <View
              style={{
                backgroundColor: '#0F172A',
                borderRadius: 16,
                padding: 14,
                borderWidth: 1,
                borderColor: 'rgba(16,185,129,0.35)',
                marginBottom: 12,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View>
                <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
                  {myLeagueInfo.isOnlineMode ? 'LIVE GLOBAL LEAGUE' : 'LOCAL LEAGUE (SIGN IN FOR GLOBAL)'}
                </Text>
                <Text style={{ color: '#F8FAFC', fontSize: 17, fontWeight: '900', marginTop: 2 }}>
                  🏆 {myLeagueInfo.trophies} Trophies · {myLeagueInfo.league}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: '#FBBF24', fontSize: 18, fontWeight: '900' }}>
                  #{myLeagueInfo.rank ?? '—'}
                </Text>
                <Text style={{ color: '#94A3B8', fontSize: 11 }}>Your Rank</Text>
              </View>
            </View>

            {leaderboard.map((entry) => (
              <TouchableOpacity
                key={entry.userId}
                activeOpacity={0.8}
                onPress={() => setScoutUserId(entry.userId)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  backgroundColor: entry.isSelf ? 'rgba(16,185,129,0.12)' : '#0F172A',
                  borderRadius: 14,
                  padding: 12,
                  marginBottom: 8,
                  borderWidth: 1,
                  borderColor: entry.isSelf ? '#10B981' : '#1E293B',
                }}
              >
                <Text style={{ color: entry.rank <= 3 ? '#FBBF24' : '#94A3B8', fontSize: 15, fontWeight: '900', width: 26 }}>
                  #{entry.rank}
                </Text>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '800' }} numberOfLines={1}>
                      {entry.customName}
                    </Text>
                    <View
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 4,
                        backgroundColor: entry.isOnline ? '#10B981' : '#64748B',
                      }}
                    />
                  </View>
                  <Text style={{ color: '#94A3B8', fontSize: 11 }}>
                    {entry.ninjaBelt} · Lv.{entry.playerLevel} · Keep T{entry.tenshuLevel}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: '#FBBF24', fontSize: 13, fontWeight: '800' }}>🏆 {entry.trophies}</Text>
                  <Text style={{ color: '#10B981', fontSize: 10, fontWeight: '700' }}>Scout / Raid →</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Defense & Raid History Log */}
        {activeTab === 'defense' && (
          <View style={{ marginBottom: 18 }}>
            <Text style={styles.sectionTitle}>Citadel Raid & Defense Log</Text>
            {battleLogs.length === 0 ? (
              <View style={styles.addFriendCard}>
                <Text style={{ color: '#94A3B8', fontSize: 13, lineHeight: 19 }}>
                  No online Citadel raids yet. Scout a rival on the Leaderboard to launch your first raid!
                </Text>
              </View>
            ) : (
              battleLogs.map((log) => (
                <View
                  key={log.id}
                  style={{
                    backgroundColor: '#0F172A',
                    borderRadius: 14,
                    padding: 12,
                    marginBottom: 8,
                    borderWidth: 1,
                    borderColor: log.isDefense ? 'rgba(239,68,68,0.35)' : 'rgba(16,185,129,0.35)',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#F8FAFC', fontSize: 13, fontWeight: '800' }}>
                      {log.isDefense ? `🛡️ Defended vs ${log.attackerName}` : `⚔️ Raided ${log.defenderName}`}
                    </Text>
                    <Text style={{ color: '#94A3B8', fontSize: 11, marginTop: 2 }}>
                      {'★'.repeat(log.stars)} ({log.destructionPct}%) · 🪙 {log.coinsLooted} · 🏆 {log.trophiesDelta >= 0 ? `+${log.trophiesDelta}` : log.trophiesDelta}
                    </Text>
                  </View>
                  {log.isDefense && (
                    <TouchableOpacity
                      onPress={() => setScoutUserId(log.attackerId)}
                      style={{
                        backgroundColor: '#EF4444',
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Revenge</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )}
          </View>
        )}

        {/* Weekly Titan Raid Banner */}
        {weeklyTitan && (
          <View style={styles.raidHeroCard}>
            <View style={styles.raidHeader}>
              <View style={styles.raidIconBox}>
                <MaterialCommunityIcons name="skull" size={32} color="#EF4444" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.raidBadge}>WEEKLY CO-OP RAID TITAN</Text>
                <Text style={styles.raidTitle}>{weeklyTitan.name}</Text>
                <Text style={styles.raidSub}>Phase {weeklyTitan.phase} • Bounty: 2,500 Coins</Text>
              </View>
            </View>

            {/* Titan HP Bar */}
            <View style={styles.titanHpContainer}>
              <View style={styles.titanLabelRow}>
                <Text style={styles.titanLabel}>SHARED CLAN RAID HEALTH</Text>
                <Text style={styles.titanHpVal}>
                  {weeklyTitan.currentHp} / {weeklyTitan.maxHp} HP ({titanHpPercent}%)
                </Text>
              </View>
              <View style={styles.titanHpBg}>
                <View style={[styles.titanHpFill, { width: `${titanHpPercent}%` }]} />
              </View>
            </View>

            <Text style={styles.raidDesc}>
              Every habit, task, and study block completed by your clan members deals slashing damage to Akuma!
            </Text>
          </View>
        )}

        {/* Tab 1: Clan Members & Online Clans */}
        {activeTab === 'clan' && (
          <View>
            <View style={styles.addFriendCard}>
              <Text style={{ color: '#F8FAFC', fontSize: 16, fontWeight: '800' }}>Online Shadow Clans</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 10 }}>
                <TextInput
                  style={[styles.tagInput, { flex: 1, marginBottom: 0 }]}
                  placeholder="New Clan Name..."
                  placeholderTextColor="#64748B"
                  value={clanNameInput}
                  onChangeText={setClanNameInput}
                />
                <TouchableOpacity
                  style={[styles.sendInviteBtn, { paddingHorizontal: 14, justifyContent: 'center' }]}
                  onPress={async () => {
                    if (!clanNameInput.trim()) return;
                    const ok = await onlineArenaService.createClan(clanNameInput, 'Focus Shinobi Clan');
                    showToast({
                      title: ok ? 'Clan Created!' : 'Sign In Required',
                      message: ok
                        ? `${clanNameInput} is now live online!`
                        : 'Sign in to Cloud Sync in Settings to create online clans.',
                      type: ok ? 'success' : 'info',
                      icon: 'shield-account',
                    });
                    if (ok) {
                      setClanNameInput('');
                      await loadData();
                    }
                  }}
                >
                  <Text style={styles.sendInviteText}>CREATE</Text>
                </TouchableOpacity>
              </View>

              {clansData.clans.map((c) => (
                <View
                  key={c.clanId}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 8,
                    borderTopWidth: 1,
                    borderTopColor: 'rgba(255,255,255,0.06)',
                  }}
                >
                  <View>
                    <Text style={{ color: '#F8FAFC', fontSize: 13, fontWeight: '800' }}>
                      {c.name} ({c.tag})
                    </Text>
                    <Text style={{ color: '#94A3B8', fontSize: 11 }}>
                      {c.memberCount} members · 🏆 {c.totalTrophies} Trophies
                    </Text>
                  </View>
                  {clansData.myClanId === c.clanId ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '800' }}>JOINED</Text>
                      <TouchableOpacity
                        onPress={async () => {
                          const ok = await onlineArenaService.leaveClan();
                          if (ok) await loadData();
                        }}
                        style={{
                          backgroundColor: 'rgba(239,68,68,0.16)',
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 8,
                        }}
                      >
                        <Text style={{ color: '#F87171', fontSize: 11, fontWeight: '800' }}>Leave</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={async () => {
                        const ok = await onlineArenaService.joinClan(c.clanId);
                        if (ok) await loadData();
                      }}
                      style={{
                        backgroundColor: 'rgba(16,185,129,0.16)',
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                      }}
                    >
                      <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '800' }}>Join</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>

            {clansData.myClanMembers.length > 0 && (
              <View style={[styles.addFriendCard, { marginTop: 12 }]}>
                <Text style={{ color: '#F8FAFC', fontSize: 16, fontWeight: '800', marginBottom: 8 }}>
                  My Clan Members ({clansData.myClanMembers.length})
                </Text>
                {clansData.myClanMembers.map((m) => (
                  <TouchableOpacity
                    key={m.userId}
                    onPress={() => setScoutUserId(m.userId)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 9,
                      borderTopWidth: 1,
                      borderTopColor: 'rgba(255,255,255,0.06)',
                    }}
                  >
                    <View>
                      <Text style={{ color: '#F8FAFC', fontSize: 13, fontWeight: '800' }}>
                        {m.customName} {m.isLeader ? '👑' : ''} {m.isSelf ? '(You)' : ''}
                      </Text>
                      <Text style={{ color: '#94A3B8', fontSize: 11 }}>
                        {m.ninjaTag} · Lv.{m.playerLevel} {m.ninjaBelt}
                      </Text>
                    </View>
                    <Text style={{ color: '#F59E0B', fontSize: 12, fontWeight: '800' }}>
                      {m.trophies} 🏆
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Shadow Dojo Friends ({onlineFriends.length + friends.length})
              </Text>
              <Text style={styles.sectionSubtitle}>Tap any friend to view profile, raid, or duel</Text>
            </View>

            {onlineFriends.map((ef) => (
              <TouchableOpacity
                key={ef.userId}
                onPress={() => setScoutUserId(ef.userId)}
                style={styles.friendCard}
              >
                <View style={styles.friendAvatar}>
                  <MaterialCommunityIcons name="ninja" size={26} color="#00E699" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.friendName}>{ef.customName}</Text>
                    <Text style={styles.friendTag}>{ef.ninjaTag}</Text>
                  </View>
                  <Text style={styles.friendWeapon}>
                    Lv.{ef.playerLevel} {ef.ninjaBelt} · {ef.league}
                  </Text>
                  <Text style={styles.friendStats}>
                    🏆 {ef.trophies} Trophies · 🏯 Keep Lv.{ef.tenshuLevel}
                  </Text>
                </View>
                <Text style={{ color: '#38BDF8', fontSize: 12, fontWeight: '800' }}>Scout →</Text>
              </TouchableOpacity>
            ))}

            {friends.map((f) => (
              <View key={f.friendId} style={styles.friendCard}>
                <View style={styles.friendAvatar}>
                  <MaterialCommunityIcons name="ninja" size={26} color="#00E699" />
                </View>

                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.friendName}>{f.displayName}</Text>
                    <Text style={styles.friendTag}>{f.ninjaTag}</Text>
                  </View>
                  <Text style={styles.friendWeapon}>
                    {f.beltRank} • {f.equippedWeaponName}
                  </Text>
                  <Text style={styles.friendStats}>
                    🔥 {f.streakDays}d streak • ⏱️ {Math.round(f.totalFocusMinutes / 60)}h focus • 🏯 Tier {f.castleLevel}
                  </Text>
                </View>

                <View style={styles.friendActionsCol}>
                  <TouchableOpacity
                    style={styles.duelBtn}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      setSelectedDuelFriend(f);
                      setShowDuelModal(true);
                    }}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons name="sword-cross" size={14} color="#070A11" />
                    <Text style={styles.duelBtnText}>DUEL</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.smokeBtn}
                    onPress={() => handleSendSmokeBomb(f)}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons name="fire" size={14} color="#F59E0B" />
                    <Text style={styles.smokeBtnText}>RESCUE</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Tab 2: Co-Op Raid Live Ticker */}
        {activeTab === 'raid' && (
          <View>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Live Clan Combat Ticker</Text>
              <Text style={styles.sectionSubtitle}>Recent joint attacks on the weekly colossus</Text>
            </View>

            {contributions.length === 0 ? (
              <View style={styles.emptyTicker}>
                <Text style={styles.emptyTickerText}>No attacks recorded yet this week. Complete a task to strike!</Text>
              </View>
            ) : (
              contributions.map((c) => (
                <View key={c.id} style={styles.contribCard}>
                  <MaterialCommunityIcons name="sword" size={18} color="#EF4444" />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.contribTitle}>
                      <Text style={{ fontWeight: '800', color: '#00E699' }}>{c.displayName}</Text> dealt {c.damageDealt} damage!
                    </Text>
                    <Text style={styles.contribSub}>{c.actionSummary}</Text>
                  </View>
                  <Text style={styles.contribTime}>Just now</Text>
                </View>
              ))
            )}
          </View>
        )}

        {/* Tab 3: Add Shinobi */}
        {activeTab === 'buddies' && (
          <View style={styles.addFriendCard}>
            <MaterialCommunityIcons name="account-plus" size={40} color="#00E699" />
            <Text style={styles.addTitle}>Recruit Shinobi Ally</Text>
            <Text style={styles.addSub}>
              Enter a friend&apos;s Ninja Tag (e.g. #NINJA-4821) to join forces in Clan Raids.
            </Text>

            <TextInput
              style={styles.tagInput}
              placeholder="#NINJA-XXXX"
              placeholderTextColor="#64748B"
              value={friendTagInput}
              onChangeText={setFriendTagInput}
              autoCapitalize="characters"
            />

            <TouchableOpacity style={styles.sendInviteBtn} onPress={handleAddFriend} activeOpacity={0.8}>
              <Text style={styles.sendInviteText}>SEND ALLIANCE REQUEST</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <FriendCastleDuelModal
        visible={showDuelModal}
        friend={selectedDuelFriend}
        attackerLevel={playerState?.playerLevel || 1}
        weaponMultiplier={playerState?.equippedWeapon.multiplier || 1.2}
        weaponName={playerState?.equippedWeapon.name || 'Bamboo Shinai'}
        onClose={() => setShowDuelModal(false)}
        onDuelComplete={() => void loadData()}
      />

      <OnlinePlayerModal
        visible={Boolean(scoutUserId)}
        userId={scoutUserId}
        onClose={() => setScoutUserId(null)}
        onRaidCompleted={() => void loadData()}
        onStartBrainDuel={async (opp) => {
          setScoutUserId(null);
          const room = await arenaMultiplayerService.createRoom('memory-grid', 15);
          showToast({
            title: `1v1 Duel Room ${room.roomCode} Ready! 🧠`,
            message: `Share ${room.roomCode} with ${opp.customName} on Web or Mobile.`,
            type: 'success',
            icon: 'brain',
          });
          router.push({
            pathname: '/lifeos/arena/[slug]',
            params: {
              slug: 'memory-grid',
              mode: 'room',
              roomId: room.roomId,
              roomCode: room.roomCode,
              seed: String(room.seed),
            },
          } as any);
        }}
      />
      <LifeOSMascotChatFab buddy="padippu" domain="Dojo Friends & Co-op" />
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
  profileBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
  },
  tabBtnActive: {
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primary,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textMuted,
  },
  tabTextActive: {
    color: theme.primary,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  raidHeroCard: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: theme.danger,
    padding: 18,
    marginBottom: 20,
  },
  raidHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  raidIconBox: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  raidBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.danger,
    letterSpacing: 1.5,
  },
  raidTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 2,
  },
  raidSub: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 2,
  },
  titanHpContainer: {
    marginTop: 14,
  },
  titanLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  titanLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 1,
  },
  titanHpVal: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.danger,
  },
  titanHpBg: {
    height: 7,
    backgroundColor: theme.cardBorder,
    borderRadius: 4,
    overflow: 'hidden',
  },
  titanHpFill: {
    height: '100%',
    backgroundColor: theme.danger,
    borderRadius: 4,
  },
  raidDesc: {
    fontSize: 12,
    color: theme.textSecondary,
    lineHeight: 17,
    marginTop: 12,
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
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    padding: 14,
    marginBottom: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  friendAvatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  friendActionsCol: {
    gap: 6,
    marginLeft: 8,
  },
  duelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 4,
  },
  duelBtnText: {
    color: theme.bg,
    fontSize: 10,
    fontWeight: '800',
  },
  friendName: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  friendTag: {
    fontSize: 11,
    color: theme.primary,
    fontWeight: '700',
  },
  friendWeapon: {
    fontSize: 12,
    color: theme.textSecondary,
    marginTop: 2,
  },
  friendStats: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 3,
  },
  smokeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: theme.warning,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smokeBtnText: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.warning,
  },
  contribCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    padding: 12,
    marginBottom: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  contribTitle: {
    fontSize: 13,
    color: theme.textPrimary,
  },
  contribSub: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  contribTime: {
    fontSize: 11,
    color: theme.textMuted,
  },
  emptyTicker: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  emptyTickerText: {
    color: theme.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  addFriendCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    padding: 24,
    alignItems: 'center',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  addTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 10,
  },
  addSub: {
    fontSize: 13,
    color: theme.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 20,
  },
  tagInput: {
    width: '100%',
    backgroundColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: '800',
    color: theme.primary,
    textAlign: 'center',
    letterSpacing: 2,
    marginBottom: 16,
  },
  sendInviteBtn: {
    width: '100%',
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  sendInviteText: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.bg,
    letterSpacing: 1,
  },
});

