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
  deleteVaultItem,
  estimateIndiaIncomeTax,
  getCombinedHouseholdIncome,
  getTaxYearSummary,
  getVaultItems,
  saveVaultItem,
} from '../../services/finance/finance-service';
import type { FinanceVaultItem } from '../../services/finance/finance-types';
import { FinanceQuestsView } from './FinanceQuestsView';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const VAULT_KINDS: { id: FinanceVaultItem['kind']; label: string; icon: string }[] = [
  { id: 'insurance', label: 'Insurance Policy', icon: 'shield-check-outline' },
  { id: 'tax_deduction', label: 'Tax (80C/80D)', icon: 'file-percent-outline' },
  { id: 'document', label: 'Document / Receipt', icon: 'folder-lock-outline' },
];

export interface FinanceVaultViewProps {
  currencySymbol: string;
}

export function FinanceVaultView({ currencySymbol }: FinanceVaultViewProps) {
  const styles = useThemedStyles(createStyles);
  const [items, setItems] = useState<FinanceVaultItem[]>([]);
  const [filterKind, setFilterKind] = useState<'all' | FinanceVaultItem['kind']>('all');
  const [annualIncome, setAnnualIncome] = useState('1200000');
  const [hraExempt, setHraExempt] = useState('0');
  const [fySummary, setFySummary] = useState<{ fyLabel: string; ledgerIncome: number; ledgerBusinessExpense: number; ledgerTaxRelated: number } | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [kind, setKind] = useState<FinanceVaultItem['kind']>('insurance');
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [amount, setAmount] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [coverageAmount, setCoverageAmount] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [nominee, setNominee] = useState('');
  const [attachmentUri, setAttachmentUri] = useState('');

  const refresh = async () => {
    const vList = await getVaultItems();
    setItems(vList);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const [vList, hh, fy] = await Promise.all([getVaultItems(), getCombinedHouseholdIncome(), getTaxYearSummary()]);
      if (active) {
        setItems(vList);
        setFySummary(fy);
        if (fy.ledgerIncome > 0) {
          setAnnualIncome(String(fy.ledgerIncome));
        } else if (hh.effectiveTotalMonthlyIncome > 0) {
          setAnnualIncome(String(Math.round(hh.effectiveTotalMonthlyIncome * 12)));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    if (!title.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveVaultItem({
      kind,
      title: title.trim(),
      providerOrSection: provider.trim() || undefined,
      amount: Number(amount) || 0,
      renewalOrDate: dateStr.trim() || undefined,
      coverageAmount: Number(coverageAmount) || undefined,
      policyNumber: policyNumber.trim() || undefined,
      nominee: nominee.trim() || undefined,
      attachmentUri: attachmentUri.trim() || undefined,
    });
    setTitle('');
    setProvider('');
    setAmount('');
    setDateStr('');
    setCoverageAmount('');
    setPolicyNumber('');
    setNominee('');
    setAttachmentUri('');
    setShowAdd(false);
    await refresh();
  };

  const taxItems = items.filter((i) => i.kind === 'tax_deduction');
  const total80C = taxItems
    .filter((i) => !(i.providerOrSection || '').toLowerCase().includes('80d'))
    .reduce((s, i) => s + (i.amount || 0), 0);
  const total80D = taxItems
    .filter((i) => (i.providerOrSection || '').toLowerCase().includes('80d'))
    .reduce((s, i) => s + (i.amount || 0), 0);
  const taxEstimate = estimateIndiaIncomeTax({
    annualIncome: Number(annualIncome) || 0,
    deductions80C: total80C,
    deductions80D: total80D,
    hraOrOtherExempt: Number(hraExempt) || 0,
  });
  const filteredItems = filterKind === 'all' ? items : items.filter((i) => i.kind === filterKind);

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      <FinanceQuestsView />

      {/* Tax Preparation Workspace (India FY) */}
      <View style={styles.taxCard}>
        <View style={styles.taxHeader}>
          <View>
            <Text style={styles.taxTag}>TAX PREPARATION WORKSPACE</Text>
            <Text style={styles.taxTitle}>Old vs New Regime Estimator</Text>
          </View>
          <View style={styles.taxBadge}>
            <Text style={styles.taxBadgeText}>{taxEstimate.recommended}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.taxInputLabel}>Annual Income ({currencySymbol})</Text>
            <TextInput
              style={styles.taxInput}
              keyboardType="numeric"
              value={annualIncome}
              onChangeText={setAnnualIncome}
              placeholderTextColor="#475569"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.taxInputLabel}>HRA / Other Exempt</Text>
            <TextInput
              style={styles.taxInput}
              keyboardType="numeric"
              value={hraExempt}
              onChangeText={setHraExempt}
              placeholderTextColor="#475569"
            />
          </View>
        </View>
        <View style={styles.taxMeterRow}>
          <Text style={styles.taxMeterLabel}>
            80C Logged: {currencySymbol}{Math.min(150000, total80C).toLocaleString()} / {currencySymbol}1,50,000
          </Text>
          <Text style={styles.taxMeterLabel}>
            80D: {currencySymbol}{total80D.toLocaleString()}
          </Text>
        </View>
        <View style={styles.taxBarTrack}>
          <View
            style={[
              styles.taxBarFill,
              { width: `${Math.min(100, Math.round((total80C / 150000) * 100))}%` },
            ]}
          />
        </View>
        <View style={styles.taxCompareRow}>
          <View style={styles.taxRegimeBox}>
            <Text style={styles.taxRegimeLabel}>New Regime Tax</Text>
            <Text style={styles.taxRegimeVal}>{currencySymbol}{taxEstimate.newRegimeTax.toLocaleString()}</Text>
          </View>
          <View style={styles.taxRegimeBox}>
            <Text style={styles.taxRegimeLabel}>Old Regime Tax</Text>
            <Text style={styles.taxRegimeVal}>{currencySymbol}{taxEstimate.oldRegimeTax.toLocaleString()}</Text>
          </View>
        </View>
        <Text style={styles.taxSaveNote}>
          {taxEstimate.recommended} saves {currencySymbol}{taxEstimate.savings.toLocaleString()}/yr
        </Text>
        {fySummary && (
          <Text style={{ color: '#94A3B8', fontSize: 11, marginTop: 6, textAlign: 'center' }}>
            {fySummary.fyLabel} Ledger: Income {currencySymbol}{fySummary.ledgerIncome.toLocaleString()} • Business Exp {currencySymbol}{fySummary.ledgerBusinessExpense.toLocaleString()} • Tax-Related {currencySymbol}{fySummary.ledgerTaxRelated.toLocaleString()}
          </Text>
        )}
      </View>

      {/* Vault Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>INSURANCE, TAX &amp; DOCUMENT VAULT ({filteredItems.length})</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowAdd(true)}>
          <Ionicons name="add" size={16} color="#070A11" />
          <Text style={styles.addBtnText}>Add Item</Text>
        </TouchableOpacity>
      </View>

      {/* Folder Filter Pills */}
      <View style={[styles.chipRow, { marginBottom: 12 }]}>
        {([
          { id: 'all', label: 'All' },
          { id: 'insurance', label: 'Insurance' },
          { id: 'tax_deduction', label: 'Tax' },
          { id: 'document', label: 'Docs' },
        ] as const).map((f) => (
          <TouchableOpacity
            key={f.id}
            style={[styles.chip, filterKind === f.id && styles.chipActive]}
            onPress={() => setFilterKind(f.id)}
          >
            <Text style={[styles.chipText, filterKind === f.id && { color: '#10B981' }]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {filteredItems.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons name="shield-lock-outline" size={30} color="#38BDF8" />
          <Text style={styles.emptyTitle}>Your Private Finance Vault</Text>
          <Text style={styles.emptySub}>
            Store Health/Term Insurance coverage &amp; nominees, 80C/80D tax deductions, and receipt/policy URIs locally.
          </Text>
        </View>
      ) : (
        filteredItems.map((item) => (
          <View key={item.id} style={styles.itemCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.itemMeta}>
                {item.kind.replace('_', ' ').toUpperCase()}
                {item.providerOrSection ? ` • ${item.providerOrSection}` : ''}
                {item.renewalOrDate ? ` • ${item.renewalOrDate}` : ''}
              </Text>
              {(item.coverageAmount || item.policyNumber || item.nominee || item.attachmentUri) && (
                <Text style={styles.itemExtra}>
                  {item.coverageAmount ? `Cover: ${currencySymbol}${item.coverageAmount.toLocaleString()} ` : ''}
                  {item.policyNumber ? `• #${item.policyNumber} ` : ''}
                  {item.nominee ? `• Nominee: ${item.nominee} ` : ''}
                  {item.attachmentUri ? '• Doc Linked' : ''}
                </Text>
              )}
            </View>
            {item.amount > 0 && (
              <Text style={styles.itemAmt}>
                {currencySymbol}
                {item.amount.toLocaleString()}
              </Text>
            )}
            <TouchableOpacity
              style={{ marginLeft: 10 }}
              onPress={() => void deleteVaultItem(item.id).then(() => refresh())}
            >
              <Ionicons name="trash-outline" size={16} color="#F43F5E" />
            </TouchableOpacity>
          </View>
        ))
      )}

      <Modal visible={showAdd} transparent animationType="slide" onRequestClose={() => setShowAdd(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Add to Vault</Text>
            <View style={styles.chipRow}>
              {VAULT_KINDS.map((k) => (
                <TouchableOpacity
                  key={k.id}
                  onPress={() => setKind(k.id)}
                  style={[styles.chip, kind === k.id && styles.chipActive]}
                >
                  <Text style={styles.chipText}>{k.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Title (e.g. HDFC Ergo Health, PPF 80C)"
              placeholderTextColor="#475569"
              value={title}
              onChangeText={setTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="Provider / Tax Section (e.g. Section 80C, LIC)"
              placeholderTextColor="#475569"
              value={provider}
              onChangeText={setProvider}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder={`Amount (${currencySymbol})`}
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Date / Renewal (YYYY-MM-DD)"
                placeholderTextColor="#475569"
                value={dateStr}
                onChangeText={setDateStr}
              />
            </View>
            {kind === 'insurance' && (
              <>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder={`Sum Assured (${currencySymbol})`}
                    placeholderTextColor="#475569"
                    keyboardType="numeric"
                    value={coverageAmount}
                    onChangeText={setCoverageAmount}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Policy Number"
                    placeholderTextColor="#475569"
                    value={policyNumber}
                    onChangeText={setPolicyNumber}
                  />
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Nominee Name"
                  placeholderTextColor="#475569"
                  value={nominee}
                  onChangeText={setNominee}
                />
              </>
            )}
            <TextInput
              style={styles.input}
              placeholder="Document / Receipt Link or File Ref (optional)"
              placeholderTextColor="#475569"
              value={attachmentUri}
              onChangeText={setAttachmentUri}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAdd(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
                <Text style={styles.saveText}>Save to Vault</Text>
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
  questCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
    marginBottom: 14,
  },
  sectionTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 },
  questRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  questName: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  questBadge: { color: theme.primary, fontSize: 12, fontWeight: '900' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  addBtnText: { color: theme.bg, fontSize: 12, fontWeight: '800' },
  emptyCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  emptyTitle: { color: theme.textPrimary, fontWeight: '800', fontSize: 14, marginTop: 8 },
  emptySub: { color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: 4, lineHeight: 17 },
  itemCard: {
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
  itemTitle: { color: theme.textPrimary, fontWeight: '800', fontSize: 14 },
  itemMeta: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  itemAmt: { color: theme.info, fontWeight: '900', fontSize: 14 },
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  chipActive: { borderColor: theme.primary, backgroundColor: 'rgba(16,185,129,0.14)' },
  chipText: { color: theme.textPrimary, fontSize: 11, fontWeight: '700' },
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
  taxCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
  },
  taxHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  taxTag: { color: theme.info, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  taxTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800', marginTop: 2 },
  taxBadge: { backgroundColor: 'rgba(16,185,129,0.18)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  taxBadgeText: { color: theme.primary, fontSize: 11, fontWeight: '800' },
  taxInputLabel: { color: theme.textSecondary, fontSize: 10, fontWeight: '700', marginBottom: 4 },
  taxInput: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    color: theme.textPrimary,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
  },
  taxMeterRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  taxMeterLabel: { color: theme.textSecondary, fontSize: 11, fontWeight: '600' },
  taxBarTrack: { height: 6, backgroundColor: theme.cardBorder, borderRadius: 3, overflow: 'hidden', marginTop: 6 },
  taxBarFill: { height: '100%', backgroundColor: theme.info, borderRadius: 3 },
  taxCompareRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  taxRegimeBox: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  taxRegimeLabel: { color: theme.textMuted, fontSize: 10, fontWeight: '700' },
  taxRegimeVal: { color: theme.textPrimary, fontSize: 14, fontWeight: '800', marginTop: 2 },
  taxSaveNote: { color: theme.primary, fontSize: 11, fontWeight: '700', marginTop: 8, textAlign: 'center' },
  itemExtra: { color: theme.info, fontSize: 10, marginTop: 4, fontWeight: '600' },
});
