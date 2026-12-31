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
  getEmisV2,
  saveEmiV2,
  deleteEmiV2,
  getEMISafety,
  calculateEMI,
  recordEmiPayment,
} from '../../services/finance/finance-service';
import { syncBillReminderNotifications } from '../../services/finance/bill-reminder-service';
import { EMIRecord, EMISafetyInfo, LoanType, ObligationType } from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface EMIManagerViewProps {
  currencySymbol: string;
}

const LOAN_TYPES: { id: LoanType; label: string; icon: string }[] = [
  { id: 'home', label: 'Home Loan', icon: '🏠' },
  { id: 'car', label: 'Car / Auto Loan', icon: '🚗' },
  { id: 'two_wheeler', label: 'Two Wheeler', icon: '🛵' },
  { id: 'personal', label: 'Personal Loan', icon: '👤' },
  { id: 'education', label: 'Education Loan', icon: '🎓' },
  { id: 'credit_card', label: 'Credit Card EMI', icon: '💳' },
  { id: 'consumer_durable', label: 'Electronics / Mobile', icon: '📱' },
  { id: 'gold', label: 'Gold Loan', icon: '🥇' },
  { id: 'other', label: 'Other EMI', icon: '📑' },
];

export function EMIManagerView({ currencySymbol }: EMIManagerViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [emis, setEmis] = useState<EMIRecord[]>([]);
  const [safety, setSafety] = useState<EMISafetyInfo>({
    maxSafeEMI: 20000,
    remainingCapacity: 20000,
    status: 'safe',
    percentage: 0,
  });

  // Add Loan Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [loanName, setLoanName] = useState('');
  const [loanType, setLoanType] = useState<LoanType>('personal');
  const [obligationType, setObligationType] = useState<ObligationType>('term_loan');
  const [principal, setPrincipal] = useState('');
  const [interestRate, setInterestRate] = useState('10.5');
  const [tenureMonths, setTenureMonths] = useState('12');
  const [lender, setLender] = useState('');
  const [dueDay, setDueDay] = useState('5');

  // Calculator Modal
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const [calcPrincipal, setCalcPrincipal] = useState('500000');
  const [calcRate, setCalcRate] = useState('8.5');
  const [calcTenure, setCalcTenure] = useState('60');
  const [calcExtraPrepay, setCalcExtraPrepay] = useState('0');

  const loadData = async () => {
    try {
      const [list, s] = await Promise.all([getEmisV2(), getEMISafety()]);
      setEmis(list);
      setSafety(s);
    } catch (e) {
      console.warn('[EMIManager] Error loading data:', e);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const fetchInit = async () => {
      try {
        const [list, s] = await Promise.all([getEmisV2(), getEMISafety()]);
        if (isMounted) {
          setEmis(list);
          setSafety(s);
        }
      } catch (e) {
        console.warn('[EMIManager] Error loading data:', e);
      }
    };
    void fetchInit();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSaveLoan = async () => {
    const p = Number(principal.replace(/[^0-9.]/g, ''));
    if (!p || p <= 0 || !loanName.trim()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const r = Number(interestRate.replace(/[^0-9.]/g, '')) || 10.5;
    const t = Number(tenureMonths.replace(/[^0-9.]/g, '')) || 12;
    const emiCalc = calculateEMI(p, r, t);

    await saveEmiV2({
      loanName: loanName.trim(),
      loanType,
      obligationType,
      principalAmount: p,
      outstandingPrincipal: p,
      interestRate: r,
      tenureMonths: t,
      emiAmount: emiCalc.monthlyEMI,
      lenderName: lender.trim() || 'Bank',
      dueDayOfMonth: Math.min(31, Math.max(1, Number(dueDay) || 5)),
      startDate: new Date().toISOString().substring(0, 10),
      monthsPaid: 0,
      isActive: true,
    });

    setLoanName('');
    setPrincipal('');
    setLender('');
    setIsAddModalOpen(false);
    await loadData();
  };

  const handleDelete = async (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await deleteEmiV2(id);
    await syncBillReminderNotifications();
    await loadData();
  };

  const simPrincipal = Number(calcPrincipal.replace(/[^0-9.]/g, '')) || 0;
  const simRate = Number(calcRate.replace(/[^0-9.]/g, '')) || 0;
  const simTenure = Number(calcTenure.replace(/[^0-9.]/g, '')) || 1;
  const calcResult = calculateEMI(simPrincipal, simRate, simTenure);

  const extraPay = Number(calcExtraPrepay.replace(/[^0-9.]/g, '')) || 0;
  let prepayMonthsSaved = 0;
  let prepayInterestSaved = 0;
  if (extraPay > 0 && simPrincipal > 0 && calcResult.monthlyEMI > 0) {
    const r = simRate / 12 / 100;
    let bal = simPrincipal;
    let months = 0;
    let interestPaid = 0;
    while (bal > 0.5 && months < simTenure * 2) {
      const mInt = bal * r;
      interestPaid += mInt;
      const principalPay = Math.min(bal, calcResult.monthlyEMI + extraPay - mInt);
      if (principalPay <= 0) break;
      bal -= principalPay;
      months++;
    }
    prepayMonthsSaved = Math.max(0, simTenure - months);
    prepayInterestSaved = Math.max(0, Math.round(calcResult.totalInterest - interestPaid));
  }

  const statusColor = safety.status === 'safe' ? '#00E699' : safety.status === 'moderate' ? '#F59E0B' : '#F43F5E';
  const totalMonthlyEMI = emis.reduce((sum, e) => sum + e.emiAmount, 0);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* 40% DTI Safety Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.badgeRow}>
          <Text style={styles.heroTag}>DEBT-TO-INCOME (DTI) SAFETY ENGINE</Text>
          <View style={[styles.statusBadge, { borderColor: `${statusColor}40`, backgroundColor: `${statusColor}20` }]}>
            <Text style={[styles.statusBadgeText, { color: statusColor }]}>{safety.status.toUpperCase()}</Text>
          </View>
        </View>

        <Text style={[styles.heroTotal, { color: statusColor }]}>
          {currencySymbol}
          {totalMonthlyEMI.toLocaleString()}/mo
        </Text>
        <Text style={styles.heroSub}>
          {safety.percentage}% of household income committed to EMIs (Safe cap: 40%)
        </Text>

        {/* Progress Bar for DTI */}
        <View style={styles.dtiTrack}>
          <View
            style={[
              styles.dtiFill,
              {
                width: `${Math.min(100, (safety.percentage / 50) * 100)}%`,
                backgroundColor: statusColor,
              },
            ]}
          />
        </View>

        <View style={styles.dtiMetricsRow}>
          <Text style={styles.dtiCapText}>
            Max Safe EMI: {currencySymbol}
            {safety.maxSafeEMI.toLocaleString()}
          </Text>
          <Text style={[styles.dtiCapText, { color: safety.remainingCapacity > 0 ? '#00E699' : '#F43F5E' }]}>
            Remaining Capacity: {currencySymbol}
            {safety.remainingCapacity.toLocaleString()}
          </Text>
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.addLoanBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setIsAddModalOpen(true);
          }}
        >
          <MaterialCommunityIcons name="credit-card-plus" size={18} color={theme.primaryText}/>
          <Text style={styles.addLoanBtnText}>+ Add Loan / EMI</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.calcBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setIsCalcOpen(true);
          }}
        >
          <MaterialCommunityIcons name="calculator" size={18} color={theme.info}/>
          <Text style={styles.calcBtnText}>Affordability Simulator</Text>
        </TouchableOpacity>
      </View>

      {/* Active Loans List + Snowball vs Avalanche Order */}
      {emis.length >= 2 && (
        <View style={[styles.heroCard, { alignItems: 'flex-start', marginBottom: 14 }]}>
          <Text style={styles.heroTag}>DEBT PAYOFF STRATEGY (AVALANCHE VS SNOWBALL)</Text>
          <Text style={[styles.heroSub, { textAlign: 'left', marginTop: 6, marginBottom: 4 }]}>
            • Avalanche Order: {[...emis].sort((a, b) => b.interestRate - a.interestRate).map((x) => `${x.loanName} (${x.interestRate}%)`).join(' → ')}
          </Text>
          <Text style={[styles.heroSub, { textAlign: 'left', marginBottom: 0 }]}>
            • Snowball Order: {[...emis].sort((a, b) => a.outstandingPrincipal - b.outstandingPrincipal).map((x) => `${x.loanName} (${currencySymbol}${Math.round(x.outstandingPrincipal).toLocaleString()})`).join(' → ')}
          </Text>
        </View>
      )}

      {/* Active Loans List */}
      <Text style={styles.sectionHeader}>ACTIVE DEBT OBLIGATIONS ({emis.length})</Text>

      {emis.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons name="shield-check" size={42} color={theme.primary}/>
          <Text style={styles.emptyTitle}>Zero Debt Detected</Text>
          <Text style={styles.emptySub}>You have 100% borrowing headroom with no active monthly EMI burdens.</Text>
        </View>
      ) : (
        emis.map((e) => {
          const typeMeta = LOAN_TYPES.find((t) => t.id === e.loanType) || { label: 'Loan', icon: '📑' };
          const progressPct = e.tenureMonths > 0 ? Math.round((e.monthsPaid / e.tenureMonths) * 100) : 0;

          return (
            <View key={e.id} style={styles.loanCard}>
              <View style={styles.loanCardTop}>
                <View style={styles.loanIconBox}>
                  <Text style={{ fontSize: 18 }}>{typeMeta.icon}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.loanTitle}>{e.loanName}</Text>
                  <Text style={styles.loanMeta}>
                    {e.lenderName || 'Bank'} • Due on {e.dueDayOfMonth}th • {e.interestRate}% APR
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.loanEMI}>
                    {currencySymbol}
                    {e.emiAmount.toLocaleString()}
                  </Text>
                  <Text style={styles.loanEMISub}>/month</Text>
                </View>
              </View>

              {/* Progress and Tenure Bar */}
              <View style={styles.loanProgressWrap}>
                <View style={styles.loanProgressBarBg}>
                  <View style={[styles.loanProgressBarFill, { width: `${progressPct}%` }]} />
                </View>
                <View style={styles.loanProgressTextRow}>
                  <Text style={styles.loanProgressText}>
                    Paid {e.monthsPaid} of {e.tenureMonths} mos ({progressPct}%)
                  </Text>
                  <Text style={styles.loanOutstandingText}>
                    Balance: {currencySymbol}
                    {e.outstandingPrincipal.toLocaleString()}
                  </Text>
                </View>
                {e.isActive && e.outstandingPrincipal > 0 && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                    <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
                      Est. Monthly Int: {currencySymbol}{Math.round((e.outstandingPrincipal * e.interestRate) / 12 / 100).toLocaleString()}
                    </Text>
                    <TouchableOpacity
                      style={{
                        backgroundColor: 'rgba(0,230,153,0.16)',
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: 'rgba(0,230,153,0.35)',
                      }}
                      onPress={() => {
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        void recordEmiPayment(e.id).then(() => loadData());
                      }}
                    >
                      <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '800' }}>Log EMI Paid</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {(e.repaymentHistory || []).length > 0 && (
                  <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: theme.cardBorder }}>
                    <Text style={{ color: theme.textMuted, fontSize: 10, fontWeight: '800', marginBottom: 2 }}>
                      RECENT PAYMENTS
                    </Text>
                    {(e.repaymentHistory || []).slice(0, 3).map((hp) => (
                      <Text key={hp.id} style={{ color: theme.textSecondary, fontSize: 10.5 }}>
                        {hp.date}: {currencySymbol}{hp.amount.toLocaleString()} (Prin {currencySymbol}{hp.principalPortion.toLocaleString()} / Int {currencySymbol}{hp.interestPortion.toLocaleString()})
                      </Text>
                    ))}
                  </View>
                )}
              </View>

              <TouchableOpacity style={styles.delBtn} onPress={() => handleDelete(e.id)}>
                <Ionicons name="trash-outline" size={16} color={theme.textMuted}/>
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {/* Add Loan Modal */}
      <Modal visible={isAddModalOpen} animationType="slide" transparent onRequestClose={() => setIsAddModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Loan / Consumer EMI</Text>
              <TouchableOpacity onPress={() => setIsAddModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textSecondary}/>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Loan / Obligation Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. iPhone 16 Pro No-Cost EMI, HDFC Home Loan"
                placeholderTextColor={theme.textMuted}value={loanName}
                onChangeText={setLoanName}
              />

              <Text style={styles.inputLabel}>Obligation Type</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                {([
                  { id: 'term_loan', label: 'Bank Loan' },
                  { id: 'consumer_emi', label: 'No-Cost EMI' },
                  { id: 'borrowed_personal', label: 'Family / Friend' },
                ] as const).map((ot) => (
                  <TouchableOpacity
                    key={ot.id}
                    onPress={() => setObligationType(ot.id)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 8,
                      backgroundColor: obligationType === ot.id ? 'rgba(56,189,248,0.2)' : '#070A11',
                      borderWidth: 1,
                      borderColor: obligationType === ot.id ? '#38BDF8' : 'rgba(255,255,255,0.08)',
                    }}
                  >
                    <Text style={{ color: obligationType === ot.id ? '#38BDF8' : '#94A3B8', fontSize: 11, fontWeight: '700' }}>
                      {ot.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Principal Loan Amount</Text>
              <TextInput
                style={styles.input}
                placeholder="₹ 120000"
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={principal}
                onChangeText={setPrincipal}
              />

              <View style={styles.formRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.inputLabel}>Interest Rate (% p.a.)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="10.5"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={interestRate}
                    onChangeText={setInterestRate}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Tenure (Months)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="12"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={tenureMonths}
                    onChangeText={setTenureMonths}
                  />
                </View>
              </View>

              <View style={styles.formRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.inputLabel}>Lender / Financial Inst.</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. HDFC Bank, Bajaj Finserv"
                    placeholderTextColor={theme.textMuted}value={lender}
                    onChangeText={setLender}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Due Day of Month</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="5"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={dueDay}
                    onChangeText={setDueDay}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Loan Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.typeScroll}>
                {LOAN_TYPES.map((t) => {
                  const active = loanType === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[styles.typeChip, active && styles.typeChipActive]}
                      onPress={() => setLoanType(t.id)}
                    >
                      <Text style={{ fontSize: 13 }}>{t.icon}</Text>
                      <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>{t.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TouchableOpacity style={styles.submitBtn} onPress={handleSaveLoan}>
                <Text style={styles.submitBtnText}>Confirm & Add Loan</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Affordability Simulator Modal */}
      <Modal visible={isCalcOpen} animationType="slide" transparent onRequestClose={() => setIsCalcOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>EMI Affordability Simulator</Text>
              <TouchableOpacity onPress={() => setIsCalcOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textSecondary}/>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Planned Loan Amount</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={calcPrincipal}
                onChangeText={setCalcPrincipal}
              />

              <View style={styles.formRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.inputLabel}>Interest Rate (% p.a.)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={calcRate}
                    onChangeText={setCalcRate}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Tenure (Months)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={calcTenure}
                    onChangeText={setCalcTenure}
                  />
                </View>
              </View>

              <View style={{ marginBottom: 10 }}>
                <Text style={styles.inputLabel}>Extra Monthly Prepayment ({currencySymbol})</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={theme.textMuted}value={calcExtraPrepay}
                  onChangeText={setCalcExtraPrepay}
                />
              </View>

              {/* Simulation Result Box */}
              <View style={styles.simCard}>
                <Text style={styles.simLabel}>CALCULATED MONTHLY EMI</Text>
                <Text style={styles.simEMI}>
                  {currencySymbol}
                  {calcResult.monthlyEMI.toLocaleString()}
                </Text>

                <View style={styles.simRow}>
                  <Text style={styles.simMeta}>Total Interest Payable</Text>
                  <Text style={[styles.simMetaVal, { color: theme.danger }]}>
                    {currencySymbol}
                    {calcResult.totalInterest.toLocaleString()}
                  </Text>
                </View>

                <View style={styles.simRow}>
                  <Text style={styles.simMeta}>Total Repayment</Text>
                  <Text style={styles.simMetaVal}>
                    {currencySymbol}
                    {calcResult.totalPayable.toLocaleString()}
                  </Text>
                </View>

                {extraPay > 0 && (
                  <View style={styles.simRow}>
                    <Text style={[styles.simMeta, { color: theme.info }]}>
                      Prepay Impact ({prepayMonthsSaved} mos faster)
                    </Text>
                    <Text style={[styles.simMetaVal, { color: theme.success }]}>
                      Save {currencySymbol}
                      {prepayInterestSaved.toLocaleString()}
                    </Text>
                  </View>
                )}

                <View style={[styles.simSafetyBanner, { borderColor: calcResult.monthlyEMI <= safety.remainingCapacity ? '#00E69940' : '#F43F5E40' }]}>
                  <MaterialCommunityIcons
                    name={calcResult.monthlyEMI <= safety.remainingCapacity ? 'check-circle' : 'alert-circle'}
                    size={18}
                    color={calcResult.monthlyEMI <= safety.remainingCapacity ? '#00E699' : '#F43F5E'}
                  />
                  <Text style={styles.simSafetyText}>
                    {calcResult.monthlyEMI <= safety.remainingCapacity
                      ? 'Within your 40% DTI safe borrowing headroom.'
                      : 'WARNING: This EMI will breach your 40% safe DTI ceiling!'}
                  </Text>
                </View>
              </View>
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
  heroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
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
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  heroTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 0.8,
  },
  statusBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  heroTotal: {
    fontSize: 32,
    fontWeight: '900',
    marginTop: 8,
  },
  heroSub: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 3,
    textAlign: 'center',
  },
  dtiTrack: {
    width: '100%',
    height: 8,
    backgroundColor: theme.bg,
    borderRadius: 4,
    marginTop: 14,
    overflow: 'hidden',
  },
  dtiFill: {
    height: '100%',
    borderRadius: 4,
  },
  dtiMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 8,
  },
  dtiCapText: {
    fontSize: 10,
    color: theme.textMuted,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  addLoanBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 12,
    gap: 6,
  },
  addLoanBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.bg,
  },
  calcBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.surface,
    borderRadius: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#38BDF840',
    gap: 6,
  },
  calcBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.info,
  },
  sectionHeader: {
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
  loanCard: {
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
  loanCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loanIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#38BDF820',
    borderWidth: 1,
    borderColor: '#38BDF840',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loanTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  loanMeta: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  loanEMI: {
    fontSize: 16,
    fontWeight: '900',
    color: theme.danger,
  },
  loanEMISub: {
    fontSize: 10,
    color: theme.textMuted,
  },
  loanProgressWrap: {
    marginTop: 12,
  },
  loanProgressBarBg: {
    height: 6,
    backgroundColor: theme.bg,
    borderRadius: 3,
    overflow: 'hidden',
  },
  loanProgressBarFill: {
    height: '100%',
    backgroundColor: theme.primary,
    borderRadius: 3,
  },
  loanProgressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  loanProgressText: {
    fontSize: 10,
    color: theme.textMuted,
  },
  loanOutstandingText: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  delBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    padding: 6,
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
    borderColor: theme.info,
    backgroundColor: '#38BDF820',
  },
  typeChipText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  typeChipTextActive: {
    color: theme.info,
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
  simCard: {
    backgroundColor: theme.bg,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    alignItems: 'center',
    marginVertical: 10,
  },
  simLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 0.8,
  },
  simEMI: {
    fontSize: 28,
    fontWeight: '900',
    color: theme.primary,
    marginTop: 4,
    marginBottom: 12,
  },
  simRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingVertical: 4,
  },
  simMeta: {
    fontSize: 12,
    color: theme.textSecondary,
  },
  simMetaVal: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  simSafetyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
    borderWidth: 1,
    width: '100%',
  },
  simSafetyText: {
    fontSize: 11,
    color: theme.textSecondary,
    flex: 1,
  },
});
