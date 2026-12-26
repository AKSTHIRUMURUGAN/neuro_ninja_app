import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';

import { PRODUCTIVITY_MODES, useNinja } from '../../context/ninja-context';
import {
  getAllTasks,
  toggleTaskComplete,
  type LifeOSTask,
} from '../../services/tasks/task-engine';
import { getNextUpcomingBlock, type CalendarBlock } from '../../services/calendar/calendar-engine';
import { getNextEnabledAlarm, type MissionAlarm } from '../../services/alarms/alarm-engine';
import { getActiveRoutineRun, getAllRoutines } from '../../services/routines/routine-engine';
import { goalService } from '../../services/goals/goal-service';
import type { GoalItem, GoalMilestone } from '../../services/goals/goal-types';
import {
  emitDojoQuickAddRefresh,
  subscribeDojoQuickAddRefresh,
} from '../../services/quickadd/quick-add-executor';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { usePersonalityLanguage } from '../../context/language-context';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyIcon } from '../ui/CozyIcon';

export function LifeOSTodayBrief() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const { tPersona } = usePersonalityLanguage();
  const router = useRouter();
  const { productivityMode, lifeOSRevision } = useNinja();

  const [nextAlarm, setNextAlarm] = useState<MissionAlarm | null>(null);
  const [topTasks, setTopTasks] = useState<LifeOSTask[]>([]);
  const [nextBlock, setNextBlock] = useState<CalendarBlock | null>(null);
  const [routineLabel, setRoutineLabel] = useState<string>('Morning or Study');
  const [goalStep, setGoalStep] = useState<{
    goal: GoalItem;
    milestone?: GoalMilestone;
    stepLabel: string;
  } | null>(null);

  const refreshBrief = useCallback(() => {
    void (async () => {
      const [alarmInfo, tasks, block, run, routines, microStep] = await Promise.all([
        getNextEnabledAlarm(),
        getAllTasks(),
        getNextUpcomingBlock(),
        getActiveRoutineRun(),
        getAllRoutines(),
        goalService.getTodayGoalMicroStep().catch(() => null),
      ]);
      setNextAlarm(alarmInfo?.alarm ?? null);
      setTopTasks(
        tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').slice(0, 3)
      );
      setNextBlock(block);
      setGoalStep(microStep);
      if (run) {
        const match = routines.find((r) => r.routineId === run.routineId);
        setRoutineLabel(`Resume ${match?.title ?? 'Routine'}`);
      } else if (routines.length > 0) {
        setRoutineLabel(routines[0].title);
      }
    })();
  }, []);

  useFocusEffect(refreshBrief);

  React.useEffect(() => {
    refreshBrief();
  }, [lifeOSRevision, refreshBrief]);

  React.useEffect(() => {
    return subscribeDojoQuickAddRefresh(refreshBrief);
  }, [refreshBrief]);

  const handleToggleTask = async (task: LifeOSTask) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await toggleTaskComplete(task.taskId);
    showToast({
      title: 'Task Done! +10 XP',
      message: task.title,
      mood: 'celebrate',
    });
    emitDojoQuickAddRefresh();
    refreshBrief();
  };

  const handleCompleteGoalStep = async () => {
    if (!goalStep) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const { goal, milestone } = goalStep;
    let damageDealt = 0;
    if (milestone) {
      const res = await goalService.toggleMilestone(goal.id, milestone.id);
      damageDealt = res.damageDealt;
    } else if (goal.measureType === 'number') {
      const res = await goalService.incrementNumericProgress(goal.id, 1);
      damageDealt = res.damageDealt;
    } else {
      const nextPct = Math.min(100, goal.progress + 25);
      damageDealt = Math.max(0, nextPct - goal.progress);
      await goalService.updateGoalProgress(goal.id, nextPct);
    }
    if (damageDealt > 0) {
      showToast({
        title: 'Goal Step Done!',
        message: tPersona('toast.goal_boss_hit', { count: damageDealt }),
        type: 'success',
        icon: 'sword-cross',
      });
    }
    emitDojoQuickAddRefresh();
    refreshBrief();
  };

  const modeInfo = PRODUCTIVITY_MODES[productivityMode];
  const summaryParts = [
    topTasks.length === 0 ? 'Inbox clear' : `${topTasks.length} ${topTasks.length === 1 ? 'task' : 'tasks'}`,
    nextBlock ? '1 block' : 'open schedule',
    nextAlarm ? nextAlarm.time : null,
  ].filter(Boolean);

  return (
    <View style={styles.container}>
      {/* Cozy Little Summary Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.heading}>Today</Text>
          <Text style={styles.summaryLine} numberOfLines={1}>
            {summaryParts.join(' · ')}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.openPill}
          onPress={() => router.push('/(tabs)/lifeos' as any)}
          activeOpacity={0.8}
        >
          <Text style={styles.openPillText}>LifeOS →</Text>
        </TouchableOpacity>
      </View>

      {/* 1 Goal Step Highlight Widget */}
      {goalStep && (
        <View style={styles.goalWidget}>
          <View style={styles.iconHalo}>
            <CozyIcon name="goal" size={24} bare />
          </View>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={0.8}
            onPress={() => router.push('/lifeos/goals' as any)}
          >
            <Text style={styles.goalKicker} numberOfLines={1}>
              GOAL STEP · {goalStep.goal.title.toUpperCase()}
            </Text>
            <Text style={styles.goalTitle} numberOfLines={1}>
              {goalStep.stepLabel}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionPillPrimary}
            onPress={() => void handleCompleteGoalStep()}
            activeOpacity={0.82}
          >
            <Ionicons name="checkmark" size={13} color={theme.primaryText} />
            <Text style={styles.actionPillPrimaryText}>Done</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Interactive Top 3 Tasks Bento Widget */}
      <View style={styles.tasksWidget}>
        <View style={styles.widgetHeaderRow}>
          <View style={styles.widgetTitleLeft}>
            <CozyIcon name="task" size={22} bare />
            <Text style={styles.widgetTitle}>Top 3 Tasks</Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/lifeos/tasks' as any)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.widgetLink}>All →</Text>
          </TouchableOpacity>
        </View>

        {topTasks.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyTasksBtn}
            onPress={() => router.push('/lifeos/tasks' as any)}
            activeOpacity={0.8}
          >
            <Text style={styles.emptyText}>All clear for today ✨ Tap to add a task</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.taskList}>
            {topTasks.map((t) => (
              <View key={t.taskId} style={styles.taskRow}>
                <TouchableOpacity
                  style={styles.checkCircle}
                  onPress={() => void handleToggleTask(t)}
                  activeOpacity={0.7}
                  accessibilityLabel={`Complete ${t.title}`}
                >
                  <Ionicons name="checkmark" size={12} color="transparent" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ flex: 1 }}
                  onPress={() => router.push('/lifeos/tasks' as any)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.taskText} numberOfLines={1}>
                    {t.title}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* 2x2 Cozy Bento Action Widgets */}
      <View style={styles.bentoGrid}>
        {/* Focus Sprint Widget */}
        <TouchableOpacity
          style={styles.bentoWidget}
          onPress={() => router.push(`/focus/pomodoro?minutes=${modeInfo.focusMinutes}` as any)}
          activeOpacity={0.82}
        >
          <View style={styles.bentoTopRow}>
            <View style={styles.iconHalo}>
              <CozyIcon name="focus" size={24} bare />
            </View>
            <View style={styles.miniActionPill}>
              <Ionicons name="play" size={10} color={theme.primary} />
              <Text style={styles.miniActionText}>Start</Text>
            </View>
          </View>
          <Text style={styles.bentoLabel}>{modeInfo.label}</Text>
          <Text style={styles.bentoValue} numberOfLines={1}>
            {modeInfo.focusMinutes}m Sprint
          </Text>
        </TouchableOpacity>

        {/* Routine Widget */}
        <TouchableOpacity
          style={styles.bentoWidget}
          onPress={() => router.push('/lifeos/routines' as any)}
          activeOpacity={0.82}
        >
          <View style={styles.bentoTopRow}>
            <View style={styles.iconHalo}>
              <CozyIcon name="routine" size={24} bare />
            </View>
            <View style={styles.miniActionPill}>
              <Ionicons name="play" size={10} color={theme.primary} />
              <Text style={styles.miniActionText}>Play</Text>
            </View>
          </View>
          <Text style={styles.bentoLabel}>Routine</Text>
          <Text style={styles.bentoValue} numberOfLines={1}>
            {routineLabel}
          </Text>
        </TouchableOpacity>

        {/* Next Calendar Block Widget */}
        <TouchableOpacity
          style={styles.bentoWidget}
          onPress={() => router.push('/lifeos/calendar' as any)}
          activeOpacity={0.82}
        >
          <View style={styles.bentoTopRow}>
            <View style={styles.iconHalo}>
              <CozyIcon name="calendar" size={24} bare />
            </View>
            <Ionicons name="chevron-forward" size={14} color={theme.textMuted} />
          </View>
          <Text style={styles.bentoLabel}>Next Block</Text>
          <Text style={styles.bentoValue} numberOfLines={1}>
            {nextBlock
              ? `${new Date(nextBlock.startAtUtc).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })} · ${nextBlock.title}`
              : 'Open · Time-block'}
          </Text>
        </TouchableOpacity>

        {/* Next Alarm Widget */}
        <TouchableOpacity
          style={styles.bentoWidget}
          onPress={() => router.push('/alarms' as any)}
          activeOpacity={0.82}
        >
          <View style={styles.bentoTopRow}>
            <View style={styles.iconHalo}>
              <CozyIcon name="alarm" size={24} bare />
            </View>
            <Ionicons name="chevron-forward" size={14} color={theme.textMuted} />
          </View>
          <Text style={styles.bentoLabel}>Next Alarm</Text>
          <Text style={styles.bentoValue} numberOfLines={1}>
            {nextAlarm ? `${nextAlarm.time} · ${nextAlarm.mission.toUpperCase()}` : 'None set'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: {
      gap: 10,
      marginBottom: 14,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 2,
    },
    heading: {
      fontSize: 18,
      fontWeight: '900',
      color: theme.textPrimary,
      letterSpacing: -0.3,
    },
    summaryLine: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
      marginTop: 1,
    },
    openPill: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, 0.12),
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.25),
    },
    openPillText: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.primary,
    },
    goalWidget: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    goalKicker: {
      fontSize: 10,
      fontWeight: '800',
      color: theme.primary,
      letterSpacing: 0.6,
    },
    goalTitle: {
      fontSize: 13.5,
      fontWeight: '700',
      color: theme.textPrimary,
      marginTop: 2,
    },
    actionPillPrimary: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    actionPillPrimaryText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: theme.primaryText,
    },
    tasksWidget: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 10,
    },
    widgetHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    widgetTitleLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    widgetTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    widgetLink: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.primary,
    },
    emptyTasksBtn: {
      paddingVertical: 6,
    },
    emptyText: {
      fontSize: 12.5,
      color: theme.textMuted,
      fontWeight: '600',
    },
    taskList: {
      gap: 8,
    },
    taskRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 2,
    },
    checkCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.8,
      borderColor: hexToRgba(theme.primary, 0.65),
      backgroundColor: hexToRgba(theme.primary, 0.08),
      alignItems: 'center',
      justifyContent: 'center',
    },
    taskText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    bentoGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    bentoWidget: {
      width: '48.4%',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 13,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 5,
    },
    bentoTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    iconHalo: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: hexToRgba(theme.primary, 0.1),
      alignItems: 'center',
      justifyContent: 'center',
    },
    miniActionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, 0.12),
    },
    miniActionText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: theme.primary,
    },
    bentoLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textMuted,
    },
    bentoValue: {
      fontSize: 13.5,
      fontWeight: '800',
      color: theme.textPrimary,
    },
  });
