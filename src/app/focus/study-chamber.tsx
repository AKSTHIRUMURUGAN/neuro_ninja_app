import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNinjaAlert } from '../../context/ninja-alert-context';

interface ChamberMember {
  id: string;
  name: string;
  initials: string;
  color: string;
  focusMinutes: number;
  isFocusing: boolean;
  isSelf?: boolean;
  verified?: boolean;
}

const STORAGE_ROOM_MINUTES_KEY = '@study_room_user_minutes_v1';

const INITIAL_MEMBERS: ChamberMember[] = [
  { id: 'u_noones', name: 'No-ones', initials: 'N', color: '#FDE047', focusMinutes: 920, isFocusing: true },
  { id: 'u_zenith', name: 'Zenith', initials: 'Z', color: '#E2E8F0', focusMinutes: 482, isFocusing: true },
  { id: 'u_sowmya', name: 'Sowmya', initials: 'S', color: '#FEF08A', focusMinutes: 325, isFocusing: true },
  { id: 'u_ami', name: 'ami', initials: 'A', color: '#93C5FD', focusMinutes: 312, isFocusing: true },
  { id: 'u_smit', name: 'Smit', initials: 'S', color: '#FDE68A', focusMinutes: 267, isFocusing: true, verified: true },
  { id: 'u_twinkle', name: 'Twinkle', initials: 'T', color: '#F8FAFC', focusMinutes: 259, isFocusing: true },
  { id: 'u_gairi', name: 'gairi', initials: 'G', color: '#FACC15', focusMinutes: 191, isFocusing: true },
  { id: 'u_ixce', name: 'ixce', initials: 'I', color: '#EC4899', focusMinutes: 172, isFocusing: true },
  { id: 'u_self', name: 'You', initials: 'Y', color: '#93C5FD', focusMinutes: 0, isFocusing: false, isSelf: true },
  { id: 'u_gowtham', name: 'Gowtham', initials: 'G', color: '#64748B', focusMinutes: 0, isFocusing: false },
  { id: 'u_aman', name: 'Aman', initials: 'A', color: '#94A3B8', focusMinutes: 0, isFocusing: false },
  { id: 'u_tanu', name: 'Tanu', initials: 'T', color: '#64748B', focusMinutes: 0, isFocusing: false, verified: true },
  { id: 'u_thisa', name: 'thisa', initials: 'T', color: '#475569', focusMinutes: 0, isFocusing: false },
  { id: 'u_ziya', name: 'ziya', initials: 'Z', color: '#475569', focusMinutes: 0, isFocusing: false },
];

function formatMins(mins: number): string {
  if (mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function StudyChamberScreen() {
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
  const [selfMinutes, setSelfMinutes] = useState(0);

  useEffect(() => {
    void AsyncStorage.getItem(`${STORAGE_ROOM_MINUTES_KEY}:${roomId}`).then((raw) => {
      if (raw) {
        const val = Number(raw);
        if (!Number.isNaN(val)) setSelfMinutes(val);
      }
    });
  }, [roomId]);

  const members = useMemo(() => {
    const isPrivateSingle = Number(membersCount) <= 1 && privacy === 'Private';
    const base = isPrivateSingle
      ? INITIAL_MEMBERS.filter((m) => m.isSelf)
      : INITIAL_MEMBERS;
    return base.map((m) => (m.isSelf ? { ...m, focusMinutes: selfMinutes } : m));
  }, [membersCount, privacy, selfMinutes]);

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
        message: `Let's focus together! Join "${title}" on NeuroNinja with code ${inviteCode} and crush our goals without distractions.`,
      });
    } catch {}
  };

  const handleCheer = (memberName: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showToast({
      title: 'Focus Cheer Sent!',
      message: `Sent a Shinobi spark to ${memberName}.`,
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

  const displayMemberCount = Math.max(members.length, Number(membersCount) || 1);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#F8FAFC" />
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
            void AsyncStorage.getItem('@study_rooms_custom_v1').then(async (raw) => {
              if (!raw) {
                router.back();
                return;
              }
              const list = JSON.parse(raw);
              const next = Array.isArray(list) ? list.filter((g: any) => g.id !== roomId) : [];
              await AsyncStorage.setItem('@study_rooms_custom_v1', JSON.stringify(next));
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
        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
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
                onPress={() => handleCheer(m.name)}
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
            <Text style={styles.inviteCodeText}>Room Code: {inviteCode}</Text>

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
                        message: `Share invite code ${inviteCode} with friends.`,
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

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#070A11' },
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
    backgroundColor: '#0F1829',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  groupTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '900' },
  groupSubtitle: { color: '#94A3B8', fontSize: 11.5, marginTop: 1 },
  inviteHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 230, 153, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
  },
  inviteHeaderText: { color: '#00E699', fontSize: 11.5, fontWeight: '800' },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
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
  tabItemActive: { borderBottomColor: '#F8FAFC' },
  tabText: { color: '#64748B', fontSize: 14, fontWeight: '700' },
  tabTextActive: { color: '#F8FAFC', fontWeight: '900' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#00E699' },
  scrollBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 100, gap: 12 },
  leagueBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  leagueWeek: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '800' },
  leagueTier: { color: '#CBD5E1', fontSize: 13.5, fontWeight: '800' },
  leagueSub: { color: '#64748B', fontSize: 11.5, marginTop: 2 },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  leaderRowSelf: {
    backgroundColor: 'rgba(0, 230, 153, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.35)',
  },
  rankText: { color: '#94A3B8', fontSize: 13, fontWeight: '800', width: 18 },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { color: '#070A11', fontSize: 15, fontWeight: '900' },
  memberName: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '800' },
  youTag: { color: '#00E699', fontSize: 11, fontWeight: '700' },
  memberTime: { color: '#CBD5E1', fontSize: 13.5, fontWeight: '800' },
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
    backgroundColor: '#0F1829',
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
  gridInitials: { color: '#070A11', fontSize: 22, fontWeight: '900' },
  cheerBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#1E293B',
    borderWidth: 1.5,
    borderColor: '#070A11',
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
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridName: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  gridTime: { color: '#94A3B8', fontSize: 11.5, fontWeight: '600' },
  notFocusingHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  grayDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#64748B' },
  notFocusingTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '800' },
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
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startFocusText: { color: '#070A11', fontSize: 16, fontWeight: '900' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.85)', justifyContent: 'flex-end' },
  inviteSheet: {
    backgroundColor: '#0F1829',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 24,
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 1,
    borderColor: '#1E293B',
  },
  sheetClose: { alignSelf: 'flex-end', padding: 4 },
  inviteHeroRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#93C5FD',
    borderWidth: 3,
    borderColor: '#00E699',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteHeroInitial: { color: '#1E3A8A', fontSize: 34, fontWeight: '900' },
  inviteSheetTitle: { color: '#F8FAFC', fontSize: 18, fontWeight: '900', textAlign: 'center', lineHeight: 25 },
  inviteCodeText: { color: '#00E699', fontSize: 12.5, fontWeight: '800', letterSpacing: 1 },
  invitePrimaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    paddingVertical: 14,
  },
  invitePrimaryText: { color: '#070A11', fontSize: 15, fontWeight: '900' },
  shareIconsRow: { flexDirection: 'row', gap: 24, marginTop: 4 },
  shareIconBtn: { alignItems: 'center', gap: 6 },
  shareCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#162238',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareLabel: { color: '#94A3B8', fontSize: 11.5, fontWeight: '700' },
});
