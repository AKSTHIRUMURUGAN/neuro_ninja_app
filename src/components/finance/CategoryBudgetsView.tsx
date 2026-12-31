import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CustomCategory, FinanceTransaction } from '../../services/finance/finance-types';
import { getBudgetIntelligence, getProfileV2, saveProfileV2 } from '../../services/finance/finance-service';
import { CategoryIcon } from './CategoryIcon';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface CategoryBudgetsViewProps {
  categories: CustomCategory[];
  transactions: FinanceTransaction[];
  currencySymbol: string;
  onUpdateCategoryBudget: (id: string, budget: number) => Promise<void>;
}

export function CategoryBudgetsView({
  categories,
  transactions,
  currencySymbol,
  onUpdateCategoryBudget,
}: CategoryBudgetsViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [selectedCat, setSelectedCat] = useState<CustomCategory | null>(null);
  const [budgetInput, setBudgetInput] = useState('');
  const [periodMode, setPeriodMode] = useState<'monthly' | 'weekly' | 'custom'>('monthly');
  const [budgetStyle, setBudgetStyle] = useState<'standard' | 'zero_based' | 'envelope'>('standard');
  const [householdBudget, setHouseholdBudget] = useState('');
  const [isIrregularIncome, setIsIrregularIncome] = useState(false);
  const [intel, setIntel] = useState<{
    totalBudget: number;
    totalSpent: number;
    prevTotalSpent: number;
    rolloverAmount: number;
    zeroBasedUnallocated: number;
    categoryDeltas: { category: string; current: number; prev: number; limit: number; suggested: number }[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [data, prof] = await Promise.all([getBudgetIntelligence(), getProfileV2()]);
      if (active) {
        setIntel(data);
        if (prof.budgetPeriod) setPeriodMode(prof.budgetPeriod);
        if (prof.budgetMode) setBudgetStyle(prof.budgetMode);
        if (prof.householdBudget) setHouseholdBudget(String(prof.householdBudget));
        setIsIrregularIncome(Boolean(prof.isIrregularIncome));
      }
    })();
    return () => {
      active = false;
    };
  }, [transactions.length, categories]);

  // Calculate this month's spending per category
  const currentMonthKey = new Date().toISOString().substring(0, 7);
  const spendingMap = new Map<string, number>();

  for (const t of transactions) {
    if (t.type === 'expense' && t.date.startsWith(currentMonthKey)) {
      spendingMap.set(t.category, (spendingMap.get(t.category) || 0) + t.amount);
    }
  }

  const handleOpenEdit = (c: CustomCategory) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedCat(c);
    setBudgetInput(c.budgetLimit ? String(c.budgetLimit) : '');
  };

  const handleSaveBudget = async () => {
    if (!selectedCat) return;
    const num = Number(budgetInput.replace(/[^0-9.]/g, '')) || 0;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await onUpdateCategoryBudget(selectedCat.id, num);
    setSelectedCat(null);
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.headerBox}>
        <Text style={styles.headerTag}>EXPENDITURE CEILINGS &amp; DISCIPLINE</Text>
        <Text style={styles.headerTitle}>Smart Category Budgets</Text>
        <Text style={styles.headerSub}>
          Switch between Standard, Zero-Based, or Envelope mode with rollover &amp; AI suggestions.
        </Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
          {(['monthly', 'weekly', 'custom'] as const).map((p) => (
            <TouchableOpacity
              key={p}
              onPress={() => {
                setPeriodMode(p);
                void saveProfileV2({ budgetPeriod: p });
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 8,
                backgroundColor: periodMode === p ? 'rgba(56,189,248,0.2)' : '#070A11',
                borderWidth: 1,
                borderColor: periodMode === p ? '#38BDF8' : '#1E293B',
              }}
            >
              <Text style={{ color: periodMode === p ? '#38BDF8' : '#94A3B8', fontSize: 11, fontWeight: '700' }}>
                {p === 'monthly' ? 'Monthly' : p === 'weekly' ? 'Weekly' : 'Custom Cycle'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
          {(['standard', 'zero_based', 'envelope'] as const).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => {
                setBudgetStyle(m);
                void saveProfileV2({ budgetMode: m });
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 8,
                backgroundColor: budgetStyle === m ? 'rgba(0,230,153,0.16)' : '#070A11',
                borderWidth: 1,
                borderColor: budgetStyle === m ? '#00E699' : '#1E293B',
              }}
            >
              <Text style={{ color: budgetStyle === m ? '#00E699' : '#94A3B8', fontSize: 11, fontWeight: '700' }}>
                {m === 'standard' ? 'Standard' : m === 'zero_based' ? 'Zero-Based' : 'Envelope'}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            onPress={() => {
              const next = !isIrregularIncome;
              setIsIrregularIncome(next);
              void saveProfileV2({ isIrregularIncome: next });
            }}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 8,
              backgroundColor: isIrregularIncome ? 'rgba(245,158,11,0.16)' : '#070A11',
              borderWidth: 1,
              borderColor: isIrregularIncome ? '#F59E0B' : '#1E293B',
            }}
          >
            <Text style={{ color: isIrregularIncome ? '#F59E0B' : '#94A3B8', fontSize: 11, fontWeight: '700' }}>
              {isIrregularIncome ? 'Flex Income: ON' : 'Flex Income'}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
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
            placeholder={`Shared Household Cap (${currencySymbol})`}
            placeholderTextColor={theme.textMuted}keyboardType="numeric"
            value={householdBudget}
            onChangeText={setHouseholdBudget}
          />
          <TouchableOpacity
            style={{ backgroundColor: theme.info, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 }}
            onPress={() => void saveProfileV2({ householdBudget: Number(householdBudget) || 0 })}
          >
            <Text style={{ color: theme.primaryText, fontSize: 11, fontWeight: '800' }}>Save</Text>
          </TouchableOpacity>
        </View>
        {intel && (
          <View style={{ marginTop: 10, backgroundColor: theme.bg, borderRadius: 10, padding: 10, gap: 4 }}>
            <Text style={{ color: theme.textPrimary, fontSize: 11.5, fontWeight: '700' }}>
              vs Last Month: {currencySymbol}{intel.totalSpent.toLocaleString()} vs {currencySymbol}{intel.prevTotalSpent.toLocaleString()}
              {intel.rolloverAmount > 0 ? ` • Rollover: +${currencySymbol}${intel.rolloverAmount.toLocaleString()}` : ''}
            </Text>
            {budgetStyle === 'zero_based' && (
              <Text style={{ color: intel.zeroBasedUnallocated === 0 ? '#10B981' : '#F59E0B', fontSize: 11, fontWeight: '700' }}>
                Zero-Based Unallocated: {currencySymbol}{intel.zeroBasedUnallocated.toLocaleString()}
              </Text>
            )}
          </View>
        )}
      </View>

      {categories.map((c) => {
        const rawSpent = spendingMap.get(c.name) || 0;
        const spent = periodMode === 'weekly' ? Math.round(rawSpent / 4) : rawSpent;
        const rawLimit = c.budgetLimit || 0;
        const limit = periodMode === 'weekly' ? Math.round(rawLimit / 4) : rawLimit;
        const hasLimit = limit > 0;
        const pct = hasLimit ? Math.round((spent / limit) * 100) : 0;
        const isOver = hasLimit && spent > limit;
        const isWarning = hasLimit && pct >= 80 && !isOver;

        const meterColor = isOver ? '#F43F5E' : isWarning ? '#F59E0B' : '#00E699';

        return (
          <TouchableOpacity
            key={c.id}
            style={styles.budgetCard}
            onPress={() => handleOpenEdit(c)}
            activeOpacity={0.8}
          >
            <View style={styles.cardTop}>
              <CategoryIcon iconType={c.iconType} iconValue={c.iconValue} color={c.color} size={38} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.catName}>{c.name}</Text>
                <Text style={styles.catGroup}>
                  {(c.group || 'other').toUpperCase()}
                  {budgetStyle === 'envelope' && hasLimit ? ` • Env Left: ${currencySymbol}${Math.max(0, limit - spent).toLocaleString()}` : ''}
                </Text>
                {(() => {
                  const delta = intel?.categoryDeltas.find((d) => d.category === c.name);
                  if (!delta) return null;
                  return (
                    <Text style={{ color: theme.textMuted, fontSize: 10.5, marginTop: 2 }}>
                      Prev: {currencySymbol}{delta.prev.toLocaleString()} • AI Cap: {currencySymbol}{delta.suggested.toLocaleString()}
                    </Text>
                  );
                })()}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.spentAmount}>
                  {currencySymbol}
                  {spent.toLocaleString()}
                </Text>
                <Text style={styles.limitAmount}>
                  {hasLimit ? `of ${currencySymbol}${limit.toLocaleString()}` : 'No cap set'}
                </Text>
              </View>
            </View>

            {hasLimit && (
              <View style={styles.meterWrap}>
                <View style={styles.meterTrack}>
                  <View
                    style={[
                      styles.meterFill,
                      {
                        width: `${Math.min(100, pct)}%`,
                        backgroundColor: meterColor,
                      },
                    ]}
                  />
                </View>
                <View style={styles.meterLabels}>
                  <Text style={[styles.meterPct, { color: meterColor }]}>
                    {pct}% Consumed {isOver ? '(EXCEEDED)' : ''}
                  </Text>
                  <Text style={styles.meterRemaining}>
                    {isOver
                      ? `Over by ${currencySymbol}${(spent - limit).toLocaleString()}`
                      : `${currencySymbol}${(limit - spent).toLocaleString()} left`}
                  </Text>
                </View>
              </View>
            )}
          </TouchableOpacity>
        );
      })}

      {/* Edit Budget Modal */}
      <Modal visible={!!selectedCat} animationType="slide" transparent onRequestClose={() => setSelectedCat(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Set Monthly Cap</Text>
              <TouchableOpacity onPress={() => setSelectedCat(null)}>
                <Ionicons name="close" size={22} color={theme.textSecondary}/>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.editPrompt}>
                Set spending ceiling for <Text style={{ color: theme.primary, fontWeight: '800' }}>{selectedCat?.name}</Text>:
              </Text>

              <TextInput
                style={styles.modalInput}
                placeholder="₹ 5000"
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={budgetInput}
                onChangeText={setBudgetInput}
                autoFocus
              />

              <TouchableOpacity style={styles.saveBudgetBtn} onPress={handleSaveBudget}>
                <Text style={styles.saveBudgetBtnText}>Update Monthly Budget</Text>
              </TouchableOpacity>
            </View>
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
  headerBox: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  headerTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 0.8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 2,
  },
  headerSub: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 3,
  },
  budgetCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    marginBottom: 10,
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
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catName: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  catGroup: {
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 2,
    fontWeight: '600',
  },
  spentAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  limitAmount: {
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 2,
  },
  meterWrap: {
    marginTop: 10,
  },
  meterTrack: {
    height: 6,
    backgroundColor: theme.bg,
    borderRadius: 3,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 3,
  },
  meterLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  meterPct: {
    fontSize: 10,
    fontWeight: '800',
  },
  meterRemaining: {
    fontSize: 10,
    color: theme.textSecondary,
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
    paddingBottom: 30,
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
  modalBody: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  editPrompt: {
    fontSize: 13,
    color: theme.textSecondary,
    marginBottom: 12,
  },
  modalInput: {
    backgroundColor: theme.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    color: theme.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  saveBudgetBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBudgetBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.bg,
  },
});
