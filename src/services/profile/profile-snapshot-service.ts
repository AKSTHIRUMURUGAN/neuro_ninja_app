import { unifiedGamificationEngine } from '../gamification/unified-gamification-engine';
import { syncEngine, type CloudUserProfile } from '../sync/sync-engine';
import { walletService } from '../wallet/wallet-service';
import type {
  DomainMastery,
  NinjaBadge,
  PlayerRpgState,
} from '../gamification/gamification-types';
import type { WalletBalance } from '../wallet/wallet-types';
import { getDailySteps } from '../health/vitals-service';
import { getTransactionsV2 } from '../finance/finance-service';
import { deepWorkEngine } from '../focus/deep-work-engine';
import { getHabits } from '../habits/habit-service';
import { goalService } from '../goals/goal-service';
import { bucketListService } from '../bucket-list/bucket-list-service';
import { manifestService } from '../manifest/manifest-service';
import { getGameProgression } from '../games/arena-progression-service';

export interface ProfileSnapshot {
  player: PlayerRpgState | null;
  balance: WalletBalance | null;
  domains: DomainMastery[];
  badges: NinjaBadge[];
  friendsCount: number;
  ninjaTag: string;
  auth: {
    isAuthenticated: boolean;
    user: CloudUserProfile | null;
    pendingCount: number;
    lastSyncedAt: string | null;
    state: string;
  };
  health: {
    steps: number;
    goalSteps: number;
    activeMinutes: number;
  };
  finance: {
    monthSpend: number;
    monthIncome: number;
    net: number;
    txCount: number;
  };
  focus: {
    todayMinutes: number;
    totalMinutes: number;
    currentStreak: number;
    completedSessions: number;
  };
  habits: {
    total: number;
    active: number;
  };
  goals: {
    activeCount: number;
    completedCount: number;
    avgProgress: number;
  };
  dreams: {
    bucketTotal: number;
    bucketAchieved: number;
    manifestAffirmations: number;
    manifestRitualToday: number;
  };
  arena: {
    chessElo: number;
    chessUnlockedLevel: number;
    chessDailyStreak: number;
  };
}

export async function loadProfileSnapshot(): Promise<ProfileSnapshot> {
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [
    player,
    balance,
    domains,
    badges,
    friends,
    syncStatus,
    stepsRec,
    txs,
    focusStats,
    habits,
    goals,
    bucketSummary,
    manifestSummary,
    chessProg,
    realmBoot,
  ] = await Promise.all([
    unifiedGamificationEngine.getPlayerRpgState().catch(() => null),
    walletService.getBalance().catch(() => null),
    unifiedGamificationEngine.getDomainMasteries().catch(() => []),
    unifiedGamificationEngine.getNinjaBadges().catch(() => []),
    unifiedGamificationEngine.getFriends().catch(() => []),
    syncEngine.getStatus().catch(() => ({
      state: 'idle',
      pendingCount: 0,
      failedCount: 0,
      lastSyncedAt: null,
      user: null,
      apiUrl: '',
      isAuthenticated: false,
      authExpired: false,
    })),
    getDailySteps().catch(() => ({ steps: 0, goalSteps: 8000, activeMinutes: 0 })),
    getTransactionsV2().catch(() => []),
    deepWorkEngine.getFocusStatsSummary().catch(() => ({
      todayMinutes: 0,
      totalMinutes: 0,
      currentStreak: 0,
      completedSessions: 0,
    })),
    getHabits().catch(() => []),
    goalService.getGoals().catch(() => []),
    bucketListService.getSummary().catch(() => ({ total: 0, achieved: 0, active: 0 })),
    manifestService.getSummary().catch(() => ({ affirmationCount: 0, todayRitual: 0 })),
    getGameProgression('chess-vs-ai').catch(() => ({
      elo: 1000,
      unlockedLevel: 1,
      dailyStreak: 0,
    })),
    import('../shinobi-realm/realm-sync-service')
      .then((m) => m.realmSyncService.fetchBootstrap())
      .catch(() => null),
  ]);

  let monthSpend = 0;
  let monthIncome = 0;
  let txCount = 0;
  for (const tx of txs as any[]) {
    const dt = String(tx?.date ?? tx?.occurredAt ?? tx?.createdAt ?? '');
    if (dt.startsWith(monthPrefix)) {
      txCount += 1;
      const amt = Number(tx?.amount ?? 0);
      const kind = String(tx?.type ?? tx?.direction ?? '').toLowerCase();
      if (kind.includes('income') || kind.includes('credit')) {
        monthIncome += Math.abs(amt);
      } else if (kind.includes('expense') || kind.includes('debit') || amt > 0) {
        monthSpend += Math.abs(amt);
      }
    }
  }

  const activeGoals = goals.filter((g) => g.status !== 'completed');
  const completedGoals = goals.filter((g) => g.status === 'completed');
  const avgProgress =
    activeGoals.length === 0
      ? 0
      : Math.round(
          activeGoals.reduce((acc, g) => acc + (g.progress || 0), 0) / activeGoals.length
        );

  return {
    player,
    balance,
    domains,
    badges,
    friendsCount: friends.length,
    ninjaTag: realmBoot?.profile?.ninjaTag || '#NINJA',
    auth: {
      isAuthenticated: Boolean(syncStatus.isAuthenticated),
      user: syncStatus.user ?? null,
      pendingCount: syncStatus.pendingCount ?? 0,
      lastSyncedAt: syncStatus.lastSyncedAt ?? null,
      state: syncStatus.state ?? 'idle',
    },
    health: {
      steps: stepsRec.steps ?? 0,
      goalSteps: stepsRec.goalSteps ?? 8000,
      activeMinutes: stepsRec.activeMinutes ?? 0,
    },
    finance: {
      monthSpend,
      monthIncome,
      net: monthIncome - monthSpend,
      txCount,
    },
    focus: {
      todayMinutes: focusStats.todayMinutes ?? 0,
      totalMinutes: focusStats.totalMinutes ?? 0,
      currentStreak: focusStats.currentStreak ?? 0,
      completedSessions: focusStats.completedSessions ?? 0,
    },
    habits: {
      total: habits.length,
      active: habits.filter((h: any) => !h?.archived && !h?.isArchived).length,
    },
    goals: {
      activeCount: activeGoals.length,
      completedCount: completedGoals.length,
      avgProgress,
    },
    dreams: {
      bucketTotal: bucketSummary.total,
      bucketAchieved: bucketSummary.achieved,
      manifestAffirmations: manifestSummary.affirmationCount,
      manifestRitualToday: manifestSummary.todayRitual,
    },
    arena: {
      chessElo: chessProg.elo ?? 1000,
      chessUnlockedLevel: chessProg.unlockedLevel ?? 1,
      chessDailyStreak: chessProg.dailyStreak ?? 0,
    },
  };
}
