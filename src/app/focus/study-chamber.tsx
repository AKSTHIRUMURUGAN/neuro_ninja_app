import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import {
  fetchStudyChamber,
  leaveStudyRoom,
  sendChamberCheer,
  type StudyChamberMember,
} from '../../services/focus/study-rooms-api';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type ChamberMember = StudyChamberMember & { verified?: boolean };

function formatMins(mins: number): string {
  if (mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function StudyChamberScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();
  const {
    roomId = 'grp_townhall',
    title = 'Focus Group',
    privacy = 'Public',
    membersCount = '1',
    inviteCode = 'NINJA24',
    autoInvite = '0',
  } = useLocalSearchParams<{
    roomId?: string;
    title?: string;
    privacy?: string;
    membersCount?: string;
    inviteCode?: string;
    autoInvite?: string;
  }>();

  const [activeTab, setActiveTab] = useState<'leaderboard' | 'live'>('live');
  const [inviteOpen, setInviteOpen] = useState(autoInvite === '1');
  const [members, setMembers] = useState<ChamberMember[]>([]);
  const [liveMemberCount, setLiveMemberCount] = useState(Number(membersCount) || 1);
  const [liveInviteCode, setLiveInviteCode] = useState(inviteCode);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadChamber = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    const res = await fetchStudyChamber(roomId);
    if (res.ok && res.data) {
      setMembers(res.data.members);
      setLiveMemberCount(res.data.room.membersCount);
      if (res.data.room.inviteCode) setLiveInviteCode(res.data.room.inviteCode);
    }
    setLoading(false);
    setRefreshing(false);
  }, [roomId]);

  useEffect(() => {
    let active = true;
    const syncOnce = () => {
      void fetchStudyChamber(roomId).then((res) => {
        if (!active) return;
        if (res.ok && res.data) {
          setMembers(res.data.members);
          setLiveMemberCount(res.data.room.membersCount);
          if (res.data.room.inviteCode) setLiveInviteCode(res.data.room.inviteCode);
        }
        setLoading(false);
      });
    };
    syncOnce();
    const id = setInterval(syncOnce, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [roomId]);

  const selfMinutes = useMemo(
    () => members.find((m) => m.isSelf)?.focusMinutes ?? 0,
    [members]
  );

  const sortedLeaderboard = useMemo(
    () => [...members].sort((a, b) => b.focusMinutes - a.focusMinutes),
    [members]
  );

  const focusingNow = useMemo(() => members.filter((m) => m.isFocusing), [members]);
  const notFocusing = useMemo(() => members.filter((m) => !m.isFocusing), [members]);

  const remainingForBronze = Math.max(0, 336 - selfMinutes);

  const handleShareInvite = async () => {
    try {
      await Share.share({
        message: `Let's focus together! Join "${title}" on NeuroNinja with code ${liveInviteCode} and crush our goals without distractions.`,
      });
    } catch {}
  };

  const handleCheer = (member: ChamberMember) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void sendChamberCheer(roomId, member.id);
    showToast({
      title: 'Focus Cheer Sent!',
      message: `Sent a Shinobi spark to ${member.name}.`,
      type: 'success',
      icon: 'fire',
    });
  };

  const handleStartFocus = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push({
      pathname: '/focus/pomodoro' as any,
      params: {
        roomId,
        roomName: title,
        label: `Focus: ${title}`,
      },
    });
  };

  const displayMemberCount = Math.max(members.length, liveMemberCount);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerMetaRow}>
          <View style={styles.groupEmblem}>
            <MaterialCommunityIcons name="chair-school" size={22} color="#F59E0B" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.groupTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.groupSubtitle}>
              {displayMemberCount > 999 ? `${(displayMemberCount / 1000).toFixed(1)}k+` : displayMemberCount}{' '}
              {displayMemberCount === 1 ? 'member' : 'members'} · {privacy}
            </Text>
          </View>
        </View>
        <TouchableOpacity style={styles.inviteHeaderPill} onPress={() => setInviteOpen(true)}>
          <Ionicons name="person-add-outline" size={14} color="#00E699" />
          <Text style={styles.inviteHeaderText}>Invite friends</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            void leaveStudyRoom(roomId).then(() => {
              showToast({
                title: 'Left Focus Group',
                message: `Removed ${title} from Your Groups.`,
                type: 'info',
                icon: 'exit-run',
              });
              router.back();
            });
          }}
        >
          <Ionicons name="exit-outline" size={20} color="#94A3B8" />
        </TouchableOpacity>
      </View>

      {/* Dual Tab Switcher: Leaderboard | Live */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'leaderboard' && styles.tabItemActive]}
          onPress={() => setActiveTab('leaderboard')}
        >
          <Text style={[styles.tabText, activeTab === 'leaderboard' && styles.tabTextActive]}>
            Leaderboard
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'live' && styles.tabItemActive]}
          onPress={() => setActiveTab('live')}
        >
          <View style={styles.liveDot} />
          <Text style={[styles.tabText, activeTab === 'live' && styles.tabTextActive]}>
            Live ({focusingNow.length})
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'leaderboard' ? (
        <ScrollView
          contentContainerStyle={styles.scrollBody}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadChamber(true)}
              tintColor="#00E699"
            />
          }
        >
          <View style={styles.leagueBanner}>
            <View>
              <Text style={styles.leagueWeek}>This Week</Text>
              <Text style={styles.leagueSub}>Resets Sunday</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.leagueTier}>
                {remainingForBronze === 0 ? '🥉 Bronze League' : 'No league'}
              </Text>
              <Text style={styles.leagueSub}>
                {remainingForBronze === 0
                  ? 'Bronze tier unlocked!'
                  : `${formatMins(remainingForBronze)} more for Bronze`}
              </Text>
            </View>
          </View>

          {sortedLeaderboard.map((m, idx) => (
            <View
              key={m.id}
              style={[styles.leaderRow, m.isSelf && styles.leaderRowSelf]}
            >
              <Text style={styles.rankText}>{idx + 1}</Text>
              <View style={[styles.avatarCircle, { backgroundColor: m.color }]}>
                <Text style={styles.avatarInitials}>{m.initials}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.memberName}>{m.name}</Text>
                {m.isSelf && <Text style={styles.youTag}>You</Text>}
              </View>
              <Text style={styles.memberTime}>{formatMins(m.focusMinutes)}</Text>
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* Live Focusing 3-Column Grid */}
          <View style={styles.gridWrap}>
            {loading ? (
              <View style={{ paddingVertical: 16, width: '100%', alignItems: 'center' }}>
                <ActivityIndicator color="#00E699" />
              </View>
            ) : null}
            <TouchableOpacity style={styles.gridCell} onPress={() => setInviteOpen(true)}>
              <View style={styles.inviteCircleDashed}>
                <Ionicons name="person-add-outline" size={22} color="#94A3B8" />
              </View>
              <Text style={styles.gridName}>Invite a{'\n'}friend</Text>
            </TouchableOpacity>

            {focusingNow.map((m) => (
              <TouchableOpacity
                key={m.id}
                style={styles.gridCell}
                onPress={() => handleCheer(m)}
              >
                <View style={[styles.gridAvatar, { backgroundColor: m.color }]}>
                  <Text style={styles.gridInitials}>{m.initials}</Text>
                  <View style={styles.cheerBadge}>
                    <Ionicons name="happy-outline" size={12} color="#F8FAFC" />
                  </View>
                  {m.verified && (
                    <View style={styles.verifiedBadge}>
                      <Ionicons name="checkmark" size={10} color="#070A11" />
                    </View>
                  )}
                </View>
                <Text style={styles.gridName} numberOfLines={1}>{m.name}</Text>
                <Text style={styles.gridTime}>{formatMins(m.focusMinutes)}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Not Focusing Section */}
          <View style={styles.notFocusingHeader}>
            <View style={styles.grayDot} />
            <Text style={styles.notFocusingTitle}>Not focusing</Text>
          </View>

          <View style={styles.gridWrap}>
            {notFocusing.map((m) => (
              <View key={m.id} style={styles.gridCell}>
                <View style={[styles.gridAvatar, { backgroundColor: '#1E293B', opacity: 0.75 }]}>
                  <Text style={[styles.gridInitials, { color: '#CBD5E1' }]}>{m.initials}</Text>
                </View>
                <Text style={[styles.gridName, { color: '#94A3B8' }]} numberOfLines={1}>
                  {m.name}
                </Text>
                <Text style={styles.gridTime}>{formatMins(m.focusMinutes)}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {/* Pinned Start Focus CTA */}
      <View style={styles.bottomFooter}>
        <TouchableOpacity style={styles.startFocusBtn} onPress={handleStartFocus} activeOpacity={0.85}>
          <Text style={styles.startFocusText}>Start Focus</Text>
        </TouchableOpacity>
      </View>

      {/* Invite Friends Bottom Sheet */}
      <Modal visible={inviteOpen} transparent animationType="slide" onRequestClose={() => setInviteOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.inviteSheet}>
            <TouchableOpacity style={styles.sheetClose} onPress={() => setInviteOpen(false)}>
              <Ionicons name="close" size={20} color="#94A3B8" />
            </TouchableOpacity>
            <View style={styles.inviteHeroRing}>
              <Text style={styles.inviteHeroInitial}>{title.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={styles.inviteSheetTitle}>
              Invite your friends to{'\n'}
              {title} and focus together
            </Text>
            <Text style={styles.inviteCodeText}>Room Code: {liveInviteCode}</Text>

            <TouchableOpacity style={styles.invitePrimaryBtn} onPress={() => void handleShareInvite()}>
              <Ionicons name="logo-whatsapp" size={20} color="#22C55E" />
              <Text style={styles.invitePrimaryText}>Invite your friends</Text>
            </TouchableOpacity>

            <View style={styles.shareIconsRow}>
              {[
                { label: 'Share', icon: 'share-social-outline' },
                { label: 'Copy code', icon: 'copy-outline' },
              ].map((act) => (
                <TouchableOpacity
                  key={act.label}
                  style={styles.shareIconBtn}
                  onPress={() => {
                    if (act.label === 'Copy code') {
                      showToast({
                        title: 'Code Copied',
                        message: `Share invite code ${liveInviteCode} with friends.`,
                        type: 'info',
                        icon: 'content-copy',
                      });
                    } else {
                      void handleShareInvite();
                    }
                  }}
                >
                  <View style={styles.shareCircle}>
                    <Ionicons name={act.icon as any} size={18} color="#F8FAFC" />
                  </View>
                  <Text style={styles.shareLabel}>{act.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  backBtn: { padding: 4 },
  headerMetaRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  groupEmblem: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  groupTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '900' },
  groupSubtitle: { color: theme.textSecondary, fontSize: 11.5, marginTop: 1 },
  inviteHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
  },
  inviteHeaderText: { color: theme.primary, fontSize: 11.5, fontWeight: '800' },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: { borderBottomColor: theme.textPrimary },
  tabText: { color: theme.textMuted, fontSize: 14, fontWeight: '700' },
  tabTextActive: { color: theme.textPrimary, fontWeight: '900' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.primary },
  scrollBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 100, gap: 12 },
  leagueBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  leagueWeek: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' },
  leagueTier: { color: theme.textSecondary, fontSize: 13.5, fontWeight: '800' },
  leagueSub: { color: theme.textMuted, fontSize: 11.5, marginTop: 2 },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  leaderRowSelf: {
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  rankText: { color: theme.textSecondary, fontSize: 13, fontWeight: '800', width: 18 },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { color: theme.bg, fontSize: 15, fontWeight: '900' },
  memberName: { color: theme.textPrimary, fontSize: 14.5, fontWeight: '800' },
  youTag: { color: theme.primary, fontSize: 11, fontWeight: '700' },
  memberTime: { color: theme.textSecondary, fontSize: 13.5, fontWeight: '800' },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    rowGap: 18,
  },
  gridCell: { width: '33.33%', alignItems: 'center', gap: 5 },
  inviteCircleDashed: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#334155',
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridAvatar: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  gridInitials: { color: theme.bg, fontSize: 22, fontWeight: '900' },
  cheerBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.cardBorder,
    borderWidth: 1.5,
    borderColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: theme.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridName: { color: theme.textPrimary, fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  gridTime: { color: theme.textSecondary, fontSize: 11.5, fontWeight: '600' },
  notFocusingHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  grayDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.textMuted },
  notFocusingTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  bottomFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    paddingBottom: 20,
    paddingTop: 10,
    backgroundColor: 'rgba(7, 10, 17, 0.92)',
  },
  startFocusBtn: {
    backgroundColor: theme.textPrimary,
    borderRadius: 999,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startFocusText: { color: theme.bg, fontSize: 16, fontWeight: '900' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.85)', justifyContent: 'flex-end' },
  inviteSheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 24,
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  sheetClose: { alignSelf: 'flex-end', padding: 4 },
  inviteHeroRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#93C5FD',
    borderWidth: 3,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteHeroInitial: { color: '#1E3A8A', fontSize: 34, fontWeight: '900' },
  inviteSheetTitle: { color: theme.textPrimary, fontSize: 18, fontWeight: '900', textAlign: 'center', lineHeight: 25 },
  inviteCodeText: { color: theme.primary, fontSize: 12.5, fontWeight: '800', letterSpacing: 1 },
  invitePrimaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: theme.textPrimary,
    borderRadius: 999,
    paddingVertical: 14,
  },
  invitePrimaryText: { color: theme.bg, fontSize: 15, fontWeight: '900' },
  shareIconsRow: { flexDirection: 'row', gap: 24, marginTop: 4 },
  shareIconBtn: { alignItems: 'center', gap: 6 },
  shareCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareLabel: { color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' },
});
