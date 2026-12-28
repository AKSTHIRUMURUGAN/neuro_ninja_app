import React, { useState, useCallback, useMemo } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { goalService } from '../../../services/goals/goal-service';
import { computeGoalPace } from '../../../services/goals/goal-pace';
import type {
  CreateGoalInput,
  GoalCategory,
  GoalItem,
  UpdateGoalInput,
} from '../../../services/goals/goal-types';
import { getHabits, type HabitItemV3 } from '../../../services/habits/habit-service';
import { getAllTasks } from '../../../services/tasks/task-engine';
import { challengeEngine } from '../../../services/challenges/challenge-engine';
import { bucketListService } from '../../../services/bucket-list/bucket-list-service';
import { manifestService } from '../../../services/manifest/manifest-service';
import type { LinkableOption } from '../../../components/goals/GoalLinker';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { GoalSteppingStones } from '../../../components/goals/GoalSteppingStones';
import { MountainGoalCard } from '../../../components/cozy-widgets/MountainGoalCard';
import { GoalEditorModal } from '../../../components/goals/GoalEditorModal';
import { GoalDetailSheet } from '../../../components/goals/GoalDetailSheet';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

type HorizonTab = 'all' | 'short-term' | 'long-term' | 'completed';

const CATEGORIES: { label: string; value: GoalCategory | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Personal', value: 'personal' },
  { label: 'Career', value: 'career' },
  { label: 'Health', value: 'health' },
  { label: 'Study', value: 'education' },
  { label: 'Finance', value: 'financial' },
  { label: 'People', value: 'relationships' },
];

export default function GoalsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();

  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [habits, setHabits] = useState<HabitItemV3[]>([]);
  const [taskOpts, setTaskOpts] = useState<LinkableOption[]>([]);
  const [challengeOpts, setChallengeOpts] = useState<LinkableOption[]>([]);
  const [bucketStats, setBucketStats] = useState({ total: 0, achieved: 0 });
  const [manifestStats, setManifestStats] = useState({ affirmationCount: 0, todayRitual: 0 });
  const [horizon, setHorizon] = useState<HorizonTab>('all');
  const [selectedCat, setSelectedCat] = useState<GoalCategory | 'all'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalItem | null>(null);
  const [detailGoalId, setDetailGoalId] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void Promise.all([
      goalService.getGoals(),
      getHabits(),
      getAllTasks().catch(() => []),
      challengeEngine.getChallenges().catch(() => []),
      bucketListService.getSummary().catch(() => ({ total: 0, achieved: 0, active: 0 })),
      manifestService.getSummary().catch(() => ({ affirmationCount: 0, todayRitual: 0 })),
    ]).then(([g, h, t, c, b, m]) => {
      setGoals(g);
      setHabits(h);
      setTaskOpts(
        t.slice(0, 30).map((item) => ({ id: item.taskId, label: item.title }))
      );
      setChallengeOpts(
        c.slice(0, 30).map((ch) => ({ id: ch.id, label: ch.title }))
      );
      setBucketStats({ total: b.total, achieved: b.achieved });
      setManifestStats(m);
    });
  }, []);

  useFocusEffect(refresh);

  const activeBoss = useMemo(
    () =>
      goals.find((g) => g.isActiveBoss && g.status !== 'completed') ??
      goals.find((g) => g.status !== 'completed') ??
      null,
    [goals]
  );

  const activeGoals = useMemo(
    () => goals.filter((g) => g.status !== 'completed'),
    [goals]
  );

  const onTrackCount = useMemo(
    () =>
      activeGoals.filter((g) => {
        const s = computeGoalPace(g).status;
        return s === 'ahead' || s === 'on_track';
      }).length,
    [activeGoals]
  );

  const avgPct = useMemo(
    () =>
      activeGoals.length === 0
        ? 0
        : Math.round(
            activeGoals.reduce((acc, g) => acc + g.progress, 0) / activeGoals.length
          ),
    [activeGoals]
  );

  const visibleGoals = useMemo(() => {
    return goals.filter((g) => {
      if (selectedCat !== 'all' && g.category !== selectedCat) return false;
      if (horizon === 'completed') return g.status === 'completed';
      if (g.status === 'completed') return false;
      if (horizon === 'all') return true;
      return g.type === horizon;
    });
  }, [goals, horizon, selectedCat]);

  const habitNames = useMemo(
    () => Object.fromEntries(habits.map((h) => [h.id, h.title])),
    [habits]
  );
  const taskNames = useMemo(
    () => Object.fromEntries(taskOpts.map((t) => [t.id, t.label])),
    [taskOpts]
  );
  const challengeNames = useMemo(
    () => Object.fromEntries(challengeOpts.map((c) => [c.id, c.label])),
    [challengeOpts]
  );

  const detailGoal = useMemo(
    () => (detailGoalId ? goals.find((g) => g.id === detailGoalId) ?? null : null),
    [goals, detailGoalId]
  );

  const handleCreate = async (input: CreateGoalInput) => {
    await goalService.createGoal(input);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: 'Goal created!',
      message: input.title,
      mood: 'celebrate',
    });
    if (horizon !== 'all') {
      setHorizon(input.type === 'long-term' ? 'long-term' : 'short-term');
    }
    refresh();
  };

  const handleUpdate = async (goalId: string, patch: UpdateGoalInput) => {
    await goalService.updateGoal(goalId, patch);
    void Haptics.selectionAsync();
    showToast({
      title: 'Goal updated!',
      message: patch.title ?? 'Changes saved.',
      mood: 'happy',
    });
    setEditingGoal(null);
    refresh();
  };

  const handleTogglePause = (goalId: string) => {
    void Haptics.selectionAsync();
    void goalService.togglePauseGoal(goalId).then((updated) => {
      if (!updated) return;
      showToast({
        title: updated.status === 'paused' ? 'Goal paused' : 'Goal resumed!',
        mood: updated.status === 'paused' ? 'protective' : 'happy',
      });
      refresh();
    });
  };

  const handleToggleMilestone = (goalId: string, milestoneId: string) => {
    void Haptics.selectionAsync();
    void goalService.toggleMilestone(goalId, milestoneId).then(refresh);
  };

  const handleCheckInNumber = (goalId: string, delta: number) => {
    void Haptics.selectionAsync();
    void goalService.incrementNumericProgress(goalId, delta).then(() => {
      showToast({
        title: `+${delta} logged!`,
        message: 'Every step climbs the mountain.',
        mood: 'happy',
      });
      refresh();
    });
  };

  const handleSetBoss = (goalId: string) => {
    void goalService.setActiveBossGoal(goalId).then(() => {
      showToast({ title: 'Mountain Boss pinned!', mood: 'happy' });
      refresh();
    });
  };

  const handleComplete = (goalId: string) => {
    void goalService.completeGoal(goalId).then((res) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        title: 'Summit reached!',
        message: `+${res.coinsAwarded} coins · +${res.xpAwarded} XP`,
        mood: 'celebrate',
      });
      refresh();
    });
  };

  const handleDelete = (goalId: string) => {
    void goalService.deleteGoal(goalId).then(() => {
      showToast({ title: 'Goal dropped!', mood: 'angry' });
      refresh();
    });
  };

  const bossPace = activeBoss ? computeGoalPace(activeBoss) : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.habits} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconPill} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>VISION &amp; SPRINTS</Text>
          <Text style={styles.headerTitle}>Goals</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => setCreateOpen(true)}>
          <Ionicons name="add" size={20} color={theme.primaryText} />
          <Text style={styles.addBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      {/* Summary Strip */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryChip}>
          <Ionicons name="flag-outline" size={13} color={theme.primary} />
          <Text style={styles.summaryText}>{activeGoals.length} active</Text>
        </View>
        <View style={styles.summaryChip}>
          <Ionicons name="trending-up-outline" size={13} color="#0EA5E9" />
          <Text style={styles.summaryText}>{onTrackCount} on track</Text>
        </View>
        <View style={styles.summaryChip}>
          <Ionicons name="sparkles-outline" size={13} color="#E09F3E" />
          <Text style={styles.summaryText}>{avgPct}% avg</Text>
        </View>
      </View>

      {/* Segmented Horizon Switcher */}
      <View style={styles.segmentWrap}>
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'short-term', label: 'Short' },
            { id: 'long-term', label: 'Long' },
            { id: 'completed', label: 'Done' },
          ] as { id: HorizonTab; label: string }[]
        ).map((tab) => {
          const active = horizon === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.segBtn, active && styles.segBtnActive]}
              onPress={() => setHorizon(tab.id)}
            >
              <Text style={[styles.segText, active && styles.segTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Compact Life Area Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.catStrip}
        contentContainerStyle={styles.catContent}
      >
        {CATEGORIES.map((c) => {
          const active = selectedCat === c.value;
          return (
            <TouchableOpacity
              key={c.value}
              style={[styles.catChip, active && styles.catChipActive]}
              onPress={() => setSelectedCat(c.value)}
            >
              <Text style={[styles.catText, active && styles.catTextActive]}>{c.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
        {/* Upgraded Mountain Boss Climber */}
        {activeBoss && horizon !== 'completed' && (
          <MountainGoalCard
            title={activeBoss.title}
            whyText={activeBoss.whyText}
            progress={activeBoss.progress}
            daysLeft={bossPace?.daysLeft}
            paceLabel={bossPace?.label}
            paceColor={bossPace?.color}
            milestoneCount={activeBoss.milestones.length}
            onPress={() => setDetailGoalId(activeBoss.id)}
          />
        )}

        {visibleGoals.length === 0 ? (
          <View style={styles.emptyBox}>
            <Image
              source={resolveMascotSource(horizon === 'completed' ? 'proud' : 'waving', 100)}
              style={{ width: 96, height: 96 }}
              contentFit="contain"
            />
            <Text style={styles.emptyTitle}>
              {horizon === 'completed'
                ? 'No completed goals yet'
                : `No ${horizon} goals yet`}
            </Text>
            <Text style={styles.emptySub}>
              {horizon === 'completed'
                ? 'Finish your first sprint to plant your flag here!'
                : 'Set a clear target and Kage will climb with you.'}
            </Text>
            {horizon !== 'completed' && (
              <TouchableOpacity style={styles.emptyBtn} onPress={() => setCreateOpen(true)}>
                <Text style={styles.emptyBtnText}>+ Create Goal</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          visibleGoals.map((g) => {
            const pace = computeGoalPace(g);
            const msDone = g.milestones.filter((m) => m.done).length;
            return (
              <TouchableOpacity
                key={g.id}
                style={styles.goalCard}
                activeOpacity={0.86}
                onPress={() => setDetailGoalId(g.id)}
              >
                <View style={styles.goalTop}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.badgeRow}>
                      <Text style={styles.catKicker}>{g.category.toUpperCase()}</Text>
                      <View
                        style={[
                          styles.pacePill,
                          { backgroundColor: hexToRgba(pace.color, theme.isDark ? 0.22 : 0.14) },
                        ]}
                      >
                        <Text style={[styles.paceText, { color: pace.color }]}>
                          {pace.label}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.goalTitle}>{g.title}</Text>
                    {g.whyText ? (
                      <Text style={styles.goalWhy} numberOfLines={1}>
                        {g.whyText}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.pctText}>{g.progress}%</Text>
                </View>

                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.min(100, g.progress)}%` }]} />
                </View>

                <GoalSteppingStones progress={g.progress} />

                <View style={styles.goalFoot}>
                  <Text style={styles.footMeta}>
                    {g.measureType === 'milestones'
                      ? `${msDone}/${g.milestones.length} milestones`
                      : `${g.currentValue}/${g.targetValue} ${g.unit || 'units'}`}
                    {pace.daysLeft !== null && g.status !== 'completed'
                      ? ` · ${pace.daysLeft}d left`
                      : ''}
                  </Text>
                  {g.measureType === 'number' && g.status !== 'completed' && (
                    <TouchableOpacity
                      style={styles.quickPlusBtn}
                      onPress={() => handleCheckInNumber(g.id, 1)}
                    >
                      <Text style={styles.quickPlusText}>+1</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </TouchableOpacity>
            );
          })
        )}
        {/* 2 Cozy Companion Cards Below Goals */}
        <Text style={styles.companionKicker}>DREAM &amp; ALIGN</Text>
        <View style={styles.companionRow}>
          <TouchableOpacity
            style={styles.companionCard}
            activeOpacity={0.85}
            onPress={() => router.push('/lifeos/bucket-list' as any)}
          >
            <View
              style={[
                styles.companionIcon,
                { backgroundColor: hexToRgba('#F97316', theme.isDark ? 0.22 : 0.12) },
              ]}
            >
              <Ionicons name="compass-outline" size={20} color="#F97316" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.companionTitle}>Bucket List</Text>
              <Text style={styles.companionSub} numberOfLines={1}>
                {bucketStats.total} dreams · {bucketStats.achieved} lived
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.companionCard}
            activeOpacity={0.85}
            onPress={() => router.push('/lifeos/manifest' as any)}
          >
            <View
              style={[
                styles.companionIcon,
                { backgroundColor: hexToRgba('#8B5CF6', theme.isDark ? 0.22 : 0.12) },
              ]}
            >
              <Ionicons name="sparkles-outline" size={20} color="#8B5CF6" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.companionTitle}>Manifest</Text>
              <Text style={styles.companionSub} numberOfLines={1}>
                {manifestStats.affirmationCount} saved · {Math.min(18, manifestStats.todayRitual)}/18
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      <GoalEditorModal
        visible={createOpen}
        defaultType={horizon === 'long-term' ? 'long-term' : 'short-term'}
        editingGoal={editingGoal}
        habits={habits}
        tasks={taskOpts}
        challenges={challengeOpts}
        onClose={() => {
          setCreateOpen(false);
          setEditingGoal(null);
        }}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
      />

      <GoalDetailSheet
        goal={detailGoal}
        habitNames={habitNames}
        taskNames={taskNames}
        challengeNames={challengeNames}
        onClose={() => setDetailGoalId(null)}
        onEdit={(g) => {
          setEditingGoal(g);
          setCreateOpen(true);
        }}
        onTogglePause={handleTogglePause}
        onToggleMilestone={handleToggleMilestone}
        onCheckInNumber={handleCheckInNumber}
        onSetBoss={handleSetBoss}
        onComplete={handleComplete}
        onDelete={handleDelete}
        onNavigateModule={(route) => router.push(route as any)}
      />
      <LifeOSMascotChatFab buddy="kage" domain="Goals & Milestones" />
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
      gap: 12,
    },
    iconPill: {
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
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    addBtnText: { fontSize: 13, fontWeight: '800', color: theme.primaryText },
    summaryRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      gap: 8,
      marginBottom: 8,
    },
    summaryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    summaryText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    segmentWrap: {
      flexDirection: 'row',
      marginHorizontal: 16,
      marginBottom: 8,
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
    segBtnActive: { backgroundColor: theme.primary },
    segText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    segTextActive: { color: theme.primaryText, fontWeight: '800' },
    catStrip: { flexGrow: 0, flexShrink: 0, maxHeight: 38, marginBottom: 6 },
    catContent: { paddingHorizontal: 16, gap: 7, alignItems: 'center' },
    catChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    catChipActive: { backgroundColor: theme.primarySoft, borderColor: theme.primary },
    catText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    catTextActive: { color: theme.primary, fontWeight: '800' },
    scroll: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 36, gap: 10 },
    goalCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 9,
    },
    goalTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    catKicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 0.8 },
    pacePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    paceText: { fontSize: 9.5, fontWeight: '800' },
    goalTitle: { fontSize: 16, fontWeight: '800', color: theme.textPrimary },
    goalWhy: { fontSize: 12, fontStyle: 'italic', color: theme.textMuted },
    pctText: { fontSize: 18, fontWeight: '900', color: theme.primary },
    progressTrack: {
      height: 7,
      borderRadius: 4,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    progressFill: { height: '100%', backgroundColor: theme.primary, borderRadius: 4 },
    goalFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    footMeta: { fontSize: 11.5, fontWeight: '600', color: theme.textSecondary },
    quickPlusBtn: {
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    quickPlusText: { fontSize: 11.5, fontWeight: '900', color: theme.primary },
    emptyBox: { alignItems: 'center', paddingVertical: 42, gap: 8 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: theme.textPrimary },
    emptySub: { fontSize: 13, color: theme.textMuted, textAlign: 'center', marginBottom: 6 },
    emptyBtn: {
      paddingHorizontal: 20,
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    emptyBtnText: { fontSize: 13.5, fontWeight: '800', color: theme.primaryText },
    companionKicker: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.2,
      color: theme.textMuted,
      marginTop: 10,
    },
    companionRow: {
      flexDirection: 'row',
      gap: 10,
    },
    companionCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
    },
    companionIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    companionTitle: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
    companionSub: { fontSize: 10.5, fontWeight: '600', color: theme.textMuted },
  });
