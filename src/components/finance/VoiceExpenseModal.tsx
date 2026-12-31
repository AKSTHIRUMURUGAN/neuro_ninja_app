import React, { useEffect, useMemo, useState } from 'react';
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
  CustomCategory,
  FamilyMember,
  FinanceTransaction,
} from '../../services/finance/finance-types';
import { parseVoiceExpense } from '../../services/finance/parsers/voice-expense-parser';
import { normalizeVoiceTranscript } from '../../services/voice/voice-normalizer';
import { voiceService } from '../../services/voice/voice-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface VoiceExpenseModalProps {
  visible: boolean;
  onClose: () => void;
  categories: CustomCategory[];
  members: FamilyMember[];
  currencySymbol: string;
  onSaveTransaction: (tx: Partial<FinanceTransaction>) => Promise<void>;
}

const SAMPLE_PROMPTS = [
  'Spent 450 on lunch at Swiggy via GPay',
  'Paid 1200 for Uber ride yesterday',
  'Received 50000 salary from company',
];

export function VoiceExpenseModal({
  visible,
  onClose,
  categories,
  members,
  currencySymbol,
  onSaveTransaction,
}: VoiceExpenseModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedMemberId, setSelectedMemberId] = useState<string | undefined>(undefined);
  const [amountOverride, setAmountOverride] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const parsed = useMemo(() => parseVoiceExpense(transcript), [transcript]);

  const matchedCategory = useMemo(() => {
    if (selectedCategory) return selectedCategory;
    if (!parsed?.suggestedCategory) return 'Other';
    const found = categories.find(
      (c) => c.name.toLowerCase() === parsed.suggestedCategory.toLowerCase()
    );
    return found?.name || parsed.suggestedCategory;
  }, [selectedCategory, parsed, categories]);

  const matchedMemberId = useMemo(() => {
    if (selectedMemberId) return selectedMemberId;
    if (!parsed?.suggestedMember) return undefined;
    return members.find((mem) =>
      mem.name.toLowerCase().includes(parsed.suggestedMember.toLowerCase())
    )?.id;
  }, [selectedMemberId, parsed, members]);

  useEffect(() => {
    if (!visible) {
      void voiceService.cancelListening();
      return;
    }
    let cancelled = false;
    const offlineEmitter = voiceService.getOfflineEmitter();
    const subOffline = offlineEmitter?.addListener(
      'NinjaOfflineSpeechResult',
      (e: { value?: string }) => {
        setIsListening(false);
        if (e?.value) setTranscript(normalizeVoiceTranscript(e.value));
      }
    );
    const subOfflineErr = offlineEmitter?.addListener(
      'NinjaOfflineSpeechError',
      (e: { value?: string }) => {
        setIsListening(false);
        if (e?.value) setVoiceError(e.value);
      }
    );

    // 1-tap auto-listen when the Voice Expense Modal opens
    const timer = setTimeout(() => {
      if (cancelled) return;
      setVoiceError(null);
      setIsListening(true);
      void voiceService
        .startListening({
          onPartial: (partial) => {
            if (!cancelled) setTranscript(normalizeVoiceTranscript(partial));
          },
        })
        .then((res) => {
          if (cancelled) return;
          setIsListening(false);
          if (res.text) {
            setTranscript(normalizeVoiceTranscript(res.text));
          }
        })
        .catch((e: unknown) => {
          if (cancelled) return;
          setIsListening(false);
          const msg = e instanceof Error ? e.message : 'Voice input failed. You can type below.';
          setVoiceError(msg);
        });
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      subOffline?.remove();
      subOfflineErr?.remove();
    };
  }, [visible]);

  const handleClose = () => {
    void voiceService.cancelListening();
    setIsListening(false);
    setVoiceError(null);
    onClose();
  };

  const handleMicPress = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setVoiceError(null);
    if (isListening) {
      await voiceService.stopListening();
      setIsListening(false);
      return;
    }

    try {
      setIsListening(true);
      const res = await voiceService.startListening({
        onPartial: (partial) => setTranscript(normalizeVoiceTranscript(partial)),
      });
      setIsListening(false);
      if (res.text) {
        setTranscript(normalizeVoiceTranscript(res.text));
      }
    } catch (e: unknown) {
      setIsListening(false);
      const msg = e instanceof Error ? e.message : 'Voice input failed. You can type below.';
      setVoiceError(msg);
    }
  };

  const handleSave = async () => {
    const finalAmount = Number(amountOverride) || parsed?.amount || 0;
    if (finalAmount <= 0) return;

    setIsSaving(true);
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const matchedCatObj = categories.find(
        (c) => c.name.toLowerCase() === matchedCategory.toLowerCase()
      );
      await onSaveTransaction({
        amount: finalAmount,
        type: parsed?.type || 'expense',
        category: matchedCategory,
        categoryGroup: matchedCatObj?.group || 'personal',
        date: parsed?.date || new Date().toISOString().split('T')[0],
        paymentMethod: parsed?.paymentMethod || 'upi',
        description: parsed?.description || transcript.trim(),
        spentOn: matchedMemberId || parsed?.suggestedMember || 'personal',
        source: 'voice',
        merchantName: parsed?.merchantNormalized || parsed?.merchantRaw,
        confidence: parsed?.confidence ?? 0.9,
        isVerified: true,
      });
      setTranscript('');
      setAmountOverride('');
      setSelectedCategory('');
      setSelectedMemberId(undefined);
      handleClose();
    } finally {
      setIsSaving(false);
    }
  };

  const finalAmount = Number(amountOverride) || parsed?.amount || 0;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <MaterialCommunityIcons name="microphone" size={22} color={theme.info}/>
              <Text style={styles.title}>Voice Expense Logger</Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textSecondary}/>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            <TouchableOpacity
              style={[styles.micCard, isListening && styles.micCardActive]}
              onPress={handleMicPress}
              activeOpacity={0.85}
            >
              <View style={[styles.micCircle, isListening && styles.micCircleActive]}>
                <MaterialCommunityIcons
                  name={isListening ? 'waveform' : 'microphone'}
                  size={34}
                  color={isListening ? '#070A11' : '#38BDF8'}
                />
              </View>
              <Text style={styles.micHeadline}>
                {isListening ? 'Listening… Tap to stop' : 'Tap to Speak Expense'}
              </Text>
              <Text style={styles.micSub}>
                Say e.g. &quot;Spent 450 on lunch at Swiggy via GPay&quot;
              </Text>
            </TouchableOpacity>

            {voiceError ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={theme.warning}/>
                <Text style={styles.errorText}>{voiceError}</Text>
              </View>
            ) : null}

            <Text style={styles.sectionLabel}>TRANSCRIPT (EDITABLE)</Text>
            <TextInput
              style={styles.transcriptInput}
              value={transcript}
              onChangeText={setTranscript}
              placeholder="Speak or type e.g. Paid 280 for coffee at Starbucks..."
              placeholderTextColor={theme.textMuted}multiline
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sampleRow}>
              {SAMPLE_PROMPTS.map((sample) => (
                <TouchableOpacity
                  key={sample}
                  style={styles.sampleChip}
                  onPress={() => setTranscript(sample)}
                >
                  <Text style={styles.sampleChipText}>{sample}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {parsed || finalAmount > 0 ? (
              <View style={styles.previewCard}>
                <View style={styles.previewHeader}>
                  <Text style={styles.previewTag}>AUTO-PARSED PREVIEW</Text>
                  <Text style={styles.confidenceText}>
                    {Math.round((parsed?.confidence ?? 0.8) * 100)}% MATCH
                  </Text>
                </View>

                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>AMOUNT ({currencySymbol})</Text>
                    <TextInput
                      style={styles.amountInput}
                      keyboardType="numeric"
                      value={amountOverride || (parsed?.amount ? String(parsed.amount) : '')}
                      onChangeText={setAmountOverride}
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.fieldLabel}>MERCHANT / NOTE</Text>
                    <Text style={styles.previewValue} numberOfLines={1}>
                      {parsed?.merchantNormalized || parsed?.merchantRaw || 'Manual / Voice'}
                    </Text>
                    <Text style={styles.previewSub}>
                      {(parsed?.type || 'expense').toUpperCase()} · {parsed?.paymentMethod || 'upi'} ·{' '}
                      {parsed?.date || 'Today'}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 12 }]}>CATEGORY</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catRow}>
                  {categories.map((cat) => {
                    const active = matchedCategory === cat.name;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[styles.catChip, active && styles.catChipActive]}
                        onPress={() => setSelectedCategory(cat.name)}
                      >
                        <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                          {cat.iconValue} {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </ScrollView>

          <TouchableOpacity
            style={[styles.saveBtn, (finalAmount <= 0 || isSaving) && styles.saveBtnDisabled]}
            disabled={finalAmount <= 0 || isSaving}
            onPress={handleSave}
          >
            <MaterialCommunityIcons name="check-circle" size={18} color={theme.primaryText}/>
            <Text style={styles.saveBtnText}>
              {isSaving
                ? 'Saving...'
                : finalAmount > 0
                  ? `Log ${currencySymbol}${finalAmount.toLocaleString()}`
                  : 'Speak or Enter Amount'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.tabBarBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    maxHeight: '90%',
    borderTopWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: 16,
  },
  micCard: {
    backgroundColor: theme.surface,
    borderRadius: 24,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.22)',
    marginBottom: 14,
  },
  micCardActive: {
    borderColor: theme.primary,
    backgroundColor: theme.primarySoft,
  },
  micCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  micCircleActive: {
    backgroundColor: theme.primary,
  },
  micHeadline: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  micSub: {
    color: theme.textSecondary,
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorText: {
    color: '#FCD34D',
    fontSize: 12,
    flex: 1,
  },
  sectionLabel: {
    color: theme.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  transcriptInput: {
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 12,
    color: theme.textPrimary,
    fontSize: 14,
    minHeight: 62,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  sampleRow: {
    marginTop: 10,
    marginBottom: 14,
  },
  sampleChip: {
    backgroundColor: theme.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  sampleChipText: {
    color: theme.textSecondary,
    fontSize: 11,
  },
  previewCard: {
    backgroundColor: theme.surface,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.28)',
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  previewTag: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  confidenceText: {
    color: theme.info,
    fontSize: 10,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fieldLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
  },
  amountInput: {
    backgroundColor: theme.bg,
    color: theme.primary,
    fontSize: 20,
    fontWeight: '800',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.25)',
  },
  previewValue: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  previewSub: {
    color: theme.textSecondary,
    fontSize: 11,
    marginTop: 3,
  },
  catRow: {
    marginTop: 4,
  },
  catChip: {
    backgroundColor: theme.bg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  catChipActive: {
    backgroundColor: theme.info,
    borderColor: theme.info,
  },
  catChipText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  catChipTextActive: {
    color: theme.bg,
  },
  saveBtn: {
    marginTop: 10,
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnDisabled: {
    opacity: 0.45,
  },
  saveBtnText: {
    color: theme.bg,
    fontSize: 15,
    fontWeight: '800',
  },
});
