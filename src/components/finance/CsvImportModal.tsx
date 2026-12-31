import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { generateTransactionsCsv } from '../../services/finance/finance-service';
import { importBankCsvStatement } from '../../services/finance/statement-importer';
import type { FinanceTransaction } from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface CsvImportModalProps {
  visible: boolean;
  onClose: () => void;
  transactions: FinanceTransaction[];
  onImported: () => Promise<void>;
}

export function CsvImportModal({
  visible,
  onClose,
  transactions,
  onImported,
}: CsvImportModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [csvInput, setCsvInput] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleImport = async () => {
    if (!csvInput.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await importBankCsvStatement(csvInput);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStatus(
        `Parsed ${res.parsed} rows: ${res.imported} imported, ${res.merged} deduped, ${res.pendingReview} in Inbox.`
      );
      if (res.imported > 0 || res.pendingReview > 0) {
        await onImported();
      }
    } catch (e: any) {
      setStatus(e?.message || 'Could not parse CSV.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportShare = async () => {
    const csv = generateTransactionsCsv(transactions);
    await Clipboard.setStringAsync(csv);
    await Share.share({
      title: 'NeuroFinance_Ledger.csv',
      message: csv,
    });
    setStatus(`Exported & copied ${transactions.length} transactions as CSV.`);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.sheet}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 12 }}
          >
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <MaterialCommunityIcons name="file-delimited-outline" size={22} color={theme.info}/>
              <Text style={styles.title}>CSV Statement Import &amp; Export</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textSecondary}/>
            </TouchableOpacity>
          </View>

          <Text style={styles.sub}>
            Play-safe alternative to SMS permission (works on Android &amp; iOS). Paste bank CSV rows with Date, Narration/Description, and Debit/Credit/Amount columns.
          </Text>

          <TextInput
            style={styles.textArea}
            multiline
            numberOfLines={6}
            placeholder={'Date,Narration,Debit,Credit\n2026-12-01,UPI/Swiggy,450,\n2026-12-02,Salary,,50000'}
            placeholderTextColor={theme.textMuted}value={csvInput}
            onChangeText={setCsvInput}
          />

          {status && (
            <View style={styles.statusBox}>
              <Text style={styles.statusText}>{status}</Text>
            </View>
          )}

          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.importBtn, busy && { opacity: 0.6 }]}
              disabled={busy}
              onPress={handleImport}
            >
              <Text style={styles.importBtnText}>{busy ? 'Importing...' : 'Import CSV Rows'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.exportBtn} onPress={handleExportShare}>
              <MaterialCommunityIcons name="export-variant" size={16} color={theme.success}/>
              <Text style={styles.exportBtnText}>Export ({transactions.length})</Text>
            </TouchableOpacity>
          </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.8)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sub: { color: theme.textSecondary, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  textArea: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 12,
    padding: 12,
    color: theme.textPrimary,
    fontSize: 12,
    minHeight: 130,
    textAlignVertical: 'top',
  },
  statusBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  statusText: { color: theme.primary, fontSize: 12, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  importBtn: {
    flex: 1,
    backgroundColor: theme.info,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  importBtnText: { color: theme.bg, fontWeight: '800', fontSize: 13 },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  exportBtnText: { color: theme.primary, fontWeight: '800', fontSize: 13 },
});
