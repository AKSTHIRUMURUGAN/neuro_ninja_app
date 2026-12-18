import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { PRODUCTIVITY_MODES, useNinja } from '../../context/ninja-context';
import { getAllTasks, type LifeOSTask } from '../../services/tasks/task-engine';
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
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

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
  const [routineLabel, setRoutineLabel] = useState<string>('Start Morning or Study Routine');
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
        setRoutineLabel(`Resume: ${match?.title ?? 'Active Routine'}`);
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

  const handleCompleteGoalStep = async () => {
    if (!goalStep) return;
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

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.kicker}>TODAY&apos;S LIFEOS BRIEF</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/lifeos' as any)}>
          <Text style={styles.openAll}>Open LifeOS →</Text>
        </TouchableOpacity>
      </View>

      {goalStep && (
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => void handleCompleteGoalStep()}
          style={[
            styles.listCard,
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              marginBottom: 8,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, fontWeight: '800', color: theme.primary, letterSpacing: 0.6 }}>
              TODAY&apos;S 1 GOAL STEP · {goalStep.goal.title}
            </Text>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.textPrimary, marginTop: 2 }} numberOfLines={1}>
              {goalStep.stepLabel}
            </Text>
          </View>
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: `${theme.primary}20`,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primary }}>Done</Text>
          </View>
        </TouchableOpacity>
      )}

      <View style={styles.rowGrid}>
        <TouchableOpacity
          style={styles.miniCard}
          onPress={() => router.push('/alarms' as any)}
        >
          <MaterialCommunityIcons name="alarm" size={16} color="#EF4444" />
          <Text style={styles.miniLabel}>Next Alarm</Text>
          <Text style={styles.miniVal} numberOfLines={1}>
            {nextAlarm ? `${nextAlarm.time} · ${nextAlarm.mission.toUpperCase()}` : 'None set'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.miniCard}
          onPress={() => router.push('/lifeos/calendar' as any)}
        >
          <MaterialCommunityIcons name="calendar-clock" size={16} color="#60A5FA" />
          <Text style={styles.miniLabel}>Next Block</Text>
          <Text style={styles.miniVal} numberOfLines={1}>
            {nextBlock
              ? `${new Date(nextBlock.startAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ${nextBlock.title}`
              : 'Tap to time-block'}
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.listCard}
        onPress={() => router.push('/lifeos/tasks' as any)}
      >
        <View style={styles.listHeader}>
          <MaterialCommunityIcons name="checkbox-marked-circle-outline" size={16} color="#10B981" />
          <Text style={styles.listHeaderTitle}>
            Today&apos;s Top Tasks ({topTasks.length})
          </Text>
        </View>
        {topTasks.length === 0 ? (
          <Text style={styles.emptyText}>Inbox clear — tap to quick-capture a task</Text>
        ) : (
          topTasks.map((t) => (
            <Text key={t.taskId} style={styles.taskLine} numberOfLines={1}>
              • {t.title}
            </Text>
          ))
        )}
      </TouchableOpacity>

      <View style={styles.rowGrid}>
        <TouchableOpacity
          style={styles.miniCard}
          onPress={() => router.push('/lifeos/routines' as any)}
        >
          <MaterialCommunityIcons name="playlist-play" size={16} color="#A855F7" />
          <Text style={styles.miniLabel}>Routine</Text>
          <Text style={styles.miniVal} numberOfLines={1}>
            {routineLabel}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.miniCard}
          onPress={() => router.push(`/focus/pomodoro?minutes=${modeInfo.focusMinutes}` as any)}
        >
          <MaterialCommunityIcons
            name={modeInfo.icon as any}
            size={16}
            color={modeInfo.accentColor}
          />
          <Text style={styles.miniLabel}>{modeInfo.label}</Text>
          <Text style={styles.miniVal} numberOfLines={1}>
            Recommended: {modeInfo.focusMinutes}m focus
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    marginBottom: 24,
    gap: 10,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  openAll: { color: '#60A5FA', fontSize: 12, fontWeight: '700' },
  rowGrid: { flexDirection: 'row', gap: 10 },
  miniCard: {
    flex: 1,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 20,
    padding: 10,
    gap: 4,
  },
  miniLabel: { color: theme.textSecondary, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  miniVal: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  listCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 11,
    gap: 4,
  },
  listHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  listHeaderTitle: { color: theme.textPrimary, fontSize: 12, fontWeight: '800' },
  emptyText: { color: theme.textMuted, fontSize: 12 },
  taskLine: { color: theme.textSecondary, fontSize: 12, fontWeight: '600' },
});

