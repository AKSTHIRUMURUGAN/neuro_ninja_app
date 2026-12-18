import React, { useCallback, useEffect, useState } from 'react';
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
  deleteAccount,
  getAccounts,
  getCreditScores,
  recordSelfTransfer,
  saveAccount,
  saveCreditScore,
} from '../../services/finance/finance-service';
import type { CreditScoreEntry, FinanceAccount, FinanceAccountType } from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const ACCOUNT_TYPES: { id: FinanceAccountType; label: string; icon: string }[] = [
  { id: 'bank', label: 'Bank Account', icon: 'bank-outline' },
  { id: 'credit_card', label: 'Credit Card', icon: 'credit-card-outline' },
  { id: 'wallet', label: 'UPI / Wallet', icon: 'wallet-outline' },
  { id: 'cash', label: 'Cash', icon: 'cash' },
];

export interface AccountsCardsViewProps {
  currencySymbol: string;
  onDataChanged?: () => Promise<void>;
}

export function AccountsCardsView({ currencySymbol, onDataChanged }: AccountsCardsViewProps) {
  const styles = useThemedStyles(createStyles);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);

  // Add account state
  const [name, setName] = useState('');
  const [type, setType] = useState<FinanceAccountType>('bank');
  const [institution, setInstitution] = useState('');
  const [last4, setLast4] = useState('');
  const [balance, setBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [billingDay, setBillingDay] = useState('');
  const [minDue, setMinDue] = useState('');
  const [apr, setApr] = useState('');
  const [lateFee, setLateFee] = useState('');
  const [isPrivateAcc, setIsPrivateAcc] = useState(false);

  // Credit Score Tracker
  const [scores, setScores] = useState<CreditScoreEntry[]>([]);
  const [scoreInput, setScoreInput] = useState('');

  // Self-transfer / CC bill payment state
  const [fromAccId, setFromAccId] = useState('');
  const [toAccId, setToAccId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDesc, setTransferDesc] = useState('');

  const load = useCallback(async () => {
    const [list, sc] = await Promise.all([getAccounts(), getCreditScores()]);
    setAccounts(list);
    setScores(sc);
    if (list.length >= 1 && !fromAccId) setFromAccId(list[0].id);
    if (list.length >= 2 && !toAccId) setToAccId(list[1].id);
  }, [fromAccId, toAccId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [list, sc] = await Promise.all([getAccounts(), getCreditScores()]);
      if (!active) return;
      setAccounts(list);
      setScores(sc);
      if (list.length >= 1) setFromAccId((prev) => prev || list[0].id);
      if (list.length >= 2) setToAccId((prev) => prev || list[1].id);
    })();
    return () => {
      active = false;
    };
  }, []);

  const totalBankCash = accounts
    .filter((a) => a.type !== 'credit_card')
    .reduce((s, a) => s + a.currentBalance, 0);
  const totalCardDebt = accounts
    .filter((a) => a.type === 'credit_card')
    .reduce((s, a) => s + Math.max(0, a.currentBalance), 0);

  const handleSaveAccount = async () => {
    if (!name.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveAccount({
      name: name.trim(),
      type,
      institution: institution.trim() || undefined,
      last4: last4.trim().slice(0, 4) || undefined,
      currentBalance: Number(balance) || 0,
      creditLimit: type === 'credit_card' && creditLimit ? Number(creditLimit) : undefined,
      dueDay: type === 'credit_card' && dueDay ? Number(dueDay) : undefined,
      billingDay: type === 'credit_card' && billingDay ? Number(billingDay) : undefined,
      minDue: type === 'credit_card' && minDue ? Number(minDue) : undefined,
      apr: type === 'credit_card' && apr ? Number(apr) : undefined,
      lateFee: type === 'credit_card' && lateFee ? Number(lateFee) : undefined,
      isPrivate: isPrivateAcc,
      includeInNetworth: true,
    });
    setName('');
    setInstitution('');
    setLast4('');
    setBalance('');
    setCreditLimit('');
    setDueDay('');
    setBillingDay('');
    setMinDue('');
    setApr('');
    setIsPrivateAcc(false);
    setShowAdd(false);
    await load();
    await onDataChanged?.();
  };

  const handleTransfer = async () => {
    const amt = Number(transferAmount) || 0;
    if (!fromAccId || !toAccId || fromAccId === toAccId || amt <= 0) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await recordSelfTransfer({
      fromAccountId: fromAccId,
      toAccountId: toAccId,
      amount: amt,
      description: transferDesc.trim() || undefined,
    });
    setTransferAmount('');
    setTransferDesc('');
    setShowTransfer(false);
    await load();
    await onDataChanged?.();
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Hero Balance Card */}
      <View style={styles.heroCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroLabel}>LIQUID BANK &amp; WALLETS</Text>
          <Text style={styles.heroValue}>
            {currencySymbol}
            {totalBankCash.toLocaleString()}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.heroLabel}>CREDIT CARD DUES</Text>
          <Text style={[styles.heroValue, { color: totalCardDebt > 0 ? '#F43F5E' : '#10B981' }]}>
            {currencySymbol}
            {totalCardDebt.toLocaleString()}
          </Text>
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actionRow}>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowAdd(true)}>
          <Ionicons name="add-circle" size={18} color="#070A11" />
          <Text style={styles.primaryBtnText}>Add Bank / Card</Text>
        </TouchableOpacity>
        {accounts.length >= 2 && (
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowTransfer(true)}>
            <MaterialCommunityIcons name="bank-transfer" size={18} color="#38BDF8" />
            <Text style={styles.secondaryBtnText}>Self-Transfer / Pay CC</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Accounts List */}
      {accounts.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons name="credit-card-plus-outline" size={34} color="#475569" />
          <Text style={styles.emptyTitle}>No Accounts or Cards Added</Text>
          <Text style={styles.emptySub}>
            Track bank balances, credit card utilization, due dates, and self-transfers without inflating your monthly expense analytics.
          </Text>
        </View>
      ) : (
        accounts.map((acc) => {
          const isCard = acc.type === 'credit_card';
          const utilPct =
            isCard && acc.creditLimit && acc.creditLimit > 0
              ? Math.min(100, Math.round((Math.max(0, acc.currentBalance) / acc.creditLimit) * 100))
              : null;
          return (
            <View key={acc.id} style={styles.accCard}>
              <View style={styles.accTop}>
                <View style={styles.accIconBox}>
                  <MaterialCommunityIcons
                    name={isCard ? 'credit-card-outline' : acc.type === 'bank' ? 'bank-outline' : 'wallet-outline'}
                    size={20}
                    color={isCard ? '#F59E0B' : '#10B981'}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.accName}>
                    {acc.name} {acc.last4 ? `••${acc.last4}` : ''}
                  </Text>
                  <Text style={styles.accMeta}>
                    {acc.institution || acc.type.replace('_', ' ').toUpperCase()}
                    {isCard && acc.billingDay ? ` • Stmt ${acc.billingDay}th` : ''}
                    {isCard && acc.dueDay ? ` • Due ${acc.dueDay}th` : ''}
                    {acc.isPrivate ? ' • Private' : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.accBal, { color: isCard ? '#F59E0B' : '#F8FAFC' }]}>
                    {currencySymbol}
                    {acc.currentBalance.toLocaleString()}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      void deleteAccount(acc.id).then(() => load());
                    }}
                  >
                    <Text style={styles.delText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {utilPct !== null && (
                <View style={{ marginTop: 10 }}>
                  <View style={styles.utilRow}>
                    <Text style={styles.utilLabel}>Credit Utilization</Text>
                    <Text
                      style={[
                        styles.utilPct,
                        { color: utilPct >= 70 ? '#F43F5E' : utilPct >= 30 ? '#F59E0B' : '#10B981' },
                      ]}
                    >
                      {utilPct}% of {currencySymbol}
                      {acc.creditLimit?.toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.utilTrack}>
                    <View
                      style={[
                        styles.utilFill,
                        {
                          width: `${utilPct}%`,
                          backgroundColor: utilPct >= 70 ? '#F43F5E' : utilPct >= 30 ? '#F59E0B' : '#10B981',
                        },
                      ]}
                    />
                  </View>
                  <Text style={{ color: '#94A3B8', fontSize: 10.5, marginTop: 4 }}>
                    Avail: {currencySymbol}{Math.max(0, (acc.creditLimit || 0) - acc.currentBalance).toLocaleString()}
                    {acc.minDue ? ` • Min Due: ${currencySymbol}${acc.minDue.toLocaleString()}` : ''}
                    {acc.apr ? ` • APR ${acc.apr}%` : ''}
                    {acc.lateFee ? ` • Late Fee ${currencySymbol}${acc.lateFee}` : ''}
                  </Text>
                </View>
              )}
            </View>
          );
        })
      )}

      {/* Credit Score Tracker */}
      <View style={[styles.accCard, { marginTop: 12 }]}>
        <Text style={styles.modalTitle}>Credit Score Log (CIBIL / Experian)</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <TextInput
            style={[styles.input, { flex: 1, marginTop: 0 }]}
            placeholder="Enter score (300–900)"
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={scoreInput}
            onChangeText={setScoreInput}
          />
          <TouchableOpacity
            style={{
              backgroundColor: '#10B981',
              borderRadius: 12,
              paddingHorizontal: 14,
              justifyContent: 'center',
            }}
            onPress={() => {
              const sc = Number(scoreInput);
              if (!sc || sc < 300 || sc > 900) return;
              void saveCreditScore(sc, 'CIBIL').then(() => {
                setScoreInput('');
                return load();
              });
            }}
          >
            <Text style={{ color: '#070A11', fontWeight: '800', fontSize: 12 }}>Log</Text>
          </TouchableOpacity>
        </View>
        {scores.slice(0, 3).map((s) => (
          <Text key={s.id} style={{ color: '#CBD5E1', fontSize: 12, marginTop: 6 }}>
            • {s.provider}: <Text style={{ color: '#10B981', fontWeight: '800' }}>{s.score}</Text> ({s.recordedDate})
          </Text>
        ))}
      </View>

      {/* Add Account Modal */}
      <Modal visible={showAdd} transparent animationType="slide" onRequestClose={() => setShowAdd(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Add Bank, Card or Wallet</Text>
            <View style={styles.typeGrid}>
              {ACCOUNT_TYPES.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => setType(t.id)}
                  style={[styles.typeChip, type === t.id && styles.typeChipActive]}
                >
                  <Text style={[styles.typeChipText, type === t.id && { color: '#10B981' }]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Account Name (e.g. HDFC Savings / Millennia Card)"
              placeholderTextColor="#475569"
              value={name}
              onChangeText={setName}
            />
            <TextInput
              style={styles.input}
              placeholder="Bank / Institution (optional)"
              placeholderTextColor="#475569"
              value={institution}
              onChangeText={setInstitution}
            />
            <TextInput
              style={styles.input}
              placeholder="Last 4 digits (e.g. 4821)"
              placeholderTextColor="#475569"
              keyboardType="numeric"
              maxLength={4}
              value={last4}
              onChangeText={setLast4}
            />
            <TextInput
              style={styles.input}
              placeholder={type === 'credit_card' ? 'Current Statement Due / Spent' : 'Current Balance'}
              placeholderTextColor="#475569"
              keyboardType="numeric"
              value={balance}
              onChangeText={setBalance}
            />
            {type === 'credit_card' && (
              <>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Credit Limit"
                    placeholderTextColor="#475569"
                    keyboardType="numeric"
                    value={creditLimit}
                    onChangeText={setCreditLimit}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Due Day (1-28)"
                    placeholderTextColor="#475569"
                    keyboardType="numeric"
                    value={dueDay}
                    onChangeText={setDueDay}
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Stmt Day (1-28)"
                    placeholderTextColor="#475569"
                    keyboardType="numeric"
                    value={billingDay}
                    onChangeText={setBillingDay}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Min Due"
                    placeholderTextColor="#475569"
                    keyboardType="numeric"
                    value={minDue}
                    onChangeText={setMinDue}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="APR %"
                    placeholderTextColor="#475569"
                    keyboardType="numeric"
                    value={apr}
                    onChangeText={setApr}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Late Fee"
                    placeholderTextColor="#475569"
                    keyboardType="numeric"
                    value={lateFee}
                    onChangeText={setLateFee}
                  />
                </View>
              </>
            )}
            <TouchableOpacity
              style={[styles.typeChip, isPrivateAcc && styles.typeChipActive, { marginTop: 8, alignSelf: 'flex-start' }]}
              onPress={() => setIsPrivateAcc(!isPrivateAcc)}
            >
              <Text style={[styles.typeChipText, isPrivateAcc && { color: '#10B981' }]}>
                {isPrivateAcc ? 'Private Account (Personal Only)' : 'Shared Household Visibility'}
              </Text>
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => setShowAdd(false)}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={handleSaveAccount}>
                <Text style={styles.primaryBtnText}>Save Account</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Self-Transfer / Pay CC Modal */}
      <Modal visible={showTransfer} transparent animationType="slide" onRequestClose={() => setShowTransfer(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Self-Transfer / Credit Card Payment</Text>
            <Text style={styles.helper}>
              Adjusts account balances cleanly without counting as an expense in Analytics.
            </Text>
            <Text style={styles.subLabel}>From Account</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              {accounts.map((a) => (
                <TouchableOpacity
                  key={a.id}
                  onPress={() => setFromAccId(a.id)}
                  style={[styles.typeChip, { marginRight: 8 }, fromAccId === a.id && styles.typeChipActive]}
                >
                  <Text style={styles.typeChipText}>{a.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.subLabel}>To Account / Credit Card</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {accounts.map((a) => (
                <TouchableOpacity
                  key={a.id}
                  onPress={() => setToAccId(a.id)}
                  style={[styles.typeChip, { marginRight: 8 }, toAccId === a.id && styles.typeChipActive]}
                >
                  <Text style={styles.typeChipText}>{a.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput
              style={styles.input}
              placeholder="Amount"
              placeholderTextColor="#475569"
              keyboardType="numeric"
              value={transferAmount}
              onChangeText={setTransferAmount}
            />
            <TextInput
              style={styles.input}
              placeholder="Note (e.g. HDFC Card Bill)"
              placeholderTextColor="#475569"
              value={transferDesc}
              onChangeText={setTransferDesc}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => setShowTransfer(false)}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={handleTransfer}>
                <Text style={styles.primaryBtnText}>Record Transfer</Text>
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
  heroCard: {
    flexDirection: 'row',
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 12,
  },
  heroLabel: { fontSize: 10, fontWeight: '800', color: theme.textMuted, letterSpacing: 0.6 },
  heroValue: { fontSize: 20, fontWeight: '900', color: theme.primary, marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 11,
  },
  primaryBtnText: { color: theme.bg, fontWeight: '800', fontSize: 13 },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: 12,
    paddingVertical: 11,
  },
  secondaryBtnText: { color: theme.info, fontWeight: '800', fontSize: 13 },
  emptyCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  emptyTitle: { color: theme.textPrimary, fontWeight: '800', fontSize: 15, marginTop: 10 },
  emptySub: { color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  accCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 10,
  },
  accTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  accIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  accName: { color: theme.textPrimary, fontWeight: '800', fontSize: 14 },
  accMeta: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  accBal: { fontWeight: '900', fontSize: 16 },
  delText: { color: '#F43F5E', fontSize: 11, fontWeight: '700', marginTop: 4 },
  utilRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  utilLabel: { color: theme.textSecondary, fontSize: 11, fontWeight: '600' },
  utilPct: { fontSize: 11, fontWeight: '800' },
  utilTrack: { height: 6, borderRadius: 3, backgroundColor: theme.cardBorder, overflow: 'hidden' },
  utilFill: { height: 6, borderRadius: 3 },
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
  helper: { color: theme.textSecondary, fontSize: 12, marginBottom: 12 },
  subLabel: { color: theme.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  typeChipActive: { borderColor: theme.primary, backgroundColor: 'rgba(16,185,129,0.14)' },
  typeChipText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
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
});
