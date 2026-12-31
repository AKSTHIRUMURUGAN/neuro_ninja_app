import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  getRule50_30_20Breakdown,
  getGoalsV2,
  getGoalForecasts,
  getMultiGoalAllocationPlan,
  saveGoalV2,
  contributeToGoalV2,
  deleteGoalV2,
  getProfileV2,
  getNetWorthSummaryV2,
} from '../../services/finance/finance-service';
import { FinancialGoal, FinancialGoalCategory } from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface FinancialPlanningViewProps {
  currencySymbol: string;
}

const GOAL_CATEGORIES: { id: FinancialGoalCategory; label: string; icon: string }[] = [
  { id: 'house', label: 'Home Purchase', icon: '🏠' },
  { id: 'vehicle', label: 'Vehicle / Car', icon: '🚗' },
  { id: 'education', label: 'Education / Upskilling', icon: '🎓' },
  { id: 'wedding', label: 'Wedding / Milestone', icon: '💍' },
  { id: 'travel', label: 'World Travel / Trip', icon: '✈️' },
  { id: 'emergency', label: 'Emergency Fund', icon: '🛡️' },
  { id: 'retirement', label: 'Retirement / FIRE', icon: '🏖️' },
  { id: 'gadget', label: 'Gadget / Tech Gear', icon: '💻' },
  { id: 'business_startup', label: 'Business Startup Fund', icon: '🚀' },
  { id: 'other', label: 'Other Goal', icon: '🎯' },
];

export function FinancialPlanningView({ currencySymbol }: FinancialPlanningViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [rule5020, setRule5020] = useState<{
    needs: number;
    wants: number;
    savings: number;
    totalSpent: number;
    needsPct: number;
    wantsPct: number;
    savingsPct: number;
    targetNeedsPct: number;
    targetWantsPct: number;
    targetSavingsPct: number;
  }>({
    needs: 0,
    wants: 0,
    savings: 0,
    totalSpent: 0,
    needsPct: 0,
    wantsPct: 0,
    savingsPct: 0,
    targetNeedsPct: 50,
    targetWantsPct: 30,
    targetSavingsPct: 20,
  });

  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [forecasts, setForecasts] = useState<
    { goalId: string; status: 'completed' | 'on_track' | 'behind'; etaMonth: string; tip: string }[]
  >([]);
  const [allocPlan, setAllocPlan] = useState<
    { goalId: string; name: string; priority: string; recommendedMonthly: number }[]
  >([]);
  const [celebrateGoalName, setCelebrateGoalName] = useState<string | null>(null);
  const [liquidCash, setLiquidCash] = useState(0);
  const [monthlyExpense, setMonthlyExpense] = useState(25000);
  const [dependents, setDependents] = useState(1);
  const [incomeStability, setIncomeStability] = useState<'salaried' | 'freelance'>('salaried');

  // Add Goal Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentSaved, setCurrentSaved] = useState('');
  const [monthlyAlloc, setMonthlyAlloc] = useState('');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('high');
  const [isSharedGoal, setIsSharedGoal] = useState(false);
  const [targetYearMonth, setTargetYearMonth] = useState('2027-12');
  const [category, setCategory] = useState<FinancialGoalCategory>('house');

  const loadData = async () => {
    try {
      const [r50, gList, prof, nw, fc, ap] = await Promise.all([
        getRule50_30_20Breakdown(),
        getGoalsV2(),
        getProfileV2(),
        getNetWorthSummaryV2(),
        getGoalForecasts(),
        getMultiGoalAllocationPlan(),
      ]);
      setRule5020(r50);
      setGoals(gList);
      setForecasts(fc);
      setAllocPlan(ap);
      setLiquidCash(nw.liquidCash);
      setMonthlyExpense(prof.monthlyExpenses ?? 0);
    } catch (e) {
      console.warn('[FinancialPlanning] Error loading data:', e);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const fetchInit = async () => {
      try {
        const [r50, gList, prof, nw, fc, ap] = await Promise.all([
          getRule50_30_20Breakdown(),
          getGoalsV2(),
          getProfileV2(),
          getNetWorthSummaryV2(),
          getGoalForecasts(),
          getMultiGoalAllocationPlan(),
        ]);
        if (isMounted) {
          setRule5020(r50);
          setGoals(gList);
          setForecasts(fc);
          setAllocPlan(ap);
          setLiquidCash(nw.liquidCash);
          setMonthlyExpense(prof.monthlyExpenses ?? 0);
        }
      } catch (e) {
        console.warn('[FinancialPlanning] Error loading data:', e);
      }
    };
    void fetchInit();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSaveGoal = async () => {
    const tgt = Number(targetAmount.replace(/[^0-9.]/g, ''));
    if (!tgt || tgt <= 0 || !goalName.trim()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const cur = Number(currentSaved.replace(/[^0-9.]/g, '')) || 0;

    await saveGoalV2({
      name: goalName.trim(),
      targetAmount: tgt,
      currentSaved: cur,
      targetDate: targetYearMonth.trim() || '2028-12',
      category,
      priority,
      monthlyAllocation: Number(monthlyAlloc.replace(/[^0-9.]/g, '')) || 0,
      isShared: isSharedGoal,
    });

    setGoalName('');
    setTargetAmount('');
    setCurrentSaved('');
    setMonthlyAlloc('');
    setIsSharedGoal(false);
    setIsModalOpen(false);
    await loadData();
  };

  const handleDeleteGoal = async (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await deleteGoalV2(id);
    await loadData();
  };

  // Emergency Fund Tiers & Risk-Based Recommendation
  const tier3m = monthlyExpense * 3;
  const tier6m = monthlyExpense * 6;
  const tier12m = monthlyExpense * 12;
  const recommendedMonths = Math.min(12, (incomeStability === 'freelance' ? 6 : 3) + dependents * 2);
  const recommendedEmergencyTarget = monthlyExpense * recommendedMonths;

  // FIRE Calculation
  const fireNestEgg = monthlyExpense * 12 * 25; // 4% SWR Rule

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* 50 / 30 / 20 Budget Radar Card */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="radar" size={20} color={theme.primary}/>
          <Text style={styles.sectionTitle}>50-30-20 BUDGET RULE COMPLIANCE</Text>
        </View>
        <Text style={styles.sectionSub}>Gold standard personal finance rule (Needs vs Wants vs Savings)</Text>

        {/* 3 Pillars */}
        <View style={styles.rulePillarsRow}>
          {/* Needs */}
          <View style={styles.pillarCard}>
            <Text style={styles.pillarTag}>NEEDS (50%)</Text>
            <Text style={[styles.pillarActual, { color: rule5020.needsPct <= 50 ? '#10B981' : '#F43F5E' }]}>
              {rule5020.needsPct}%
            </Text>
            <Text style={styles.pillarAmount}>
              {currencySymbol}
              {rule5020.needs.toLocaleString()}
            </Text>
            <Text style={styles.pillarSub}>Rent, Utilities, Food</Text>
          </View>

          {/* Wants */}
          <View style={styles.pillarCard}>
            <Text style={styles.pillarTag}>WANTS (30%)</Text>
            <Text style={[styles.pillarActual, { color: rule5020.wantsPct <= 30 ? '#10B981' : '#F59E0B' }]}>
              {rule5020.wantsPct}%
            </Text>
            <Text style={styles.pillarAmount}>
              {currencySymbol}
              {rule5020.wants.toLocaleString()}
            </Text>
            <Text style={styles.pillarSub}>Dining, Shopping, Fun</Text>
          </View>

          {/* Savings */}
          <View style={styles.pillarCard}>
            <Text style={styles.pillarTag}>SAVINGS (20%)</Text>
            <Text style={[styles.pillarActual, { color: rule5020.savingsPct >= 20 ? '#00E699' : '#F59E0B' }]}>
              {rule5020.savingsPct}%
            </Text>
            <Text style={styles.pillarAmount}>
              {currencySymbol}
              {rule5020.savings.toLocaleString()}
            </Text>
            <Text style={styles.pillarSub}>SIPs, Stocks, EPF</Text>
          </View>
        </View>
      </View>

      {/* Emergency Fund Fortress */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="shield-check" size={20} color={theme.info}/>
          <Text style={styles.sectionTitle}>RISK-BASED EMERGENCY PLANNER</Text>
        </View>
        <Text style={styles.sectionSub}>
          Recommended buffer: {recommendedMonths} months ({currencySymbol}{recommendedEmergencyTarget.toLocaleString()}) • Current liquid: {currencySymbol}{liquidCash.toLocaleString()}
        </Text>
        <View style={styles.riskRow}>
          <View style={styles.riskGroup}>
            <Text style={styles.riskLabel}>DEPENDENTS</Text>
            <View style={styles.riskChips}>
              {[0, 1, 2, 3].map((d) => (
                <TouchableOpacity
                  key={d}
                  style={[styles.riskChip, dependents === d && styles.riskChipActive]}
                  onPress={() => setDependents(d)}
                >
                  <Text style={[styles.riskChipText, dependents === d && styles.riskChipTextActive]}>
                    {d === 3 ? '3+' : d}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={styles.riskGroup}>
            <Text style={styles.riskLabel}>INCOME TYPE</Text>
            <View style={styles.riskChips}>
              {(['salaried', 'freelance'] as const).map((st) => (
                <TouchableOpacity
                  key={st}
                  style={[styles.riskChip, incomeStability === st && styles.riskChipActive]}
                  onPress={() => setIncomeStability(st)}
                >
                  <Text style={[styles.riskChipText, incomeStability === st && styles.riskChipTextActive]}>
                    {st === 'salaried' ? 'Salaried' : 'Freelance'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="shield-lock" size={20} color={theme.info}/>
          <Text style={styles.sectionTitle}>EMERGENCY FUND RUNWAY BUILDER</Text>
        </View>
        <Text style={styles.sectionSub}>Capital cushion insulating you against sudden job loss or medical events</Text>

        <View style={styles.fortressBox}>
          <View style={styles.fortressTop}>
            <Text style={styles.fortressLiquidLabel}>Liquid Shield Funds</Text>
            <Text style={styles.fortressLiquidVal}>
              {currencySymbol}
              {liquidCash.toLocaleString()}
            </Text>
          </View>

          {/* 3 Tier Runway Gauges */}
          <View style={styles.tierGrid}>
            <View style={[styles.tierCard, liquidCash >= tier3m && styles.tierCardActive]}>
              <Text style={styles.tierTitle}>Tier 1: Baseline</Text>
              <Text style={styles.tierMonths}>3 Months</Text>
              <Text style={styles.tierAmt}>{currencySymbol}{tier3m.toLocaleString()}</Text>
              <Text style={styles.tierStatus}>{liquidCash >= tier3m ? '✅ Fortified' : 'Pending'}</Text>
            </View>

            <View style={[styles.tierCard, liquidCash >= tier6m && styles.tierCardActive]}>
              <Text style={styles.tierTitle}>Tier 2: Bulletproof</Text>
              <Text style={styles.tierMonths}>6 Months</Text>
              <Text style={styles.tierAmt}>{currencySymbol}{tier6m.toLocaleString()}</Text>
              <Text style={styles.tierStatus}>{liquidCash >= tier6m ? '✅ Fortified' : 'In Progress'}</Text>
            </View>

            <View style={[styles.tierCard, liquidCash >= tier12m && styles.tierCardActive]}>
              <Text style={styles.tierTitle}>Tier 3: Zen Master</Text>
              <Text style={styles.tierMonths}>12 Months</Text>
              <Text style={styles.tierAmt}>{currencySymbol}{tier12m.toLocaleString()}</Text>
              <Text style={styles.tierStatus}>{liquidCash >= tier12m ? '✅ Fortified' : 'Aspirational'}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* FIRE Independence Number Card */}
      <View style={styles.fireCard}>
        <View style={styles.fireHeader}>
          <MaterialCommunityIcons name="fire" size={24} color="#F97316" />
          <Text style={styles.fireTitle}>FINANCIAL INDEPENDENCE (FIRE) NUMBER</Text>
        </View>
        <Text style={styles.fireNumber}>
          {currencySymbol}
          {fireNestEgg.toLocaleString()}
        </Text>
        <Text style={styles.fireSub}>
          Based on the 4% Safe Withdrawal Rule (25x annual expenses of {currencySymbol}{(monthlyExpense * 12).toLocaleString()})
        </Text>
      </View>

      {/* Action to Add Financial Goal */}
      <TouchableOpacity
        style={styles.addGoalBtn}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setIsModalOpen(true);
        }}
      >
        <MaterialCommunityIcons name="flag-checkered" size={20} color={theme.primaryText}/>
        <Text style={styles.addGoalBtnText}>+ Add New Financial Goal</Text>
      </TouchableOpacity>

      {/* Financial Goals Tracker */}
      <Text style={styles.sectionHeaderLabel}>TARGET GOALS ({goals.length})</Text>

      {goals.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons name="flag-outline" size={42} color={theme.textMuted}/>
          <Text style={styles.emptyTitle}>No Goals Configured</Text>
          <Text style={styles.emptySub}>Set milestone goals (buying a home, wedding, trip, car) to track progress.</Text>
        </View>
      ) : (
        goals.map((g) => {
          const meta = GOAL_CATEGORIES.find((c) => c.id === g.category) || { label: 'Goal', icon: '🎯' };
          const progress = g.targetAmount > 0 ? Math.round((g.currentSaved / g.targetAmount) * 100) : 0;

          return (
            <View key={g.id} style={styles.goalCard}>
              <View style={styles.goalTop}>
                <View style={styles.goalIconBox}>
                  <Text style={{ fontSize: 18 }}>{meta.icon}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.goalName}>{g.name}</Text>
                  <Text style={styles.goalMeta}>
                    Target Date: {g.targetDate} • {meta.label}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.goalSaved}>
                    {currencySymbol}
                    {g.currentSaved.toLocaleString()}
                  </Text>
                  <Text style={styles.goalTarget}>
                    of {currencySymbol}
                    {g.targetAmount.toLocaleString()}
                  </Text>
                </View>
              </View>

              <View style={styles.goalProgressWrap}>
                <View style={styles.goalProgressBarBg}>
                  <View style={[styles.goalProgressBarFill, { width: `${Math.min(100, progress)}%` }]} />
                </View>
                <View style={styles.goalProgressFooter}>
                  <Text style={styles.goalProgressPct}>{progress}% Achieved</Text>
                  <Text style={styles.goalRemaining}>
                    Remaining: {currencySymbol}
                    {Math.max(0, g.targetAmount - g.currentSaved).toLocaleString()}
                  </Text>
                </View>
              </View>

              {g.currentSaved < g.targetAmount && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {[500, 2000, 5000].map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                        backgroundColor: 'rgba(16, 185, 129, 0.14)',
                        borderWidth: 1,
                        borderColor: 'rgba(16, 185, 129, 0.35)',
                      }}
                      onPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        void contributeToGoalV2(g.id, amt).then(() => {
                          if (g.currentSaved + amt >= g.targetAmount) {
                            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            setCelebrateGoalName(g.name);
                          }
                          return loadData();
                        });
                      }}
                    >
                      <Text style={{ color: theme.success, fontSize: 11, fontWeight: '800' }}>
                        +{currencySymbol}
                        {amt.toLocaleString()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {(() => {
                const fc = forecasts.find((f) => f.goalId === g.id);
                if (!fc) return null;
                return (
                  <Text
                    style={{
                      color: fc.status === 'behind' ? '#F59E0B' : '#10B981',
                      fontSize: 11,
                      fontWeight: '700',
                      marginTop: 6,
                    }}
                  >
                    ETA: {fc.etaMonth} • {fc.tip}
                  </Text>
                );
              })()}

              <TouchableOpacity style={styles.delBtn} onPress={() => handleDeleteGoal(g.id)}>
                <Ionicons name="trash-outline" size={16} color={theme.textMuted}/>
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {allocPlan.length > 0 && (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>MULTI-GOAL SURPLUS ALLOCATOR</Text>
          <View style={{ gap: 6, marginTop: 8 }}>
            {allocPlan.map((a) => (
              <View key={a.goalId} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.textPrimary, fontSize: 12 }}>
                  {a.name} ({a.priority.toUpperCase()})
                </Text>
                <Text style={{ color: theme.success, fontSize: 12.5, fontWeight: '800' }}>
                  {currencySymbol}{a.recommendedMonthly.toLocaleString()}/mo
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {celebrateGoalName && (
        <View style={[styles.sectionCard, { borderColor: theme.success, backgroundColor: 'rgba(16,185,129,0.12)' }]}>
          <Text style={{ color: theme.success, fontSize: 15, fontWeight: '900' }}>
            Goal Achieved: {celebrateGoalName}!
          </Text>
          <Text style={{ color: theme.textPrimary, fontSize: 12, marginTop: 4 }}>
            Milestone unlocked — your savings discipline just powered up your Neuro Realm.
          </Text>
          <TouchableOpacity onPress={() => setCelebrateGoalName(null)} style={{ marginTop: 8 }}>
            <Text style={{ color: theme.info, fontSize: 12, fontWeight: '800' }}>Dismiss</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Add Goal Modal */}
      <Modal visible={isModalOpen} animationType="slide" transparent onRequestClose={() => setIsModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Set Financial Milestone Goal</Text>
              <TouchableOpacity onPress={() => setIsModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textSecondary}/>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Goal Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Dream House Downpayment, EV Car, Masters Fund"
                placeholderTextColor={theme.textMuted}value={goalName}
                onChangeText={setGoalName}
              />

              <View style={styles.formRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.inputLabel}>Target Corpus Amount</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="₹ 1500000"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={targetAmount}
                    onChangeText={setTargetAmount}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Monthly Plan ({currencySymbol})</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="5000"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={monthlyAlloc}
                    onChangeText={setMonthlyAlloc}
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                {(['high', 'medium', 'low'] as const).map((pr) => (
                  <TouchableOpacity
                    key={pr}
                    style={[styles.riskChip, priority === pr && styles.riskChipActive]}
                    onPress={() => setPriority(pr)}
                  >
                    <Text style={[styles.riskChipText, priority === pr && styles.riskChipTextActive]}>
                      {pr.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.riskChip, isSharedGoal && styles.riskChipActive]}
                  onPress={() => setIsSharedGoal(!isSharedGoal)}
                >
                  <Text style={[styles.riskChipText, isSharedGoal && styles.riskChipTextActive]}>
                    {isSharedGoal ? 'Shared Family' : 'Personal Goal'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.formRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Already Saved</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="₹ 250000"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={currentSaved}
                    onChangeText={setCurrentSaved}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Target Horizon (YYYY-MM)</Text>
              <TextInput
                style={styles.input}
                placeholder="2027-12"
                placeholderTextColor={theme.textMuted}value={targetYearMonth}
                onChangeText={setTargetYearMonth}
              />

              <Text style={styles.inputLabel}>Milestone Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.typeScroll}>
                {GOAL_CATEGORIES.map((c) => {
                  const active = category === c.id;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.typeChip, active && styles.typeChipActive]}
                      onPress={() => setCategory(c.id)}
                    >
                      <Text style={{ fontSize: 13 }}>{c.icon}</Text>
                      <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>{c.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TouchableOpacity style={styles.submitBtn} onPress={handleSaveGoal}>
                <Text style={styles.submitBtnText}>Create Goal</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
  },
  sectionCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.textPrimary,
    letterSpacing: 0.8,
  },
  sectionSub: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
    marginBottom: 14,
  },
  rulePillarsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  pillarCard: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 24,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    alignItems: 'center',
  },
  pillarTag: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.textMuted,
  },
  pillarActual: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 4,
  },
  pillarAmount: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textPrimary,
    marginTop: 2,
  },
  pillarSub: {
    fontSize: 9,
    color: theme.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  fortressBox: {
    backgroundColor: theme.bg,
    borderRadius: 14,
    padding: 14,
  },
  fortressTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  fortressLiquidLabel: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  fortressLiquidVal: {
    fontSize: 16,
    fontWeight: '900',
    color: theme.info,
  },
  tierGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  tierCard: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    alignItems: 'center',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  tierCardActive: {
    borderColor: theme.primary,
    backgroundColor: '#00E69910',
  },
  tierTitle: {
    fontSize: 9,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  tierMonths: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 2,
  },
  tierAmt: {
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 2,
  },
  tierStatus: {
    fontSize: 9,
    fontWeight: '700',
    color: theme.textMuted,
    marginTop: 4,
  },
  fireCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 18,
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F9731640',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  fireHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fireTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#F97316',
    letterSpacing: 0.8,
  },
  fireNumber: {
    fontSize: 32,
    fontWeight: '900',
    color: '#F97316',
    marginTop: 6,
  },
  fireSub: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  addGoalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    marginBottom: 16,
    gap: 8,
  },
  addGoalBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.bg,
  },
  sectionHeaderLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    paddingVertical: 36,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.textSecondary,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  goalCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    position: 'relative',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  goalTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  goalIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#00E69920',
    borderWidth: 1,
    borderColor: '#00E69940',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalName: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  goalMeta: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  goalSaved: {
    fontSize: 15,
    fontWeight: '900',
    color: theme.primary,
  },
  goalTarget: {
    fontSize: 10,
    color: theme.textMuted,
  },
  goalProgressWrap: {
    marginTop: 12,
  },
  goalProgressBarBg: {
    height: 6,
    backgroundColor: theme.bg,
    borderRadius: 3,
    overflow: 'hidden',
  },
  goalProgressBarFill: {
    height: '100%',
    backgroundColor: theme.primary,
    borderRadius: 3,
  },
  goalProgressFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  goalProgressPct: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.primary,
  },
  goalRemaining: {
    fontSize: 10,
    color: theme.textMuted,
  },
  delBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    padding: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    maxHeight: '85%',
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  modalScroll: {
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  inputLabel: {
    fontSize: 11,
    color: theme.textSecondary,
    marginBottom: 6,
    fontWeight: '600',
  },
  input: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    color: theme.textPrimary,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  formRow: {
    flexDirection: 'row',
  },
  typeScroll: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
    gap: 6,
  },
  typeChipActive: {
    borderColor: theme.primary,
    backgroundColor: '#00E69920',
  },
  typeChipText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  typeChipTextActive: {
    color: theme.primary,
    fontWeight: '700',
  },
  submitBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.bg,
  },
  riskRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  riskGroup: { flex: 1, gap: 6 },
  riskLabel: { fontSize: 10, fontWeight: '800', color: theme.textMuted, letterSpacing: 0.6 },
  riskChips: { flexDirection: 'row', gap: 6 },
  riskChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  riskChipActive: { borderColor: theme.info, backgroundColor: 'rgba(56,189,248,0.16)' },
  riskChipText: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
  riskChipTextActive: { color: theme.info },
});
