import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNetwork } from '../../context/network-context';
import {
  createStudyRoom,
  fetchStudyRooms,
  joinStudyRoomByCode,
  joinStudyRoomById,
  type StudyRoomSummary,
} from '../../services/focus/study-rooms-api';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export type FocusGroupItem = StudyRoomSummary;

const GROUP_CATEGORIES = [
  'IIT JEE',
  'NEET',
  'Class 12',
  'Class 11',
  'Class 10',
  'UPSC',
  'CA',
  'SSC',
  'State Govt Exams',
  'NEET PG',
  'GATE',
  'Coding & Tech',
  'Others',
];

export default function StudyRoomsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();
  const { requireOnline, showOfflinePrompt } = useNetwork();
  const [myGroups, setMyGroups] = useState<FocusGroupItem[]>([]);
  const [suggested, setSuggested] = useState<FocusGroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [exploreQuery, setExploreQuery] = useState('');
  const [exploreFilter, setExploreFilter] = useState('All');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningByCode, setJoiningByCode] = useState(false);

  // 3-Step Create Group Wizard
  const [createOpen, setCreateOpen] = useState(false);
  const [createStep, setCreateStep] = useState<1 | 2 | 3>(1);
  const [groupName, setGroupName] = useState('');
  const [groupCategory, setGroupCategory] = useState('');
  const [groupPrivacy, setGroupPrivacy] = useState<'Public' | 'Private' | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<{ message: string; isAuthError?: boolean } | null>(null);

  const loadRooms = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    const res = await fetchStudyRooms();
    if (res.ok && res.data) {
      setMyGroups(res.data.myRooms);
      setSuggested(res.data.discoverRooms);
      setApiError(null);
    } else {
      setApiError(res.error || 'Could not load online study rooms');
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchStudyRooms().then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setMyGroups(res.data.myRooms);
        setSuggested(res.data.discoverRooms);
        setApiError(null);
      } else {
        setApiError(res.error || 'Could not load online study rooms');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const openChamber = (group: FocusGroupItem, autoInvite = false) => {
    void Haptics.selectionAsync();
    router.push({
      pathname: '/focus/study-chamber' as any,
      params: {
        roomId: group.id,
        title: group.title,
        category: group.category,
        privacy: group.privacy,
        membersCount: String(group.membersCount),
        liveCount: String(group.liveCount),
        inviteCode: group.inviteCode || '',
        autoInvite: autoInvite ? '1' : '0',
      },
    });
  };

  const handleJoinSuggested = async (group: FocusGroupItem) => {
    const okNet = await requireOnline('Joining a Study Room', () => {
      void handleJoinSuggested(group);
    });
    if (!okNet) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (!group.joined) {
      const res = await joinStudyRoomById(group.id);
      if (!res.ok) {
        if (res.isOffline) {
          showOfflinePrompt('Joining a Study Room', () => {
            void handleJoinSuggested(group);
          });
          return;
        }
        showToast({ title: 'Could not join', message: res.error || 'Try again', type: 'warning' });
        return;
      }
      await loadRooms(true);
    }
    setExploreOpen(false);
    openChamber({ ...group, joined: true });
  };

  const handleJoinByCode = async () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (!code || joiningByCode) return;
    const okNet = await requireOnline('Joining a Study Room', () => {
      void handleJoinByCode();
    });
    if (!okNet) return;
    setJoiningByCode(true);
    const res = await joinStudyRoomByCode(code);
    setJoiningByCode(false);
    if (!res.ok || !res.data?.room) {
      if (res.isOffline) {
        showOfflinePrompt('Joining a Study Room', () => {
          void handleJoinByCode();
        });
        return;
      }
      showToast({
        title: 'Invalid Invite Code',
        message: res.error || 'No study group matches that code.',
        type: 'warning',
      });
      return;
    }
    setJoinCodeInput('');
    await loadRooms(true);
    openChamber(res.data.room);
  };

  const handleCreateGroup = async () => {
    if (creating) return;
    const okNet = await requireOnline('Creating a Study Room', () => {
      void handleCreateGroup();
    });
    if (!okNet) return;
    const trimmedName = groupName.trim();
    if (trimmedName.length < 2) {
      setCreateError({ message: 'Please enter a group name with at least 2 characters.' });
      setCreateStep(1);
      return;
    }
    if (!groupCategory) {
      setCreateError({ message: 'Please select a category for your group.' });
      setCreateStep(2);
      return;
    }
    if (!groupPrivacy) {
      setCreateError({ message: 'Please choose Public or Private access.' });
      return;
    }

    setCreating(true);
    setCreateError(null);
    const res = await createStudyRoom({
      title: trimmedName,
      category: groupCategory,
      privacy: groupPrivacy,
      iconName: groupPrivacy === 'Private' ? 'lock' : 'chair-school',
      iconColor: groupPrivacy === 'Private' ? '#F59E0B' : '#00E699',
    });
    setCreating(false);

    if (!res.ok || !res.data?.room) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const isAuthError = res.status === 401;
      const errMsg =
        typeof res.error === 'string' && res.error.trim()
          ? res.error.trim()
          : isAuthError
            ? 'Please sign in via Cloud Sync to create online study rooms.'
            : 'Could not create your study room. Check your connection and try again.';
      setCreateError({ message: errMsg, isAuthError });
      return;
    }

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const created = res.data.room;
    setMyGroups((prev) => [created, ...prev]);
    setCreateOpen(false);
    setCreateStep(1);
    setGroupName('');
    setGroupCategory('');
    setGroupPrivacy(null);
    setCreateError(null);
    showToast({
      title: 'Study Room Created',
      message: `${created.title} is ready. Invite your friends!`,
      type: 'success',
    });
    openChamber(created, true);
  };

  const exploreFiltered = useMemo(() => {
    const q = exploreQuery.trim().toLowerCase();
    return suggested.filter((g) => {
      const matchesFilter = exploreFilter === 'All' || g.category === exploreFilter;
      const matchesQ = !q || g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q);
      return matchesFilter && matchesQ;
    });
  }, [exploreFilter, exploreQuery, suggested]);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Focus Groups</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            style={styles.headerLinkPill}
            onPress={() => router.push('/(tabs)/blocklist' as any)}
          >
            <Ionicons name="ban-outline" size={14} color="#F59E0B" />
            <Text style={[styles.headerLinkText, { color: '#F59E0B' }]}>Blocks</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerLinkPill}
            onPress={() => router.push('/focus/pomodoro' as any)}
          >
            <Ionicons name="timer-outline" size={14} color="#00E699" />
            <Text style={styles.headerLinkText}>Focus</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadRooms(true)}
            tintColor={theme.primary}
          />
        }
      >
        {loading ? (
          <View style={{ paddingVertical: 20, alignItems: 'center' }}>
            <ActivityIndicator color={theme.primary} />
          </View>
        ) : null}

        {apiError ? (
          <View style={{ backgroundColor: 'rgba(245,158,11,0.12)', borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Text style={{ color: '#FBBF24', fontSize: 12.5, fontWeight: '700' }}>{apiError}</Text>
          </View>
        ) : null}

        {/* Join by Invite Code */}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
          <TextInput
            style={{
              flex: 1,
              backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
              color: theme.textPrimary,
              borderRadius: 20,
              paddingHorizontal: 14,
              paddingVertical: 10,
              fontSize: 13.5,
              borderWidth: 1,
              borderColor: theme.cardBorder,
            }}
            placeholder="Enter invite code (e.g. NJ3A9F1B)"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="characters"
            value={joinCodeInput}
            onChangeText={setJoinCodeInput}
          />
          <TouchableOpacity
            style={{
              backgroundColor: theme.primary,
              borderRadius: 999,
              paddingHorizontal: 18,
              justifyContent: 'center',
              opacity: joinCodeInput.trim() ? 1 : 0.5,
            }}
            disabled={!joinCodeInput.trim() || joiningByCode}
            onPress={() => void handleJoinByCode()}
          >
            <Text style={{ color: theme.primaryText, fontWeight: '800', fontSize: 13 }}>
              {joiningByCode ? '...' : 'Join'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Your Groups */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your groups</Text>
          <TouchableOpacity
            onPress={() => {
              setCreateStep(1);
              setCreateOpen(true);
            }}
          >
            <Text style={styles.greenAction}>+ Create Group</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.createDashedCard}
          onPress={() => {
            setCreateStep(1);
            setCreateOpen(true);
          }}
        >
          <View style={styles.plusCircle}>
            <Ionicons name="add" size={22} color="#00E699" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.createCardTitle}>Create group with friends!</Text>
            <View style={styles.avatarCluster}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={[styles.clusterDot, { marginLeft: i === 0 ? 0 : -8 }]}>
                  <Ionicons name="person" size={13} color="#64748B" />
                </View>
              ))}
            </View>
          </View>
        </TouchableOpacity>

        {myGroups.map((g) => (
          <TouchableOpacity key={g.id} style={styles.groupCard} onPress={() => openChamber(g)}>
            <View style={[styles.groupIconBox, { backgroundColor: `${g.iconColor}20` }]}>
              <MaterialCommunityIcons name={g.iconName as any} size={22} color={g.iconColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.groupName} numberOfLines={1}>{g.title}</Text>
              <Text style={styles.groupMeta}>
                {g.membersCount} {g.membersCount === 1 ? 'member' : 'members'} · {g.privacy}
              </Text>
            </View>
            <View style={styles.openPill}>
              <Text style={styles.openPillText}>Open</Text>
            </View>
          </TouchableOpacity>
        ))}

        {/* Suggested Groups */}
        <View style={[styles.sectionHeader, { marginTop: 12 }]}>
          <Text style={styles.sectionTitle}>Suggested groups</Text>
          <TouchableOpacity onPress={() => setExploreOpen(true)}>
            <Text style={styles.greenAction}>View all</Text>
          </TouchableOpacity>
        </View>

        {suggested.slice(0, 4).map((g) => (
          <View key={g.id} style={styles.groupCard}>
            <View style={[styles.groupIconBox, { backgroundColor: `${g.iconColor}20` }]}>
              <MaterialCommunityIcons name={g.iconName as any} size={22} color={g.iconColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.groupName} numberOfLines={1}>{g.title}</Text>
              <Text style={styles.groupMeta}>
                {(g.membersCount / 1000).toFixed(1)}k+ members · {g.liveCount} live
              </Text>
            </View>
            <TouchableOpacity style={styles.joinWhitePill} onPress={() => void handleJoinSuggested(g)}>
              <Text style={styles.joinWhiteText}>Join</Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>

      {/* Explore Focus Groups Modal */}
      <Modal visible={exploreOpen} animationType="slide" onRequestClose={() => setExploreOpen(false)}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity onPress={() => setExploreOpen(false)} style={styles.backBtn}>
                <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Explore focus groups</Text>
            </View>
          </View>

          <View style={{ paddingHorizontal: 18, gap: 12, flex: 1 }}>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                value={exploreQuery}
                onChangeText={setExploreQuery}
                placeholder="Search by group name..."
                placeholderTextColor="#64748B"
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
            >
              {['All', 'IIT JEE', 'NEET', 'Coding & Tech', 'Self Study', 'CA'].map((cat) => {
                const active = exploreFilter === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => setExploreFilter(cat)}
                  >
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
              {exploreFiltered.map((g) => (
                <View key={g.id} style={styles.groupCard}>
                  <View style={[styles.groupIconBox, { backgroundColor: `${g.iconColor}20` }]}>
                    <MaterialCommunityIcons name={g.iconName as any} size={22} color={g.iconColor} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupName}>{g.title}</Text>
                    <Text style={styles.groupMeta}>
                      {(g.membersCount / 1000).toFixed(1)}k+ members
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.joinWhitePill} onPress={() => void handleJoinSuggested(g)}>
                    <Text style={styles.joinWhiteText}>Join</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* 3-Step Create Group Modal */}
      <Modal
        visible={createOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setCreateOpen(false);
          setCreateError(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.wizardSheet}>
            {/* 3-Segment Progress Bar */}
            <View style={styles.stepSegments}>
              {[1, 2, 3].map((s) => (
                <View
                  key={s}
                  style={[styles.segmentBar, createStep >= s && styles.segmentBarActive]}
                />
              ))}
            </View>

            <View style={styles.wizardHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {createStep > 1 && (
                  <TouchableOpacity
                    disabled={creating}
                    onPress={() => {
                      setCreateError(null);
                      setCreateStep((s) => (s === 3 ? 2 : 1));
                    }}
                  >
                    <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
                  </TouchableOpacity>
                )}
                <Text style={styles.wizardTitle}>
                  {createStep === 1 ? 'Create Group' : groupName.trim() || 'New Group'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setCreateOpen(false);
                  setCreateError(null);
                }}
              >
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {createStep === 1 && (
              <View style={{ gap: 12, flex: 1 }}>
                <Text style={styles.wizardLabel}>Name</Text>
                <TextInput
                  style={styles.wizardInput}
                  value={groupName}
                  onChangeText={(txt) => {
                    setGroupName(txt);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="Group name (e.g. TECHBUDDY)"
                  placeholderTextColor={theme.textMuted}
                  autoFocus
                />
                {groupName.trim().length === 1 && (
                  <Text style={styles.inlineHint}>Enter at least 2 characters.</Text>
                )}
              </View>
            )}

            {createStep === 2 && (
              <View style={{ gap: 10, flex: 1 }}>
                <Text style={styles.wizardLabel}>Select category</Text>
                <ScrollView contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
                  {GROUP_CATEGORIES.map((cat) => {
                    const selected = groupCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.radioRow, selected && styles.radioRowActive]}
                        onPress={() => setGroupCategory(cat)}
                      >
                        <Text style={styles.radioText}>{cat}</Text>
                        <Ionicons
                          name={selected ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={selected ? '#00E699' : '#64748B'}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {createStep === 3 && (
              <View style={{ gap: 10, flex: 1 }}>
                <Text style={styles.wizardLabel}>Who can join?</Text>
                {[
                  { id: 'Public' as const, sub: 'Anyone can join' },
                  { id: 'Private' as const, sub: 'Only people with invite can join' },
                ].map((opt) => {
                  const selected = groupPrivacy === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.radioRow, selected && styles.radioRowActive]}
                      onPress={() => setGroupPrivacy(opt.id)}
                    >
                      <View>
                        <Text style={styles.radioText}>{opt.id}</Text>
                        <Text style={styles.radioSub}>{opt.sub}</Text>
                      </View>
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={20}
                        color={selected ? '#00E699' : '#64748B'}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {createError && (
              <View style={styles.createErrorBanner} accessibilityRole="alert">
                <Ionicons name="alert-circle" size={20} color="#EF4444" />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.createErrorTitle}>Couldn&apos;t create room</Text>
                  <Text style={styles.createErrorText}>{createError.message}</Text>
                </View>
                {createError.isAuthError ? (
                  <TouchableOpacity
                    style={styles.createErrorActionBtn}
                    onPress={() => {
                      setCreateOpen(false);
                      setCreateError(null);
                      router.push('/auth' as any);
                    }}
                  >
                    <Text style={styles.createErrorActionText}>Sign In</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.createErrorActionBtn}
                    disabled={creating}
                    onPress={() => void handleCreateGroup()}
                  >
                    <Text style={styles.createErrorActionText}>Retry</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.wizardNextBtn,
                ((createStep === 1 && groupName.trim().length < 2) ||
                  (createStep === 2 && !groupCategory) ||
                  (createStep === 3 && !groupPrivacy) ||
                  creating) &&
                  styles.wizardNextDisabled,
              ]}
              disabled={
                (createStep === 1 && groupName.trim().length < 2) ||
                (createStep === 2 && !groupCategory) ||
                (createStep === 3 && !groupPrivacy) ||
                creating
              }
              onPress={() => {
                setCreateError(null);
                if (createStep === 1) setCreateStep(2);
                else if (createStep === 2) setCreateStep(3);
                else void handleCreateGroup();
              }}
            >
              {creating ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color={theme.bg} />
                  <Text style={styles.wizardNextText}>Creating...</Text>
                </View>
              ) : (
                <Text style={styles.wizardNextText}>
                  {createStep === 3 ? 'Create Group' : 'Next'}
                </Text>
              )}
            </TouchableOpacity>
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
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  backBtn: { padding: 4 },
  headerTitle: { color: theme.textPrimary, fontSize: 21, fontWeight: '900' },
  headerLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.surface,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  headerLinkText: { color: theme.primary, fontSize: 12, fontWeight: '800' },
  scroll: { paddingHorizontal: 18, paddingBottom: 40, gap: 10 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '900' },
  greenAction: { color: theme.primary, fontSize: 13, fontWeight: '800' },
  createDashedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#334155',
    borderRadius: 24,
    padding: 16,
    backgroundColor: theme.tabBarBg,
  },
  plusCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createCardTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800', marginBottom: 6 },
  avatarCluster: { flexDirection: 'row', alignItems: 'center' },
  clusterDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
    borderWidth: 1.5,
    borderColor: theme.tabBarBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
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
  groupIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupName: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  groupMeta: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  joinWhitePill: {
    backgroundColor: theme.textPrimary,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  joinWhiteText: { color: theme.bg, fontSize: 13, fontWeight: '900' },
  openPill: {
    backgroundColor: theme.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  openPillText: { color: theme.primary, fontSize: 12, fontWeight: '800' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  searchInput: { flex: 1, color: theme.textPrimary, fontSize: 14 },
  filterChip: {
    backgroundColor: theme.surface,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  filterChipActive: { backgroundColor: 'rgba(0, 230, 153, 0.16)', borderColor: theme.primary },
  filterChipText: { color: theme.textSecondary, fontSize: 12.5, fontWeight: '700' },
  filterChipTextActive: { color: theme.primary, fontWeight: '900' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.85)', justifyContent: 'flex-end' },
  wizardSheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    height: '78%',
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
    gap: 14,
  },
  stepSegments: { flexDirection: 'row', gap: 6 },
  segmentBar: { flex: 1, height: 3, borderRadius: 999, backgroundColor: theme.cardBorder },
  segmentBarActive: { backgroundColor: theme.textPrimary },
  wizardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wizardTitle: { color: theme.textPrimary, fontSize: 20, fontWeight: '900' },
  wizardLabel: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  wizardInput: {
    backgroundColor: theme.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: theme.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#334155',
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.bg,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  radioRowActive: { borderColor: theme.primary, backgroundColor: theme.primarySoft },
  radioText: { color: theme.textPrimary, fontSize: 15, fontWeight: '700' },
  radioSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  wizardNextBtn: {
    backgroundColor: theme.textPrimary,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
  },
  wizardNextDisabled: { backgroundColor: theme.cardBorder },
  wizardNextText: { color: theme.bg, fontSize: 15, fontWeight: '900' },
  inlineHint: { color: theme.textMuted, fontSize: 12, marginTop: -4 },
  createErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.45)',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  createErrorTitle: { color: '#EF4444', fontSize: 13, fontWeight: '800' },
  createErrorText: { color: theme.textPrimary, fontSize: 12, lineHeight: 16 },
  createErrorActionBtn: {
    backgroundColor: '#EF4444',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  createErrorActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
