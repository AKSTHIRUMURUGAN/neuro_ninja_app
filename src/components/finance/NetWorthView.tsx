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
  getNetWorthItemsV2,
  saveNetWorthItemV2,
  deleteNetWorthItemV2,
  getNetWorthSummaryV2,
  recordMonthlyNetWorthSnapshot,
  getNetWorthTimeline,
} from '../../services/finance/finance-service';
import {
  AssetItem,
  LiabilityItem,
  NetWorthSummary,
  NetWorthSnapshot,
  AssetCategory,
  LiabilityCategory,
} from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface NetWorthViewProps {
  currencySymbol: string;
}

const ASSET_CATEGORIES: { id: AssetCategory; label: string; icon: string }[] = [
  { id: 'bank_cash', label: 'Bank & Cash', icon: '🏦' },
  { id: 'investments', label: 'Investments', icon: '📈' },
  { id: 'gold_jewellery', label: 'Gold & Jewellery', icon: '🥇' },
  { id: 'real_estate', label: 'Real Estate / Land', icon: '🏢' },
  { id: 'vehicles', label: 'Vehicles / Cars', icon: '🚗' },
  { id: 'pf_gratuity', label: 'EPF / PPF / Gratuity', icon: '🔒' },
  { id: 'business', label: 'Business Equity', icon: '💼' },
  { id: 'other', label: 'Other Valuables', icon: '💎' },
];

const LIABILITY_CATEGORIES: { id: LiabilityCategory; label: string; icon: string }[] = [
  { id: 'home_loan', label: 'Home Loan', icon: '🏠' },
  { id: 'vehicle_loan', label: 'Vehicle Loan', icon: '🚗' },
  { id: 'personal_loan', label: 'Personal Loan', icon: '👤' },
  { id: 'education_loan', label: 'Education Loan', icon: '🎓' },
  { id: 'credit_card', label: 'Credit Card Dues', icon: '💳' },
  { id: 'consumer_emi', label: 'Consumer No-Cost EMI', icon: '📱' },
  { id: 'borrowed_family', label: 'Borrowed from Family/Friends', icon: '🤝' },
  { id: 'other', label: 'Other Liabilities', icon: '📑' },
];

export function NetWorthView({ currencySymbol }: NetWorthViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [summary, setSummary] = useState<NetWorthSummary>({
    totalAssets: 0,
    totalLiabilities: 0,
    netWorth: 0,
    liquidCash: 0,
    investmentAssets: 0,
    emergencyFundRunwayMonths: 0,
  });
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [liabilities, setLiabilities] = useState<LiabilityItem[]>([]);
  const [timeline, setTimeline] = useState<NetWorthSnapshot[]>([]);

  // Add Item Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [itemType, setItemType] = useState<'asset' | 'liability'>('asset');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('bank_cash');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');

  const loadData = async () => {
    try {
      await recordMonthlyNetWorthSnapshot();
      const [sum, items, tl] = await Promise.all([
        getNetWorthSummaryV2(),
        getNetWorthItemsV2(),
        getNetWorthTimeline(),
      ]);
      setSummary(sum);
      setAssets(items.assets);
      setLiabilities(items.liabilities);
      setTimeline(tl);
    } catch (e) {
      console.warn('[NetWorthView] Error loading data:', e);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const fetchInit = async () => {
      try {
        await recordMonthlyNetWorthSnapshot();
        const [sum, items, tl] = await Promise.all([
          getNetWorthSummaryV2(),
          getNetWorthItemsV2(),
          getNetWorthTimeline(),
        ]);
        if (isMounted) {
          setSummary(sum);
          setAssets(items.assets);
          setLiabilities(items.liabilities);
          setTimeline(tl);
        }
      } catch (e) {
        console.warn('[NetWorthView] Error loading data:', e);
      }
    };
    void fetchInit();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSaveItem = async () => {
    const num = Number(amount.replace(/[^0-9.]/g, ''));
    if (!num || num <= 0 || !name.trim()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (itemType === 'asset') {
      await saveNetWorthItemV2(
        {
          name: name.trim(),
          category: category as AssetCategory,
          value: num,
          owner: 'Self',
          notes: notes.trim() || undefined,
        },
        'asset'
      );
    } else {
      await saveNetWorthItemV2(
        {
          name: name.trim(),
          category: category as LiabilityCategory,
          totalOutstanding: num,
          borrower: 'Self',
          notes: notes.trim() || undefined,
        },
        'liability'
      );
    }

    setName('');
    setAmount('');
    setNotes('');
    setIsModalOpen(false);
    await loadData();
  };

  const handleDeleteItem = async (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await deleteNetWorthItemV2(id);
    await loadData();
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Hero Net Worth Card */}
      <View style={styles.heroCard}>
        <Text style={styles.heroTag}>TOTAL PORTFOLIO SOLVENCY</Text>
        <Text style={[styles.heroNetWorth, { color: summary.netWorth >= 0 ? '#00E699' : '#F43F5E' }]}>
          {currencySymbol}
          {summary.netWorth.toLocaleString()}
        </Text>
        <Text style={styles.heroSub}>Assets minus all liabilities</Text>

        <View style={styles.heroSplit}>
          <View style={styles.splitBox}>
            <Text style={styles.splitLabel}>TOTAL ASSETS</Text>
            <Text style={[styles.splitVal, { color: theme.primary }]}>
              {currencySymbol}
              {summary.totalAssets.toLocaleString()}
            </Text>
          </View>
          <View style={styles.splitDivider} />
          <View style={styles.splitBox}>
            <Text style={styles.splitLabel}>TOTAL DEBTS</Text>
            <Text style={[styles.splitVal, { color: theme.danger }]}>
              {currencySymbol}
              {summary.totalLiabilities.toLocaleString()}
            </Text>
          </View>
        </View>

        {/* Liquid Cash Runway Banner */}
        <View style={styles.runwayBanner}>
          <MaterialCommunityIcons name="shield-airplane" size={18} color={theme.info}/>
          <Text style={styles.runwayText}>
            Liquid Runway: <Text style={{ color: theme.info, fontWeight: '800' }}>{summary.emergencyFundRunwayMonths} months</Text> ({currencySymbol}{summary.liquidCash.toLocaleString()})
          </Text>
        </View>
      </View>

      {/* Action Row */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.actionBtn, { borderColor: '#00E69940' }]}
          onPress={() => {
            setItemType('asset');
            setCategory('bank_cash');
            setIsModalOpen(true);
          }}
        >
          <MaterialCommunityIcons name="plus-circle" size={18} color={theme.primary}/>
          <Text style={[styles.actionBtnText, { color: theme.primary }]}>+ Add Asset</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, { borderColor: '#F43F5E40' }]}
          onPress={() => {
            setItemType('liability');
            setCategory('personal_loan');
            setIsModalOpen(true);
          }}
        >
          <MaterialCommunityIcons name="minus-circle" size={18} color={theme.danger}/>
          <Text style={[styles.actionBtnText, { color: theme.danger }]}>+ Add Liability</Text>
        </TouchableOpacity>
      </View>

      {/* Itemized Assets Section */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="safe" size={18} color={theme.primary}/>
          <Text style={styles.sectionTitle}>ASSETS INVENTORY ({assets.length})</Text>
        </View>

        {assets.length === 0 ? (
          <Text style={styles.emptyText}>No manual asset items logged yet.</Text>
        ) : (
          assets.map((a) => {
            const meta = ASSET_CATEGORIES.find((c) => c.id === a.category) || { label: a.category, icon: '💎' };
            return (
              <View key={a.id} style={styles.itemRow}>
                <View style={styles.itemIconBox}>
                  <Text style={{ fontSize: 16 }}>{meta.icon}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.itemName}>{a.name}</Text>
                  <Text style={styles.itemMeta}>{meta.label}</Text>
                </View>
                <Text style={[styles.itemAmount, { color: theme.primary }]}>
                  {currencySymbol}
                  {a.value.toLocaleString()}
                </Text>
                <TouchableOpacity style={styles.delBtn} onPress={() => handleDeleteItem(a.id)}>
                  <Ionicons name="trash-outline" size={16} color={theme.textMuted}/>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>

      {/* Financial Timeline */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="timeline-clock-outline" size={18} color={theme.info}/>
          <Text style={styles.sectionTitle}>FINANCIAL TIMELINE ({timeline.length} MO)</Text>
        </View>
        {timeline.length === 0 ? (
          <Text style={styles.emptyText}>Monthly snapshots record automatically as you track assets &amp; debts.</Text>
        ) : (
          <View style={{ gap: 8, marginTop: 6 }}>
            {(() => {
              const maxAbs = Math.max(1, ...timeline.map((t) => Math.abs(t.netWorth)));
              return timeline.slice(-6).map((snap) => {
                const pct = Math.min(100, Math.round((Math.abs(snap.netWorth) / maxAbs) * 100));
                const positive = snap.netWorth >= 0;
                return (
                  <View key={snap.monthKey} style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>{snap.monthKey}</Text>
                      <Text style={{ color: positive ? '#00E699' : '#F43F5E', fontSize: 12, fontWeight: '800' }}>
                        {positive ? '' : '-'}{currencySymbol}{Math.abs(Math.round(snap.netWorth)).toLocaleString()}
                      </Text>
                    </View>
                    <View style={{ height: 6, backgroundColor: theme.bg, borderRadius: 3, overflow: 'hidden' }}>
                      <View
                        style={{
                          height: '100%',
                          width: `${pct}%`,
                          backgroundColor: positive ? '#00E699' : '#F43F5E',
                          borderRadius: 3,
                        }}
                      />
                    </View>
                  </View>
                );
              });
            })()}
          </View>
        )}
      </View>

      {/* Itemized Liabilities Section */}
      <View style={[styles.sectionCard, { marginBottom: 30 }]}>
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="alert-decagram-outline" size={18} color={theme.danger}/>
          <Text style={styles.sectionTitle}>LIABILITIES & DEBTS ({liabilities.length})</Text>
        </View>

        {liabilities.length === 0 ? (
          <Text style={styles.emptyText}>Zero debts logged! High financial freedom.</Text>
        ) : (
          liabilities.map((l) => {
            const meta = LIABILITY_CATEGORIES.find((c) => c.id === l.category) || { label: l.category, icon: '📑' };
            return (
              <View key={l.id} style={styles.itemRow}>
                <View style={[styles.itemIconBox, { backgroundColor: '#F43F5E20', borderColor: '#F43F5E40' }]}>
                  <Text style={{ fontSize: 16 }}>{meta.icon}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.itemName}>{l.name}</Text>
                  <Text style={styles.itemMeta}>{meta.label}</Text>
                </View>
                <Text style={[styles.itemAmount, { color: theme.danger }]}>
                  {currencySymbol}
                  {l.totalOutstanding.toLocaleString()}
                </Text>
                <TouchableOpacity style={styles.delBtn} onPress={() => handleDeleteItem(l.id)}>
                  <Ionicons name="trash-outline" size={16} color={theme.textMuted}/>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>

      {/* Add Modal */}
      <Modal visible={isModalOpen} animationType="slide" transparent onRequestClose={() => setIsModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {itemType === 'asset' ? 'Record Asset Item' : 'Record Liability / Debt'}
              </Text>
              <TouchableOpacity onPress={() => setIsModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textSecondary}/>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Item Name</Text>
              <TextInput
                style={styles.input}
                placeholder={itemType === 'asset' ? 'e.g. HDFC Salary Account, Gold Sovereign' : 'e.g. ICICI Credit Card, Friend Loan'}
                placeholderTextColor={theme.textMuted}value={name}
                onChangeText={setName}
              />

              <Text style={styles.inputLabel}>Valuation / Balance Amount</Text>
              <TextInput
                style={styles.input}
                placeholder="₹ 50000"
                placeholderTextColor={theme.textMuted}keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
              />

              <Text style={styles.inputLabel}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
                {(itemType === 'asset' ? ASSET_CATEGORIES : LIABILITY_CATEGORIES).map((cat) => {
                  const active = category === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.catChip, active && styles.catChipActive]}
                      onPress={() => setCategory(cat.id)}
                    >
                      <Text style={{ fontSize: 13 }}>{cat.icon}</Text>
                      <Text style={[styles.catChipText, active && styles.catChipTextActive]}>{cat.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.inputLabel}>Notes / Folio / Account # (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Branch XYZ, maturity in 2028"
                placeholderTextColor={theme.textMuted}value={notes}
                onChangeText={setNotes}
              />

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: itemType === 'asset' ? '#00E699' : '#F43F5E' }]}
                onPress={handleSaveItem}
              >
                <Text style={styles.submitBtnText}>
                  {itemType === 'asset' ? 'Save Asset' : 'Save Liability'}
                </Text>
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
    color: theme.info,
    letterSpacing: 1,
  },
  heroNetWorth: {
    fontSize: 34,
    fontWeight: '900',
    marginTop: 6,
  },
  heroSub: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  heroSplit: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: theme.bg,
    borderRadius: 14,
    paddingVertical: 12,
    marginTop: 16,
  },
  splitBox: {
    flex: 1,
    alignItems: 'center',
  },
  splitDivider: {
    width: 1,
    backgroundColor: theme.cardBorder,
  },
  splitLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 0.8,
  },
  splitVal: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  runwayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  runwayText: {
    fontSize: 11,
    color: theme.textSecondary,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.surface,
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    gap: 6,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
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
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.textPrimary,
    letterSpacing: 0.8,
  },
  emptyText: {
    fontSize: 12,
    color: theme.textMuted,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
  },
  itemIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#00E69920',
    borderWidth: 1,
    borderColor: '#00E69940',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  itemMeta: {
    fontSize: 10,
    color: theme.textMuted,
    marginTop: 2,
  },
  itemAmount: {
    fontSize: 13,
    fontWeight: '800',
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
  catScroll: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  catChip: {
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
  catChipActive: {
    borderColor: theme.primary,
    backgroundColor: '#00E69920',
  },
  catChipText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  catChipTextActive: {
    color: theme.primary,
    fontWeight: '700',
  },
  submitBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.bg,
  },
});
