import { getDatabase } from '../database/database';
import { enqueueSyncItem } from '../sync/sync-engine';
import { walletService } from '../wallet/wallet-service';
import type {
  GoalItem,
  GoalType,
  GoalCategory,
  GoalPriority,
  GoalStatus,
  GoalMeasureType,
  GoalMilestone,
  CreateGoalInput,
  UpdateGoalInput,
} from './goal-types';

interface GoalRow {
  goal_id: string;
  title: string;
  why_text: string | null;
  description: string | null;
  type: GoalType;
  category: GoalCategory;
  priority: GoalPriority;
  status: GoalStatus;
  measure_type: GoalMeasureType | null;
  target_value: number | null;
  current_value: number | null;
  unit: string | null;
  milestones_json: string | null;
  is_active_boss: number | null;
  target_date: string | null;
  progress: number;
  coin_reward: number;
  xp_reward: number;
  linked_tasks_json: string | null;
  linked_habits_json: string | null;
  linked_challenges_json?: string | null;
  created_at: string;
  completed_at: string | null;
  sync_status: 'synced' | 'pending';
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapGoalRow(r: GoalRow): GoalItem {
  const milestones = safeParseJson<GoalMilestone[]>(r.milestones_json, []);
  const measureType: GoalMeasureType = r.measure_type === 'number' ? 'number' : 'milestones';
  return {
    id: r.goal_id,
    title: r.title,
    whyText: (r.why_text || r.description || '').trim(),
    description: r.description ?? undefined,
    type: r.type,
    category: r.category,
    priority: r.priority,
    status: r.status,
    measureType,
    targetValue: Number(r.target_value ?? (milestones.length > 0 ? milestones.length : 100)),
    currentValue: Number(r.current_value ?? 0),
    unit: r.unit ?? undefined,
    milestones,
    isActiveBoss: Boolean(r.is_active_boss),
    targetDate: r.target_date ?? undefined,
    progress: r.progress,
    coinReward: r.coin_reward,
    xpReward: r.xp_reward,
    linkedTasks: safeParseJson<string[]>(r.linked_tasks_json, []),
    linkedHabits: safeParseJson<string[]>(r.linked_habits_json, []),
    linkedChallenges: safeParseJson<string[]>(r.linked_challenges_json, []),
    createdAt: r.created_at,
    completedAt: r.completed_at ?? undefined,
    syncStatus: r.sync_status,
  };
}

export class GoalService {
  async getGoals(filter?: { category?: GoalCategory; status?: GoalStatus }): Promise<GoalItem[]> {
    const db = await getDatabase();
    let query = 'SELECT * FROM goals';
    const params: (string | number)[] = [];

    if (filter?.category && filter?.status) {
      query += ' WHERE category = ? AND status = ?';
      params.push(filter.category, filter.status);
    } else if (filter?.category) {
      query += ' WHERE category = ?';
      params.push(filter.category);
    } else if (filter?.status) {
      query += ' WHERE status = ?';
      params.push(filter.status);
    }

    query += ' ORDER BY is_active_boss DESC, created_at DESC';
    const rows = await db.getAllAsync<GoalRow>(query, params);
    return rows.map(mapGoalRow);
  }

  async getGoalById(goalId: string): Promise<GoalItem | null> {
    const db = await getDatabase();
    const r = await db.getFirstAsync<GoalRow>('SELECT * FROM goals WHERE goal_id = ?', [goalId]);
    return r ? mapGoalRow(r) : null;
  }

  async getActiveBossGoal(): Promise<GoalItem | null> {
    const db = await getDatabase();
    const active = await db.getFirstAsync<GoalRow>(
      "SELECT * FROM goals WHERE is_active_boss = 1 AND status != 'completed' ORDER BY created_at DESC LIMIT 1"
    );
    if (active) return mapGoalRow(active);

    const fallback = await db.getFirstAsync<GoalRow>(
      "SELECT * FROM goals WHERE status != 'completed' ORDER BY created_at DESC LIMIT 1"
    );
    return fallback ? mapGoalRow(fallback) : null;
  }

  async getTodayGoalMicroStep(): Promise<{
    goal: GoalItem;
    milestone?: GoalMilestone;
    stepLabel: string;
  } | null> {
    const goal = await this.getActiveBossGoal();
    if (!goal) return null;
    if (goal.measureType === 'milestones' && goal.milestones.length > 0) {
      const nextMs = goal.milestones.find((m) => !m.done);
      if (nextMs) {
        return {
          goal,
          milestone: nextMs,
          stepLabel: nextMs.title,
        };
      }
    }
    return {
      goal,
      stepLabel:
        goal.measureType === 'number'
          ? `+1 ${goal.unit || 'step'} (${Math.round(goal.currentValue)}/${Math.round(goal.targetValue)})`
          : `Advance ${goal.title} (+25%)`,
    };
  }

  async setActiveBossGoal(goalId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE goals SET is_active_boss = 0');
    await db.runAsync('UPDATE goals SET is_active_boss = 1 WHERE goal_id = ?', [goalId]);
  }

  async createGoal(input: CreateGoalInput): Promise<GoalItem> {
    const db = await getDatabase();
    const goalId = 'goal_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const now = new Date().toISOString();
    const milestones = input.milestones ?? [];
    const measureType: GoalMeasureType = input.measureType ?? 'milestones';
    const targetValue =
      measureType === 'number'
        ? Math.max(1, input.targetValue ?? 100)
        : Math.max(1, milestones.length || 1);
    const currentValue =
      measureType === 'number'
        ? Math.max(0, input.currentValue ?? 0)
        : milestones.filter((m) => m.done).length;
    const progress =
      measureType === 'milestones' && milestones.length > 0
        ? Math.round((currentValue / milestones.length) * 100)
        : measureType === 'number'
          ? Math.min(100, Math.round((currentValue / targetValue) * 100))
          : 0;

    if (input.isActiveBoss) {
      await db.runAsync('UPDATE goals SET is_active_boss = 0');
    }

    const newGoal: GoalItem = {
      id: goalId,
      title: input.title.trim(),
      whyText: (input.whyText ?? input.description ?? '').trim(),
      description: input.description,
      type: input.type ?? 'short-term',
      category: input.category ?? 'personal',
      priority: input.priority ?? 'medium',
      status: progress >= 100 ? 'completed' : 'in-progress',
      measureType,
      targetValue,
      currentValue,
      unit: input.unit?.trim() || undefined,
      milestones,
      isActiveBoss: Boolean(input.isActiveBoss),
      targetDate: input.targetDate,
      progress,
      coinReward: input.coinReward ?? 100,
      xpReward: input.xpReward ?? 250,
      linkedTasks: input.linkedTasks ?? [],
      linkedHabits: input.linkedHabits ?? [],
      linkedChallenges: input.linkedChallenges ?? [],
      createdAt: now,
      syncStatus: 'pending',
    };

    await db.runAsync(
      `INSERT INTO goals (
        goal_id, title, why_text, description, type, category, priority, status,
        measure_type, target_value, current_value, unit, milestones_json, is_active_boss,
        target_date, progress, coin_reward, xp_reward,
        linked_tasks_json, linked_habits_json, linked_challenges_json,
        created_at, completed_at, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'pending')`,
      [
        newGoal.id,
        newGoal.title,
        newGoal.whyText,
        newGoal.description ?? null,
        newGoal.type,
        newGoal.category,
        newGoal.priority,
        newGoal.status,
        newGoal.measureType,
        newGoal.targetValue,
        newGoal.currentValue,
        newGoal.unit ?? null,
        JSON.stringify(newGoal.milestones),
        newGoal.isActiveBoss ? 1 : 0,
        newGoal.targetDate ?? null,
        newGoal.progress,
        newGoal.coinReward,
        newGoal.xpReward,
        JSON.stringify(newGoal.linkedTasks),
        JSON.stringify(newGoal.linkedHabits),
        JSON.stringify(newGoal.linkedChallenges),
        newGoal.createdAt,
      ]
    );

    try {
      await enqueueSyncItem('goals', goalId, 'insert', newGoal);
    } catch (e) {
      console.warn('[GoalService] enqueueSync error:', e);
    }

    return newGoal;
  }

  async toggleMilestone(
    goalId: string,
    milestoneId: string
  ): Promise<{ goal: GoalItem | null; damageDealt: number }> {
    const db = await getDatabase();
    const goal = await this.getGoalById(goalId);
    if (!goal) return { goal: null, damageDealt: 0 };

    const prevProgress = goal.progress;
    const nextMilestones = goal.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    const doneCount = nextMilestones.filter((m) => m.done).length;
    const totalCount = Math.max(1, nextMilestones.length);
    const nextProgress = Math.min(100, Math.round((doneCount / totalCount) * 100));

    await db.runAsync(
      `UPDATE goals
       SET milestones_json = ?, current_value = ?, progress = ?, sync_status = 'pending'
       WHERE goal_id = ?`,
      [JSON.stringify(nextMilestones), doneCount, nextProgress, goalId]
    );

    if (nextProgress >= 100 && goal.status !== 'completed') {
      await this.completeGoal(goalId);
    } else if (nextProgress < 100 && goal.status === 'completed') {
      await db.runAsync(
        `UPDATE goals SET status = 'in-progress', completed_at = NULL WHERE goal_id = ?`,
        [goalId]
      );
    }

    const updated = await this.getGoalById(goalId);
    return {
      goal: updated,
      damageDealt: Math.max(0, nextProgress - prevProgress),
    };
  }

  async incrementNumericProgress(
    goalId: string,
    delta = 1
  ): Promise<{ goal: GoalItem | null; damageDealt: number }> {
    const db = await getDatabase();
    const goal = await this.getGoalById(goalId);
    if (!goal) return { goal: null, damageDealt: 0 };

    const prevProgress = goal.progress;
    const nextValue = Math.max(0, Math.min(goal.targetValue, goal.currentValue + delta));
    const nextProgress = Math.min(100, Math.round((nextValue / Math.max(1, goal.targetValue)) * 100));

    await db.runAsync(
      `UPDATE goals SET current_value = ?, progress = ?, sync_status = 'pending' WHERE goal_id = ?`,
      [nextValue, nextProgress, goalId]
    );

    if (nextProgress >= 100 && goal.status !== 'completed') {
      await this.completeGoal(goalId);
    }

    const updated = await this.getGoalById(goalId);
    return {
      goal: updated,
      damageDealt: Math.max(0, nextProgress - prevProgress),
    };
  }

  async incrementLinkedGoalsForHabit(habitId: string, delta = 1): Promise<number> {
    const goals = await this.getGoals();
    let totalBossDamage = 0;
    for (const g of goals) {
      if (g.status === 'completed' || !g.linkedHabits.includes(habitId)) continue;
      if (g.measureType === 'number') {
        const res = await this.incrementNumericProgress(g.id, delta);
        if (g.isActiveBoss) totalBossDamage += res.damageDealt;
      } else {
        const nextPct = Math.min(100, g.progress + 10);
        const prev = g.progress;
        await this.updateGoalProgress(g.id, nextPct);
        if (g.isActiveBoss) totalBossDamage += Math.max(0, nextPct - prev);
      }
    }
    return totalBossDamage;
  }

  async updateGoalProgress(goalId: string, progress: number): Promise<void> {
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    const db = await getDatabase();

    if (clamped >= 100) {
      await this.completeGoal(goalId);
      return;
    }

    await db.runAsync(
      `UPDATE goals SET progress = ?, status = 'in-progress', sync_status = 'pending' WHERE goal_id = ?`,
      [clamped, goalId]
    );

    try {
      await enqueueSyncItem('goals', goalId, 'update', { progress: clamped, status: 'in-progress' });
    } catch (e) {
      console.warn('[GoalService] enqueueSync error:', e);
    }
  }

  async completeGoal(goalId: string): Promise<{ success: boolean; coinsAwarded: number; xpAwarded: number }> {
    const db = await getDatabase();
    const goal = await this.getGoalById(goalId);
    if (!goal) return { success: false, coinsAwarded: 0, xpAwarded: 0 };

    if (goal.status === 'completed') {
      return { success: true, coinsAwarded: 0, xpAwarded: 0 };
    }

    const now = new Date().toISOString();
    await db.runAsync(
      `UPDATE goals
       SET status = 'completed', progress = 100, completed_at = ?, sync_status = 'pending'
       WHERE goal_id = ?`,
      [now, goalId]
    );

    await walletService.creditCoins(
      goal.coinReward,
      goal.xpReward,
      'goal',
      `Completed Goal: ${goal.title} 🎯`,
      goalId
    );

    try {
      await enqueueSyncItem('goals', goalId, 'update', {
        status: 'completed',
        progress: 100,
        completedAt: now,
      });
    } catch (e) {
      console.warn('[GoalService] enqueueSync error:', e);
    }

    return {
      success: true,
      coinsAwarded: goal.coinReward,
      xpAwarded: goal.xpReward,
    };
  }

  async updateGoal(goalId: string, patch: UpdateGoalInput): Promise<GoalItem | null> {
    const db = await getDatabase();
    const existing = await this.getGoalById(goalId);
    if (!existing) return null;

    const milestones = patch.milestones ?? existing.milestones;
    const measureType: GoalMeasureType = patch.measureType ?? existing.measureType;
    const targetValue =
      measureType === 'number'
        ? Math.max(1, patch.targetValue ?? existing.targetValue)
        : Math.max(1, milestones.length || 1);
    const currentValue =
      measureType === 'number'
        ? Math.max(0, patch.currentValue ?? existing.currentValue)
        : milestones.filter((m) => m.done).length;
    const progress =
      measureType === 'milestones' && milestones.length > 0
        ? Math.min(100, Math.round((currentValue / milestones.length) * 100))
        : measureType === 'number'
          ? Math.min(100, Math.round((currentValue / targetValue) * 100))
          : existing.progress;

    const nextBoss = patch.isActiveBoss ?? existing.isActiveBoss;
    if (patch.isActiveBoss && !existing.isActiveBoss) {
      await db.runAsync('UPDATE goals SET is_active_boss = 0');
    }

    const nextStatus: GoalStatus =
      patch.status ??
      (existing.status === 'paused'
        ? 'paused'
        : progress >= 100
          ? 'completed'
          : 'in-progress');

    const updated: GoalItem = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      whyText: patch.whyText !== undefined ? patch.whyText.trim() : existing.whyText,
      description: patch.description ?? existing.description,
      type: patch.type ?? existing.type,
      category: patch.category ?? existing.category,
      priority: patch.priority ?? existing.priority,
      status: nextStatus,
      measureType,
      targetValue,
      currentValue,
      unit: patch.unit !== undefined ? patch.unit.trim() || undefined : existing.unit,
      milestones,
      isActiveBoss: nextBoss,
      targetDate: patch.targetDate !== undefined ? patch.targetDate : existing.targetDate,
      progress,
      linkedTasks: patch.linkedTasks ?? existing.linkedTasks,
      linkedHabits: patch.linkedHabits ?? existing.linkedHabits,
      linkedChallenges: patch.linkedChallenges ?? existing.linkedChallenges,
      completedAt:
        nextStatus === 'completed'
          ? existing.completedAt ?? new Date().toISOString()
          : undefined,
      syncStatus: 'pending',
    };

    await db.runAsync(
      `UPDATE goals SET
        title = ?, why_text = ?, description = ?, type = ?, category = ?, priority = ?, status = ?,
        measure_type = ?, target_value = ?, current_value = ?, unit = ?, milestones_json = ?,
        is_active_boss = ?, target_date = ?, progress = ?,
        linked_tasks_json = ?, linked_habits_json = ?, linked_challenges_json = ?,
        completed_at = ?, sync_status = 'pending'
       WHERE goal_id = ?`,
      [
        updated.title,
        updated.whyText,
        updated.description ?? null,
        updated.type,
        updated.category,
        updated.priority,
        updated.status,
        updated.measureType,
        updated.targetValue,
        updated.currentValue,
        updated.unit ?? null,
        JSON.stringify(updated.milestones),
        updated.isActiveBoss ? 1 : 0,
        updated.targetDate ?? null,
        updated.progress,
        JSON.stringify(updated.linkedTasks),
        JSON.stringify(updated.linkedHabits),
        JSON.stringify(updated.linkedChallenges),
        updated.completedAt ?? null,
        goalId,
      ]
    );

    try {
      await enqueueSyncItem('goals', goalId, 'update', updated);
    } catch (e) {
      console.warn('[GoalService] enqueueSync error:', e);
    }

    return updated;
  }

  async togglePauseGoal(goalId: string): Promise<GoalItem | null> {
    const goal = await this.getGoalById(goalId);
    if (!goal || goal.status === 'completed') return goal;
    const nextStatus: GoalStatus = goal.status === 'paused' ? 'in-progress' : 'paused';
    return this.updateGoal(goalId, { status: nextStatus });
  }

  async deleteGoal(goalId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM goals WHERE goal_id = ?', [goalId]);

    try {
      await enqueueSyncItem('goals', goalId, 'delete', { goalId });
    } catch (e) {
      console.warn('[GoalService] enqueueSync error:', e);
    }
  }
}

export const goalService = new GoalService();
