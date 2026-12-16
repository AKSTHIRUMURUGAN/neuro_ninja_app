import { getAlarms } from '../alarms/alarm-engine';
import { neuroBodyEngine } from '../body/neurobody-engine';
import { getBlocksForDay } from '../calendar/calendar-engine';
import {
  getBurnRateSummary,
  getDailyLimitStatus,
  getFinancialHealthScore,
  getGoalsV2,
} from '../finance/finance-service';
import { deepWorkEngine } from '../focus/deep-work-engine';
import { getHabits } from '../habits/habit-service';
import { neuroHealthEngine } from '../health/neurohealth-engine';
import {
  getDailySteps,
  getMedications,
  getSleepConsistencyAndHydrationStreak,
  getVitalReadings,
  getWorkouts,
} from '../health/vitals-service';
import { getReminders } from '../reminders/reminder-service';
import { getSleepSchedule } from '../sleep/sleep-engine';
import { loadNinjaSettings } from '../storage';
import { getAllTasks, getTaskStatsSummary } from '../tasks/task-engine';
import { calculateFocusScore, formatHoursMinutes } from '../wellbeing/quota-service';
import { getMascotPersonaConfig, type MascotPersonaConfig } from './neuro-ai-persona';

export interface OmnipotentContextSnapshot {
  todayKey: string;
  screenTime: {
    totalMinutes: number;
    formatted: string;
    unlocks: number;
    intercepts: number;
    focusScore: number;
    shieldActive: boolean;
    blockedCount: number;
    topApps: { pkg: string; minutes: number }[];
  };
  habits: {
    total: number;
    completedToday: number;
    pendingTitles: string[];
  };
  timeline: {
    tasksTodo: number;
    tasksDone: number;
    upcomingTasks: { id: string; title: string; dueTime?: string; priority: string }[];
    calendarBlocks: { id: string; title: string; startTime: string; endTime: string }[];
    activeReminders: { id: string; title: string; time?: string }[];
    activeAlarms: number;
  };
  finance: {
    dailySpent: number;
    dailyLimit: number;
    remainingToday: number;
    monthlyIncome: number;
    monthlySpent: number;
    savingsRate: number;
    healthScore: number;
    topGoal?: { name: string; pct: number };
  };
  health: {
    waterMl: number;
    steps: number;
    workoutsToday: number;
    pendingMeds: number;
    sleepConsistencyPct: number;
    latestVital?: string;
    mood?: string;
    moodScore?: number;
    sleepTarget: string;
    isDeepWorkActive: boolean;
  };
  persona: MascotPersonaConfig;
  promptSummary: string;
}

function getTodayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function buildOmnipotentContextSnapshot(): Promise<OmnipotentContextSnapshot> {
  const today = getTodayDateKey();
  const [
    settings,
    habits,
    tasks,
    taskStats,
    blocks,
    reminders,
    alarms,
    dailyLimit,
    burn,
    healthScore,
    goals,
    bodySummary,
    mentalLog,
    sleepCfg,
    persona,
    dailySteps,
    workoutsList,
    medsList,
    vitalsList,
    sleepHydration,
  ] = await Promise.all([
    loadNinjaSettings(),
    getHabits().catch(() => []),
    getAllTasks().catch(() => []),
    getTaskStatsSummary().catch(() => ({ total: 0, completed: 0, pending: 0, overdue: 0 })),
    getBlocksForDay(new Date()).catch(() => []),
    getReminders().catch(() => []),
    getAlarms().catch(() => []),
    getDailyLimitStatus().catch(() => ({
      todaySpent: 0,
      dailyLimit: 330,
      remainingToday: 330,
      isOverLimit: false,
      percentUsed: 0,
      underLimitStreakDays: 0,
    })),
    getBurnRateSummary('30d').catch(() => ({
      totalIncome: 0,
      totalSpent: 0,
      netSavingsRate: 0,
      dailyBurn: 0,
      projectedMonthlyExpense: 0,
      highestExpense: null,
    })),
    getFinancialHealthScore().catch(() => ({
      score: 0,
      grade: 'Fair' as const,
      breakdown: { savings: 0, budget: 0, debt: 0, runway: 0 },
    })),
    getGoalsV2().catch(() => []),
    neuroBodyEngine.getDaySummary().catch(() => ({ waterTotalMl: 0 })),
    neuroHealthEngine.getTodayLog(today).catch(() => null),
    getSleepSchedule().catch(() => ({
      targetBedtimeHHMM: '22:30',
      targetWakeHHMM: '06:30',
      windDownMinutesBefore: 30,
      enabled: false,
    })),
    getMascotPersonaConfig(),
    getDailySteps(today).catch(() => ({ steps: 0, goalSteps: 8000 })),
    getWorkouts(10).catch(() => []),
    getMedications(today).catch(() => []),
    getVitalReadings().catch(() => []),
    getSleepConsistencyAndHydrationStreak().catch(() => ({ sleepConsistencyPct: 0, hydrationStreakDays: 0 })),
  ]);

  const stat = settings.dailyStats?.[today];
  const totalMinutes = stat?.totalScreenTimeMinutes || 0;
  const focusScore = calculateFocusScore(stat, settings.totalInterceptsCount).score;
  const topApps = Object.entries(stat?.appUsageMinutes || {})
    .map(([pkg, minutes]) => ({ pkg, minutes }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 5);

  const completedHabits = habits.filter((h: any) => Array.isArray(h.completedDays) && h.completedDays.includes(today)).length;
  const pendingHabits = habits.filter((h: any) => !Array.isArray(h.completedDays) || !h.completedDays.includes(today)).map((h: any) => h.title);

  const pendingTasks = tasks.filter((t: any) => t.status !== 'completed');
  const activeReminders = reminders.filter((r: any) => r.enabled !== false && !r.completed);
  const topGoal = goals[0]
    ? {
        name: goals[0].name,
        pct: goals[0].targetAmount > 0 ? Math.round((goals[0].currentSaved / goals[0].targetAmount) * 100) : 0,
      }
    : undefined;

  const waterMl = Number((bodySummary as any)?.waterTotalMl || 0);
  const isDeepWorkActive = Boolean((deepWorkEngine as any)?.isActive?.());

  const workoutsToday = workoutsList.filter((w) => w.date === today).length;
  const pendingMeds = medsList.filter((m) => m.todayStatus === 'pending').length;
  const latestVital = vitalsList[0]
    ? `${vitalsList[0].kind.toUpperCase()} ${vitalsList[0].valuePrimary}${vitalsList[0].valueSecondary ? `/${vitalsList[0].valueSecondary}` : ''} ${vitalsList[0].unit}`
    : undefined;

  const snapshot: OmnipotentContextSnapshot = {
    todayKey: today,
    screenTime: {
      totalMinutes,
      formatted: formatHoursMinutes(totalMinutes),
      unlocks: stat?.phoneUnlocksCount || 0,
      intercepts: stat?.intercepts || 0,
      focusScore,
      shieldActive: settings.shieldActive,
      blockedCount: settings.androidBlockedPackages.length,
      topApps,
    },
    habits: {
      total: habits.length,
      completedToday: completedHabits,
      pendingTitles: pendingHabits.slice(0, 6),
    },
    timeline: {
      tasksTodo: pendingTasks.length || (taskStats as any).totalActive || 0,
      tasksDone: (taskStats as any).completedToday || 0,
      upcomingTasks: pendingTasks.slice(0, 6).map((t: any) => ({
        id: t.id || t.taskId || '',
        title: t.title,
        dueTime: t.dueTime || t.scheduledTime,
        priority: t.priority || 'medium',
      })),
      calendarBlocks: blocks.slice(0, 6).map((b: any) => ({
        id: b.id || b.blockId || '',
        title: b.title,
        startTime: b.startTime || '',
        endTime: b.endTime || '',
      })),
      activeReminders: activeReminders.slice(0, 6).map((r: any) => ({
        id: r.id,
        title: r.title,
        time: r.time || r.dueTime,
      })),
      activeAlarms: alarms.filter((a: any) => a.isEnabled).length,
    },
    finance: {
      dailySpent: dailyLimit.todaySpent,
      dailyLimit: dailyLimit.dailyLimit,
      remainingToday: dailyLimit.remainingToday,
      monthlyIncome: burn.totalIncome,
      monthlySpent: burn.totalSpent,
      savingsRate: burn.netSavingsRate,
      healthScore: healthScore.score,
      topGoal,
    },
    health: {
      waterMl,
      steps: dailySteps.steps,
      workoutsToday,
      pendingMeds,
      sleepConsistencyPct: sleepHydration.sleepConsistencyPct,
      latestVital,
      mood: mentalLog?.mood,
      moodScore: mentalLog?.moodScore,
      sleepTarget: `${sleepCfg.targetBedtimeHHMM}–${sleepCfg.targetWakeHHMM}`,
      isDeepWorkActive,
    },
    persona,
    promptSummary: [
      `Date: ${today} (${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})`,
      `Mascot: ${persona.mascotName} | Tone: ${persona.tone}`,
      `Screen Time: ${formatHoursMinutes(totalMinutes)} | Unlocks: ${stat?.phoneUnlocksCount || 0} | Focus Score: ${focusScore}/100 | Shield: ${settings.shieldActive ? 'ON' : 'OFF'} (${settings.androidBlockedPackages.length} blocked)`,
      `Habits: ${completedHabits}/${habits.length} done | Pending: ${pendingHabits.slice(0, 4).join(', ') || 'None'}`,
      `Tasks: ${pendingTasks.length} pending (${pendingTasks.slice(0, 4).map((t: any) => t.title).join(', ') || 'None'}) | Calendar Blocks: ${blocks.length} | Reminders: ${activeReminders.length}`,
      `Finance: Today ₹${dailyLimit.todaySpent}/₹${dailyLimit.dailyLimit} (₹${dailyLimit.remainingToday} left) | 30D Income ₹${burn.totalIncome} / Spent ₹${burn.totalSpent} | Health Score ${healthScore.score}/100`,
      `Health & Vitals: Steps ${dailySteps.steps}/${dailySteps.goalSteps} | Workouts ${workoutsToday} | Pending Meds ${pendingMeds} | Water ${waterMl}ml | Sleep Consistency ${sleepHydration.sleepConsistencyPct}% | Mood: ${mentalLog?.mood || 'unlogged'}${latestVital ? ` | Latest Vital: ${latestVital}` : ''}`,
    ].join('\n'),
  };

  return snapshot;
}

/**
 * Token- & query-optimized scoped context builder.
 * Only fetches the domain(s) relevant to the user's prompt instead of running all 20 queries.
 */
export async function buildScopedAiContext(
  query: string
): Promise<{ promptSummary: string; snapshot?: OmnipotentContextSnapshot }> {
  const q = query.toLowerCase();
  const wantsFull =
    /\b(brief|briefing|overview|whole day|full summary|everything|all stats)\b/.test(q);
  if (wantsFull) {
    const snap = await buildOmnipotentContextSnapshot();
    return { promptSummary: snap.promptSummary, snapshot: snap };
  }

  const needTasks = /\b(task|todo|schedule|calendar|time\s*block|meeting|remind|alarm|plan)\b/.test(q);
  const needHabits = /\b(habit|streak|routine)\b/.test(q);
  const needFinance = /\b(spend|spent|money|rupee|rs|₹|budget|finance|expense|income|goal|save)\b/.test(q);
  const needHealth = /\b(water|step|walk|sleep|workout|gym|health|mood|vital|med|fast)\b/.test(q);
  const needScreen = /\b(screen|focus|block|app|reel|instagram|youtube|pomodoro|shield)\b/.test(q);

  const today = getTodayDateKey();
  const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const lines: string[] = [`Date: ${today} (${timeStr})`];

  const jobs: Promise<void>[] = [
    getMascotPersonaConfig().then((p) => {
      lines.push(`Mascot: ${p.mascotName} | Tone: ${p.tone}`);
    }),
  ];

  if (needTasks) {
    jobs.push(
      Promise.all([getAllTasks().catch(() => []), getBlocksForDay(new Date()).catch(() => [])]).then(
        ([tasks, blocks]) => {
          const pending = tasks.filter((t: any) => t.status !== 'completed' && t.status !== 'cancelled');
          lines.push(
            `Tasks(${pending.length}): ${pending.slice(0, 5).map((t: any) => `${t.title}[${t.priority || 'med'}]`).join(', ') || 'None'} | Blocks(${blocks.length}): ${blocks.slice(0, 4).map((b: any) => b.title).join(', ') || 'Open'}`
          );
        }
      )
    );
  }
  if (needHabits) {
    jobs.push(
      getHabits()
        .catch(() => [])
        .then((habits) => {
          const done = habits.filter((h: any) => h.todayStatus === 'completed').length;
          const pending = habits.filter((h: any) => h.todayStatus !== 'completed').map((h: any) => h.title);
          lines.push(`Habits: ${done}/${habits.length} done | Pending: ${pending.slice(0, 4).join(', ') || 'None'}`);
        })
    );
  }
  if (needFinance) {
    jobs.push(
      getDailyLimitStatus()
        .catch(() => ({ todaySpent: 0, dailyLimit: 330, remainingToday: 330 }))
        .then((dl: any) => {
          lines.push(`Finance: ₹${dl.todaySpent}/₹${dl.dailyLimit} today (₹${dl.remainingToday} left)`);
        })
    );
  }
  if (needHealth) {
    jobs.push(
      Promise.all([
        getDailySteps().catch(() => ({ steps: 0, goalSteps: 8000 })),
        neuroBodyEngine.getDaySummary().catch(() => ({ waterTotalMl: 0 })),
      ]).then(([st, body]) => {
        const water = Number((body as any)?.waterTotalMl || 0);
        lines.push(`Health: Steps ${st.steps}/${st.goalSteps} | Water ${water}ml`);
      })
    );
  }
  if (needScreen) {
    jobs.push(
      loadNinjaSettings().then((s) => {
        lines.push(`Shield: ${s.shieldActive ? 'ON' : 'OFF'} (${s.androidBlockedPackages.length} sealed)`);
      })
    );
  }

  await Promise.all(jobs);
  return { promptSummary: lines.join('\n') };
}
