import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { FinanceTransaction } from '../../services/finance/finance-types';

const QUICK_PRESETS = [
  { label: '☕ ₹20', amount: 20, category: 'Food & Dining', desc: 'Tea / Coffee' },
  { label: '🛺 ₹50', amount: 50, category: 'Transportation', desc: 'Auto / Ride' },
  { label: '🍱 ₹120', amount: 120, category: 'Food & Dining', desc: 'Lunch / Meal' },
  { label: '🛒 ₹250', amount: 250, category: 'Shopping', desc: 'Groceries / Essentials' },
];

const QUICK_CATS = [
  'Food & Dining',
  'Transportation',
  'Bills & Utilities',
  'Shopping',
  'Other',
];

export interface QuickSpendBarProps {
  currencySymbol: string;
  onQuickLog: (tx: Partial<FinanceTransaction>) => Promise<void>;
}

export function QuickSpendBar({ currencySymbol, onQuickLog }: QuickSpendBarProps) {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food & Dining');
  const [saving, setSaving] = useState(false);

  const submit = async (amt: number, cat: string, desc: string) => {
    if (amt <= 0 || saving) return;
    setSaving(true);
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      await onQuickLog({
        amount: amt,
        type: 'expense',
        category: cat,
        categoryGroup: cat === 'Bills & Utilities' ? 'household' : 'personal',
        spentOn: 'personal',
        paymentMethod: 'upi',
        date: new Date().toISOString().split('T')[0],
        description: desc,
        source: 'manual',
      });
      setAmount('');
    } finally {
      setSaving(false);
    }
  };

  const parsedAmt = Number(amount) || 0;

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <MaterialCommunityIcons name="lightning-bolt" size={14} color="#10B981" />
        <Text style={styles.heading}>2-SECOND QUICK LOG</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets}>
        {QUICK_PRESETS.map((p) => (
          <TouchableOpacity
            key={p.label}
            style={styles.presetChip}
            disabled={saving}
            onPress={() => void submit(p.amount, p.category, p.desc)}
          >
            <Text style={styles.presetText}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.amtInput}
          keyboardType="numeric"
          placeholder={`${currencySymbol} Amount`}
          placeholderTextColor="#475569"
          value={amount}
          onChangeText={setAmount}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          {QUICK_CATS.map((c) => (
            <TouchableOpacity
              key={c}
              onPress={() => setCategory(c)}
              style={[styles.catChip, category === c && styles.catChipActive]}
            >
              <Text style={[styles.catText, category === c && { color: '#38BDF8' }]}>
                {c.split(' ')[0]}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity
          style={[styles.goBtn, (parsedAmt <= 0 || saving) && { opacity: 0.45 }]}
          disabled={parsedAmt <= 0 || saving}
          onPress={() => void submit(parsedAmt, category, `Quick: ${category}`)}
        >
          <Text style={styles.goBtnText}>Log</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 10,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  heading: { color: '#10B981', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  presets: { gap: 8, paddingBottom: 8 },
  presetChip: {
    backgroundColor: '#070A11',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  presetText: { color: '#F8FAFC', fontSize: 12, fontWeight: '800' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  amtInput: {
    width: 82,
    backgroundColor: '#070A11',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  catChip: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: '#070A11',
    borderWidth: 1,
    borderColor: '#1E293B',
    marginRight: 5,
  },
  catChipActive: { borderColor: '#38BDF8', backgroundColor: 'rgba(56,189,248,0.14)' },
  catText: { color: '#94A3B8', fontSize: 11, fontWeight: '700' },
  goBtn: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  goBtnText: { color: '#070A11', fontSize: 12, fontWeight: '900' },
});
