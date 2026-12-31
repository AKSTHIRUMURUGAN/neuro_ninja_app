import React, { useState, useEffect, useCallback } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { FillTheJarCard } from '../../../components/cozy-widgets/FillTheJarCard';
import { useNinjaTheme } from '../../../context/theme-context';
import { useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import {
  getCategories,
  saveCategory,
  deleteCategory,
  getFamilyMembers,
  saveFamilyMember,
  deleteFamilyMember,
  getTransactionsV2,
  saveTransactionV2,
  deleteTransactionV2,
  getProfileV2,
  saveProfileV2,
  getNetWorthSummaryV2,
  getEMISafety,
  getDailyLimitStatus,
} from '../../../services/finance/finance-service';
import {
  CustomCategory,
  DailyLimitStatus,
  FamilyMember,
  FinancialProfile,
  FinanceTransaction,
  NetWorthSummary,
  EMISafetyInfo,
} from '../../../services/finance/finance-types';

import { ExpenseLedgerView } from '../../../components/finance/ExpenseLedgerView';
import { ExpenseAnalyticsView } from '../../../components/finance/ExpenseAnalyticsView';
import { NetWorthView } from '../../../components/finance/NetWorthView';
import { SalaryManagerView } from '../../../components/finance/SalaryManagerView';
import { EMIManagerView } from '../../../components/finance/EMIManagerView';
import { InvestmentsView } from '../../../components/finance/InvestmentsView';
import { FinancialPlanningView } from '../../../components/finance/FinancialPlanningView';
import { CategoryBudgetsView } from '../../../components/finance/CategoryBudgetsView';
import { CategoryManagerModal } from '../../../components/finance/CategoryManagerModal';
import { MemberManagerModal } from '../../../components/finance/MemberManagerModal';
import { WealthZenShareModal } from '../../../components/finance/WealthZenShareModal';
import { VoiceExpenseModal } from '../../../components/finance/VoiceExpenseModal';
import { ReceiptScannerModal } from '../../../components/finance/ReceiptScannerModal';
import { AutoCaptureInboxModal } from '../../../components/finance/AutoCaptureInboxModal';
import { AutoCaptureSettingsModal } from '../../../components/finance/AutoCaptureSettingsModal';
import { FinancialProfileModal } from '../../../components/finance/FinancialProfileModal';
import { AccountsCardsView } from '../../../components/finance/AccountsCardsView';
import { RecurringBillsView } from '../../../components/finance/RecurringBillsView';
import { SplitsManagerView } from '../../../components/finance/SplitsManagerView';
import { CsvImportModal } from '../../../components/finance/CsvImportModal';
import { MoneyHomeView } from '../../../components/finance/MoneyHomeView';
import { CozyExpenseReceiptCard } from '../../../components/finance/CozyExpenseReceiptCard';
import { FinanceAiBuddyView } from '../../../components/finance/FinanceAiBuddyView';
import { FinanceVaultView } from '../../../components/finance/FinanceVaultView';
import { FinancialCalendarView } from '../../../components/finance/FinancialCalendarView';
import { TravelPlannerView } from '../../../components/finance/TravelPlannerView';
import { financeIngestionEngine } from '../../../services/finance/finance-ingestion-engine';
import { drainNotificationsToEngine } from '../../../services/finance/native-finance-bridge';
import { syncBillReminderNotifications } from '../../../services/finance/bill-reminder-service';
import { checkAndTriggerFinanceBreach } from '../../../services/finance/finance-gamification-engine';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useThemedStyles } from '../../../context/theme-context';

type FinanceTab =
  | 'overview'
  | 'ledger'
  | 'smart_buy'
  | 'accounts'
  | 'bills'
  | 'splits'
  | 'analytics'
  | 'networth'
  | 'salaries'
  | 'emis'
  | 'investments'
  | 'planning'
  | 'budgets'
  | 'vault'
  | 'calendar'
  | 'travel';

const TABS: { id: FinanceTab; label: string; icon: string }[] = [
  { id: 'overview', label: 'Money Home', icon: 'view-dashboard-outline' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar-month-outline' },
  { id: 'ledger', label: 'Transactions', icon: 'receipt' },
  { id: 'smart_buy', label: 'Smart Buy', icon: 'cart-check' },
  { id: 'accounts', label: 'Accounts & Cards', icon: 'credit-card-multiple-outline' },
  { id: 'bills', label: 'Bills & Alerts', icon: 'calendar-clock' },
  { id: 'splits', label: 'Splits & Family', icon: 'account-group-outline' },
  { id: 'travel', label: 'Travel Budget', icon: 'airplane-takeoff' },
  { id: 'analytics', label: 'Analytics & Burn', icon: 'chart-pie' },
  { id: 'networth', label: 'Net Worth', icon: 'scale-balance' },
  { id: 'salaries', label: 'Salary & Freelance', icon: 'account-cash' },
  { id: 'emis', label: 'Loans & EMIs', icon: 'credit-card-clock' },
  { id: 'investments', label: 'Investments', icon: 'chart-line' },
  { id: 'planning', label: 'Planning & FIRE', icon: 'radar' },
  { id: 'budgets', label: 'Category Budgets', icon: 'wallet-outline' },
  { id: 'vault', label: 'Vault & Tax', icon: 'shield-lock-outline' },
];

export default function NeuroFinanceMasterScreen() {
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({
    fallbackRoute: '/(tabs)/lifeos',
  });
  const { showToast } = useNinjaAlert();

  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
  const [currencySymbol, setCurrencySymbol] = useState('₹');

  // Master Data State
  const [categories, setCategories] = useState<CustomCategory[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [netWorth, setNetWorth] = useState<NetWorthSummary>({
    totalAssets: 0,
    totalLiabilities: 0,
    netWorth: 0,
    liquidCash: 0,
    investmentAssets: 0,
    emergencyFundRunwayMonths: 0,
  });
  const [emiSafety, setEmiSafety] = useState<EMISafetyInfo>({
    maxSafeEMI: 20000,
    remainingCapacity: 20000,
    status: 'safe',
    percentage: 0,
  });
  const [dailyStatus, setDailyStatus] = useState<DailyLimitStatus>({
    todaySpent: 0,
    dailyLimit: 330,
    remainingToday: 330,
    isOverLimit: false,
    percentUsed: 0,
    underLimitStreakDays: 0,
  });

  // Modals State
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const [isInboxModalOpen, setIsInboxModalOpen] = useState(false);
  const [isSourcesModalOpen, setIsSourcesModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [pendingInboxCount, setPendingInboxCount] = useState(0);
  const [profile, setProfile] = useState<FinancialProfile>({
    id: 'current',
    currency: '₹',
    monthlyBudget: 25000,
    savingsGoal: 10000,
    emergencyFundCurrent: 0,
    emergencyFundTarget: 150000,
    monthlyExpenses: 25000,
    fireTarget: 15000000,
    fireAgeTarget: 45,
    categoryBudgets: {},
    budgetCycleStartDay: 1,
    rolloverEnabled: false,
    updatedAt: new Date().toISOString(),
  });

  const loadAllData = useCallback(async () => {
    try {
      const [cats, mems, txs, prof, nw, emi, pending, daily] = await Promise.all([
        getCategories(),
        getFamilyMembers(),
        getTransactionsV2({ limit: 100 }),
        getProfileV2(),
        getNetWorthSummaryV2(),
        getEMISafety(),
        financeIngestionEngine.getPendingItems(),
        getDailyLimitStatus(),
      ]);
      setCategories(cats);
      setMembers(mems);
      setTransactions(txs);
      setProfile(prof);
      setCurrencySymbol(prof.currency || '₹');
      setNetWorth(nw);
      setEmiSafety(emi);
      setPendingInboxCount(pending.length);
      setDailyStatus(daily);
      void syncBillReminderNotifications();
    } catch (e) {
      console.warn('[NeuroFinance] Error loading master data:', e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const syncOnFocus = async () => {
        const res = await drainNotificationsToEngine();
        if (!active) return;
        await loadAllData();
        if (res.saved > 0 || res.queued > 0) {
          showToast({
            title: 'Auto-Finance Synced',
            message: `${res.saved} auto-logged, ${res.queued} in Review Inbox.`,
            type: 'success',
            icon: 'radar',
          });
        }
      };
      void syncOnFocus();
      return () => {
        active = false;
      };
    }, [loadAllData, showToast])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void (async () => {
          const res = await drainNotificationsToEngine();
          await loadAllData();
          if (res.saved > 0 || res.queued > 0) {
            showToast({
              title: 'Auto-Finance Synced',
              message: `${res.saved} auto-logged, ${res.queued} in Review Inbox.`,
              type: 'success',
              icon: 'radar',
            });
          }
        })();
      }
    });
    return () => sub.remove();
  }, [loadAllData, showToast]);

  const handleTabChange = (t: FinanceTab) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveTab(t);
  };

  // Transaction Handler
  const handleAddTransaction = async (t: Partial<FinanceTransaction>) => {
    await saveTransactionV2(t);
    if (t.merchantName && t.category) {
      await financeIngestionEngine.learnMerchantRule({
        merchantRaw: t.merchantName,
        normalizedName: t.merchantName,
        category: t.category,
        categoryGroup: t.categoryGroup || 'personal',
        spentOn: t.spentOn || 'personal',
        paymentMethod: t.paymentMethod,
      });
    }
    showToast({
      title: t.type === 'expense' ? 'Expense Logged' : t.type === 'transfer' ? 'Transfer Logged' : 'Income Added',
      message: `${currencySymbol}${t.amount?.toLocaleString()} recorded to local SQLite ledger.`,
      type: 'success',
      icon: 'check-circle',
    });
    await loadAllData();
    const breach = await checkAndTriggerFinanceBreach();
    if (breach.triggered) {
      showToast({
        title: 'Villain Powered Up!',
        message: 'Daily spend limit exceeded — active Boss gained +35 HP & +5 ATK!',
        type: 'error',
        icon: 'skull-outline',
      });
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    await deleteTransactionV2(id);
    showToast({
      title: 'Transaction Deleted',
      message: 'Record removed from local database and queued for sync.',
      type: 'info',
      icon: 'trash-can',
    });
    await loadAllData();
  };

  // Category Handlers
  const handleSaveCategory = async (cat: Partial<CustomCategory>) => {
    await saveCategory(cat);
    showToast({
      title: 'Category Saved',
      message: `"${cat.name}" is now available across your finance ledger.`,
      type: 'success',
      icon: 'tag-check',
    });
    await loadAllData();
  };

  const handleDeleteCategory = async (id: string) => {
    await deleteCategory(id);
    showToast({
      title: 'Category Removed',
      message: 'Category deleted.',
      type: 'info',
      icon: 'trash-can',
    });
    await loadAllData();
  };

  const handleUpdateCategoryBudget = async (id: string, budget: number) => {
    const existing = categories.find((c) => c.id === id);
    if (existing) {
      await saveCategory({ ...existing, budgetLimit: budget });
      showToast({
        title: 'Monthly Cap Updated',
        message: `${existing.name} cap set to ${currencySymbol}${budget.toLocaleString()}`,
        type: 'success',
        icon: 'wallet',
      });
      await loadAllData();
    }
  };

  // Member / Persona Handlers
  const handleSaveMember = async (member: Partial<FamilyMember>) => {
    await saveFamilyMember(member);
    showToast({
      title: 'Persona Created',
      message: `"${member.name}" added to multi-persona tracking.`,
      type: 'success',
      icon: 'account-check',
    });
    await loadAllData();
  };

  const handleDeleteMember = async (id: string) => {
    await deleteFamilyMember(id);
    showToast({
      title: 'Persona Removed',
      message: 'Persona deleted.',
      type: 'info',
      icon: 'trash-can',
    });
    await loadAllData();
  };

  const { theme } = useNinjaTheme();
  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.wallet} />
      <StatusBar barStyle="light-content" />

      {/* Screen Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={handleSmartBack}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>

        <View style={{ flex: 1, marginLeft: 12 }}>
          <View style={styles.badgeRow}>
            <Text style={styles.headerTag}>WEB-TO-MOBILE PARITY</Text>
            <View style={styles.liveSyncBadge}>
              <View style={styles.liveSyncDot} />
              <Text style={styles.liveSyncText}>LOCAL-FIRST 0MS</Text>
            </View>
          </View>
          <Text style={styles.headerTitle}>Neuro Finance</Text>
        </View>

        {/* Profile & Cycle Settings Button */}
        <TouchableOpacity
          style={[styles.shareBtn, { marginRight: 8 }]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setIsProfileModalOpen(true);
          }}
        >
          <MaterialCommunityIcons name="tune-variant" size={20} color={theme.info}/>
        </TouchableOpacity>

        {/* Share Snapshot Button */}
        <TouchableOpacity
          style={styles.shareBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setIsShareModalOpen(true);
          }}
        >
          <MaterialCommunityIcons name="share-variant-outline" size={20} color={theme.primary}/>
        </TouchableOpacity>
      </View>

      {/* Quick KPI Strip */}
      <View style={styles.kpiStrip}>
        <View style={styles.kpiPill}>
          <Text style={styles.kpiPillLabel}>NET WORTH</Text>
          <Text style={[styles.kpiPillValue, { color: netWorth.netWorth >= 0 ? '#00E699' : '#F43F5E' }]}>
            {currencySymbol}
            {netWorth.netWorth.toLocaleString()}
          </Text>
        </View>

        <View style={styles.kpiPill}>
          <Text style={styles.kpiPillLabel}>DTI SAFETY</Text>
          <Text
            style={[
              styles.kpiPillValue,
              { color: emiSafety.status === 'safe' ? '#00E699' : emiSafety.status === 'moderate' ? '#F59E0B' : '#F43F5E' },
            ]}
          >
            {emiSafety.percentage}% ({emiSafety.status.toUpperCase()})
          </Text>
        </View>

        <View style={styles.kpiPill}>
          <Text style={styles.kpiPillLabel}>RUNWAY</Text>
          <Text style={[styles.kpiPillValue, { color: theme.info }]}>
            {netWorth.emergencyFundRunwayMonths} mos
          </Text>
        </View>
      </View>

      {/* Daily Spend Limit Gauge (Turns RED when over ₹330/day) */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setIsProfileModalOpen(true)}
        style={[
          styles.dailyLimitCard,
          dailyStatus.isOverLimit && styles.dailyLimitCardOver,
        ]}
      >
        <View style={styles.dailyLimitTop}>
          <Text
            style={[
              styles.dailyLimitTitle,
              dailyStatus.isOverLimit && { color: theme.danger },
            ]}
          >
            {dailyStatus.isOverLimit ? 'OVER DAILY LIMIT' : 'TODAY SPEND LIMIT'} •{' '}
            {currencySymbol}
            {dailyStatus.todaySpent.toLocaleString()} / {currencySymbol}
            {dailyStatus.dailyLimit.toLocaleString()}
          </Text>
          <View style={styles.dailyStreakRow}>
            <Text style={styles.dailyStreakText}>
              🔥 {dailyStatus.underLimitStreakDays}d streak
            </Text>
            <Text
              style={[
                styles.dailyRemainText,
                { color: dailyStatus.isOverLimit ? '#F43F5E' : '#10B981' },
              ]}
            >
              {dailyStatus.isOverLimit
                ? `-${currencySymbol}${Math.abs(dailyStatus.remainingToday).toLocaleString()} over`
                : `${currencySymbol}${dailyStatus.remainingToday.toLocaleString()} left`}
            </Text>
          </View>
        </View>
        <View style={styles.dailyBarTrack}>
          <View
            style={[
              styles.dailyBarFill,
              {
                width: `${dailyStatus.percentUsed}%`,
                backgroundColor: dailyStatus.isOverLimit ? '#F43F5E' : dailyStatus.percentUsed >= 80 ? '#F59E0B' : '#10B981',
              },
            ]}
          />
        </View>
      </TouchableOpacity>

      {/* Tab Switcher Horizontal Bar */}
      <View style={styles.tabBarWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                onPress={() => handleTabChange(tab.id)}
              >
                <MaterialCommunityIcons
                  name={tab.icon as any}
                  size={15}
                  color={active ? '#070A11' : '#94A3B8'}
                />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Tab View Body */}
      <View style={styles.body}>
        {activeTab === 'overview' && (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
            {/* Auto-Capture Quick Action Bar */}
            <View style={styles.captureBar}>
              <TouchableOpacity
                style={styles.captureChip}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setIsVoiceModalOpen(true);
                }}
              >
                <MaterialCommunityIcons name="microphone" size={15} color={theme.info}/>
                <Text style={styles.captureChipText}>Voice</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.captureChip}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setIsScannerModalOpen(true);
                }}
              >
                <MaterialCommunityIcons name="camera-iris" size={15} color={theme.primary}/>
                <Text style={styles.captureChipText}>Scan Bill</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.captureChip, pendingInboxCount > 0 && styles.captureChipAlert]}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setIsInboxModalOpen(true);
                }}
              >
                <MaterialCommunityIcons
                  name="inbox-arrow-down"
                  size={15}
                  color={pendingInboxCount > 0 ? '#F59E0B' : '#94A3B8'}
                />
                <Text style={styles.captureChipText}>
                  Inbox{pendingInboxCount > 0 ? ` (${pendingInboxCount})` : ''}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.captureChip}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setIsCsvModalOpen(true);
                }}
              >
                <MaterialCommunityIcons name="file-delimited-outline" size={15} color="#A855F7" />
                <Text style={styles.captureChipText}>CSV</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.captureChip}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setIsSourcesModalOpen(true);
                }}
              >
                <MaterialCommunityIcons name="radar" size={15} color="#A78BFA" />
                <Text style={styles.captureChipText}>Sources</Text>
              </TouchableOpacity>
            </View>

            <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
              <FillTheJarCard title="Savings & Dare Jar" currentAmount={350} targetAmount={500} stepAmount={50} />
            </View>
            <CozyExpenseReceiptCard latest={transactions[0]} currencySymbol={currencySymbol} />
            <MoneyHomeView currencySymbol={currencySymbol} onNavigateTab={setActiveTab} />
          </ScrollView>
        )}

        {activeTab === 'calendar' && (
          <FinancialCalendarView currencySymbol={currencySymbol} onNavigateTab={(tab) => setActiveTab(tab as FinanceTab)} />
        )}

        {activeTab === 'travel' && <TravelPlannerView currencySymbol={currencySymbol} />}

        {activeTab === 'smart_buy' && <FinanceAiBuddyView currencySymbol={currencySymbol} />}

        {activeTab === 'vault' && <FinanceVaultView currencySymbol={currencySymbol} />}

        {activeTab === 'ledger' && (
          <ExpenseLedgerView
            transactions={transactions}
            categories={categories}
            members={members}
            currencySymbol={currencySymbol}
            onAddTransaction={handleAddTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onOpenCategoryManager={() => setIsCatModalOpen(true)}
            onOpenMemberManager={() => setIsMemberModalOpen(true)}
          />
        )}

        {activeTab === 'accounts' && (
          <AccountsCardsView currencySymbol={currencySymbol} onDataChanged={loadAllData} />
        )}

        {activeTab === 'bills' && <RecurringBillsView currencySymbol={currencySymbol} />}

        {activeTab === 'splits' && (
          <SplitsManagerView
            transactions={transactions}
            members={members}
            currencySymbol={currencySymbol}
          />
        )}

        {activeTab === 'analytics' && <ExpenseAnalyticsView currencySymbol={currencySymbol} />}

        {activeTab === 'networth' && <NetWorthView currencySymbol={currencySymbol} />}

        {activeTab === 'salaries' && <SalaryManagerView currencySymbol={currencySymbol} />}

        {activeTab === 'emis' && <EMIManagerView currencySymbol={currencySymbol} />}

        {activeTab === 'investments' && <InvestmentsView currencySymbol={currencySymbol} />}

        {activeTab === 'planning' && <FinancialPlanningView currencySymbol={currencySymbol} />}

        {activeTab === 'budgets' && (
          <CategoryBudgetsView
            categories={categories}
            transactions={transactions}
            currencySymbol={currencySymbol}
            onUpdateCategoryBudget={handleUpdateCategoryBudget}
          />
        )}
      </View>

      {/* Category Manager Modal */}
      <CategoryManagerModal
        visible={isCatModalOpen}
        onClose={() => setIsCatModalOpen(false)}
        categories={categories}
        onSaveCategory={handleSaveCategory}
        onDeleteCategory={handleDeleteCategory}
      />

      {/* Member / Persona Manager Modal */}
      <MemberManagerModal
        visible={isMemberModalOpen}
        onClose={() => setIsMemberModalOpen(false)}
        members={members}
        onSaveMember={handleSaveMember}
        onDeleteMember={handleDeleteMember}
      />

      {/* CSV Statement Import & Export Modal */}
      <CsvImportModal
        visible={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        transactions={transactions}
        onImported={loadAllData}
      />

      {/* Financial Profile & Budget Cycle Modal */}
      {isProfileModalOpen && (
        <FinancialProfileModal
          visible={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          profile={profile}
          onSave={async (updates) => {
            await saveProfileV2(updates);
            await loadAllData();
            showToast({
              title: 'Profile Updated',
              message: 'Currency, budget cycle, and FIRE targets saved.',
              type: 'success',
              icon: 'check-circle',
            });
          }}
        />
      )}

      {/* Wealth Zen Share Modal */}
      <WealthZenShareModal
        visible={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        netWorth={netWorth}
        emiSafety={emiSafety}
        currencySymbol={currencySymbol}
      />

      {/* Voice Expense Modal */}
      <VoiceExpenseModal
        visible={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        categories={categories}
        members={members}
        currencySymbol={currencySymbol}
        onSaveTransaction={handleAddTransaction}
      />

      {/* Receipt OCR Scanner Modal */}
      <ReceiptScannerModal
        visible={isScannerModalOpen}
        onClose={() => setIsScannerModalOpen(false)}
        categories={categories}
        currencySymbol={currencySymbol}
        onSaveTransaction={handleAddTransaction}
      />

      {/* Auto-Capture Review Inbox Modal */}
      <AutoCaptureInboxModal
        visible={isInboxModalOpen}
        onClose={() => setIsInboxModalOpen(false)}
        categories={categories}
        currencySymbol={currencySymbol}
        onChanged={loadAllData}
      />

      {/* Auto-Capture Sources Settings Modal */}
      <AutoCaptureSettingsModal
        visible={isSourcesModalOpen}
        onClose={() => setIsSourcesModalOpen(false)}
        onSynced={loadAllData}
      />
      <LifeOSMascotChatFab buddy="kani" domain="Finance & Budget" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1,
  },
  liveSyncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    gap: 4,
  },
  liveSyncDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.info,
  },
  liveSyncText: {
    fontSize: 8,
    fontWeight: '800',
    color: theme.info,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: theme.textPrimary,
    marginTop: 2,
  },
  shareBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: '#00E69940',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiStrip: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  kpiPill: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  kpiPillLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: theme.textMuted,
  },
  kpiPillValue: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  captureBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  captureChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: theme.surface,
    borderRadius: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  captureChipAlert: {
    borderColor: 'rgba(245, 158, 11, 0.5)',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
  },
  captureChipText: {
    color: theme.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  dailyLimitCard: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 24,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  dailyLimitCardOver: {
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
    borderColor: theme.danger,
  },
  dailyLimitTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  dailyLimitTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  dailyStreakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dailyStreakText: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.warning,
  },
  dailyRemainText: {
    fontSize: 11,
    fontWeight: '800',
  },
  dailyBarTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.cardBorder,
    overflow: 'hidden',
  },
  dailyBarFill: {
    height: 5,
    borderRadius: 3,
  },
  tabBarWrapper: {
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
    backgroundColor: theme.bg,
  },
  tabScroll: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  tabText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#06120E',
    fontWeight: '800',
  },
  body: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
