import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { NinjaPalette, type NinjaThemeTokens } from '../../constants/theme';
import { NinjaHudBar } from '../../components/ui/ninja-hud-bar';
import { CozyIcon } from '../../components/ui/CozyIcon';
import type { CozyIconName } from '../../constants/cozy-icons';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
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
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(DEFAULT_DOJO_FAVORITES);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const loadSummary = useCallback(() => {
    void (async () => {
      const currentMs = Date.now();
      setNowMs(currentMs);
      void getDojoFavorites().then(setFavoriteIds);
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

  const daysUntil = (utcIso?: string | null): string => {
    if (!utcIso) return '';
    const diffDays = Math.ceil((new Date(utcIso).getTime() - nowMs) / 86400000);
    if (diffDays <= 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    return `In ${diffDays}d`;
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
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
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: 'rgba(0, 230, 153, 0.12)',
              borderRadius: 14,
              paddingVertical: 11,
              borderWidth: 1,
              borderColor: 'rgba(0, 230, 153, 0.35)',
            }}
            onPress={() => router.push('/focus/pomodoro' as any)}
          >
            <MaterialCommunityIcons name="timer-outline" size={16} color="#00E699" />
            <Text style={{ color: '#00E699', fontSize: 12.5, fontWeight: '800' }}>Deep Focus</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: 'rgba(56, 189, 248, 0.12)',
              borderRadius: 14,
              paddingVertical: 11,
              borderWidth: 1,
              borderColor: 'rgba(56, 189, 248, 0.35)',
            }}
            onPress={() => router.push('/focus/schedules' as any)}
          >
            <MaterialCommunityIcons name="calendar-clock" size={16} color="#38BDF8" />
            <Text style={{ color: '#38BDF8', fontSize: 12.5, fontWeight: '800' }}>Schedule</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: 'rgba(245, 158, 11, 0.12)',
              borderRadius: 14,
              paddingVertical: 11,
              borderWidth: 1,
              borderColor: 'rgba(245, 158, 11, 0.35)',
            }}
            onPress={() => router.push('/(tabs)/blocklist' as any)}
          >
            <MaterialCommunityIcons name="shield-lock-outline" size={16} color="#F59E0B" />
            <Text style={{ color: '#F59E0B', fontSize: 12.5, fontWeight: '800' }}>Blocks</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: 'rgba(167, 139, 250, 0.12)',
              borderRadius: 14,
              paddingVertical: 11,
              borderWidth: 1,
              borderColor: 'rgba(167, 139, 250, 0.35)',
            }}
            onPress={() => router.push('/focus/study-rooms' as any)}
          >
            <MaterialCommunityIcons name="account-group-outline" size={16} color="#A78BFA" />
            <Text style={{ color: '#A78BFA', fontSize: 12.5, fontWeight: '800' }}>Groups</Text>
          </TouchableOpacity>
        </View>

        {/* Productivity Mode Selector */}
        <View style={styles.sectionCard}>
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
                  <Text style={[styles.modeChipText, active && { color: '#070A11' }]}>
                    {key.charAt(0).toUpperCase() + key.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Milestone & Exam Countdowns */}
        {countdowns.length > 0 && (
          <View style={styles.sectionCard}>
            <Text style={styles.cardLabel}>EXAM & MILESTONE COUNTDOWNS</Text>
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

        {/* 1. Plan & Execute */}
        <Text style={styles.cardLabel}>PLAN &amp; EXECUTE</Text>
        <View style={styles.hubGrid}>
          {/* Neuro AI Companion */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/ai' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <CozyIcon name="ai" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Neuro AI</Text>
            <Text style={styles.hubMeta}>Unified Companion</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Voice chat & eye care</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/tasks' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <CozyIcon name="task" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Tasks & Inbox</Text>
            <Text style={styles.hubMeta}>
              {todayTasksCount} active{overdueCount > 0 ? ` · ${overdueCount} overdue` : ''}
            </Text>
            <Text style={styles.hubSub} numberOfLines={1}>Quick capture & Kanban</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/calendar' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(96, 165, 250, 0.14)' }]}>
              <CozyIcon name="calendar" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Calendar & Blocks</Text>
            <Text style={styles.hubMeta} numberOfLines={1}>
              {nextBlock
                ? `Next: ${nextBlock.title}`
                : 'No upcoming time blocks'}
            </Text>
            <Text style={styles.hubSub} numberOfLines={1}>Time blocks & sync</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/routines' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(168, 85, 247, 0.14)' }]}>
              <CozyIcon name="routine" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Routines</Text>
            <Text style={styles.hubMeta} numberOfLines={1}>
              {routineSummary}
            </Text>
            <Text style={styles.hubSub} numberOfLines={1}>Guided step timers</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/alarms' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(239, 68, 68, 0.14)' }]}>
              <CozyIcon name="alarm" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Mission Alarms</Text>
            <Text style={styles.hubMeta}>{nextAlarmText}</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Gentle wake & missions</Text>
          </TouchableOpacity>

          {/* Goals & OKRs */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/goals' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <CozyIcon name="goal" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Goals & OKRs</Text>
            <Text style={styles.hubMeta}>Strategic Targets</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Milestones & bounties</Text>
          </TouchableOpacity>
        </View>

        {/* 2. Health, Habits & Mind */}
        <Text style={styles.cardLabel}>HEALTH, HABITS &amp; MIND</Text>
        <View style={styles.hubGrid}>

          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/habits' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(245, 158, 11, 0.14)' }]}>
              <CozyIcon name="habit" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Habits & Streaks</Text>
            <Text style={styles.hubMeta}>{habitSummary}</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Streaks & rest days</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/sleep' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(6, 182, 212, 0.14)' }]}>
              <CozyIcon name="sleep" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Sleep & Bedtime</Text>
            <Text style={styles.hubMeta}>{sleepSummary}</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Wind-down & diary</Text>
          </TouchableOpacity>

          {/* Neuro Journal */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/journal' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(129, 140, 248, 0.14)' }]}>
              <CozyIcon name="journal" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Neuro Journal</Text>
            <Text style={styles.hubMeta}>Mindset & Vent</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Gratitude & daily wins</Text>
          </TouchableOpacity>

          {/* Neuro Notes */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/notes' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <CozyIcon name="notes" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Neuro Notes</Text>
            <Text style={styles.hubMeta}>Markdown Hub</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Instant offline capture</Text>
          </TouchableOpacity>

          {/* Study Rooms */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/focus/study-rooms' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(167, 139, 250, 0.14)' }]}>
              <CozyIcon name="room" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Focus Groups &amp; Rooms</Text>
            <Text style={styles.hubMeta}>Live Co-Focus</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Study rooms & ranks</Text>
          </TouchableOpacity>

          {/* Notification Center */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/notifications' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(56, 189, 248, 0.14)' }]}>
              <CozyIcon name="notification" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Notification Vault</Text>
            <Text style={styles.hubMeta}>Firewall &amp; Digest</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Quiet inbox & VIPs</Text>
          </TouchableOpacity>
        </View>

        {/* 3. Finance, Vitality & Utility */}
        <Text style={styles.cardLabel}>FINANCE &amp; UTILITY</Text>
        <View style={styles.hubGrid}>
          {/* Neuro Finance */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/finance' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(245, 158, 11, 0.14)' }]}>
              <CozyIcon name="finance" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Neuro Finance</Text>
            <Text style={styles.hubMeta}>Wealth & EMIs</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Budgets & net worth</Text>
          </TouchableOpacity>

          {/* Focus Wallet */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/wallet' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(245, 158, 11, 0.14)' }]}>
              <CozyIcon name="wallet" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Focus Wallet</Text>
            <Text style={styles.hubMeta}>Coins & Karma</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Coins & reward chest</Text>
          </TouchableOpacity>

          {/* Neuro Store */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/store' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(236, 72, 153, 0.14)' }]}>
              <CozyIcon name="store" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Neuro Store</Text>
            <Text style={styles.hubMeta}>Merch & Eco-Impact</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Gear, trees & perks</Text>
          </TouchableOpacity>

          {/* Smart Shopping & Groceries */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/shopping' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <CozyIcon name="shopping" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Smart Shopping</Text>
            <Text style={styles.hubMeta}>Aisles & Nutrition</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Groceries & staples</Text>
          </TouchableOpacity>

          {/* NeuroBody Vitality */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/body' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(56, 189, 248, 0.14)' }]}>
              <CozyIcon name="body" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>NeuroBody Vitality</Text>
            <Text style={styles.hubMeta}>Somatic & Fasting</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Fasting, macros & water</Text>
          </TouchableOpacity>

          {/* NeuroHealth Mind */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/health' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(129, 140, 248, 0.14)' }]}>
              <CozyIcon name="mind" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>NeuroHealth Mind</Text>
            <Text style={styles.hubMeta}>Breathwork & Radar</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Breathwork & mood</Text>
          </TouchableOpacity>

          {/* Neuro Health & Vitals */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/vitals' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <CozyIcon name="vitals" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Health &amp; Vitals</Text>
            <Text style={styles.hubMeta}>Steps, Meds &amp; Sleep</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Steps, meds & vitals</Text>
          </TouchableOpacity>
        </View>

        {/* 4. Shinobi World, Arena & Economy */}
        <Text style={styles.cardLabel}>SHINOBI WORLD, ARENA &amp; ECONOMY</Text>
        <View style={styles.hubGrid}>

          {/* Neuro Arena */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/arena' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(99, 102, 241, 0.14)' }]}>
              <CozyIcon name="arena" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Neuro Arena</Text>
            <Text style={styles.hubMeta}>Brain Games</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Queens, Tango & Chess</Text>
          </TouchableOpacity>

          {/* Refer & Earn */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/referrals' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(56, 189, 248, 0.14)' }]}>
              <CozyIcon name="refer" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Refer & Earn</Text>
            <Text style={styles.hubMeta}>Clan Recruits</Text>
            <Text style={styles.hubSub} numberOfLines={1}>100 coins per friend</Text>
          </TouchableOpacity>

          {/* Shinobi Realm */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/realm' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(56, 189, 248, 0.14)' }]}>
              <CozyIcon name="realm" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Shinobi Realm</Text>
            <Text style={styles.hubMeta}>Land, Skills & Raids</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Village, skills & PvP</Text>
          </TouchableOpacity>

          {/* Villains & Boss Battles */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/villains' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(239, 68, 68, 0.14)' }]}>
              <CozyIcon name="boss" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Boss Battles</Text>
            <Text style={styles.hubMeta}>Daily & Weekly Titans</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Raid loot & live HP</Text>
          </TouchableOpacity>

          {/* Ninja Citadel */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/castle' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(245, 158, 11, 0.14)' }]}>
              <CozyIcon name="citadel" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Ninja Citadel</Text>
            <Text style={styles.hubMeta}>Domain & Vault</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Fortress & loot chests</Text>
          </TouchableOpacity>

          {/* Dojo Forge */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/forge' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(0, 230, 153, 0.14)' }]}>
              <CozyIcon name="forge" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Dojo Forge</Text>
            <Text style={styles.hubMeta}>Weapons Arsenal</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Forge gear & multipliers</Text>
          </TouchableOpacity>

          {/* Shadow Clan & Co-Op Raids */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/friends' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(56, 189, 248, 0.14)' }]}>
              <CozyIcon name="clan" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Shadow Clan</Text>
            <Text style={styles.hubMeta}>Co-op Raids</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Alliance & raid alerts</Text>
          </TouchableOpacity>

          {/* Shinobi Profile & Belt Ranks */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/profile' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(168, 85, 247, 0.14)' }]}>
              <CozyIcon name="belt" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Shinobi Profile</Text>
            <Text style={styles.hubMeta}>Belt Ranks & Stats</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Ranks & combat passport</Text>
          </TouchableOpacity>

          {/* Dynamic Challenges */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/challenges' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(0, 230, 153, 0.14)' }]}>
              <CozyIcon name="challenge" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Challenges</Text>
            <Text style={styles.hubMeta}>Multi-Day Quests</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Detox & coin bounties</Text>
          </TouchableOpacity>

          {/* Photo Proof Verification */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/verification' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(6, 182, 212, 0.14)' }]}>
              <CozyIcon name="verification" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Verification Portal</Text>
            <Text style={styles.hubMeta}>Proof & Buddy Audit</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Photo proof & rewards</Text>
          </TouchableOpacity>

          {/* Parental Curfew Controls */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/guardian/parental-controls' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(129, 140, 248, 0.14)' }]}>
              <CozyIcon name="curfew" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Bedtime Curfew</Text>
            <Text style={styles.hubMeta}>Parental Hard Lock</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Night lock & app quotas</Text>
          </TouchableOpacity>

          {/* Guardian Mode */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/guardian' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <CozyIcon name="guardian" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Guardian Mode</Text>
            <Text style={styles.hubMeta}>Family Shield</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Limits & remote lock</Text>
          </TouchableOpacity>

          {/* Billing & Subscriptions */}
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push('/lifeos/billing' as any)}
          >
            <View style={[styles.hubIcon, { backgroundColor: 'rgba(234, 179, 8, 0.14)' }]}>
              <CozyIcon name="membership" size={34} bare />
            </View>
            <Text style={styles.hubTitle}>Membership &amp; Billing</Text>
            <Text style={styles.hubMeta}>Pro &amp; Family</Text>
            <Text style={styles.hubSub} numberOfLines={1}>Pro plans & coupons</Text>
          </TouchableOpacity>
        </View>

        {/* 5. Focus, Shield & Dojo Modules (Complete Directory) */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <Text style={styles.cardLabel}>FOCUS, SHIELD &amp; DOJO MODULES</Text>
          <TouchableOpacity onPress={() => setCustomizeOpen(true)}>
            <Text style={{ color: '#10B981', fontSize: 11.5, fontWeight: '800' }}>★ Pin to Dojo</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.hubGrid}>
          {([
            { title: 'Deep Focus', meta: 'Pomodoro', sub: 'Timer & detox', clayIcon: 'focus', color: '#EC4899', route: '/focus/pomodoro' },
            { title: 'Smart Reminders', meta: 'Sentinels', sub: 'Hydration & alerts', clayIcon: 'reminders', color: '#A855F7', route: '/reminders' },
            { title: 'Ghost Mode', meta: 'Minimalist UI', sub: 'Clean launcher', clayIcon: 'ghost', color: '#94A3B8', route: '/focus/ghost-launcher' },
            { title: 'Brain Arcade', meta: 'Stroop & N-Back', sub: 'Cognitive drills', clayIcon: 'brain_arcade', color: '#60A5FA', route: '/dojo-games' },
            { title: 'Battle Arenas', meta: 'Challenges', sub: 'Stakes & duels', clayIcon: 'battle_arena', color: '#F97316', route: '/(tabs)/challenges' },
            { title: 'Safe Internet', meta: 'DNS Shield', sub: 'Threat filter', clayIcon: 'safe_internet', color: '#00E699', route: '/guardian' },
            { title: 'Family Safety', meta: 'Supervision', sub: 'Curfews & safety', clayIcon: 'family', color: '#10B981', route: '/family' },
            { title: 'Blocks & Limits', meta: 'App Armory', sub: 'Limits & strict locks', clayIcon: 'blocks', color: '#10B981', route: '/(tabs)/blocklist' },
          ] as { title: string; meta: string; sub: string; clayIcon: CozyIconName; color: string; route: string }[]).map((item) => (
            <TouchableOpacity
              key={item.route}
              style={styles.hubCard}
              onPress={() => router.push(item.route as any)}
            >
              <View style={[styles.hubIcon, { backgroundColor: `${item.color}22` }]}>
                <CozyIcon name={item.clayIcon} size={34} bare />
              </View>
              <Text style={styles.hubTitle}>{item.title}</Text>
              <Text style={styles.hubMeta}>{item.meta}</Text>
              <Text style={styles.hubSub} numberOfLines={1}>{item.sub}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Cloud Connect Banner */}
        <TouchableOpacity
          style={styles.cloudSyncBanner}
          onPress={() => router.push('/settings/cloud-sync' as any)}
        >
          <View style={styles.cloudIconBox}>
            <CozyIcon name="cloud_sync" size={34} bare />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.cloudBannerTitle}>Cloud Sync & Web Connect</Text>
            <Text style={styles.cloudBannerSub} numberOfLines={1}>
              Encrypted sync with NeuroNinja Web
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color="#64748B" />
        </TouchableOpacity>
      </ScrollView>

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
    scroll: { padding: 18, gap: 14, paddingBottom: 40 },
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
      backgroundColor: theme.card,
      borderRadius: 14,
      padding: 15,
      borderWidth: 1,
      borderColor: theme.cardBorder,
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
      backgroundColor: theme.card,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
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

