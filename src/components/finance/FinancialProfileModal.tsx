import React, { useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { deleteAllLocalFinanceData } from '../../services/finance/finance-service';
import type { FinancialProfile } from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const CURRENCIES = ['₹', '$', '€', '£', '¥'];

export interface FinancialProfileModalProps {
  visible: boolean;
  onClose: () => void;
  profile: FinancialProfile;
  onSave: (updates: Partial<FinancialProfile>) => Promise<void>;
}

export function FinancialProfileModal({
  visible,
  onClose,
  profile,
  onSave,
}: FinancialProfileModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [currency, setCurrency] = useState(profile.currency || '₹');
  const [monthlyBudget, setMonthlyBudget] = useState(String(profile.monthlyBudget || 25000));
  const [dailyLimit, setDailyLimit] = useState(String(profile.dailyLimit || 330));
  const [savingsGoal, setSavingsGoal] = useState(String(profile.savingsGoal || 10000));
  const [emergencyTarget, setEmergencyTarget] = useState(String(profile.emergencyFundTarget || 150000));
  const [fireAnnual, setFireAnnual] = useState(String(Math.round((profile.fireTarget || 15000000) / 25)));
  const [cycleStartDay, setCycleStartDay] = useState(String(profile.budgetCycleStartDay || 1));
  const [rolloverEnabled, setRolloverEnabled] = useState(Boolean(profile.rolloverEnabled));
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const parsedBudget = Math.max(0, Number(monthlyBudget) || 25000);
      const parsedDaily = Math.max(1, Number(dailyLimit) || 330);
      const parsedSavings = Math.max(0, Number(savingsGoal) || 0);
      const parsedEmergency = Math.max(0, Number(emergencyTarget) || 0);
      const parsedFireAnnual = Math.max(0, Number(fireAnnual) || parsedBudget * 12);
      const parsedCycle = Math.min(28, Math.max(1, Number(cycleStartDay) || 1));

      await onSave({
        currency,
        monthlyBudget: parsedBudget,
        monthlyExpenses: parsedBudget,
        dailyLimit: parsedDaily,
        savingsGoal: parsedSavings,
        emergencyFundTarget: parsedEmergency,
        fireTarget: parsedFireAnnual * 25,
        budgetCycleStartDay: parsedCycle,
        rolloverEnabled,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <MaterialCommunityIcons name="tune-variant" size={22} color={theme.success}/>
              <Text style={styles.title}>Finance Profile &amp; Budget Cycle</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textSecondary}/>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
            <Text style={styles.label}>Currency Symbol</Text>
            <View style={styles.chipRow}>
              {CURRENCIES.map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setCurrency(c)}
                  style={[styles.currencyChip, currency === c && styles.currencyChipActive]}
                >
                  <Text style={[styles.currencyText, currency === c && styles.currencyTextActive]}>
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Monthly Budget ({currency})</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={monthlyBudget}
              onChangeText={setMonthlyBudget}
              placeholder="25000"
              placeholderTextColor={theme.textMuted}/>

            <Text style={styles.label}>Daily Spend Limit ({currency}/day — turns RED if over)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={dailyLimit}
              onChangeText={setDailyLimit}
              placeholder="330"
              placeholderTextColor={theme.textMuted}/>

            <Text style={styles.label}>Monthly Savings Goal ({currency})</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={savingsGoal}
              onChangeText={setSavingsGoal}
              placeholder="10000"
              placeholderTextColor={theme.textMuted}/>

            <Text style={styles.label}>Emergency Fund Target ({currency})</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={emergencyTarget}
              onChangeText={setEmergencyTarget}
              placeholder="150000"
              placeholderTextColor={theme.textMuted}/>

            <Text style={styles.label}>Annual Expense for FIRE ({currency})</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={fireAnnual}
              onChangeText={setFireAnnual}
              placeholder="600000"
              placeholderTextColor={theme.textMuted}/>

            <Text style={styles.label}>Budget Cycle Start Day (1–28, e.g. Salary Day)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={cycleStartDay}
              onChangeText={setCycleStartDay}
              placeholder="1"
              placeholderTextColor={theme.textMuted}/>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Budget Rollover</Text>
                <Text style={styles.switchSub}>
                  Carry unused monthly category budget into the next cycle.
                </Text>
              </View>
              <Switch
                value={rolloverEnabled}
                onValueChange={setRolloverEnabled}
                trackColor={{ false: '#1E293B', true: 'rgba(16,185,129,0.4)' }}
                thumbColor={rolloverEnabled ? '#10B981' : '#64748B'}
              />
            </View>

            <TouchableOpacity
              style={{
                marginTop: 18,
                paddingVertical: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: 'rgba(244, 63, 94, 0.45)',
                backgroundColor: 'rgba(244, 63, 94, 0.1)',
                alignItems: 'center',
              }}
              onPress={() => {
                Alert.alert(
                  'Delete All Local Finance Data?',
                  'This permanently clears all local transactions, accounts, EMIs, goals, and vault items.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete All',
                      style: 'destructive',
                      onPress: () => {
                        void deleteAllLocalFinanceData().then(() => onClose());
                      },
                    },
                  ]
                );
              }}
            >
              <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 13 }}>
                Delete All Local Finance Data
              </Text>
            </TouchableOpacity>
          </ScrollView>

          <TouchableOpacity
            style={[styles.saveBtn, saving && { opacity: 0.6 }]}
            disabled={saving}
            onPress={handleSave}
          >
            <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Finance Profile'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textSecondary,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 10,
  },
  currencyChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  currencyChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderColor: theme.primary,
  },
  currencyText: {
    color: theme.textSecondary,
    fontWeight: '700',
    fontSize: 15,
  },
  currencyTextActive: {
    color: theme.primary,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    padding: 12,
    backgroundColor: theme.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  switchTitle: {
    color: theme.textPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  switchSub: {
    color: theme.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  saveBtn: {
    marginTop: 12,
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: {
    color: theme.bg,
    fontWeight: '800',
    fontSize: 15,
  },
});
