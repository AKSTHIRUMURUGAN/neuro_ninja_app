import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  getAccounts,
  getBillReminders,
  getBurnRateSummary,
  getDailyLimitStatus,
  getEmisV2,
  getFinancialHealthScore,
  getGoalsV2,
  getProfileV2,
} from '../../services/finance/finance-service';
import type {
  BillReminder,
  EMIRecord,
  FinancialGoal,
  FinancialHealthScore,
} from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export interface MoneyHomeViewProps {
  currencySymbol: string;
  onNavigateTab: (tab: any) => void;
}

export function MoneyHomeView({ currencySymbol, onNavigateTab }: MoneyHomeViewProps) {
  const styles = useThemedStyles(createStyles);
  const [health, setHealth] = useState<FinancialHealthScore>({
    score: 0,
    grade: 'Fair',
    breakdown: { savings: 0, budget: 0, debt: 0, runway: 0 },
  });
  const [summaryRange, setSummaryRange] = useState<'1d' | '7d' | '30d' | '1y'>('30d');
  const [monthSummary, setMonthSummary] = useState({ income: 0, spent: 0, savingsRate: 0 });
  const [monthlyBudget, setMonthlyBudget] = useState(0);
  const [totalBankCash, setTotalBankCash] = useState(0);
  const [debtOverview, setDebtOverview] = useState({ ccDues: 0, loanPrincipal: 0 });
  const [upcomingItems, setUpcomingItems] = useState<{ title: string; day: number; amount: number }[]>([]);
  const [goals, setGoals] = useState<FinancialGoal[]>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [h, burn, daily, accounts, bills, emis, gList, prof] = await Promise.all([
        getFinancialHealthScore(),
        getBurnRateSummary(summaryRange === '1d' ? '7d' : summaryRange),
        getDailyLimitStatus(),
        getAccounts(),
        getBillReminders(),
        getEmisV2(),
        getGoalsV2(),
        getProfileV2(),
      ]);
      if (!active) return;
      setHealth(h);
      setMonthSummary({
        income: summaryRange === '1d' ? 0 : burn.totalIncome,
        spent: summaryRange === '1d' ? daily.todaySpent : burn.totalSpent,
        savingsRate: burn.netSavingsRate,
      });
      setMonthlyBudget(prof.monthlyBudget || 0);
      setTotalBankCash(
        accounts.filter((a) => a.type !== 'credit_card').reduce((s, a) => s + a.currentBalance, 0)
      );
      setDebtOverview({
        ccDues: accounts
          .filter((a) => a.type === 'credit_card')
          .reduce((s, a) => s + Math.max(0, a.currentBalance), 0),
        loanPrincipal: emis.filter((e) => e.isActive).reduce((s, e) => s + e.outstandingPrincipal, 0),
      });
      const calendar: { title: string; day: number; amount: number }[] = [
        ...bills
          .filter((b: BillReminder) => b.enabled && b.subscriptionStatus !== 'cancelled')
          .map((b) => ({ title: b.name, day: b.dueDay, amount: b.amount })),
        ...emis
          .filter((e: EMIRecord) => e.isActive)
          .map((e) => ({ title: `${e.loanName} EMI`, day: e.dueDayOfMonth, amount: e.emiAmount })),
      ].sort((a, b) => a.day - b.day);
      setUpcomingItems(calendar.slice(0, 5));
      setGoals(gList.slice(0, 3));
    })();
    return () => {
      active = false;
    };
  }, [summaryRange]);

  const scoreColor =
    health.score >= 80 ? '#10B981' : health.score >= 60 ? '#38BDF8' : health.score >= 40 ? '#F59E0B' : '#F43F5E';

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Financial Health Score Card */}
      <View style={styles.healthCard}>
        <View style={styles.healthTop}>
          <View>
            <Text style={styles.cardTag}>FINANCIAL HEALTH SCORE</Text>
            <Text style={[styles.healthScore, { color: scoreColor }]}>
              {health.score}
              <Text style={styles.healthOutOf}> / 100 • {health.grade}</Text>
            </Text>
          </View>
          <TouchableOpacity style={styles.aiBadgeBtn} onPress={() => onNavigateTab('ai_buddy')}>
            <MaterialCommunityIcons name="robot-happy-outline" size={16} color="#070A11" />
            <Text style={styles.aiBadgeText}>Ask Neuro AI</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.breakdownRow}>
          <View style={styles.bdPill}>
            <Text style={styles.bdLabel}>Savings</Text>
            <Text style={styles.bdVal}>{health.breakdown.savings}/25</Text>
          </View>
          <View style={styles.bdPill}>
            <Text style={styles.bdLabel}>Budget</Text>
            <Text style={styles.bdVal}>{health.breakdown.budget}/25</Text>
          </View>
          <View style={styles.bdPill}>
            <Text style={styles.bdLabel}>Debt</Text>
            <Text style={styles.bdVal}>{health.breakdown.debt}/25</Text>
          </View>
          <View style={styles.bdPill}>
            <Text style={styles.bdLabel}>Runway</Text>
            <Text style={styles.bdVal}>{health.breakdown.runway}/25</Text>
          </View>
        </View>

        {/* Actionable Score Boosters */}
        <View style={styles.boosterRow}>
          {[
            health.breakdown.savings < 20 && {
              label: '+8 pts: Boost savings to 20%',
              tab: 'salaries',
            },
            health.breakdown.budget < 20 && {
              label: '+6 pts: Trim daily budget leaks',
              tab: 'budgets',
            },
            health.breakdown.debt < 20 && {
              label: '+8 pts: Prepay high-APR EMI',
              tab: 'emis',
            },
            health.breakdown.runway < 20 && {
              label: '+10 pts: Grow 3-6mo runway',
              tab: 'planning',
            },
          ]
            .filter((b): b is { label: string; tab: string } => Boolean(b))
            .slice(0, 2)
            .map((b) => (
              <TouchableOpacity
                key={b.label}
                style={styles.boosterPill}
                onPress={() => onNavigateTab(b.tab)}
              >
                <Text style={styles.boosterText}>{b.label} →</Text>
              </TouchableOpacity>
            ))}
        </View>
      </View>

      {/* Period Summary Switcher & Cashflow Snapshot */}
      <View style={styles.periodRow}>
        {([
          { id: '1d', label: 'Today' },
          { id: '7d', label: '7D' },
          { id: '30d', label: 'Month' },
          { id: '1y', label: 'Year' },
        ] as const).map((p) => (
          <TouchableOpacity
            key={p.id}
            style={[styles.periodPill, summaryRange === p.id && styles.periodPillActive]}
            onPress={() => setSummaryRange(p.id)}
          >
            <Text style={[styles.periodText, summaryRange === p.id && styles.periodTextActive]}>
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.cashRow}>
        <View style={styles.cashBox}>
          <Text style={styles.cashLabel}>INCOME</Text>
          <Text style={[styles.cashVal, { color: '#10B981' }]}>
            {currencySymbol}
            {monthSummary.income.toLocaleString()}
          </Text>
        </View>
        <View style={styles.cashBox}>
          <Text style={styles.cashLabel}>SPENT</Text>
          <Text style={[styles.cashVal, { color: '#F43F5E' }]}>
            {currencySymbol}
            {monthSummary.spent.toLocaleString()}
          </Text>
        </View>
        <View style={styles.cashBox}>
          <Text style={styles.cashLabel}>NET FLOW</Text>
          <Text
            style={[
              styles.cashVal,
              { color: monthSummary.income - monthSummary.spent >= 0 ? '#38BDF8' : '#F43F5E' },
            ]}
          >
            {monthSummary.income - monthSummary.spent >= 0 ? '+' : '-'}
            {currencySymbol}
            {Math.abs(Math.round(monthSummary.income - monthSummary.spent)).toLocaleString()}
          </Text>
        </View>
      </View>

      {/* Monthly Budget & Remaining Allowance + Debts Overview */}
      <View style={styles.cashRow}>
        <TouchableOpacity style={styles.cashBox} onPress={() => onNavigateTab('budgets')}>
          <Text style={styles.cashLabel}>BUDGET LEFT ({monthSummary.savingsRate}% SAVED)</Text>
          <Text style={[styles.cashVal, { color: '#00E699' }]}>
            {monthlyBudget > 0
              ? `${currencySymbol}${Math.max(0, Math.round(monthlyBudget - monthSummary.spent)).toLocaleString()}`
              : `${currencySymbol}${totalBankCash.toLocaleString()} Cash`}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cashBox} onPress={() => onNavigateTab('emis')}>
          <Text style={styles.cashLabel}>DEBTS &amp; CC DUES</Text>
          <Text style={[styles.cashVal, { color: '#F59E0B' }]}>
            {currencySymbol}
            {Math.round(debtOverview.loanPrincipal + debtOverview.ccDues).toLocaleString()}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Financial Calendar Preview */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>FINANCIAL CALENDAR (UPCOMING DUE DATES)</Text>
          <TouchableOpacity onPress={() => onNavigateTab('bills')}>
            <Text style={styles.linkText}>Manage →</Text>
          </TouchableOpacity>
        </View>
        {upcomingItems.length === 0 ? (
          <Text style={styles.emptyText}>
            No bills or EMIs scheduled yet. Add Rent, Recharge, or EMIs in Bills &amp; Alerts.
          </Text>
        ) : (
          upcomingItems.map((u, idx) => (
            <View key={`${u.title}-${idx}`} style={styles.calRow}>
              <View style={styles.dayBadge}>
                <Text style={styles.dayBadgeText}>Day {u.day}</Text>
              </View>
              <Text style={styles.calTitle}>{u.title}</Text>
              <Text style={styles.calAmt}>
                {currencySymbol}
                {u.amount.toLocaleString()}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* Goals Snapshot */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>SAVINGS GOALS</Text>
          <TouchableOpacity onPress={() => onNavigateTab('planning')}>
            <Text style={styles.linkText}>+ Contribute →</Text>
          </TouchableOpacity>
        </View>
        {goals.length === 0 ? (
          <Text style={styles.emptyText}>
            Set a Bike, Phone, or Emergency Fund goal in Planning &amp; FIRE.
          </Text>
        ) : (
          goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentSaved / g.targetAmount) * 100)) : 0;
            return (
              <View key={g.id} style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={styles.goalName}>{g.name}</Text>
                  <Text style={styles.goalPct}>{pct}%</Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%` }]} />
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Quick Shortcuts to New Pillars */}
      <View style={styles.quickGrid}>
        <TouchableOpacity style={styles.quickTile} onPress={() => onNavigateTab('ai_buddy')}>
          <MaterialCommunityIcons name="chat-processing-outline" size={20} color="#10B981" />
          <Text style={styles.quickText}>Before You Buy</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickTile} onPress={() => onNavigateTab('vault')}>
          <MaterialCommunityIcons name="shield-lock-outline" size={20} color="#38BDF8" />
          <Text style={styles.quickText}>Tax &amp; Insurance Vault</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  healthCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 12,
  },
  healthTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTag: { color: theme.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  healthScore: { fontSize: 28, fontWeight: '900', marginTop: 2 },
  healthOutOf: { fontSize: 13, color: theme.textSecondary, fontWeight: '700' },
  aiBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  aiBadgeText: { color: theme.bg, fontSize: 12, fontWeight: '900' },
  breakdownRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  bdPill: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 10,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  bdLabel: { color: theme.textMuted, fontSize: 10, fontWeight: '700' },
  bdVal: { color: theme.textPrimary, fontSize: 12, fontWeight: '800', marginTop: 2 },
  cashRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  cashBox: {
    flex: 1,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  cashLabel: { color: theme.textMuted, fontSize: 9.5, fontWeight: '800' },
  cashVal: { fontSize: 15, fontWeight: '900', marginTop: 4 },
  sectionCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 12,
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 },
  linkText: { color: theme.info, fontSize: 12, fontWeight: '700' },
  emptyText: { color: theme.textMuted, fontSize: 12 },
  calRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  dayBadge: {
    backgroundColor: 'rgba(56,189,248,0.14)',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: 10,
  },
  dayBadgeText: { color: theme.info, fontSize: 11, fontWeight: '800' },
  calTitle: { flex: 1, color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  calAmt: { color: theme.warning, fontSize: 13, fontWeight: '800' },
  goalName: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  goalPct: { color: theme.primary, fontSize: 12, fontWeight: '800' },
  track: { height: 6, borderRadius: 3, backgroundColor: theme.cardBorder, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: theme.primary },
  quickGrid: { flexDirection: 'row', gap: 10 },
  quickTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  quickText: { color: theme.textPrimary, fontSize: 12, fontWeight: '800' },
  boosterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  boosterPill: {
    backgroundColor: theme.primarySoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  boosterText: { color: theme.primary, fontSize: 11, fontWeight: '800' },
  periodRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  periodPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
  },
  periodPillActive: { borderColor: theme.info, backgroundColor: 'rgba(56,189,248,0.14)' },
  periodText: { color: theme.textMuted, fontSize: 11, fontWeight: '700' },
  periodTextActive: { color: theme.info, fontWeight: '800' },
});
