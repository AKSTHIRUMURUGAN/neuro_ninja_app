import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { QuickSpendBar } from './QuickSpendBar';
import {
  checkManualDuplicate,
  saveCategorySplitTransaction,
} from '../../services/finance/finance-service';
import {
  FinanceTransaction,
  CustomCategory,
  FamilyMember,
  TransactionType,
  PaymentMethod,
  MajorCategoryGroup,
  PAYMENT_METHODS,
  CATEGORY_GROUPS,
} from '../../services/finance/finance-types';
import { CategoryIcon } from './CategoryIcon';
import { MemberAvatar } from './MemberAvatar';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface ExpenseLedgerViewProps {
  transactions: FinanceTransaction[];
  categories: CustomCategory[];
  members: FamilyMember[];
  currencySymbol: string;
  onAddTransaction: (t: Partial<FinanceTransaction>) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onOpenCategoryManager: () => void;
  onOpenMemberManager: () => void;
}

export function ExpenseLedgerView({
  transactions,
  categories,
  members,
  currencySymbol,
  onAddTransaction,
  onDeleteTransaction,
  onOpenCategoryManager,
  onOpenMemberManager,
}: ExpenseLedgerViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<MajorCategoryGroup>('personal');
  const [selectedCategory, setSelectedCategory] = useState<string>('Food & Dining');
  const [selectedMember, setSelectedMember] = useState<string>('personal');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [description, setDescription] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterDateRange, setFilterDateRange] = useState<'all' | '7d' | '30d'>('all');
  const [renderNowMs] = useState(() => Date.now());
  const [filterMethod, setFilterMethod] = useState<string>('ALL');
  const [workspaceFilter, setWorkspaceFilter] = useState<'all' | 'personal' | 'business'>('all');
  const [workspace, setWorkspace] = useState<'personal' | 'business'>('personal');
  const [subcategory, setSubcategory] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [isRefund, setIsRefund] = useState(false);
  const [isSplitMode, setIsSplitMode] = useState(false);
  const [splitCat2, setSplitCat2] = useState('Other');
  const [splitAmt2, setSplitAmt2] = useState('');
  const [dupWarning, setDupWarning] = useState(false);
  const [budgetWarning, setBudgetWarning] = useState<string | null>(null);

  // Filtered categories for currently selected group
  const groupCategories = categories.filter((c) => c.group === selectedGroup);

  const handleSave = async () => {
    const num = Number(amount.replace(/[^0-9.]/g, ''));
    if (!num || num <= 0) return;
    const todayStr = new Date().toISOString().substring(0, 10);

    if (!dupWarning && !isSplitMode) {
      const dup = await checkManualDuplicate(num, type, todayStr, selectedCategory);
      if (dup) {
        setDupWarning(true);
        return;
      }
    }

    if (!budgetWarning && type === 'expense') {
      const catObj = categories.find((c) => c.name === selectedCategory);
      if (catObj?.budgetLimit && catObj.budgetLimit > 0) {
        const monthKey = todayStr.substring(0, 7);
        const spentSoFar = transactions
          .filter((t) => t.type === 'expense' && t.category === selectedCategory && t.date.startsWith(monthKey))
          .reduce((s, t) => s + t.amount, 0);
        if (spentSoFar + num > catObj.budgetLimit) {
          setBudgetWarning(`Warning: ${selectedCategory} budget (${currencySymbol}${catObj.budgetLimit.toLocaleString()}) will be exceeded!`);
          return;
        }
      }
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const parsedTags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (isSplitMode && Number(splitAmt2) > 0 && Number(splitAmt2) < num) {
      const amt2 = Number(splitAmt2);
      const amt1 = num - amt2;
      await saveCategorySplitTransaction(
        {
          type,
          categoryGroup: selectedGroup,
          spentOn: selectedMember,
          paymentMethod,
          workspace,
          description: description.trim() || undefined,
          date: todayStr,
          tags: parsedTags.length > 0 ? parsedTags : [selectedCategory.toLowerCase()],
        },
        [
          { category: selectedCategory, amount: amt1, subcategory: subcategory.trim() || undefined },
          { category: splitCat2, amount: amt2 },
        ]
      );
    } else {
      await onAddTransaction({
        amount: num,
        type,
        category: selectedCategory,
        subcategory: subcategory.trim() || undefined,
        categoryGroup: selectedGroup,
        spentOn: selectedMember,
        paymentMethod,
        workspace,
        isRecurring,
        isRefund,
        receiptUrl: receiptUrl.trim() || undefined,
        description: description.trim() || undefined,
        date: todayStr,
        tags: parsedTags.length > 0 ? parsedTags : [selectedCategory.toLowerCase()],
      });
    }

    setAmount('');
    setDescription('');
    setSubcategory('');
    setTagsInput('');
    setReceiptUrl('');
    setSplitAmt2('');
    setIsRecurring(false);
    setIsRefund(false);
    setIsSplitMode(false);
    setDupWarning(false);
    setBudgetWarning(null);
    setIsModalOpen(false);
  };

  const filteredTransactions = transactions.filter((t) => {
    if (filterType !== 'ALL' && t.type !== filterType) return false;
    if (workspaceFilter !== 'all' && (t.workspace || 'personal') !== workspaceFilter) return false;
    if (filterMethod !== 'ALL' && t.paymentMethod !== filterMethod) return false;
    if (filterDateRange !== 'all') {
      const days = filterDateRange === '7d' ? 7 : 30;
      const cutoff = new Date(renderNowMs - days * 86400000).toISOString().substring(0, 10);
      if (t.date < cutoff) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchCat = t.category.toLowerCase().includes(q);
      const matchDesc = t.description?.toLowerCase().includes(q);
      const matchMember = t.spentOn?.toLowerCase().includes(q);
      return matchCat || matchDesc || matchMember;
    }
    return true;
  });

  return (
    <View style={styles.container}>
      <QuickSpendBar currencySymbol={currencySymbol} onQuickLog={onAddTransaction} />

      {/* Top Action Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.logBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setIsModalOpen(true);
          }}
        >
          <MaterialCommunityIcons name="plus-circle" size={20} color={theme.primaryText}/>
          <Text style={styles.logBtnText}>Quick Log Transaction</Text>
        </TouchableOpacity>

        <View style={styles.topBarActions}>
          <TouchableOpacity style={styles.mgmtBtn} onPress={onOpenCategoryManager}>
            <MaterialCommunityIcons name="tag-multiple" size={18} color={theme.primary}/>
          </TouchableOpacity>
          <TouchableOpacity style={styles.mgmtBtn} onPress={onOpenMemberManager}>
            <MaterialCommunityIcons name="account-group" size={18} color={theme.info}/>
          </TouchableOpacity>
        </View>
      </View>

      {/* Filter & Search Bar */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={theme.textMuted}/>
          <TextInput
            style={styles.searchInput}
            placeholder="Search transactions, notes, personas..."
            placeholderTextColor={theme.textMuted}value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={16} color={theme.textSecondary}/>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterPills}>
          {['ALL', 'expense', 'income', 'transfer'].map((ft) => {
            const active = filterType === ft;
            return (
              <TouchableOpacity
                key={ft}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilterType(ft)}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {ft === 'ALL' ? 'All' : ft === 'expense' ? 'Expenses' : ft === 'income' ? 'Income' : 'Transfers'}
                </Text>
              </TouchableOpacity>
            );
          })}
          {(['all', 'personal', 'business'] as const).map((ws) => {
            const active = workspaceFilter === ws;
            return (
              <TouchableOpacity
                key={ws}
                style={[
                  styles.filterPill,
                  active && { backgroundColor: 'rgba(56,189,248,0.18)', borderColor: theme.info },
                ]}
                onPress={() => setWorkspaceFilter(ws)}
              >
                <Text style={[styles.filterPillText, active && { color: theme.info, fontWeight: '800' }]}>
                  {ws === 'all' ? 'All Spaces' : ws === 'personal' ? 'Personal' : 'Business'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPills}>
          {(['all', '7d', '30d'] as const).map((dr) => (
            <TouchableOpacity
              key={dr}
              style={[styles.filterPill, filterDateRange === dr && styles.filterPillActive]}
              onPress={() => setFilterDateRange(dr)}
            >
              <Text style={[styles.filterPillText, filterDateRange === dr && styles.filterPillTextActive]}>
                {dr === 'all' ? 'All Dates' : dr === '7d' ? 'Last 7D' : 'Last 30D'}
              </Text>
            </TouchableOpacity>
          ))}
          {(['ALL', 'upi', 'cash', 'credit_card'] as const).map((pm) => (
            <TouchableOpacity
              key={pm}
              style={[styles.filterPill, filterMethod === pm && styles.filterPillActive]}
              onPress={() => setFilterMethod(pm)}
            >
              <Text style={[styles.filterPillText, filterMethod === pm && styles.filterPillTextActive]}>
                {pm === 'ALL' ? 'All Methods' : pm.replace('_', ' ').toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Transactions Feed */}
      <ScrollView style={styles.feed} showsVerticalScrollIndicator={false}>
        {filteredTransactions.length === 0 ? (
          <View style={styles.emptyCard}>
            <MaterialCommunityIcons name="receipt" size={48} color={theme.textMuted}/>
            <Text style={styles.emptyTitle}>No Transactions Found</Text>
            <Text style={styles.emptySub}>
              {searchQuery ? 'Try clearing your search query.' : 'Tap "Quick Log Transaction" to record your first entry.'}
            </Text>
          </View>
        ) : (
          filteredTransactions.map((t) => {
            const isExp = t.type === 'expense';
            const memberObj = members.find((m) => m.id === t.spentOn || m.name.toLowerCase() === t.spentOn?.toLowerCase());
            const catObj = categories.find((c) => c.name === t.category);

            return (
              <View key={t.id} style={styles.txCard}>
                <CategoryIcon
                  iconType={catObj?.iconType}
                  iconValue={catObj?.iconValue}
                  color={catObj?.color || (isExp ? '#F43F5E' : '#10B981')}
                  size={42}
                />

                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={styles.txRowTop}>
                    <Text style={styles.txTitle} numberOfLines={1}>
                      {t.description || t.category}
                    </Text>
                    <Text style={[styles.txAmount, { color: isExp ? '#F43F5E' : '#10B981' }]}>
                      {isExp ? '-' : '+'}
                      {currencySymbol}
                      {t.amount.toLocaleString()}
                    </Text>
                  </View>

                  <View style={styles.txRowBottom}>
                    <Text style={styles.txMeta}>
                      {t.category} • {t.date}
                    </Text>
                    {memberObj && (
                      <View style={styles.memberTag}>
                        <MemberAvatar member={memberObj} size={16} />
                        <Text style={[styles.memberTagText, { color: memberObj.color || '#38BDF8' }]}>
                          {memberObj.name}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.delBtn}
                  onPress={async () => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    await onDeleteTransaction(t.id);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={16} color={theme.textMuted}/>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Quick Add Modal */}
      <Modal visible={isModalOpen} animationType="slide" transparent onRequestClose={() => setIsModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Quick Log Entry</Text>
              <TouchableOpacity onPress={() => setIsModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textSecondary}/>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {/* Type Switcher */}
              <View style={styles.typeSwitcher}>
                <TouchableOpacity
                  style={[styles.typeBtn, type === 'expense' && styles.typeBtnExpense]}
                  onPress={() => setType('expense')}
                >
                  <Text style={[styles.typeBtnText, type === 'expense' && styles.typeBtnTextActive]}>Expense</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.typeBtn, type === 'income' && styles.typeBtnIncome]}
                  onPress={() => setType('income')}
                >
                  <Text style={[styles.typeBtnText, type === 'income' && styles.typeBtnTextActive]}>Income</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.typeBtn, type === 'transfer' && { backgroundColor: 'rgba(56,189,248,0.2)' }]}
                  onPress={() => setType('transfer')}
                >
                  <Text style={[styles.typeBtnText, type === 'transfer' && { color: theme.info }]}>Transfer</Text>
                </TouchableOpacity>
              </View>

              {/* Workspace Selector (Personal vs Business) */}
              <View style={[styles.typeSwitcher, { marginTop: 4 }]}>
                {(['personal', 'business'] as const).map((ws) => (
                  <TouchableOpacity
                    key={ws}
                    style={[
                      styles.typeBtn,
                      workspace === ws && { backgroundColor: ws === 'business' ? 'rgba(56,189,248,0.22)' : 'rgba(16,185,129,0.2)' },
                    ]}
                    onPress={() => setWorkspace(ws)}
                  >
                    <Text
                      style={[
                        styles.typeBtnText,
                        workspace === ws && { color: ws === 'business' ? '#38BDF8' : '#10B981' },
                      ]}
                    >
                      {ws === 'personal' ? 'Personal' : 'Business / Side'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Amount Display */}
              <View style={styles.amountBox}>
                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                <TextInput
                  style={styles.amountInput}
                  placeholder="0"
                  placeholderTextColor={theme.textMuted}keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                  autoFocus
                />
              </View>

              {/* Description Input */}
              <TextInput
                style={styles.descInput}
                placeholder="What was this for? (e.g. Swiggy Lunch, Uber to Client)"
                placeholderTextColor={theme.textMuted}value={description}
                onChangeText={setDescription}
              />

              {/* Spent For Whom (Persona Picker) */}
              <Text style={styles.sectionLabel}>SPENT FOR WHOM (PERSONA)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pickerScroll}>
                {members.map((m) => {
                  const active = selectedMember === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.memberPill, active && { borderColor: m.color || '#38BDF8', backgroundColor: `${m.color || '#38BDF8'}25` }]}
                      onPress={() => setSelectedMember(m.id)}
                    >
                      <MemberAvatar member={m} size={22} />
                      <Text style={[styles.memberPillText, active && { color: m.color || '#38BDF8', fontWeight: '800' }]}>
                        {m.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Major Group Selector */}
              <Text style={styles.sectionLabel}>CATEGORY GROUP</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pickerScroll}>
                {CATEGORY_GROUPS.map((g) => {
                  const active = selectedGroup === g.id;
                  return (
                    <TouchableOpacity
                      key={g.id}
                      style={[styles.groupPill, active && { borderColor: g.color, backgroundColor: `${g.color}25` }]}
                      onPress={() => {
                        setSelectedGroup(g.id);
                        const first = categories.find((c) => c.group === g.id);
                        if (first) setSelectedCategory(first.name);
                      }}
                    >
                      <Text style={{ fontSize: 13 }}>{g.icon}</Text>
                      <Text style={[styles.groupPillText, active && { color: g.color, fontWeight: '800' }]}>{g.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Sub Categories for Group */}
              <Text style={styles.sectionLabel}>SUBCATEGORY</Text>
              <View style={styles.catChipsWrap}>
                {groupCategories.map((c) => {
                  const active = selectedCategory === c.name;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.catChip, active && { borderColor: c.color, backgroundColor: `${c.color}25` }]}
                      onPress={() => setSelectedCategory(c.name)}
                    >
                      <CategoryIcon iconType={c.iconType} iconValue={c.iconValue} color={c.color} size={22} />
                      <Text style={[styles.catChipText, active && { color: theme.textPrimary, fontWeight: '800' }]}>{c.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Payment Method Pills */}
              <Text style={styles.sectionLabel}>PAYMENT METHOD</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pickerScroll}>
                {PAYMENT_METHODS.map((pm) => {
                  const active = paymentMethod === pm.id;
                  return (
                    <TouchableOpacity
                      key={pm.id}
                      style={[styles.methodPill, active && { borderColor: pm.badgeColor, backgroundColor: `${pm.badgeColor}25` }]}
                      onPress={() => setPaymentMethod(pm.id)}
                    >
                      <Text style={{ fontSize: 13 }}>{pm.icon}</Text>
                      <Text style={[styles.methodPillText, active && { color: pm.badgeColor, fontWeight: '800' }]}>
                        {pm.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Subcategory, Tags & Toggles */}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TextInput
                  style={[styles.descInput, { flex: 1, marginBottom: 0 }]}
                  placeholder="Subcategory (e.g. Coffee)"
                  placeholderTextColor={theme.textMuted}value={subcategory}
                  onChangeText={setSubcategory}
                />
                <TextInput
                  style={[styles.descInput, { flex: 1, marginBottom: 0 }]}
                  placeholder="Tags (comma-separated)"
                  placeholderTextColor={theme.textMuted}value={tagsInput}
                  onChangeText={setTagsInput}
                />
              </View>

              <TextInput
                style={[styles.descInput, { marginTop: 8, marginBottom: 0 }]}
                placeholder="Receipt / Attachment URI or Note (optional)"
                placeholderTextColor={theme.textMuted}value={receiptUrl}
                onChangeText={setReceiptUrl}
              />

              <View style={[styles.filterPills, { marginTop: 10, marginBottom: 8 }]}>
                <TouchableOpacity
                  style={[styles.filterPill, isRecurring && styles.filterPillActive]}
                  onPress={() => setIsRecurring(!isRecurring)}
                >
                  <Text style={[styles.filterPillText, isRecurring && styles.filterPillTextActive]}>Recurring</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.filterPill, isRefund && styles.filterPillActive]}
                  onPress={() => setIsRefund(!isRefund)}
                >
                  <Text style={[styles.filterPillText, isRefund && styles.filterPillTextActive]}>Refund / Reversal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.filterPill, isSplitMode && styles.filterPillActive]}
                  onPress={() => setIsSplitMode(!isSplitMode)}
                >
                  <Text style={[styles.filterPillText, isSplitMode && styles.filterPillTextActive]}>Split Categories</Text>
                </TouchableOpacity>
              </View>

              {isSplitMode && (
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  <TextInput
                    style={[styles.descInput, { flex: 1, marginBottom: 0 }]}
                    placeholder="2nd Category (e.g. Shopping)"
                    placeholderTextColor={theme.textMuted}value={splitCat2}
                    onChangeText={setSplitCat2}
                  />
                  <TextInput
                    style={[styles.descInput, { width: 110, marginBottom: 0 }]}
                    placeholder={`Split ${currencySymbol}`}
                    placeholderTextColor={theme.textMuted}keyboardType="numeric"
                    value={splitAmt2}
                    onChangeText={setSplitAmt2}
                  />
                </View>
              )}

              {dupWarning && (
                <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>
                  Possible duplicate detected for today. Tap Record again to confirm.
                </Text>
              )}
              {budgetWarning && (
                <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>
                  {budgetWarning} Tap Record again to proceed anyway.
                </Text>
              )}

              {/* Action Buttons */}
              <TouchableOpacity style={styles.submitBtn} onPress={handleSave}>
                <Text style={styles.submitBtnText}>
                  {dupWarning || budgetWarning ? 'Confirm & Save Anyway' : 'Record Transaction'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  logBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    gap: 8,
  },
  logBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.bg,
  },
  topBarActions: {
    flexDirection: 'row',
    gap: 8,
  },
  mgmtBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    marginBottom: 12,
    gap: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: theme.textPrimary,
    fontSize: 13,
  },
  filterPills: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  filterPillActive: {
    borderColor: theme.primary,
    backgroundColor: '#00E69920',
  },
  filterPillText: {
    fontSize: 12,
    color: theme.textMuted,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: theme.primary,
    fontWeight: '800',
  },
  feed: {
    flex: 1,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.textSecondary,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12,
    color: theme.textMuted,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    padding: 12,
    marginBottom: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  txRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  txTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  txRowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  txMeta: {
    fontSize: 11,
    color: theme.textMuted,
  },
  memberTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  memberTagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  delBtn: {
    padding: 6,
    marginLeft: 6,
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
    fontSize: 18,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  modalScroll: {
    paddingHorizontal: 18,
  },
  typeSwitcher: {
    flexDirection: 'row',
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 3,
    marginTop: 14,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 9,
  },
  typeBtnExpense: {
    backgroundColor: theme.danger,
  },
  typeBtnIncome: {
    backgroundColor: theme.primary,
  },
  typeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.textMuted,
  },
  typeBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  currencyPrefix: {
    fontSize: 32,
    fontWeight: '800',
    color: theme.primary,
    marginRight: 6,
  },
  amountInput: {
    fontSize: 40,
    fontWeight: '900',
    color: theme.textPrimary,
    minWidth: 100,
  },
  descInput: {
    backgroundColor: theme.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    color: theme.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 6,
  },
  pickerScroll: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  memberPill: {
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
  memberPillText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  groupPill: {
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
  groupPillText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  catChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  catChipText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  methodPill: {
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
  methodPillText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  submitBtn: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 16,
  },
  submitBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.bg,
  },
});
