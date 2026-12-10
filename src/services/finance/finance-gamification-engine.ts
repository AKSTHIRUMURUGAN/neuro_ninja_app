import { getDatabase } from '../database/database';
import { unifiedGamificationEngine } from '../gamification/unified-gamification-engine';
import { villainEngine } from '../villains/villain-engine';
import {
  getBillReminders,
  getCategories,
  getDailyLimitStatus,
  getEmisV2,
  getGoalsV2,
  getNetWorthSummaryV2,
  getP2PLoans,
  getTransactionsV2,
} from './finance-service';

export interface FinanceQuestItem {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  unit: string;
  bossDamage: number;
  castleStoneReward: number;
  chestTier?: 'bamboo' | 'jade';
  realmAsset?: { id: string; name: string; icon: string; bonusLabel: string };
  periodKey: string;
  eligible: boolean;
  claimed: boolean;
}

export interface FinanceRealmAsset {
  assetId: string;
  name: string;
  icon: string;
  bonusLabel: string;
  unlockedBy: string;
  unlockedAt: string;
}

export interface MasteryLesson {
  id: string;
  title: string;
  summary: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export const MASTERY_LESSONS: MasteryLesson[] = [
  {
    id: 'lesson_emergency_fund',
    title: 'Emergency Runway Rule',
    summary:
      'Keep 3–6 months of essential expenses in liquid bank/FD funds before locking money into volatile assets, so emergencies never force high-interest loans.',
    question: 'How many months of essential expenses should an ideal Emergency Fund cover?',
    options: ['1 week', '3 to 6 months', '10 years'],
    correctIndex: 1,
  },
  {
    id: 'lesson_50_30_20',
    title: '50 / 30 / 20 Allocation',
    summary:
      'Aim to cap Needs at 50% of take-home income, Wants at 30%, and channel at least 20% into Savings, Goals, or Debt Payoff.',
    question: 'In the 50/30/20 rule, what minimum share goes toward Savings & Goals?',
    options: ['5%', '20%', '50%'],
    correctIndex: 1,
  },
  {
    id: 'lesson_credit_util',
    title: 'Credit Card Utilization',
    summary:
      'Using more than 30% of your credit limit hurts your credit score, and paying only the minimum due triggers 36%–42% APR interest.',
    question: 'Keeping credit card utilization below what % helps protect your credit score?',
    options: ['Under 30%', 'Exactly 95%', 'Over 80%'],
    correctIndex: 0,
  },
  {
    id: 'lesson_avalanche_snowball',
    title: 'Avalanche vs. Snowball Debt',
    summary:
      'Avalanche pays the highest-interest debt first (saves the most money); Snowball pays the smallest balance first (quickest psychological win).',
    question: 'Which debt payoff method saves the maximum total interest?',
    options: ['Minimum-due only', 'Avalanche (highest interest first)', 'Taking another loan'],
    correctIndex: 1,
  },
  {
    id: 'lesson_compound',
    title: 'Power of Early Compounding',
    summary:
      'Consistency beats size: small monthly SIPs started early grow exponentially because returns earn returns year after year.',
    question: 'What matters most for compounding over 10–15 years?',
    options: ['Starting early & staying consistent', 'Timing one lucky day', 'Skipping months'],
    correctIndex: 0,
  },
];

export async function getUnlockedRealmAssets(): Promise<FinanceRealmAsset[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_realm_assets ORDER BY unlocked_at DESC'
    );
    return rows.map((r) => ({
      assetId: r.asset_id,
      name: r.name,
      icon: r.icon,
      bonusLabel: r.bonus_label,
      unlockedBy: r.unlocked_by,
      unlockedAt: r.unlocked_at,
    }));
  } catch {
    return [];
  }
}

export async function getFinanceQuestBoard(): Promise<{
  quests: FinanceQuestItem[];
  assets: FinanceRealmAsset[];
  dailyBoss: { name: string; currentHp: number; maxHp: number; attackPower: number } | null;
  completedLessons: string[];
}> {
  const db = await getDatabase();
  const todayStr = new Date().toISOString().split('T')[0];
  const monthStr = todayStr.slice(0, 7);

  const [daily, goals, bills, emis, nw, cats, txs, p2p, boss, assets, claimRows] =
    await Promise.all([
      getDailyLimitStatus(),
      getGoalsV2(),
      getBillReminders(),
      getEmisV2(),
      getNetWorthSummaryV2(),
      getCategories(),
      getTransactionsV2({ month: monthStr, type: 'expense', limit: 300 }),
      getP2PLoans(),
      villainEngine.getActiveDailyVillain().catch(() => null),
      getUnlockedRealmAssets(),
      db.getAllAsync<{ claim_key: string }>('SELECT claim_key FROM finance_quest_claims').catch(() => []),
    ]);

  const claimedSet = new Set(claimRows.map((r) => r.claim_key));
  const completedLessons = MASTERY_LESSONS.filter((l) => claimedSet.has(`lesson:${l.id}`)).map(
    (l) => l.id
  );

  // Compute category budget compliance
  const catSpend = new Map<string, number>();
  for (const t of txs) {
    if (t.isSelfTransfer) continue;
    catSpend.set(t.category, (catSpend.get(t.category) || 0) + t.amount);
  }
  const cappedCats = cats.filter((c) => (c.budgetLimit || 0) > 0);
  const allWithinCap =
    cappedCats.length > 0 &&
    cappedCats.every((c) => (catSpend.get(c.name) || 0) <= (c.budgetLimit || 0));

  const paidBillsThisMonth = bills.filter((b) => b.lastPaidMonth === monthStr).length;
  const settledBorrowed = p2p.filter((l) => l.direction === 'borrowed' && l.isSettled).length;
  const pausedOrCancelledSubs = bills.filter(
    (b) => b.subscriptionStatus === 'paused' || b.subscriptionStatus === 'cancelled'
  ).length;
  const topGoalProgress = goals.reduce(
    (max, g) => Math.max(max, g.targetAmount > 0 ? Math.round((g.currentSaved / g.targetAmount) * 100) : 0),
    0
  );

  const quests: FinanceQuestItem[] = [
    {
      id: 'no_spend_day',
      title: 'No-Spend / Daily Limit Ninja',
      description: `Stay under your daily limit (${daily.dailyLimit}/day) today to strike the Boss & earn Castle Stone.`,
      progress: daily.isOverLimit ? 0 : 1,
      target: 1,
      unit: 'day',
      bossDamage: 40,
      castleStoneReward: 15,
      realmAsset: {
        id: 'relic_emerald_fountain',
        name: 'Emerald Runway Fountain',
        icon: '⛲',
        bonusLabel: '+Discipline Aura in Realm',
      },
      periodKey: todayStr,
      eligible: !daily.isOverLimit,
      claimed: claimedSet.has(`no_spend_day:${todayStr}`),
    },
    {
      id: 'no_spend_streak_7',
      title: '7-Day Discipline Streak',
      description: 'Stay under your daily limit for 7 consecutive days to unlock a Jade Chest.',
      progress: Math.min(7, daily.underLimitStreakDays),
      target: 7,
      unit: 'days',
      bossDamage: 120,
      castleStoneReward: 50,
      chestTier: 'jade',
      periodKey: monthStr,
      eligible: daily.underLimitStreakDays >= 7,
      claimed: claimedSet.has(`no_spend_streak_7:${monthStr}`),
    },
    {
      id: 'savings_ninja',
      title: 'Savings Ninja (Goal Milestone)',
      description: 'Contribute to any Savings Goal (e.g. Bike) until at least 25% complete.',
      progress: Math.min(25, topGoalProgress),
      target: 25,
      unit: '%',
      bossDamage: 65,
      castleStoneReward: 30,
      realmAsset: {
        id: 'relic_jade_vault',
        name: 'Jade Treasury Vault',
        icon: '🏯',
        bonusLabel: 'Citadel Savings Vault',
      },
      periodKey: 'milestone_25',
      eligible: topGoalProgress >= 25,
      claimed: claimedSet.has('savings_ninja:milestone_25'),
    },
    {
      id: 'budget_guardian',
      title: 'Budget Guardian',
      description: 'Keep all capped categories under 100% this month.',
      progress: allWithinCap ? 1 : 0,
      target: 1,
      unit: 'month',
      bossDamage: 80,
      castleStoneReward: 35,
      realmAsset: {
        id: 'relic_golden_abacus',
        name: 'Golden Abacus Shrine',
        icon: '🧮',
        bonusLabel: 'Precision Ledger Shrine',
      },
      periodKey: monthStr,
      eligible: allWithinCap,
      claimed: claimedSet.has(`budget_guardian:${monthStr}`),
    },
    {
      id: 'debt_slayer',
      title: 'Debt Slayer',
      description: 'Pay a scheduled EMI/Rent/Card bill on time or settle borrowed debt (never rewards taking loans).',
      progress: Math.min(1, paidBillsThisMonth + settledBorrowed + (emis.some((e) => e.monthsPaid > 0) ? 1 : 0)),
      target: 1,
      unit: 'payment',
      bossDamage: 90,
      castleStoneReward: 40,
      realmAsset: {
        id: 'relic_debt_banner',
        name: 'Iron Debt-Breaker Banner',
        icon: '🚩',
        bonusLabel: 'Citadel Debt-Slayer Banner',
      },
      periodKey: monthStr,
      eligible: paidBillsThisMonth + settledBorrowed > 0 || emis.some((e) => e.monthsPaid > 0),
      claimed: claimedSet.has(`debt_slayer:${monthStr}`),
    },
    {
      id: 'subscription_hunter',
      title: 'Subscription Hunter',
      description: 'Pause or cancel at least 1 unwanted recurring subscription to seal money leaks.',
      progress: Math.min(1, pausedOrCancelledSubs),
      target: 1,
      unit: 'sub',
      bossDamage: 75,
      castleStoneReward: 30,
      chestTier: 'bamboo',
      periodKey: monthStr,
      eligible: pausedOrCancelledSubs >= 1,
      claimed: claimedSet.has(`subscription_hunter:${monthStr}`),
    },
    {
      id: 'emergency_quest',
      title: 'Emergency Fund Quest (3m Runway)',
      description: 'Build liquid cash reserves to cover at least 3 months of expenses.',
      progress: Math.min(3, Math.round(nw.emergencyFundRunwayMonths * 10) / 10),
      target: 3,
      unit: 'mos',
      bossDamage: 120,
      castleStoneReward: 60,
      chestTier: 'jade',
      realmAsset: {
        id: 'relic_bastion_shield',
        name: 'Citadel Bastion Shield',
        icon: '🛡️',
        bonusLabel: '3-Month Runway Defense',
      },
      periodKey: 'runway_3m',
      eligible: nw.emergencyFundRunwayMonths >= 3,
      claimed: claimedSet.has('emergency_quest:runway_3m'),
    },
  ];

  return {
    quests,
    assets,
    dailyBoss: boss
      ? {
          name: boss.name,
          currentHp: boss.currentHp,
          maxHp: boss.maxHp,
          attackPower: boss.attackPower,
        }
      : null,
    completedLessons,
  };
}

export async function claimFinanceQuestReward(quest: FinanceQuestItem): Promise<{
  damageDealt: number;
  castleStone: number;
  unlockedAssetName?: string;
}> {
  const db = await getDatabase();
  const claimKey = `${quest.id}:${quest.periodKey}`;
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT OR IGNORE INTO finance_quest_claims (claim_key, quest_id, period_key, boss_damage, castle_stone, claimed_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    claimKey,
    quest.id,
    quest.periodKey,
    quest.bossDamage,
    quest.castleStoneReward,
    now
  );

  const dmg = await villainEngine
    .dealDamage('habit', quest.bossDamage, `Finance Quest: ${quest.title}`)
    .catch(() => ({ damageDealt: quest.bossDamage }));

  await unifiedGamificationEngine
    .awardDomainMastery('finance', quest.bossDamage, quest.castleStoneReward)
    .catch(() => undefined);

  if (quest.chestTier) {
    await unifiedGamificationEngine
      .awardChest(quest.chestTier, `Finance Quest: ${quest.title}`)
      .catch(() => undefined);
  }

  let unlockedAssetName: string | undefined;
  if (quest.realmAsset) {
    await db.runAsync(
      `INSERT OR IGNORE INTO finance_realm_assets (asset_id, name, icon, bonus_label, unlocked_by, unlocked_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      quest.realmAsset.id,
      quest.realmAsset.name,
      quest.realmAsset.icon,
      quest.realmAsset.bonusLabel,
      quest.title,
      now
    );
    unlockedAssetName = quest.realmAsset.name;
  }

  return {
    damageDealt: dmg.damageDealt || quest.bossDamage,
    castleStone: quest.castleStoneReward,
    unlockedAssetName,
  };
}

export async function completeMasteryLesson(lessonId: string): Promise<{
  damageDealt: number;
  alreadyClaimed: boolean;
}> {
  const db = await getDatabase();
  const claimKey = `lesson:${lessonId}`;
  const existing = await db.getFirstAsync<{ claim_key: string }>(
    'SELECT claim_key FROM finance_quest_claims WHERE claim_key = ?',
    claimKey
  );
  if (existing) {
    return { damageDealt: 0, alreadyClaimed: true };
  }

  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO finance_quest_claims (claim_key, quest_id, period_key, boss_damage, castle_stone, claimed_at)
     VALUES (?, ?, ?, 45, 20, ?)`,
    claimKey,
    lessonId,
    'once',
    now
  );

  const dmg = await villainEngine
    .dealDamage('habit', 45, `Financial Mastery: ${lessonId}`)
    .catch(() => ({ damageDealt: 45 }));

  await db.runAsync(
    `INSERT OR IGNORE INTO finance_realm_assets (asset_id, name, icon, bonus_label, unlocked_by, unlocked_at)
     VALUES ('relic_scholar_scroll', 'Scholar''s Ledger Scroll', '📜', 'Financial Mastery Relic', ?, ?)`,
    lessonId,
    now
  );

  return { damageDealt: dmg.damageDealt || 45, alreadyClaimed: false };
}

/**
 * Failure mechanic: when user goes over their Daily Limit (₹330) or breaches a budget,
 * active Villains get powered up (HP restored + Attack Power boosted) and Castle Gate takes damage.
 */
export async function checkAndTriggerFinanceBreach(): Promise<{
  triggered: boolean;
  reason?: string;
}> {
  const daily = await getDailyLimitStatus();
  if (!daily.isOverLimit) return { triggered: false };

  const db = await getDatabase();
  const todayStr = new Date().toISOString().split('T')[0];
  const breachKey = `daily_over:${todayStr}`;
  const existing = await db.getFirstAsync<{ breach_key: string }>(
    'SELECT breach_key FROM finance_breach_log WHERE breach_key = ?',
    breachKey
  );
  if (existing) return { triggered: false };

  const hpBoost = 35;
  const atkBoost = 5;
  const reason = `Exceeded daily limit (${daily.todaySpent} > ${daily.dailyLimit})`;
  await db.runAsync(
    `INSERT INTO finance_breach_log (breach_key, reason, hp_boost, atk_boost, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    breachKey,
    reason,
    hpBoost,
    atkBoost,
    new Date().toISOString()
  );

  try {
    await db.runAsync(
      `UPDATE villains
       SET current_hp = MIN(max_hp, current_hp + ?),
           attack_power = attack_power + ?
       WHERE status = 'active'`,
      hpBoost,
      atkBoost
    );
  } catch {
    // villains table may not be initialized yet
  }

  await unifiedGamificationEngine
    .applyDistractionBreach('Impulse Overspend', reason)
    .catch(() => undefined);

  return { triggered: true, reason };
}
