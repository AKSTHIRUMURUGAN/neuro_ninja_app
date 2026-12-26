import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinja } from '../../context/ninja-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { CozyGlassCard } from '../ui/CozyGlassKit';
import { CozyIcon } from '../ui/CozyIcon';
import {
  getAllTasks,
  toggleTaskComplete,
  type LifeOSTask,
} from '../../services/tasks/task-engine';
import { getHabits } from '../../services/habits/habit-service';
import { getReminders } from '../../services/reminders/reminder-service';
import { getNextEnabledAlarm, toggleAlarm } from '../../services/alarms/alarm-engine';
import { emitDojoQuickAddRefresh } from '../../services/quickadd/quick-add-executor';
import { getTodayKey } from '../../services/storage';

interface TodayCozyWidgetProps {
  dateLabel: string;
}

export function TodayCozyWidget({ dateLabel }: TodayCozyWidgetProps) {
  const router = useRouter();
  const { theme } = useNinjaTheme();
  const { lifeOSRevision } = useNinja();
  const { showToast } = useNinjaAlert();
  const styles = useThemedStyles(createStyles);

  const [habitsDone, setHabitsDone] = useState(0);
  const [habitsTotal, setHabitsTotal] = useState(0);
  const [tasksPending, setTasksPending] = useState(0);
  const [topTasks, setTopTasks] = useState<LifeOSTask[]>([]);
  const [nextReminderTitle, setNextReminderTitle] = useState('No upcoming');
  const [nextReminderTime, setNextReminderTime] = useState('');
  const [alarmId, setAlarmId] = useState<string | null>(null);
  const [alarmTime, setAlarmTime] = useState('No alarm');
  const [alarmLabel, setAlarmLabel] = useState('Tap to add');
  const [alarmOn, setAlarmOn] = useState(false);

  const loadWidgetData = useCallback(async () => {
    try {
      const todayKey = getTodayKey();
      const [habits, tasks, reminders, nextAlarm] = await Promise.all([
        getHabits().catch(() => []),
        getAllTasks().catch(() => []),
        getReminders().catch(() => []),
        getNextEnabledAlarm().catch(() => null),
      ]);

      setHabitsTotal(habits.length);
      const completedToday = habits.filter((h) =>
        Array.isArray(h.completedDays) && h.completedDays.includes(todayKey)
      ).length;
      setHabitsDone(completedToday);

      const pendingTasks = tasks.filter(
        (t) => t.status !== 'completed' && t.status !== 'cancelled'
      );
      setTasksPending(pendingTasks.length);
      setTopTasks(pendingTasks.slice(0, 2));

      const enabledReminders = reminders
        .filter((r) => r.isEnabled)
        .sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
      if (enabledReminders.length > 0) {
        const first = enabledReminders[0];
        setNextReminderTitle(first.title);
        setNextReminderTime(first.time ?? '');
      } else {
        setNextReminderTitle('All clear');
        setNextReminderTime('');
      }

      if (nextAlarm) {
        const alarmObj = nextAlarm.alarm;
        const [rawH, rawM] = (alarmObj.time || '06:30').split(':').map((n) => parseInt(n, 10));
        const h = Number.isFinite(rawH) ? rawH : 6;
        const m = Number.isFinite(rawM) ? rawM : 30;
        const suffix = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 === 0 ? 12 : h % 12;
        setAlarmId(alarmObj.id);
        setAlarmTime(`${h12}:${String(m).padStart(2, '0')} ${suffix}`);
        setAlarmLabel(alarmObj.label || 'Wake Up');
        setAlarmOn(Boolean(alarmObj.isEnabled));
      } else {
        setAlarmId(null);
        setAlarmTime('No alarm');
        setAlarmLabel('Tap to add');
        setAlarmOn(false);
      }
    } catch {
      // Keep UI calm on partial load failure
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadWidgetData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadWidgetData, lifeOSRevision]);

  useFocusEffect(
    useCallback(() => {
      void loadWidgetData();
    }, [loadWidgetData])
  );

  const handleToggleAlarm = async (val: boolean) => {
    if (!alarmId) {
      router.push('/alarms' as never);
      return;
    }
    void Haptics.selectionAsync();
    setAlarmOn(val);
    try {
      await toggleAlarm(alarmId);
    } catch {
      setAlarmOn(!val);
    }
  };

  const handleCompleteTask = async (task: LifeOSTask) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await toggleTaskComplete(task.taskId);
    showToast({
      title: 'Task Done! +10 XP',
      message: task.title,
      mood: 'celebrate',
    });
    emitDojoQuickAddRefresh();
    void loadWidgetData();
  };

  const habitPct =
    habitsTotal > 0 ? Math.min(100, Math.round((habitsDone / habitsTotal) * 100)) : 0;
  const checkSlots = Math.max(1, Math.min(5, habitsTotal || 5));
  const tintAlpha = theme.isDark ? 0.16 : 0.11;

  return (
    <CozyGlassCard style={styles.card}>
      {/* Header Row */}
      <TouchableOpacity
        style={styles.headerRow}
        activeOpacity={0.75}
        onPress={() => router.push('/(tabs)' as never)}
      >
        <View>
          <Text style={styles.todayTitle}>Today</Text>
          <Text style={styles.tileSub}>
            {habitsDone}/{habitsTotal} habits · {tasksPending === 0 ? 'inbox clear' : `${tasksPending} tasks`}
          </Text>
        </View>
        <View style={styles.dateRight}>
          <Text style={styles.dateText}>{dateLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={theme.textMuted} />
        </View>
      </TouchableOpacity>

      {/* 2x2 Grid */}
      <View style={styles.grid}>
        {/* Row 1 */}
        <View style={styles.gridRow}>
          {/* Habits */}
          <TouchableOpacity
            style={[
              styles.tile,
              { backgroundColor: hexToRgba(theme.primary, tintAlpha) },
            ]}
            activeOpacity={0.78}
            onPress={() => router.push('/habits' as never)}
          >
            <View style={styles.tileTop}>
              <View style={[styles.tileIcon, { backgroundColor: hexToRgba(theme.primary, 0.16) }]}>
                <CozyIcon name="habit" size={20} bare />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tileTitle}>Habits</Text>
                <Text style={styles.tileSub}>
                  {habitsTotal > 0 ? `${habitsDone} of ${habitsTotal}` : 'Add habits'}
                </Text>
              </View>
            </View>
            <View style={styles.habitBottom}>
              <View style={styles.checksRow}>
                {Array.from({ length: checkSlots }).map((_, idx) => {
                  const done = idx < habitsDone;
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.checkDot,
                        {
                          backgroundColor: done ? theme.primary : 'transparent',
                          borderColor: done ? theme.primary : theme.cardBorder,
                        },
                      ]}
                    >
                      {done && <Ionicons name="checkmark" size={8} color={theme.primaryText} />}
                    </View>
                  );
                })}
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${habitPct}%`, backgroundColor: theme.primary },
                  ]}
                />
              </View>
            </View>
          </TouchableOpacity>

          {/* Tasks */}
          <TouchableOpacity
            style={[
              styles.tile,
              { backgroundColor: hexToRgba(theme.secondary ?? theme.info, tintAlpha) },
            ]}
            activeOpacity={0.78}
            onPress={() => router.push('/lifeos/tasks' as never)}
          >
            <View style={styles.tileTop}>
              <View
                style={[
                  styles.tileIcon,
                  { backgroundColor: hexToRgba(theme.secondary ?? theme.info, 0.16) },
                ]}
              >
                <CozyIcon name="task" size={20} bare />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tileTitle}>Tasks</Text>
                <Text style={styles.tileSub}>
                  {tasksPending === 0 ? 'All done' : `${tasksPending} pending`}
                </Text>
              </View>
            </View>
            <View style={styles.taskLines}>
              {topTasks.length > 0 ? (
                topTasks.map((t) => (
                  <TouchableOpacity
                    key={t.taskId}
                    style={styles.taskLineRow}
                    onPress={() => void handleCompleteTask(t)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.taskBox, { borderColor: theme.secondary ?? theme.info }]} />
                    <Text
                      style={[styles.tileSub, { flex: 1, color: theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {t.title}
                    </Text>
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={styles.tileSub} numberOfLines={1}>
                  All caught up
                </Text>
              )}
            </View>
          </TouchableOpacity>
        </View>

        {/* Row 2 */}
        <View style={styles.gridRow}>
          {/* Reminder */}
          <TouchableOpacity
            style={[
              styles.tile,
              { backgroundColor: hexToRgba(theme.warning, tintAlpha) },
            ]}
            activeOpacity={0.78}
            onPress={() => router.push('/reminders' as never)}
          >
            <View style={styles.tileTop}>
              <View style={[styles.tileIcon, { backgroundColor: hexToRgba(theme.warning, 0.16) }]}>
                <CozyIcon name="reminders" size={20} bare />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tileTitle}>Reminder</Text>
                <Text style={styles.tileSub} numberOfLines={1}>
                  Next reminder
                </Text>
              </View>
            </View>
            <Text style={styles.tileValue} numberOfLines={1}>
              {nextReminderTime ? `${nextReminderTime} ` : ''}
              {nextReminderTitle}
            </Text>
          </TouchableOpacity>

          {/* Alarm */}
          <TouchableOpacity
            style={[
              styles.tile,
              { backgroundColor: hexToRgba(theme.info, tintAlpha) },
            ]}
            activeOpacity={0.78}
            onPress={() => router.push('/alarms' as never)}
          >
            <View style={styles.alarmRow}>
              <View style={styles.alarmLeft}>
                <View style={styles.tileTop}>
                  <View style={[styles.tileIcon, { backgroundColor: hexToRgba(theme.info, 0.16) }]}>
                    <CozyIcon name="alarm" size={20} bare />
                  </View>
                  <Text style={styles.tileTitle}>Alarm</Text>
                </View>
                <Text style={styles.tileValue} numberOfLines={1}>
                  {alarmTime}
                </Text>
                <Text style={styles.tileSub} numberOfLines={1}>
                  {alarmLabel}
                </Text>
              </View>
              <Switch
                value={alarmOn}
                onValueChange={(v) => void handleToggleAlarm(v)}
                thumbColor={alarmOn ? theme.primaryText : theme.textMuted}
                trackColor={{ false: theme.glassChipBg, true: theme.primary }}
                style={styles.miniSwitch}
              />
            </View>
          </TouchableOpacity>
        </View>
      </View>
    </CozyGlassCard>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      padding: 12,
      marginBottom: 10,
      gap: 10,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 2,
    },
    todayTitle: {
      color: theme.textPrimary,
      fontSize: 15,
      fontWeight: '800',
    },
    dateRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    dateText: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    grid: {
      gap: 8,
    },
    gridRow: {
      flexDirection: 'row',
      gap: 8,
    },
    tile: {
      flex: 1,
      borderRadius: 16,
      padding: 10,
      gap: 7,
      minHeight: 74,
      justifyContent: 'space-between',
    },
    tileTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    tileIcon: {
      width: 24,
      height: 24,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileTitle: {
      color: theme.textPrimary,
      fontSize: 12.5,
      fontWeight: '800',
    },
    tileSub: {
      color: theme.textSecondary,
      fontSize: 10.5,
      fontWeight: '600',
    },
    tileValue: {
      color: theme.textPrimary,
      fontSize: 12.5,
      fontWeight: '800',
    },
    habitBottom: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    checksRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    checkDot: {
      width: 12,
      height: 12,
      borderRadius: 999,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    progressTrack: {
      flex: 1,
      height: 4,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
    },
    taskLines: {
      gap: 5,
    },
    taskLineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    taskBox: {
      width: 11,
      height: 11,
      borderRadius: 3,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    taskBar: {
      height: 3.5,
      width: '72%',
      borderRadius: 999,
    },
    alarmRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 4,
    },
    alarmLeft: {
      flex: 1,
      gap: 2,
    },
    miniSwitch: {
      transform: [{ scaleX: 0.78 }, { scaleY: 0.78 }],
      marginRight: -6,
    },
  });
