import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  deleteBillReminder,
  detectRecurringBills,
  getBillReminders,
  getSpendAnomalies,
  markBillReminderPaid,
  saveBillReminder,
} from '../../services/finance/finance-service';
import { syncBillReminderNotifications } from '../../services/finance/bill-reminder-service';
import type { BillReminder, RecurringBill } from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const BILL_CATEGORIES: { id: BillReminder['category']; label: string }[] = [
  { id: 'rent', label: 'House Rent' },
  { id: 'emi', label: 'EMI' },
  { id: 'recharge', label: 'Recharge / WiFi' },
  { id: 'credit_card', label: 'Credit Card' },
  { id: 'utility', label: 'Utility' },
  { id: 'ott', label: 'OTT / Apps' },
  { id: 'education', label: 'School / College Fees' },
  { id: 'other', label: 'Other' },
];

export interface RecurringBillsViewProps {
  currencySymbol: string;
}

export function RecurringBillsView({ currencySymbol }: RecurringBillsViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [reminders, setReminders] = useState<BillReminder[]>([]);
  const [anomalies, setAnomalies] = useState<
    { category: string; currentWeek: number; baselineWeekly: number; ratio: number }[]
  >([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('5');
  const [category, setCategory] = useState<BillReminder['category']>('rent');
  const [isTrial, setIsTrial] = useState(false);
  const [trialEndDate, setTrialEndDate] = useState('');

  const refresh = async () => {
    const [b, r, a] = await Promise.all([
      detectRecurringBills(),
      getBillReminders(),
      getSpendAnomalies(),
    ]);
    setBills(b);
    setReminders(r);
    setAnomalies(a);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const [b, r, a] = await Promise.all([
        detectRecurringBills(),
        getBillReminders(),
        getSpendAnomalies(),
      ]);
      if (!active) return;
      setBills(b);
      setReminders(r);
      setAnomalies(a);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAddReminder = async () => {
    if (!name.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveBillReminder({
      name: name.trim(),
      category,
      amount: Number(amount) || 0,
      dueDay: Math.min(28, Math.max(1, Number(dueDay) || 5)),
      isTrial,
      trialEndDate: isTrial && trialEndDate.trim() ? trialEndDate.trim() : undefined,
      subscriptionStatus: 'active',
    });
    await syncBillReminderNotifications();
    setName('');
    setAmount('');
    setDueDay('5');
    setIsTrial(false);
    setTrialEndDate('');
    setShowAddModal(false);
    await refresh();
  };

  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlyBurn =
    bills.filter((b) => b.cadenceDays <= 35).reduce((sum, b) => sum + b.amount, 0) +
    reminders.reduce((sum, r) => sum + r.amount, 0);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      <View style={styles.hero}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLabel}>MONTHLY BILLS &amp; REMINDERS</Text>
            <Text style={styles.heroValue}>
              {currencySymbol}
              {monthlyBurn.toLocaleString()}
            </Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddModal(true)}>
            <Ionicons name="notifications-outline" size={16} color={theme.primaryText}/>
            <Text style={styles.addBtnText}>Add Bill</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.heroSub}>
          Sends push alerts 2 days before &amp; on due day (9 AM) for EMI, Rent, Recharge &amp; Cards so there are zero late fees.
        </Text>
      </View>

      {/* Scheduled Bill Reminders */}
      <Text style={styles.sectionTitle}>BILL REMINDERS ({reminders.length})</Text>
      {reminders.length === 0 ? (
        <View style={[styles.emptyCard, { marginBottom: 14 }]}>
          <MaterialCommunityIcons name="bell-ring-outline" size={28} color={theme.info}/>
          <Text style={styles.emptyTitle}>No Manual Bill Reminders Yet</Text>
          <Text style={styles.emptySub}>
            Tap &quot;Add Bill&quot; for House Rent, Mobile Recharge, or EMI/Card reminders (active EMIs &amp; Credit Cards also auto-schedule).
          </Text>
        </View>
      ) : (
        reminders.map((r) => {
          const paidThisMonth = r.lastPaidMonth === currentMonth;
          return (
            <View key={r.id} style={styles.billCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.billMerchant}>
                  {r.name} {r.isTrial ? `• FREE TRIAL${r.trialEndDate ? ` (Ends ${r.trialEndDate})` : ''}` : ''}
                </Text>
                <Text style={styles.billMeta}>
                  {r.category.toUpperCase()} • Due day {r.dueDay} • {(r.subscriptionStatus || 'active').toUpperCase()} •{' '}
                  {paidThisMonth ? '✅ Paid' : '⏰ Active'}
                  {r.priceHistory && r.priceHistory.length >= 2 && r.priceHistory[r.priceHistory.length - 1] > r.priceHistory[r.priceHistory.length - 2]
                    ? ` • ⚠ Price Up (${currencySymbol}${r.priceHistory[r.priceHistory.length - 2]}→${currencySymbol}${r.priceHistory[r.priceHistory.length - 1]})`
                    : ''}
                  {r.subscriptionStatus === 'paused' ? ' • Review Unused' : ''}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                  {(['active', 'paused', 'cancelled'] as const).map((st) => (
                    <TouchableOpacity
                      key={st}
                      onPress={() => {
                        void saveBillReminder({ ...r, subscriptionStatus: st }).then(() => refresh());
                      }}
                      style={{
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 6,
                        backgroundColor: (r.subscriptionStatus || 'active') === st ? 'rgba(56,189,248,0.2)' : '#070A11',
                      }}
                    >
                      <Text style={{ color: (r.subscriptionStatus || 'active') === st ? '#38BDF8' : '#64748B', fontSize: 10, fontWeight: '700' }}>
                        {st}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <Text style={styles.billAmount}>
                {currencySymbol}
                {r.amount.toLocaleString()}
              </Text>
              {!paidThisMonth && (
                <TouchableOpacity
                  style={styles.paidBtn}
                  onPress={() => {
                    void markBillReminderPaid(r.id)
                      .then(() => syncBillReminderNotifications())
                      .then(() => refresh());
                  }}
                >
                  <Text style={styles.paidBtnText}>Paid</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={{ marginLeft: 8 }}
                onPress={() => {
                  void deleteBillReminder(r.id)
                    .then(() => syncBillReminderNotifications())
                    .then(() => refresh());
                }}
              >
                <Ionicons name="trash-outline" size={16} color={theme.danger}/>
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {/* Spend Anomaly Alerts */}
      {anomalies.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>WEEKLY SPEND ANOMALIES</Text>
          {anomalies.map((a) => (
            <View key={a.category} style={styles.anomalyCard}>
              <MaterialCommunityIcons name="alert-decagram" size={20} color={theme.warning}/>
              <View style={{ flex: 1 }}>
                <Text style={styles.anomalyTitle}>
                  {a.category} is {a.ratio}× higher this week
                </Text>
                <Text style={styles.anomalySub}>
                  {currencySymbol}
                  {a.currentWeek.toLocaleString()} this week vs {currencySymbol}
                  {a.baselineWeekly.toLocaleString()} weekly avg
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <Text style={styles.sectionTitle}>AUTO-DETECTED RECURRING ({bills.length})</Text>
      {bills.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons name="calendar-clock" size={28} color={theme.textMuted}/>
          <Text style={styles.emptyTitle}>No Auto-Detected Patterns Yet</Text>
          <Text style={styles.emptySub}>
            Once you have 2+ monthly or annual charges from the same merchant, they appear here automatically.
          </Text>
        </View>
      ) : (
        bills.map((b) => (
          <View key={b.id} style={styles.billCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.billMerchant}>{b.merchant}</Text>
              <Text style={styles.billMeta}>
                {b.category} • {b.cadenceDays >= 330 ? 'Yearly' : 'Monthly'} • Next: {b.nextDueDate}
              </Text>
            </View>
            <Text style={styles.billAmount}>
              {currencySymbol}
              {b.amount.toLocaleString()}
            </Text>
          </View>
        ))
      )}

      {/* Add Bill Reminder Modal */}
      <Modal visible={showAddModal} transparent animationType="slide" onRequestClose={() => setShowAddModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Add Bill Reminder (No Late Fees)</Text>
            <View style={styles.chipWrap}>
              {BILL_CATEGORIES.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setCategory(c.id)}
                  style={[styles.catChip, category === c.id && styles.catChipActive]}
                >
                  <Text style={styles.catChipText}>{c.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                onPress={() => setIsTrial(!isTrial)}
                style={[styles.catChip, isTrial && styles.catChipActive]}
              >
                <Text style={styles.catChipText}>{isTrial ? 'Free Trial: ON' : 'Free Trial: OFF'}</Text>
              </TouchableOpacity>
            </View>
            {isTrial && (
              <TextInput
                style={styles.input}
                placeholder="Trial End Date (YYYY-MM-DD)"
                placeholderTextColor={theme.textMuted}value={trialEndDate}
                onChangeText={setTrialEndDate}
              />
            )}
            <TextInput
              style={styles.input}
              placeholder="Bill Name (e.g. House Rent, Jio Recharge, HDFC EMI)"
              placeholderTextColor={theme.textMuted}value={name}
              onChangeText={setName}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder={`Amount (${currencySymbol})`}
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Due Day (1-28)"
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={dueDay}
                onChangeText={setDueDay}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAddModal(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleAddReminder}>
                <Text style={styles.saveText}>Schedule Reminder</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  hero: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 14,
  },
  heroLabel: { fontSize: 10, fontWeight: '800', color: theme.textMuted, letterSpacing: 0.6 },
  heroValue: { fontSize: 24, fontWeight: '900', color: theme.info, marginTop: 4 },
  heroSub: { fontSize: 11, color: theme.textSecondary, marginTop: 6 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addBtnText: { color: theme.bg, fontWeight: '800', fontSize: 12 },
  section: { marginBottom: 14 },
  sectionTitle: { fontSize: 11, fontWeight: '800', color: theme.textMuted, marginBottom: 8, letterSpacing: 0.6 },
  anomalyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderRadius: 24,
    padding: 12,
    marginBottom: 8,
  },
  anomalyTitle: { color: theme.textPrimary, fontWeight: '800', fontSize: 13 },
  anomalySub: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  emptyCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  emptyTitle: { color: theme.textPrimary, fontWeight: '800', fontSize: 14, marginTop: 8 },
  emptySub: { color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: 5, lineHeight: 17 },
  billCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 13,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 8,
  },
  billMerchant: { color: theme.textPrimary, fontWeight: '800', fontSize: 14 },
  billMeta: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  billAmount: { color: theme.warning, fontWeight: '900', fontSize: 14, marginRight: 8 },
  paidBtn: {
    backgroundColor: 'rgba(16,185,129,0.16)',
    borderWidth: 1,
    borderColor: theme.primary,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  paidBtnText: { color: theme.primary, fontWeight: '800', fontSize: 11 },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.8)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: theme.surfaceElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  modalTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  catChipActive: { borderColor: theme.primary, backgroundColor: 'rgba(16,185,129,0.14)' },
  catChipText: { color: theme.textPrimary, fontSize: 11, fontWeight: '700' },
  input: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: theme.textPrimary,
    fontSize: 14,
    marginTop: 8,
  },
  cancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: theme.cardBorder,
  },
  cancelText: { color: theme.textSecondary, fontWeight: '700' },
  saveBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: theme.primary,
  },
  saveText: { color: theme.bg, fontWeight: '800' },
});
