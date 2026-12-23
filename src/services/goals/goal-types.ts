export type GoalType = 'short-term' | 'long-term';

export type GoalCategory =
  | 'career'
  | 'health'
  | 'relationships'
  | 'financial'
  | 'personal'
  | 'education';

export type GoalPriority = 'low' | 'medium' | 'high';

export type GoalStatus = 'not-started' | 'in-progress' | 'completed' | 'paused';

export type GoalMeasureType = 'milestones' | 'number';

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface GoalItem {
  id: string;
  title: string;
  whyText: string;
  description?: string;
  type: GoalType;
  category: GoalCategory;
  priority: GoalPriority;
  status: GoalStatus;
  measureType: GoalMeasureType;
  targetValue: number;
  currentValue: number;
  unit?: string;
  milestones: GoalMilestone[];
  isActiveBoss: boolean;
  targetDate?: string; // YYYY-MM-DD
  progress: number; // 0 - 100
  coinReward: number;
  xpReward: number;
  linkedTasks: string[]; // task IDs
  linkedHabits: string[]; // habit IDs
  linkedChallenges: string[]; // challenge IDs
  createdAt: string;
  completedAt?: string;
  syncStatus: 'synced' | 'pending';
}

export interface CreateGoalInput {
  title: string;
  whyText?: string;
  description?: string;
  type?: GoalType;
  category?: GoalCategory;
  priority?: GoalPriority;
  measureType?: GoalMeasureType;
  targetValue?: number;
  currentValue?: number;
  unit?: string;
  milestones?: GoalMilestone[];
  isActiveBoss?: boolean;
  targetDate?: string;
  linkedTasks?: string[];
  linkedHabits?: string[];
  linkedChallenges?: string[];
  coinReward?: number;
  xpReward?: number;
}

export interface UpdateGoalInput {
  title?: string;
  whyText?: string;
  description?: string;
  type?: GoalType;
  category?: GoalCategory;
  priority?: GoalPriority;
  status?: GoalStatus;
  measureType?: GoalMeasureType;
  targetValue?: number;
  currentValue?: number;
  unit?: string;
  milestones?: GoalMilestone[];
  isActiveBoss?: boolean;
  targetDate?: string;
  linkedTasks?: string[];
  linkedHabits?: string[];
  linkedChallenges?: string[];
}
