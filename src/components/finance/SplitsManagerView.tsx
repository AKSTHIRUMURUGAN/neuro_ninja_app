import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  deleteP2PLoan,
  getGoalsV2,
  getMemberPermissions,
  getP2PLoans,
  getSimplifiedSettlements,
  getSplits,
  getStudentAllowances,
  saveMemberPermission,
  saveP2PLoan,
  saveSplitsForTransaction,
  saveStudentAllowance,
  settleP2PLoan,
  settleSplit,
} from '../../services/finance/finance-service';
import type {
  FamilyMember,
  FinanceSplit,
  FinanceTransaction,
  FinancialGoal,
  P2PLoanRecord,
  StudentAllowance,
} from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface SplitsManagerViewProps {
  transactions: FinanceTransaction[];
  members: FamilyMember[];
  currencySymbol: string;
}

export function SplitsManagerView({
  transactions,
  members,
  currencySymbol,
}: SplitsManagerViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [splits, setSplits] = useState<FinanceSplit[]>([]);
  const [p2pLoans, setP2pLoans] = useState<P2PLoanRecord[]>([]);
  const [settlements, setSettlements] = useState<{ from: string; to: string; amount: number }[]>([]);
  const [allowances, setAllowances] = useState<StudentAllowance[]>([]);
  const [allowanceAmt, setAllowanceAmt] = useState('5000');
  const [permissions, setPermissions] = useState<Record<string, 'admin' | 'editor' | 'viewer'>>({});
  const [sharedGoals, setSharedGoals] = useState<FinancialGoal[]>([]);
  const [paidByMemberId, setPaidByMemberId] = useState('personal');
  const [selectedTx, setSelectedTx] = useState<FinanceTransaction | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [showLoanModal, setShowLoanModal] = useState(false);
  const [loanDirection, setLoanDirection] = useState<'lent' | 'borrowed'>('lent');
  const [loanPerson, setLoanPerson] = useState('');
  const [loanAmount, setLoanAmount] = useState('');

  const load = async () => {
    const [list, loans, sim, allow, perms, goals] = await Promise.all([
      getSplits(false),
      getP2PLoans(),
      getSimplifiedSettlements(),
      getStudentAllowances(),
      getMemberPermissions(),
      getGoalsV2(),
    ]);
    setSplits(list);
    setP2pLoans(loans);
    setSettlements(sim);
    setAllowances(allow);
    setPermissions(perms);
    setSharedGoals(goals.filter((g) => g.isShared));
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const [list, loans, sim, allow, perms, goals] = await Promise.all([
        getSplits(false),
        getP2PLoans(),
        getSimplifiedSettlements(),
        getStudentAllowances(),
        getMemberPermissions(),
        getGoalsV2(),
      ]);
      if (!active) return;
      setSplits(list);
      setP2pLoans(loans);
      setSettlements(sim);
      setAllowances(allow);
      setPermissions(perms);
      setSharedGoals(goals.filter((g) => g.isShared));
    })();
    return () => {
      active = false;
    };
  }, []);

  const unsettled = splits.filter((s) => !s.isSettled);
  const totalOwedToYou = unsettled.reduce((s, item) => s + item.shareAmount, 0);
  const recentExpenses = transactions
    .filter((t) => t.type === 'expense' && !t.isSelfTransfer)
    .slice(0, 15);

  const toggleMember = (id: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveSplit = async () => {
    if (!selectedTx || selectedMemberIds.length === 0) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Split equally among selected friends + yourself
    const perPerson = Math.round((selectedTx.amount / (selectedMemberIds.length + 1)) * 100) / 100;
    const shares = selectedMemberIds.map((mId) => {
      const m = members.find((x) => x.id === mId);
      return {
        memberId: mId,
        memberName: m?.name || mId,
        shareAmount: perPerson,
        paidByMemberId,
      };
    });
    await saveSplitsForTransaction(selectedTx.id, shares);
    setSelectedTx(null);
    setSelectedMemberIds([]);
    setPaidByMemberId('personal');
    await load();
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Family Dashboard Monthly Summary */}
      <View style={styles.familyCard}>
        <View style={[styles.familyHeader, { justifyContent: 'space-between' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MaterialCommunityIcons name="home-account" size={18} color={theme.info}/>
            <Text style={styles.familyTitle}>FAMILY DASHBOARD (30D SPEND)</Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              const lines = members.slice(0, 6).map((m) => {
                const spent = transactions
                  .filter((t) => t.type === 'expense' && !t.isSelfTransfer && (t.spentOn === m.id || t.spentOn?.toLowerCase() === m.name.toLowerCase()))
                  .reduce((s, t) => s + t.amount, 0);
                return `${m.name}: ${currencySymbol}${Math.round(spent).toLocaleString()}`;
              });
              void Share.share({ message: `Monthly Family Spend Report:\n${lines.join('\n')}` });
            }}
          >
            <Text style={{ color: theme.info, fontSize: 11, fontWeight: '800' }}>Share Report</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.familyGrid}>
          {members.slice(0, 6).map((m) => {
            const spent = transactions
              .filter((t) => t.type === 'expense' && !t.isSelfTransfer && (t.spentOn === m.id || t.spentOn?.toLowerCase() === m.name.toLowerCase()))
              .reduce((s, t) => s + t.amount, 0);
            return (
              <View key={m.id} style={styles.familyChip}>
                <Text style={styles.familyMember}>{m.name}</Text>
                <Text style={styles.familySpent}>
                  {currencySymbol}{Math.round(spent).toLocaleString()}
                </Text>
              </View>
            );
          })}
        </View>
        {settlements.length > 0 && (
          <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: theme.surface, paddingTop: 8 }}>
            <Text style={{ color: theme.success, fontSize: 10.5, fontWeight: '800', marginBottom: 4 }}>
              SIMPLIFIED SETTLEMENT SUGGESTIONS
            </Text>
            {settlements.slice(0, 4).map((st, idx) => (
              <Text key={`${st.from}-${idx}`} style={{ color: theme.textPrimary, fontSize: 12 }}>
                • {st.from} pays {st.to}: <Text style={{ color: theme.success, fontWeight: '800' }}>{currencySymbol}{st.amount.toLocaleString()}</Text>
              </Text>
            ))}
          </View>
        )}
        <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: theme.surface, paddingTop: 8 }}>
          <Text style={{ color: theme.warning, fontSize: 10.5, fontWeight: '800', marginBottom: 6 }}>
            PARENT-SUPPORTED STUDENT ALLOWANCE
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={{
                flex: 1,
                backgroundColor: theme.bg,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: theme.surface,
                color: theme.textPrimary,
                paddingHorizontal: 10,
                paddingVertical: 6,
                fontSize: 12,
              }}
              placeholder="Monthly cap"
              placeholderTextColor={theme.textMuted}keyboardType="numeric"
              value={allowanceAmt}
              onChangeText={setAllowanceAmt}
            />
            <TouchableOpacity
              style={{ backgroundColor: theme.warning, borderRadius: 8, paddingHorizontal: 10, justifyContent: 'center' }}
              onPress={() => {
                const cap = Number(allowanceAmt) || 0;
                if (cap <= 0) return;
                void saveStudentAllowance('child', 'Child / Student', cap).then(() => load());
              }}
            >
              <Text style={{ color: theme.primaryText, fontSize: 11, fontWeight: '800' }}>Set Cap</Text>
            </TouchableOpacity>
          </View>
          {allowances.map((a) => (
            <Text key={a.id} style={{ color: theme.textPrimary, fontSize: 11.5, marginTop: 6 }}>
              {a.memberName}: {currencySymbol}{(a.spentThisMonth || 0).toLocaleString()} / {currencySymbol}{a.monthlyAllowance.toLocaleString()} this month
            </Text>
          ))}
        </View>
        {sharedGoals.length > 0 && (
          <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: theme.surface, paddingTop: 8 }}>
            <Text style={{ color: theme.success, fontSize: 10.5, fontWeight: '800', marginBottom: 4 }}>
              SHARED FAMILY GOALS ({sharedGoals.length})
            </Text>
            {sharedGoals.map((g) => (
              <Text key={g.id} style={{ color: theme.textPrimary, fontSize: 11.5 }}>
                • {g.name}: {currencySymbol}{g.currentSaved.toLocaleString()} / {currencySymbol}{g.targetAmount.toLocaleString()}
              </Text>
            ))}
          </View>
        )}
        <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: theme.surface, paddingTop: 8 }}>
          <Text style={{ color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', marginBottom: 6 }}>
            MEMBER ACCESS ROLES (TAP TO CYCLE)
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {members.slice(0, 6).map((m) => {
              const role = permissions[m.id] || (m.id === 'personal' ? 'admin' : 'editor');
              const nextRole = role === 'admin' ? 'editor' : role === 'editor' ? 'viewer' : 'admin';
              return (
                <TouchableOpacity
                  key={m.id}
                  onPress={() => void saveMemberPermission(m.id, nextRole).then(() => load())}
                  style={{
                    backgroundColor: theme.bg,
                    borderWidth: 1,
                    borderColor: theme.surface,
                    borderRadius: 8,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ color: theme.textPrimary, fontSize: 10.5, fontWeight: '700' }}>
                    {m.name}: <Text style={{ color: theme.info }}>{role.toUpperCase()}</Text>
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      <View style={styles.hero}>
        <Text style={styles.heroLabel}>YOU ARE OWED (UNSETTLED SPLITS)</Text>
        <Text style={styles.heroValue}>
          {currencySymbol}
          {totalOwedToYou.toLocaleString()}
        </Text>
        <Text style={styles.heroSub}>
          Splitwise-lite ledger: split any expense across members and settle up in 1 tap.
        </Text>
      </View>

      <Text style={styles.sectionTitle}>PENDING SETTLEMENTS ({unsettled.length})</Text>
      {unsettled.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons name="handshake-outline" size={30} color={theme.success}/>
          <Text style={styles.emptyTitle}>All Settled Up</Text>
          <Text style={styles.emptySub}>
            Tap any expense below to split it equally with family or friends.
          </Text>
        </View>
      ) : (
        unsettled.map((s) => (
          <View key={s.id} style={styles.splitRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.splitName}>{s.memberName} owes you</Text>
              <Text style={styles.splitMeta}>Logged {s.createdAt.split('T')[0]}</Text>
            </View>
            <Text style={styles.splitAmt}>
              {currencySymbol}
              {s.shareAmount.toLocaleString()}
            </Text>
            <TouchableOpacity
              style={styles.settleBtn}
              onPress={() => {
                void settleSplit(s.id).then(() => load());
              }}
            >
              <Text style={styles.settleBtnText}>Settle</Text>
            </TouchableOpacity>
          </View>
        ))
      )}

      <Text style={[styles.sectionTitle, { marginTop: 16 }]}>
        LENT &amp; BORROWED MONEY ({p2pLoans.filter((l) => !l.isSettled).length})
      </Text>
      <TouchableOpacity
        style={[styles.settleBtn, { alignSelf: 'flex-start', marginBottom: 10, paddingHorizontal: 14, paddingVertical: 8 }]}
        onPress={() => setShowLoanModal(true)}
      >
        <Text style={styles.settleBtnText}>+ Record Lent / Borrowed</Text>
      </TouchableOpacity>
      {p2pLoans.map((l) => (
        <View key={l.id} style={styles.splitRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.splitName}>
              {l.direction === 'lent' ? `${l.personName} owes you` : `You owe ${l.personName}`}
            </Text>
            <Text style={styles.splitMeta}>
              {l.isSettled ? '✅ Settled' : l.direction.toUpperCase()} • {l.createdAt.split('T')[0]}
            </Text>
          </View>
          <Text style={[styles.splitAmt, { color: l.direction === 'lent' ? '#10B981' : '#F43F5E' }]}>
            {currencySymbol}
            {l.amount.toLocaleString()}
          </Text>
          {!l.isSettled && (
            <TouchableOpacity
              style={styles.settleBtn}
              onPress={() => void settleP2PLoan(l.id).then(() => load())}
            >
              <Text style={styles.settleBtnText}>Settle</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={{ marginLeft: 8 }} onPress={() => void deleteP2PLoan(l.id).then(() => load())}>
            <Ionicons name="trash-outline" size={16} color={theme.textMuted}/>
          </TouchableOpacity>
        </View>
      ))}

      <Modal visible={showLoanModal} transparent animationType="slide" onRequestClose={() => setShowLoanModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Record Lent / Borrowed Money</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {(['lent', 'borrowed'] as const).map((d) => (
                <TouchableOpacity
                  key={d}
                  onPress={() => setLoanDirection(d)}
                  style={[styles.memberChip, loanDirection === d && styles.memberChipActive]}
                >
                  <Text style={styles.memberChipText}>
                    {d === 'lent' ? 'I Lent Money' : 'I Borrowed Money'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={{ backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.surface, borderRadius: 10, padding: 10, color: theme.textPrimary, marginBottom: 8 }}
              placeholder="Person Name"
              placeholderTextColor={theme.textMuted}value={loanPerson}
              onChangeText={setLoanPerson}
            />
            <TextInput
              style={{ backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.surface, borderRadius: 10, padding: 10, color: theme.textPrimary, marginBottom: 12 }}
              placeholder={`Amount (${currencySymbol})`}
              placeholderTextColor={theme.textMuted}keyboardType="numeric"
              value={loanAmount}
              onChangeText={setLoanAmount}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowLoanModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={async () => {
                  const amt = Number(loanAmount) || 0;
                  if (!loanPerson.trim() || amt <= 0) return;
                  await saveP2PLoan({ direction: loanDirection, personName: loanPerson.trim(), amount: amt });
                  setLoanPerson('');
                  setLoanAmount('');
                  setShowLoanModal(false);
                  await load();
                }}
              >
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Text style={[styles.sectionTitle, { marginTop: 16 }]}>SPLIT A RECENT EXPENSE</Text>
      {recentExpenses.map((tx) => (
        <TouchableOpacity
          key={tx.id}
          style={styles.txRow}
          onPress={() => {
            setSelectedTx(tx);
            setSelectedMemberIds([]);
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.txTitle}>{tx.description || tx.category}</Text>
            <Text style={styles.txMeta}>
              {tx.date} • {tx.category}
            </Text>
          </View>
          <Text style={styles.txAmt}>
            {currencySymbol}
            {tx.amount.toLocaleString()}
          </Text>
          <Ionicons name="git-branch-outline" size={18} color={theme.info}style={{ marginLeft: 10 }} />
        </TouchableOpacity>
      ))}

      <Modal visible={Boolean(selectedTx)} transparent animationType="slide" onRequestClose={() => setSelectedTx(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>
              Split {currencySymbol}
              {selectedTx?.amount.toLocaleString()} ({selectedTx?.description || selectedTx?.category})
            </Text>
            <Text style={styles.sub}>Who paid?</Text>
            <View style={[styles.memberWrap, { marginBottom: 10 }]}>
              {members.slice(0, 5).map((m) => (
                <TouchableOpacity
                  key={`payer-${m.id}`}
                  onPress={() => setPaidByMemberId(m.id)}
                  style={[styles.memberChip, paidByMemberId === m.id && styles.memberChipActive]}
                >
                  <Text style={styles.memberChipText}>{m.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.sub}>
              Select who shared this bill (split equally including payer):
            </Text>
            <View style={styles.memberWrap}>
              {members
                .filter((m) => m.id !== 'personal')
                .map((m) => {
                  const active = selectedMemberIds.includes(m.id);
                  return (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => toggleMember(m.id)}
                      style={[styles.memberChip, active && styles.memberChipActive]}
                    >
                      <Text style={styles.memberChipText}>
                        {m.avatarEmoji} {m.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
            </View>
            {selectedTx && selectedMemberIds.length > 0 && (
              <Text style={styles.previewText}>
                Each person owes {currencySymbol}
                {(Math.round((selectedTx.amount / (selectedMemberIds.length + 1)) * 100) / 100).toLocaleString()}
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setSelectedTx(null)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, selectedMemberIds.length === 0 && { opacity: 0.5 }]}
                disabled={selectedMemberIds.length === 0}
                onPress={handleSaveSplit}
              >
                <Text style={styles.saveBtnText}>Save Split</Text>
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
  heroValue: { fontSize: 24, fontWeight: '900', color: theme.primary, marginTop: 4 },
  heroSub: { fontSize: 11, color: theme.textSecondary, marginTop: 4 },
  sectionTitle: { fontSize: 11, fontWeight: '800', color: theme.textMuted, marginBottom: 8, letterSpacing: 0.6 },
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
  emptySub: { color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: 4 },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surfaceElevated,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 8,
  },
  splitName: { color: theme.textPrimary, fontWeight: '800', fontSize: 13 },
  splitMeta: { color: theme.textMuted, fontSize: 11 },
  splitAmt: { color: theme.primary, fontWeight: '900', fontSize: 14, marginRight: 10 },
  settleBtn: {
    backgroundColor: 'rgba(16,185,129,0.16)',
    borderWidth: 1,
    borderColor: theme.primary,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  settleBtnText: { color: theme.primary, fontWeight: '800', fontSize: 11 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 8,
  },
  txTitle: { color: theme.textPrimary, fontWeight: '700', fontSize: 13 },
  txMeta: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  txAmt: { color: theme.textPrimary, fontWeight: '800', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.8)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: theme.surfaceElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  modalTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 6 },
  sub: { color: theme.textSecondary, fontSize: 12, marginBottom: 12 },
  memberWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  memberChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  memberChipActive: { borderColor: theme.info, backgroundColor: 'rgba(56,189,248,0.15)' },
  memberChipText: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  previewText: { color: theme.primary, fontSize: 13, fontWeight: '800', marginTop: 12 },
  cancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: theme.cardBorder,
  },
  cancelBtnText: { color: theme.textSecondary, fontWeight: '700' },
  saveBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: theme.primary,
  },
  saveBtnText: { color: theme.bg, fontWeight: '800' },
  familyCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  familyHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  familyTitle: { color: theme.info, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  familyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  familyChip: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    minWidth: '30%',
  },
  familyMember: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  familySpent: { color: theme.textPrimary, fontSize: 13, fontWeight: '800', marginTop: 2 },
});
