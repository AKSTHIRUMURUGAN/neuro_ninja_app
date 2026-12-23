import type { GoalItem } from './goal-types';

export type GoalPaceStatus = 'completed' | 'paused' | 'ahead' | 'on_track' | 'behind' | 'no_date';

export interface GoalPaceInfo {
  status: GoalPaceStatus;
  label: string;
  daysLeft: number | null;
  expectedPct: number | null;
  color: string;
}

export function computeGoalPace(goal: GoalItem): GoalPaceInfo {
  if (goal.status === 'completed' || goal.progress >= 100) {
    return { status: 'completed', label: 'Completed', daysLeft: 0, expectedPct: 100, color: '#10B981' };
  }
  if (goal.status === 'paused') {
    return { status: 'paused', label: 'Paused', daysLeft: null, expectedPct: null, color: '#64748B' };
  }
  if (!goal.targetDate) {
    return { status: 'no_date', label: 'Open-ended', daysLeft: null, expectedPct: null, color: '#6366F1' };
  }

  const startMs = new Date(goal.createdAt).getTime();
  const endMs = new Date(`${goal.targetDate}T23:59:59`).getTime();
  const nowMs = Date.now();
  const daysLeft = Math.max(0, Math.ceil((endMs - nowMs) / 86_400_000));
  const totalSpan = Math.max(86_400_000, endMs - startMs);
  const elapsedRatio = Math.max(0, Math.min(1, (nowMs - startMs) / totalSpan));
  const expectedPct = Math.round(elapsedRatio * 100);
  const delta = goal.progress - expectedPct;

  if (delta >= 12) {
    return { status: 'ahead', label: 'Ahead', daysLeft, expectedPct, color: '#10B981' };
  }
  if (delta >= -12) {
    return { status: 'on_track', label: 'On Track', daysLeft, expectedPct, color: '#0EA5E9' };
  }
  return { status: 'behind', label: 'Needs Push', daysLeft, expectedPct, color: '#E09F3E' };
}
