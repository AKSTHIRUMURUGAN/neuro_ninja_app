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
  getSalariesV2,
  saveSalaryV2,
  deleteSalaryV2,
  getCombinedHouseholdIncome,
  getFreelanceInvoices,
  saveFreelanceInvoice,
  markFreelanceInvoicePaid,
  deleteFreelanceInvoice,
  getEmisV2,
  getBillReminders,
} from '../../services/finance/finance-service';
import { SalaryProfile, FreelanceInvoice } from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface SalaryManagerViewProps {
  currencySymbol: string;
}

export function SalaryManagerView({ currencySymbol }: SalaryManagerViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [profiles, setProfiles] = useState<SalaryProfile[]>([]);
  const [household, setHousehold] = useState<{
    totalGross: number;
    totalInHand: number;
    totalDeductions: number;
    totalSideIncome: number;
    effectiveTotalMonthlyIncome: number;
  }>({
    totalGross: 0,
    totalInHand: 0,
    totalDeductions: 0,
    totalSideIncome: 0,
    effectiveTotalMonthlyIncome: 0,
  });

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<FreelanceInvoice[]>([]);
  const [fixedOutflow, setFixedOutflow] = useState(0);
  const [allocPreset, setAllocPreset] = useState<'50_30_20' | '40_30_30' | '60_20_20'>('50_30_20');

  // Add / Edit Invoice Modal
  const [isInvModalOpen, setIsInvModalOpen] = useState(false);
  const [clientName, setClientName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [invAmount, setInvAmount] = useState('');
  const [invDueDate, setInvDueDate] = useState('');

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [gross, setGross] = useState('');
  const [sideIncome, setSideIncome] = useState('');
  const [payDay, setPayDay] = useState('1');
  const [pf, setPf] = useState('1800');
  const [pt, setPt] = useState('200');
  const [tds, setTds] = useState('0');
  const [insurance, setInsurance] = useState('0');

  const loadSalaries = async () => {
    try {
      const [list, hh, invs, loans, bills] = await Promise.all([
        getSalariesV2(),
        getCombinedHouseholdIncome(),
        getFreelanceInvoices(),
        getEmisV2(),
        getBillReminders(),
      ]);
      setProfiles(list);
      setHousehold(hh);
      setInvoices(invs);
      const emiSum = loans.filter((l) => l.isActive && l.outstandingPrincipal > 0).reduce((s, l) => s + l.emiAmount, 0);
      const billSum = bills.filter((b) => b.enabled && b.subscriptionStatus !== 'cancelled').reduce((s, b) => s + b.amount, 0);
      setFixedOutflow(emiSum + billSum);
      if (list.length > 0 && !expandedId) {
        setExpandedId(list[0].id);
      }
    } catch (e) {
      console.warn('[SalaryManager] Error loading salaries:', e);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const fetchInit = async () => {
      try {
        const [list, hh, invs, loans, bills] = await Promise.all([
          getSalariesV2(),
          getCombinedHouseholdIncome(),
          getFreelanceInvoices(),
          getEmisV2(),
          getBillReminders(),
        ]);
        if (isMounted) {
          setProfiles(list);
          setHousehold(hh);
          setInvoices(invs);
          const emiSum = loans.filter((l) => l.isActive && l.outstandingPrincipal > 0).reduce((s, l) => s + l.emiAmount, 0);
          const billSum = bills.filter((b) => b.enabled && b.subscriptionStatus !== 'cancelled').reduce((s, b) => s + b.amount, 0);
          setFixedOutflow(emiSum + billSum);
          if (list.length > 0 && !expandedId) {
            setExpandedId(list[0].id);
          }
        }
      } catch (e) {
        console.warn('[SalaryManager] Error loading salaries:', e);
      }
    };
    void fetchInit();
    return () => {
      isMounted = false;
    };
  }, [expandedId]);

  const handleSaveInvoice = async () => {
    const amt = Number(invAmount.replace(/[^0-9.]/g, ''));
    if (!amt || amt <= 0 || !clientName.trim()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await saveFreelanceInvoice({
      clientName: clientName.trim(),
      projectTitle: projectTitle.trim() || 'Retainer / Project',
      amount: amt,
      dueDate: invDueDate.trim() || new Date().toISOString().substring(0, 10),
      status: 'pending',
    });
    setClientName('');
    setProjectTitle('');
    setInvAmount('');
    setInvDueDate('');
    setIsInvModalOpen(false);
    await loadSalaries();
  };

  const handleSaveSalary = async () => {
    const grossNum = Number(gross.replace(/[^0-9.]/g, ''));
    if (!grossNum || grossNum <= 0 || !name.trim()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const sideNum = Number(sideIncome.replace(/[^0-9.]/g, '')) || 0;
    const pfNum = Number(pf.replace(/[^0-9.]/g, '')) || 0;
    const ptNum = Number(pt.replace(/[^0-9.]/g, '')) || 0;
    const tdsNum = Number(tds.replace(/[^0-9.]/g, '')) || 0;
    const insNum = Number(insurance.replace(/[^0-9.]/g, '')) || 0;

    await saveSalaryV2({
      memberName: name.trim(),
      monthlyGross: grossNum,
      sideIncome: sideNum,
      payDate: Math.min(31, Math.max(1, Number(payDay) || 1)),
      deductions: {
        pf: pfNum,
        pt: ptNum,
        tds: tdsNum,
        insurance: insNum,
        other: 0,
      },
    });

    setName('');
    setGross('');
    setSideIncome('');
    setIsModalOpen(false);
    await loadSalaries();
  };

  const handleDelete = async (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await deleteSalaryV2(id);
    await loadSalaries();
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Household Summary Card */}
      <View style={styles.heroCard}>
        <Text style={styles.heroTag}>COMBINED HOUSEHOLD MONTHLY INFLOW</Text>
        <Text style={[styles.heroTotal, { color: theme.primary }]}>
          {currencySymbol}
          {household.effectiveTotalMonthlyIncome.toLocaleString()}
        </Text>
        <Text style={styles.heroSub}>Net In-Hand plus verified Side Incomes</Text>

        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>TOTAL GROSS</Text>
            <Text style={styles.metricValue}>
              {currencySymbol}
              {household.totalGross.toLocaleString()}
            </Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>DEDUCTIONS (TAX+PF)</Text>
            <Text style={[styles.metricValue, { color: theme.danger }]}>
              -{currencySymbol}
              {household.totalDeductions.toLocaleString()}
            </Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>SIDE INCOMES</Text>
            <Text style={[styles.metricValue, { color: theme.info }]}>
              +{currencySymbol}
              {household.totalSideIncome.toLocaleString()}
            </Text>
          </View>
        </View>
      </View>

      {/* Add Earner Action */}
      <TouchableOpacity
        style={styles.addBtn}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setIsModalOpen(true);
        }}
      >
        <MaterialCommunityIcons name="account-cash" size={20} color={theme.primaryText}/>
        <Text style={styles.addBtnText}>+ Add Earner / Salary Profile</Text>
      </TouchableOpacity>

      {/* Earners Profiles List */}
      <Text style={styles.sectionHeader}>REGISTERED EARNERS ({profiles.length})</Text>

      {profiles.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons name="wallet-giftcard" size={42} color={theme.textMuted}/>
          <Text style={styles.emptyTitle}>No Salary Profiles Added</Text>
          <Text style={styles.emptySub}>Add salary and freelance profiles to track multi-income households.</Text>
        </View>
      ) : (
        profiles.map((p) => {
          const isExp = expandedId === p.id;

          return (
            <View key={p.id} style={styles.salaryCard}>
              <TouchableOpacity
                style={styles.cardHeader}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setExpandedId(isExp ? null : p.id);
                }}
              >
                <View style={styles.avatarCircle}>
                  <Text style={{ fontSize: 18 }}>💼</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.earnerName}>{p.memberName}</Text>
                  <Text style={styles.payDayText}>
                    Pay Day: {p.payDate}th of month • In-Hand: {currencySymbol}
                    {p.inHandSalary.toLocaleString()}
                  </Text>
                </View>
                <Ionicons name={isExp ? 'chevron-up' : 'chevron-down'} size={20} color={theme.textSecondary}/>
              </TouchableOpacity>

              {/* Expandable Pay Slip */}
              {isExp && (
                <View style={styles.slipBody}>
                  <View style={styles.slipHeader}>
                    <Text style={styles.slipTitle}>ESTIMATED PAY SLIP BREAKDOWN</Text>
                    <TouchableOpacity onPress={() => handleDelete(p.id)}>
                      <Ionicons name="trash-outline" size={16} color={theme.danger}/>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.slipRow}>
                    <Text style={styles.slipLabel}>Basic Pay</Text>
                    <Text style={styles.slipVal}>
                      {currencySymbol}
                      {p.basicPay.toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.slipRow}>
                    <Text style={styles.slipLabel}>House Rent Allowance (HRA)</Text>
                    <Text style={styles.slipVal}>
                      {currencySymbol}
                      {p.hra.toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.slipRow}>
                    <Text style={styles.slipLabel}>Special / Other Allowances</Text>
                    <Text style={styles.slipVal}>
                      {currencySymbol}
                      {p.specialAllowance.toLocaleString()}
                    </Text>
                  </View>

                  <View style={styles.slipDivider} />

                  <View style={styles.slipRow}>
                    <Text style={[styles.slipLabel, { color: theme.danger }]}>Provident Fund (PF)</Text>
                    <Text style={[styles.slipVal, { color: theme.danger }]}>
                      -{currencySymbol}
                      {(p.deductions.pf || 0).toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.slipRow}>
                    <Text style={[styles.slipLabel, { color: theme.danger }]}>Professional Tax (PT)</Text>
                    <Text style={[styles.slipVal, { color: theme.danger }]}>
                      -{currencySymbol}
                      {(p.deductions.pt || 0).toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.slipRow}>
                    <Text style={[styles.slipLabel, { color: theme.danger }]}>Income Tax (TDS)</Text>
                    <Text style={[styles.slipVal, { color: theme.danger }]}>
                      -{currencySymbol}
                      {(p.deductions.tds || 0).toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.slipRow}>
                    <Text style={[styles.slipLabel, { color: theme.danger }]}>Health Insurance</Text>
                    <Text style={[styles.slipVal, { color: theme.danger }]}>
                      -{currencySymbol}
                      {(p.deductions.insurance || 0).toLocaleString()}
                    </Text>
                  </View>

                  <View style={styles.slipDivider} />

                  <View style={styles.slipRowTotal}>
                    <Text style={styles.totalLabel}>NET IN-HAND TAKE HOME</Text>
                    <Text style={styles.totalVal}>
                      {currencySymbol}
                      {p.inHandSalary.toLocaleString()}
                    </Text>
                  </View>

                  {p.sideIncome > 0 && (
                    <View style={[styles.slipRow, { marginTop: 6 }]}>
                      <Text style={[styles.slipLabel, { color: theme.info }]}>+ Moonlighting / Side Income</Text>
                      <Text style={[styles.slipVal, { color: theme.info, fontWeight: '800' }]}>
                        +{currencySymbol}
                        {p.sideIncome.toLocaleString()}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          );
        })
      )}

      {/* Payday Auto-Allocator */}
      <View style={styles.premiumCard}>
        <View style={styles.premiumHeader}>
          <View>
            <Text style={styles.premiumTag}>PAYDAY AUTO-ALLOCATOR</Text>
            <Text style={styles.premiumTitle}>Salary Split Blueprint</Text>
          </View>
          <View style={styles.presetRow}>
            {([
              { id: '50_30_20', label: '50/30/20' },
              { id: '40_30_30', label: '40/30/30' },
              { id: '60_20_20', label: '60/20/20' },
            ] as const).map((p) => (
              <TouchableOpacity
                key={p.id}
                style={[styles.presetPill, allocPreset === p.id && styles.presetPillActive]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setAllocPreset(p.id);
                }}
              >
                <Text style={[styles.presetText, allocPreset === p.id && styles.presetTextActive]}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        {(() => {
          const base = household.effectiveTotalMonthlyIncome;
          const [needsPct, wantsPct, savePct] =
            allocPreset === '40_30_30' ? [40, 30, 30] : allocPreset === '60_20_20' ? [60, 20, 20] : [50, 30, 20];
          const needsAmt = Math.round((base * needsPct) / 100);
          const saveAmt = Math.round((base * savePct) / 100);
          const wantsAmt = Math.max(0, base - needsAmt - saveAmt);
          const afterFixed = Math.max(0, base - fixedOutflow - saveAmt);
          const dailySafe = Math.round(afterFixed / 30);
          return (
            <View style={{ gap: 8, marginTop: 10 }}>
              <View style={styles.allocRow}>
                <Text style={styles.allocLabel}>Needs & Bills ({needsPct}%)</Text>
                <Text style={styles.allocVal}>{currencySymbol}{needsAmt.toLocaleString()}</Text>
              </View>
              <View style={styles.allocRow}>
                <Text style={styles.allocLabel}>Goals & SIPs ({savePct}%)</Text>
                <Text style={[styles.allocVal, { color: theme.success }]}>{currencySymbol}{saveAmt.toLocaleString()}</Text>
              </View>
              <View style={styles.allocRow}>
                <Text style={styles.allocLabel}>Lifestyle & Wants ({wantsPct}%)</Text>
                <Text style={[styles.allocVal, { color: theme.info }]}>{currencySymbol}{wantsAmt.toLocaleString()}</Text>
              </View>
              <View style={styles.allocHighlight}>
                <Text style={styles.allocHighlightText}>
                  After {currencySymbol}{Math.round(fixedOutflow).toLocaleString()} EMIs/Bills & {savePct}% savings, safe daily spend is{' '}
                  <Text style={{ color: theme.primary, fontWeight: '900' }}>{currencySymbol}{dailySafe.toLocaleString()}/day</Text>
                </Text>
              </View>
            </View>
          );
        })()}
      </View>

      {/* Freelance & Irregular Income Tracker */}
      <View style={styles.premiumCard}>
        <View style={styles.premiumHeader}>
          <View>
            <Text style={[styles.premiumTag, { color: theme.info }]}>FREELANCE & INVOICES</Text>
            <Text style={styles.premiumTitle}>
              Pending: {currencySymbol}
              {invoices.filter((i) => i.status !== 'paid').reduce((s, i) => s + i.amount, 0).toLocaleString()}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.addInvBtn}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setIsInvModalOpen(true);
            }}
          >
            <Ionicons name="add" size={16} color={theme.primaryText}/>
            <Text style={styles.addInvText}>Invoice</Text>
          </TouchableOpacity>
        </View>

        {invoices.length === 0 ? (
          <Text style={styles.emptyInvText}>
            Track client retainers, due dates & mark paid in 1 tap (auto-logs to Business workspace).
          </Text>
        ) : (
          <View style={{ gap: 8, marginTop: 10 }}>
            {invoices.map((inv) => (
              <View key={inv.id} style={styles.invRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.invClient}>{inv.clientName}</Text>
                  <Text style={styles.invMeta}>
                    {inv.projectTitle} • Due {inv.dueDate}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={[styles.invAmt, inv.status === 'paid' && { color: theme.success }]}>
                    {currencySymbol}{inv.amount.toLocaleString()}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    {inv.status !== 'paid' ? (
                      <TouchableOpacity
                        style={styles.markPaidBtn}
                        onPress={async () => {
                          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                          await markFreelanceInvoicePaid(inv.id);
                          await loadSalaries();
                        }}
                      >
                        <Text style={styles.markPaidText}>Mark Paid</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={styles.paidBadge}>PAID</Text>
                    )}
                    <TouchableOpacity
                      onPress={async () => {
                        await deleteFreelanceInvoice(inv.id);
                        await loadSalaries();
                      }}
                    >
                      <Ionicons name="trash-outline" size={14} color={theme.textMuted}/>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Add Earner Modal */}
      <Modal visible={isModalOpen} animationType="slide" transparent onRequestClose={() => setIsModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Earner Profile</Text>
              <TouchableOpacity onPress={() => setIsModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textSecondary}/>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Earner Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Self, Spouse, Parent"
                placeholderTextColor={theme.textMuted}value={name}
                onChangeText={setName}
              />

              <Text style={styles.inputLabel}>Monthly CTC / Gross Salary</Text>
              <TextInput
                style={styles.input}
                placeholder="₹ 85000"
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={gross}
                onChangeText={setGross}
              />

              <Text style={styles.inputLabel}>Salary Credit Day of Month (1-31)</Text>
              <TextInput
                style={styles.input}
                placeholder="1"
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={payDay}
                onChangeText={setPayDay}
              />

              <Text style={styles.inputLabel}>Monthly Side Income (Freelance / Consulting)</Text>
              <TextInput
                style={styles.input}
                placeholder="₹ 0"
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={sideIncome}
                onChangeText={setSideIncome}
              />

              <Text style={styles.subTitle}>MONTHLY STATUTORY DEDUCTIONS</Text>

              <View style={styles.dedRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.dedLabel}>PF (Provident Fund)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="1800"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={pf}
                    onChangeText={setPf}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dedLabel}>PT (Professional Tax)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="200"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={pt}
                    onChangeText={setPt}
                  />
                </View>
              </View>

              <View style={styles.dedRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.dedLabel}>TDS / Income Tax</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="0"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={tds}
                    onChangeText={setTds}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dedLabel}>Health Insurance</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="0"
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={insurance}
                    onChangeText={setInsurance}
                  />
                </View>
              </View>

              <TouchableOpacity style={styles.submitBtn} onPress={handleSaveSalary}>
                <Text style={styles.submitBtnText}>Save Salary Profile</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add Freelance Invoice Modal */}
      <Modal visible={isInvModalOpen} animationType="slide" transparent onRequestClose={() => setIsInvModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Freelance Invoice</Text>
              <TouchableOpacity onPress={() => setIsInvModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textSecondary}/>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Client Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Acme Studio"
                placeholderTextColor={theme.textMuted}value={clientName}
                onChangeText={setClientName}
              />
              <Text style={styles.inputLabel}>Project / Deliverable</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. App UI Sprint"
                placeholderTextColor={theme.textMuted}value={projectTitle}
                onChangeText={setProjectTitle}
              />
              <Text style={styles.inputLabel}>Invoice Amount ({currencySymbol})</Text>
              <TextInput
                style={styles.input}
                placeholder="25000"
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={invAmount}
                onChangeText={setInvAmount}
              />
              <Text style={styles.inputLabel}>Due Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                placeholder="2026-12-31"
                placeholderTextColor={theme.textMuted}value={invDueDate}
                onChangeText={setInvDueDate}
              />
              <TouchableOpacity style={styles.submitBtn} onPress={handleSaveInvoice}>
                <Text style={styles.submitBtnText}>Save Invoice</Text>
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
  heroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 20,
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
  heroTag: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1,
  },
  heroTotal: {
    fontSize: 34,
    fontWeight: '900',
    marginTop: 6,
  },
  heroSub: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  metricsRow: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: theme.bg,
    borderRadius: 14,
    paddingVertical: 12,
    marginTop: 16,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    backgroundColor: theme.cardBorder,
  },
  metricLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 0.8,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 4,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    marginBottom: 18,
    gap: 8,
  },
  addBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.bg,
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
  salaryCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    overflow: 'hidden',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#38BDF820',
    borderWidth: 1,
    borderColor: '#38BDF840',
    alignItems: 'center',
    justifyContent: 'center',
  },
  earnerName: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  payDayText: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  slipBody: {
    backgroundColor: theme.bg,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
  },
  slipHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  slipTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.info,
    letterSpacing: 0.8,
  },
  slipRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  slipLabel: {
    fontSize: 12,
    color: theme.textSecondary,
  },
  slipVal: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  slipDivider: {
    height: 1,
    backgroundColor: theme.cardBorder,
    marginVertical: 8,
  },
  slipRowTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  totalLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.primary,
  },
  totalVal: {
    fontSize: 15,
    fontWeight: '900',
    color: theme.primary,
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
    maxHeight: '90%',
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
  subTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.danger,
    letterSpacing: 0.8,
    marginTop: 6,
    marginBottom: 8,
  },
  dedRow: {
    flexDirection: 'row',
  },
  dedLabel: {
    fontSize: 10,
    color: theme.textMuted,
    marginBottom: 4,
    fontWeight: '600',
  },
  submitBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.bg,
  },
  premiumCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    marginTop: 14,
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
  premiumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  premiumTag: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 0.8,
  },
  premiumTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 2,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
  },
  presetPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  presetPillActive: {
    backgroundColor: 'rgba(0, 230, 153, 0.16)',
    borderColor: theme.primary,
  },
  presetText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  presetTextActive: {
    color: theme.primary,
  },
  allocRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  allocLabel: {
    fontSize: 13,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  allocVal: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  allocHighlight: {
    backgroundColor: theme.primarySoft,
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.2)',
  },
  allocHighlightText: {
    fontSize: 12,
    color: theme.textSecondary,
    lineHeight: 17,
  },
  addInvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.info,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  addInvText: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.bg,
  },
  emptyInvText: {
    fontSize: 12,
    color: theme.textMuted,
    marginTop: 10,
    lineHeight: 17,
  },
  invRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  invClient: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  invMeta: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  invAmt: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  markPaidBtn: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  markPaidText: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.primary,
  },
  paidBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.primary,
  },
});
