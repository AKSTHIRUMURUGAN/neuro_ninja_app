import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  FlatList,
  Platform,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { type NinjaThemeTokens } from '../../constants/theme';
import { NinjaHudBar } from '../../components/ui/ninja-hud-bar';
import { CozyIcon } from '../../components/ui/CozyIcon';
import { ModuleGridCell, type GridModuleItem } from '../../components/ui/ModuleGridCell';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard, getCozyCardStyle } from '../../components/ui/CozyGlassKit';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import * as Haptics from 'expo-haptics';
import { syncEngine, type SyncStatus } from '../../services/sync/sync-engine';
import { SyncAuthModal } from '../../components/sync/SyncAuthModal';
import {
  PRODUCTIVITY_MODES,
  useNinja,
  type ProductivityMode,
} from '../../context/ninja-context';
import { getAllTasks, getCountdownTasks, type LifeOSTask } from '../../services/tasks/task-engine';
import { getNextUpcomingBlock, type CalendarBlock } from '../../services/calendar/calendar-engine';
import { getAllRoutines, getActiveRoutineRun } from '../../services/routines/routine-engine';
import { getNextEnabledAlarm } from '../../services/alarms/alarm-engine';
import { getHabits, getWeeklyHabitReview } from '../../services/habits/habit-service';
import { getSleepDiaryEntries } from '../../services/sleep/sleep-engine';
import { getMedicineQuickSummary } from '../../services/medicine/medicine-service';
import { getTodayKey } from '../../services/storage';
import {
  DEFAULT_DOJO_FAVORITES,
  getDojoFavorites,
  saveDojoFavorites,
} from '../../services/lifeos/module-registry';
import { CustomizeDojoModal } from '../../components/lifeos/CustomizeDojoModal';

export default function LifeOSHubScreen() {
  const router = useRouter();
  const { showToast } = useNinjaAlert();
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { productivityMode, setProductivityMode, lifeOSRevision } = useNinja();

  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [showSyncModal, setShowSyncModal] = useState(false);

  useEffect(() => {
    return syncEngine.subscribe(setSyncStatus);
  }, []);

  const handleCloudSyncTap = async () => {
    if (!syncStatus?.user) {
      setShowSyncModal(true);
    } else {
      showToast({
        title: 'Syncing with Web...',
        message: 'Connecting to https://neuroninja.vercel.app',
        type: 'info',
        icon: 'cloud-sync',
      });
      const res = await syncEngine.syncNow();
      if (res.success) {
        showToast({
          title: 'Synced with Web',
          message: 'All LifeOS data up to date',
          type: 'success',
          icon: 'cloud-check',
        });
      }
    }
  };

  const [todayTasksCount, setTodayTasksCount] = useState(0);
  const [overdueCount, setOverdueCount] = useState(0);
  const [countdowns, setCountdowns] = useState<LifeOSTask[]>([]);
  const [nextBlock, setNextBlock] = useState<CalendarBlock | null>(null);
  const [routineSummary, setRoutineSummary] = useState('No active routine');
  const [nextAlarmText, setNextAlarmText] = useState('No enabled alarms');
  const [habitSummary, setHabitSummary] = useState('0/0 today');
  const [sleepSummary, setSleepSummary] = useState('Log sleep & sounds');
  const [medicineSummary, setMedicineSummary] = useState('Add meds');
  const [medicinePending, setMedicinePending] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(DEFAULT_DOJO_FAVORITES);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const loadSummary = useCallback(() => {
    void (async () => {
      const currentMs = Date.now();
      setNowMs(currentMs);
      void getDojoFavorites().then(setFavoriteIds);
      void getMedicineQuickSummary()
        .then((m) => {
          setMedicineSummary(m.subtitle);
          setMedicinePending(m.hasPending);
        })
        .catch(() => {});
      const [tasks, cTasks, block, routines, activeRun, nextAlarm, habits, weeklyHab, sleep] =
        await Promise.all([
          getAllTasks(),
          getCountdownTasks(),
          getNextUpcomingBlock(),
          getAllRoutines(),
          getActiveRoutineRun(),
          getNextEnabledAlarm(),
          getHabits(),
          getWeeklyHabitReview(),
          getSleepDiaryEntries(1),
        ]);

      const activeTasks = tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');
      setTodayTasksCount(activeTasks.length);
      setOverdueCount(
        activeTasks.filter((t) => t.dueAtUtc && new Date(t.dueAtUtc).getTime() < currentMs).length
      );
      setCountdowns(cTasks.slice(0, 3));
      setNextBlock(block);

      if (activeRun) {
        const runningRtn = routines.find((r) => r.routineId === activeRun.routineId);
        setRoutineSummary(`In Progress: ${runningRtn?.title ?? 'Routine'}`);
      } else {
        setRoutineSummary(`${routines.length} routines configured`);
      }

      if (nextAlarm) {
        setNextAlarmText(`${nextAlarm.alarm.time} · ${nextAlarm.alarm.mission.toUpperCase()}`);
      } else {
        setNextAlarmText('No active alarms');
      }

      const todayKey = getTodayKey();
      const doneToday = habits.filter((h) => h.completedDays.includes(todayKey)).length;
      setHabitSummary(`${doneToday}/${habits.length} today · ${weeklyHab.adherencePercent}% wk`);

      if (sleep.length > 0) {
        const hrs = (sleep[0].durationMinutes / 60).toFixed(1);
        setSleepSummary(`Last: ${hrs}h · Quality ${sleep[0].subjectiveQuality}/5`);
      } else {
        setSleepSummary('Bedtime, sounds & diary');
      }
    })();
  }, []);

  useFocusEffect(loadSummary);

  React.useEffect(() => {
    loadSummary();
  }, [lifeOSRevision, loadSummary]);

  const activeProfile = PRODUCTIVITY_MODES[productivityMode];

  const handleNavigate = useCallback(
    (route: string) => {
      router.push(route as any);
    },
    [router]
  );

  const handleLongPressModule = useCallback(
    (id: string) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setFavoriteIds((prev) => {
        const exists = prev.includes(id);
        let next: string[];
        if (exists) {
          next = prev.filter((item) => item !== id);
          showToast({
            title: 'Removed from Dojo',
            message: 'Unpinned from Dojo Favourites',
            type: 'info',
            icon: 'star-off',
          });
        } else if (prev.length >= 6) {
          next = [...prev.slice(1), id];
          showToast({
            title: 'Pinned to Dojo (6/6)',
            message: 'Replaced oldest favourite on Dojo Home',
            type: 'success',
            icon: 'star',
          });
        } else {
          next = [...prev, id];
          showToast({
            title: `Pinned to Dojo (${next.length}/6)`,
            message: 'Added to your Dojo Home Favourites',
            type: 'success',
            icon: 'star',
          });
        }
        void saveDojoFavorites(next);
        return next;
      });
    },
    [showToast]
  );

  const daysUntil = (utcIso?: string | null): string => {
    if (!utcIso) return '';
    const diffDays = Math.ceil((new Date(utcIso).getTime() - nowMs) / 86400000);
    if (diffDays <= 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    return `In ${diffDays}d`;
  };

  type LifeOSListRow =
    | { key: string; type: 'top-controls' }
    | { key: string; type: 'section-header'; title: string; actionLabel?: string }
    | { key: string; type: 'grid-row'; items: GridModuleItem[] }
    | { key: string; type: 'cloud-banner' };

  const listRows = useMemo<LifeOSListRow[]>(() => {
    const sections: { title: string; actionLabel?: string; items: GridModuleItem[] }[] = [
      {
        title: 'Plan & Execute',
        items: [
          { id: 'ai', title: 'Neuro AI', statusText: 'Voice ready', clayIcon: 'ai', route: '/lifeos/ai' },
          {
            id: 'tasks',
            title: 'Tasks',
            statusText: `${todayTasksCount} pending`,
            clayIcon: 'task',
            route: '/lifeos/tasks',
            hasPending: overdueCount > 0 || todayTasksCount > 0,
          },
          {
            id: 'calendar',
            title: 'Calendar',
            statusText: nextBlock ? nextBlock.title : 'No blocks',
            clayIcon: 'calendar',
            route: '/lifeos/calendar',
          },
          { id: 'routines', title: 'Routines', statusText: routineSummary, clayIcon: 'routine', route: '/lifeos/routines' },
          {
            id: 'alarms',
            title: 'Alarms',
            statusText: nextAlarmText,
            clayIcon: 'alarm',
            route: '/alarms',
            hasPending: nextAlarmText !== 'No active alarms' && nextAlarmText !== 'No enabled alarms',
          },
          { id: 'goals', title: 'Goals', statusText: 'Active OKRs', clayIcon: 'goal', route: '/lifeos/goals' },
          { id: 'vision_board', title: 'Vision Board', statusText: '2027 wall', clayIcon: 'vision_board', route: '/lifeos/vision-board' },
        ],
      },
      {
        title: 'Health, Habits & Mind',
        items: [
          { id: 'habits', title: 'Habits', statusText: habitSummary, clayIcon: 'habit', route: '/habits' },
          {
            id: 'medicine',
            title: 'Medicine',
            statusText: medicineSummary,
            clayIcon: 'medicine',
            route: '/lifeos/medicine',
            hasPending: medicinePending,
          },
          { id: 'sleep', title: 'Sleep', statusText: sleepSummary, clayIcon: 'sleep', route: '/lifeos/sleep' },
          { id: 'journal', title: 'Journal', statusText: 'Daily reflection', clayIcon: 'journal', route: '/lifeos/journal' },
          { id: 'life_log', title: 'Life Log', statusText: 'Memory timeline', clayIcon: 'life_log', route: '/lifeos/life-log' },
          { id: 'review', title: 'Review', statusText: 'Week · Month · Year', clayIcon: 'review', route: '/lifeos/review' },
          { id: 'notes', title: 'Notes', statusText: 'Quick capture', clayIcon: 'notes', route: '/lifeos/notes' },
          { id: 'library', title: 'Library', statusText: 'Bookshelf', clayIcon: 'library', route: '/lifeos/library' },
          { id: 'rooms', title: 'Study Rooms', statusText: 'Live co-focus', clayIcon: 'room', route: '/focus/study-rooms' },
          { id: 'notifs', title: 'Vault', statusText: 'Quiet inbox', clayIcon: 'notification', route: '/notifications' },
        ],
      },
      {
        title: 'Finance & Vitality',
        items: [
          { id: 'finance', title: 'Finance', statusText: 'Budgets & EMIs', clayIcon: 'finance', route: '/lifeos/finance' },
          { id: 'wallet', title: 'Wallet', statusText: 'Coins & chest', clayIcon: 'wallet', route: '/lifeos/wallet' },
          { id: 'store', title: 'Store', statusText: 'Gear & trees', clayIcon: 'store', route: '/lifeos/store' },
          { id: 'shopping', title: 'Shopping', statusText: 'Grocery lists', clayIcon: 'shopping', route: '/lifeos/shopping' },
          { id: 'body', title: 'Body OS', statusText: 'Fasting & water', clayIcon: 'body', route: '/lifeos/body' },
          { id: 'mind', title: 'Mind', statusText: 'Breath & mood', clayIcon: 'mind', route: '/lifeos/health' },
          { id: 'vitals', title: 'Vitals', statusText: 'BPM, SpO₂ & watch', clayIcon: 'vitals', route: '/lifeos/vitals' },
          { id: 'health_records', title: 'Records', statusText: 'Labs & vault', clayIcon: 'health_records', route: '/lifeos/health-records' },
        ],
      },
      {
        title: 'Shinobi World & Economy',
        items: [
          { id: 'arena', title: 'Arena', statusText: 'Brain games', clayIcon: 'arena', route: '/lifeos/arena' },
          { id: 'referrals', title: 'Referrals', statusText: '+100 coins', clayIcon: 'refer', route: '/lifeos/referrals' },
          { id: 'realm', title: 'Realm', statusText: 'Village & hub', clayIcon: 'realm', route: '/realm' },
          { id: 'villains', title: 'Bosses', statusText: 'Daily & raids', clayIcon: 'boss', route: '/lifeos/villains' },
          { id: 'forge', title: 'Armory', statusText: 'Weapons & chests', clayIcon: 'forge', route: '/realm/armory' },
          { id: 'clan', title: 'Clan', statusText: 'Friends & duels', clayIcon: 'clan', route: '/social' },
          { id: 'profile', title: 'Profile', statusText: 'Belt ranks', clayIcon: 'belt', route: '/lifeos/profile' },
          { id: 'challenges', title: 'Quests', statusText: 'Detox bounties', clayIcon: 'challenge', route: '/lifeos/challenges' },
          { id: 'verification', title: 'Verify', statusText: 'Buddy audit', clayIcon: 'verification', route: '/lifeos/verification' },
          { id: 'curfew', title: 'Curfew', statusText: 'Night lock', clayIcon: 'curfew', route: '/lifeos/guardian/parental-controls' },
          { id: 'guardian', title: 'Guardian', statusText: 'Family shield', clayIcon: 'guardian', route: '/lifeos/guardian' },
          { id: 'billing', title: 'Pro Plan', statusText: 'Membership', clayIcon: 'membership', route: '/lifeos/billing' },
        ],
      },
      {
        title: 'Focus, Shield & Dojo',
        actionLabel: '★ Pin to Dojo',
        items: [
          { id: 'focus', title: 'Deep Focus', statusText: 'Pomodoro', clayIcon: 'focus', route: '/focus/pomodoro' },
          { id: 'scroll_guard', title: 'Scroll Guard', statusText: 'Reels & Shorts', clayIcon: 'scroll_guard', route: '/focus/dopamine-guardian' },
          { id: 'reminders', title: 'Reminders', statusText: 'Hydration', clayIcon: 'reminders', route: '/reminders' },
          { id: 'ghost', title: 'Ghost Mode', statusText: 'Clean home', clayIcon: 'ghost', route: '/focus/ghost-launcher' },
          { id: 'duels', title: 'Battle Arena', statusText: 'Stakes', clayIcon: 'battle_arena', route: '/(tabs)/challenges' },
          { id: 'safe_net', title: 'Safe Net', statusText: 'DNS shield', clayIcon: 'safe_internet', route: '/guardian' },
          { id: 'family', title: 'Family', statusText: 'Supervision', clayIcon: 'family', route: '/family' },
          { id: 'blocks', title: 'Blocks', statusText: 'App limits', clayIcon: 'blocks', route: '/(tabs)/blocklist' },
        ],
      },
    ];

    const rows: LifeOSListRow[] = [{ key: 'top-controls', type: 'top-controls' }];
    for (const sec of sections) {
      rows.push({
        key: `sec-${sec.title}`,
        type: 'section-header',
        title: sec.title,
        actionLabel: sec.actionLabel,
      });
      for (let i = 0; i < sec.items.length; i += 3) {
        rows.push({
          key: `row-${sec.title}-${i}`,
          type: 'grid-row',
          items: sec.items.slice(i, i + 3),
        });
      }
    }
    rows.push({ key: 'cloud-banner', type: 'cloud-banner' });
    return rows;
  }, [
    habitSummary,
    nextAlarmText,
    nextBlock,
    overdueCount,
    routineSummary,
    sleepSummary,
    todayTasksCount,
  ]);

  const renderTopControls = () => (
    <View style={{ gap: 14, marginBottom: 16 }}>
      <View style={[styles.header, { gap: 8 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>NINJA LIFEOS</Text>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
            Plan &amp; Command
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <TouchableOpacity
            style={[styles.cloudHeaderBtn, syncStatus?.user && styles.cloudHeaderBtnActive]}
            onPress={handleCloudSyncTap}
            accessibilityLabel="Cloud Sync"
          >
            <MaterialCommunityIcons
              name={
                syncStatus?.state === 'syncing'
                  ? 'cloud-sync'
                  : syncStatus?.user
                  ? 'cloud-check'
                  : 'cloud-outline'
              }
              size={14}
              color={syncStatus?.user ? '#00E699' : '#64748B'}
            />
            <Text style={[styles.cloudHeaderText, syncStatus?.user && styles.cloudHeaderTextActive]}>
              {syncStatus?.user ? 'SYNCED' : 'LOCAL'}
            </Text>
          </TouchableOpacity>

          <View style={[styles.modePill, { borderColor: activeProfile.accentColor }]}>
            <MaterialCommunityIcons
              name={activeProfile.icon as any}
              size={14}
              color={activeProfile.accentColor}
            />
            <Text style={[styles.modePillText, { color: activeProfile.accentColor }]}>
              {activeProfile.label}
            </Text>
          </View>
        </View>
      </View>

      {/* Global RPG Top HUD */}
      <NinjaHudBar compact />

      {/* Unified Focus Ecosystem Bar: Deep Focus <-> Blocks <-> Study Groups */}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <TouchableOpacity
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: theme.glassChipBg ?? theme.surface,
            borderRadius: 999,
            paddingVertical: 10,
            paddingHorizontal: 6,
            borderWidth: 1,
            borderColor: theme.primary,
          }}
          onPress={() => router.push('/focus/pomodoro' as any)}
        >
          <MaterialCommunityIcons name="timer-outline" size={14} color={theme.primary} />
          <Text
            style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800', flexShrink: 1 }}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            Focus
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: theme.glassChipBg ?? theme.surface,
            borderRadius: 999,
            paddingVertical: 10,
            paddingHorizontal: 6,
            borderWidth: 1,
            borderColor: theme.info,
          }}
          onPress={() => router.push('/focus/schedules' as any)}
        >
          <MaterialCommunityIcons name="calendar-clock" size={14} color={theme.info} />
          <Text
            style={{ color: theme.info, fontSize: 11.5, fontWeight: '800', flexShrink: 1 }}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            Schedule
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: theme.glassChipBg ?? theme.surface,
            borderRadius: 999,
            paddingVertical: 10,
            paddingHorizontal: 6,
            borderWidth: 1,
            borderColor: theme.warning,
          }}
          onPress={() => router.push('/(tabs)/blocklist' as any)}
        >
          <MaterialCommunityIcons name="shield-lock-outline" size={14} color={theme.warning} />
          <Text
            style={{ color: theme.warning, fontSize: 11.5, fontWeight: '800', flexShrink: 1 }}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            Blocks
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: theme.glassChipBg ?? theme.surface,
            borderRadius: 999,
            paddingVertical: 10,
            paddingHorizontal: 6,
            borderWidth: 1,
            borderColor: theme.accent,
          }}
          onPress={() => router.push('/focus/study-rooms' as any)}
        >
          <MaterialCommunityIcons name="account-group-outline" size={14} color={theme.accent} />
          <Text
            style={{ color: theme.accent, fontSize: 11.5, fontWeight: '800', flexShrink: 1 }}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            Groups
          </Text>
        </TouchableOpacity>
      </View>

      {/* Productivity Mode Selector */}
      <CozyGlassCard blurred>
        <Text style={styles.cardLabel}>ACTIVE PRODUCTIVITY MODE</Text>
        <Text style={styles.modeSubtitle}>{activeProfile.subtitle}</Text>
        <View style={styles.modeRow}>
          {(Object.keys(PRODUCTIVITY_MODES) as ProductivityMode[]).map((key) => {
            const item = PRODUCTIVITY_MODES[key];
            const active = productivityMode === key;
            return (
              <TouchableOpacity
                key={key}
                style={[
                  styles.modeChip,
                  active && { backgroundColor: item.accentColor, borderColor: item.accentColor },
                ]}
                onPress={() => void setProductivityMode(key)}
              >
                <Text style={[styles.modeChipText, active && { color: theme.primaryText }]}>
                  {key.charAt(0).toUpperCase() + key.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </CozyGlassCard>

      {/* Milestone & Exam Countdowns */}
      {countdowns.length > 0 && (
        <View style={styles.sectionCard}>
          <Text style={styles.cardLabel}>EXAM &amp; MILESTONE COUNTDOWNS</Text>
          <View style={{ gap: 8, marginTop: 8 }}>
            {countdowns.map((c) => (
              <TouchableOpacity
                key={c.taskId}
                style={styles.countdownRow}
                onPress={() => router.push(`/lifeos/tasks/detail?id=${c.taskId}` as any)}
              >
                <MaterialCommunityIcons name="timer-sand" size={16} color="#F59E0B" />
                <Text style={styles.countdownTitle} numberOfLines={1}>
                  {c.title}
                </Text>
                <Text style={styles.countdownBadge}>{daysUntil(c.dueAtUtc)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
    </View>
  );

  const renderRow = useCallback(
    ({ item }: { item: LifeOSListRow }) => {
      if (item.type === 'top-controls') {
        return renderTopControls();
      }
      if (item.type === 'section-header') {
        return (
          <View style={styles.cozySectionRow}>
            <Text style={styles.cozySectionTitle}>{item.title}</Text>
            {item.actionLabel ? (
              <TouchableOpacity onPress={() => setCustomizeOpen(true)}>
                <Text style={styles.cozyActionText}>{item.actionLabel}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        );
      }
      if (item.type === 'grid-row') {
        return (
          <View style={styles.cozyGridRow}>
            {item.items.map((mod) => (
              <ModuleGridCell
                key={mod.id}
                item={mod}
                onPress={handleNavigate}
                onLongPress={handleLongPressModule}
                titleColor={theme.textPrimary}
                subtitleColor={theme.textMuted}
                placeholderColor={theme.surfaceElevated}
              />
            ))}
            {item.items.length < 3
              ? Array.from({ length: 3 - item.items.length }, (_, idx) => (
                  <View key={`pad-${idx}`} style={{ flex: 1 }} />
                ))
              : null}
          </View>
        );
      }
      return (
        <TouchableOpacity
          style={styles.cloudSyncBanner}
          onPress={() => router.push('/settings/cloud-sync' as any)}
        >
          <View style={styles.cloudIconBox}>
            <CozyIcon name="cloud_sync" size={34} bare />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.cloudBannerTitle}>Cloud Sync &amp; Web Connect</Text>
            <Text style={styles.cloudBannerSub} numberOfLines={1}>
              Encrypted sync with NeuroNinja Web
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color="#64748B" />
        </TouchableOpacity>
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeProfile, countdowns, handleNavigate, productivityMode, syncStatus, theme]
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop />
      <FlatList
        data={listRows}
        keyExtractor={(row) => row.key}
        renderItem={renderRow}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        initialNumToRender={5}
        maxToRenderPerBatch={3}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
      />

      <CustomizeDojoModal
        visible={customizeOpen}
        favoriteIds={favoriteIds}
        onChangeFavorites={(nextIds) => {
          setFavoriteIds(nextIds);
          void saveDojoFavorites(nextIds);
        }}
        onClose={() => setCustomizeOpen(false)}
      />

      {/* Sync Auth Modal */}
      <SyncAuthModal
        visible={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        onSuccess={() => {
          showToast({
            title: 'Connected',
            message: 'Synced with https://neuroninja.vercel.app',
            type: 'success',
            icon: 'cloud-check',
          });
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    scroll: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 118 },
    cozySectionRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 8,
      marginBottom: 16,
    },
    cozySectionTitle: {
      fontFamily: 'Baloo2_700Bold',
      fontSize: 20,
      fontWeight: '700',
      color: theme.textPrimary,
      textAlign: 'left',
    },
    cozyActionText: {
      color: theme.primary,
      fontSize: 12,
      fontWeight: '800',
    },
    cozyGridRow: {
      flexDirection: 'row',
      columnGap: 12,
      marginBottom: 28,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4,
    },
    cloudHeaderBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 14,
      paddingHorizontal: 8,
      paddingVertical: 5,
      gap: 4,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    cloudHeaderBtnActive: {
      borderColor: theme.primaryGlow,
      backgroundColor: theme.primarySoft,
    },
    cloudHeaderText: {
      fontSize: 10,
      fontWeight: '800',
      color: theme.textMuted,
      letterSpacing: 0.8,
    },
    cloudHeaderTextActive: {
      color: theme.primary,
    },
    kicker: { color: theme.primary, fontSize: 11, fontWeight: '700' },
    title: { fontSize: 25, fontWeight: '800', color: theme.textPrimary },
    modePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      borderWidth: 1,
      backgroundColor: theme.card,
    },
    modePillText: { fontSize: 11, fontWeight: '700' },
    sectionCard: {
      ...getCozyCardStyle(theme, { radius: 24, padding: 16 }),
    },
    cardLabel: { fontSize: 11, fontWeight: '700', color: theme.primary },
    modeSubtitle: { color: theme.textSecondary, fontSize: 12, marginTop: 4, marginBottom: 10 },
    modeRow: { flexDirection: 'row', gap: 8 },
    modeChip: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
    },
    modeChipText: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
    countdownRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.surfaceElevated,
      padding: 10,
      borderRadius: 10,
    },
    countdownTitle: { flex: 1, color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
    countdownBadge: { color: theme.warning, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
    hubGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: 12,
    },
    hubCard: {
      width: '48%',
      ...getCozyCardStyle(theme, { radius: 22, padding: 14, subCard: true }),
      gap: 6,
    },
    hubIcon: {
      width: 42,
      height: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    hubTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
    hubMeta: { color: theme.primary, fontSize: 12, fontWeight: '700' },
    hubSub: { color: theme.textMuted, fontSize: 11, lineHeight: 15 },
    cloudSyncBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 16,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.primaryGlow,
      marginTop: 8,
    },
    cloudIconBox: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cloudBannerTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    cloudBannerSub: {
      fontSize: 11,
      color: theme.textSecondary,
      marginTop: 2,
      lineHeight: 15,
    },
  });

