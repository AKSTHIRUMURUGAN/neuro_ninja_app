import React, { useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../../components/ui/CozyGlassKit';
import { MoodQuadrantGrid } from '../../../components/mind/MoodQuadrantGrid';
import { MoodExpressionRow } from '../../../components/health/MoodExpressionBadge';
import {
  CONTEXT_FACTOR_GROUPS,
  MOOD_QUADRANTS,
  type EmotionWord,
  type MoodQuadrant,
} from '../../../services/health/mind-catalog';
import { saveMindCheckIn } from '../../../services/health/mind-engine';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function MoodCheckInScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [quadrant, setQuadrant] = useState<MoodQuadrant | null>(null);
  const [selectedEmotions, setSelectedEmotions] = useState<string[]>([]);
  const [activeDefinition, setActiveDefinition] = useState<EmotionWord | null>(null);
  const [selectedFactors, setSelectedFactors] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const meta = quadrant ? MOOD_QUADRANTS[quadrant] : null;
  const accent = meta?.color ?? theme.moduleColors?.health ?? '#6AB592';

  const toggleEmotion = (word: EmotionWord) => {
    void Haptics.selectionAsync();
    setActiveDefinition(word);
    setSelectedEmotions((prev) => {
      if (prev.includes(word.label)) return prev.filter((e) => e !== word.label);
      if (prev.length >= 2) return [prev[1], word.label];
      return [...prev, word.label];
    });
  };

  const toggleFactor = (factorId: string) => {
    void Haptics.selectionAsync();
    setSelectedFactors((prev) =>
      prev.includes(factorId) ? prev.filter((f) => f !== factorId) : [...prev, factorId]
    );
  };

  const handleSave = async () => {
    if (!quadrant || saving) return;
    setSaving(true);
    try {
      await saveMindCheckIn({
        quadrant,
        emotions: selectedEmotions.length > 0 ? selectedEmotions : [MOOD_QUADRANTS[quadrant].title],
        factors: selectedFactors,
        note,
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStep(4);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={accent} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => {
            if (step > 1 && step < 4) setStep((s) => (s - 1) as 1 | 2 | 3);
            else router.back();
          }}
        >
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCol}>
          <Text style={styles.kicker}>MOOD METER · STEP {Math.min(step, 3)} OF 3</Text>
          <Text style={styles.headerTitle}>How do you feel?</Text>
        </View>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="close" size={20} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Soft Progress Dots */}
      {step < 4 && (
        <View style={styles.progressRow}>
          {[1, 2, 3].map((idx) => (
            <View
              key={idx}
              style={[
                styles.progressDot,
                idx <= step && { backgroundColor: accent, width: idx === step ? 28 : 14 },
              ]}
            />
          ))}
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {step === 1 && (
          <View style={styles.section}>
            <Text style={styles.promptTitle}>Tap the space that fits your energy</Text>
            <Text style={styles.promptSub}>No right or wrong answer. Just noticing is a kindness.</Text>
            <MoodExpressionRow
              selectedId={quadrant || 'steady'}
              onSelect={(opt) => {
                const map: Record<string, MoodQuadrant> = {
                  heavy: 'heavy',
                  low: 'heavy',
                  steady: 'serene',
                  bright: 'bright',
                  radiant: 'charged',
                };
                setQuadrant(map[opt.id] ?? 'serene');
              }}
            />
            <MoodQuadrantGrid
              selected={quadrant}
              onSelect={(q) => {
                setQuadrant(q);
                setSelectedEmotions([]);
                setActiveDefinition(null);
                setStep(2);
              }}
            />
          </View>
        )}

        {step === 2 && meta && (
          <View style={styles.section}>
            <Text style={styles.promptTitle}>Pick up to 2 words</Text>
            <Text style={styles.promptSub}>
              Naming a feeling gently helps your nervous system settle.
            </Text>

            <View style={styles.chipWrap}>
              {meta.emotions.map((word) => {
                const isSel = selectedEmotions.includes(word.label);
                return (
                  <TouchableOpacity
                    key={word.id}
                    activeOpacity={0.82}
                    style={[
                      styles.wordChip,
                      isSel && {
                        backgroundColor: hexToRgba(meta.color, theme.isDark ? 0.34 : 0.25),
                        borderColor: meta.color,
                      },
                    ]}
                    onPress={() => toggleEmotion(word)}
                  >
                    <Text
                      style={[
                        styles.wordText,
                        isSel && { color: theme.textPrimary, fontWeight: '800' },
                      ]}
                    >
                      {word.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {activeDefinition && (
              <CozyGlassCard moduleColor={meta.color} style={styles.defCard}>
                <Text style={[styles.defWord, { color: meta.color }]}>
                  {activeDefinition.label}
                </Text>
                <Text style={styles.defText}>{activeDefinition.definition}</Text>
              </CozyGlassCard>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: meta.color }]}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setStep(3);
              }}
            >
              <Text style={styles.primaryBtnText}>Continue</Text>
              <Ionicons name="arrow-forward" size={16} color="#0A1410" />
            </TouchableOpacity>
          </View>
        )}

        {step === 3 && meta && (
          <View style={styles.section}>
            <Text style={styles.promptTitle}>What might be shaping this?</Text>
            <Text style={styles.promptSub}>Optional taps — helps reveal your mood patterns over time.</Text>

            {CONTEXT_FACTOR_GROUPS.map((grp) => (
              <View key={grp.group} style={styles.factorGroup}>
                <Text style={styles.groupLabel}>{grp.group}</Text>
                <View style={styles.chipWrap}>
                  {grp.items.map((item) => {
                    const isSel = selectedFactors.includes(item.id);
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.factorChip,
                          isSel && {
                            backgroundColor: hexToRgba(meta.color, theme.isDark ? 0.28 : 0.2),
                            borderColor: meta.color,
                          },
                        ]}
                        onPress={() => toggleFactor(item.id)}
                      >
                        <Ionicons
                          name={item.icon as any}
                          size={14}
                          color={isSel ? meta.color : theme.textSecondary}
                        />
                        <Text
                          style={[
                            styles.factorText,
                            isSel && { color: theme.textPrimary, fontWeight: '800' },
                          ]}
                        >
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ))}

            <TextInput
              style={styles.noteInput}
              placeholder="Optional 1-line note (stays private on device)..."
              placeholderTextColor={theme.textMuted}
              value={note}
              onChangeText={setNote}
              multiline
            />

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: meta.color }]}
              onPress={() => void handleSave()}
              disabled={saving}
            >
              <Text style={styles.primaryBtnText}>
                {saving ? 'Saving gently...' : 'Seal Check-In'}
              </Text>
              <Ionicons name="checkmark" size={18} color="#0A1410" />
            </TouchableOpacity>
          </View>
        )}

        {step === 4 && meta && (
          <View style={styles.receiptWrap}>
            <CozyGlassCard moduleColor={meta.color} style={styles.receiptCard}>
              <View
                style={[
                  styles.mascotCircle,
                  { backgroundColor: hexToRgba(meta.color, 0.18) },
                ]}
              >
                <Image
                  source={resolveMascotSource(meta.mascotPose, 96)}
                  style={styles.mascotImg}
                  contentFit="contain"
                />
              </View>
              <Text style={styles.receiptTitle}>
                Noted: {selectedEmotions.length > 0 ? selectedEmotions.join(' · ') : meta.title}
              </Text>
              <Text style={styles.receiptMsg}>{meta.amaidhiLine}</Text>
            </CozyGlassCard>

            <Text style={styles.suggestHeading}>Suggested right now</Text>

            <TouchableOpacity
              style={[styles.actionCard, { borderColor: hexToRgba(meta.color, 0.5) }]}
              onPress={() => router.replace(meta.primaryAction.route as any)}
            >
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: hexToRgba(meta.color, 0.2) },
                ]}
              >
                <Ionicons name={meta.primaryAction.icon as any} size={20} color={meta.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>{meta.primaryAction.label}</Text>
                <Text style={styles.actionSub}>{meta.primaryAction.subtitle}</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={meta.color} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.replace(meta.secondaryAction.route as any)}
            >
              <View style={[styles.actionIcon, { backgroundColor: theme.glassChipBg ?? theme.surfaceElevated }]}>
                <Ionicons name={meta.secondaryAction.icon as any} size={20} color={theme.textPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>{meta.secondaryAction.label}</Text>
                <Text style={styles.actionSub}>{meta.secondaryAction.subtitle}</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={theme.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.doneLink}
              onPress={() => router.back()}
            >
              <Text style={styles.doneLinkText}>Return to Amaidhi Sanctuary</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
      <LifeOSMascotChatFab buddy="uyir" domain="Health Check-in" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 6,
      gap: 10,
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    headerCol: {
      flex: 1,
    },
    kicker: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: theme.textMuted,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    progressRow: {
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 16,
      paddingBottom: 10,
    },
    progressDot: {
      height: 5,
      width: 14,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
    },
    scroll: {
      paddingHorizontal: 16,
      paddingBottom: 40,
    },
    section: {
      gap: 16,
      paddingTop: 4,
    },
    promptTitle: {
      fontSize: 22,
      fontWeight: '800',
      color: theme.textPrimary,
      letterSpacing: -0.3,
    },
    promptSub: {
      fontSize: 13.5,
      color: theme.textSecondary,
      lineHeight: 19,
      marginTop: -8,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 9,
    },
    wordChip: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    wordText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    defCard: {
      padding: 14,
      gap: 4,
    },
    defWord: {
      fontSize: 13,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    defText: {
      fontSize: 13,
      lineHeight: 18,
      color: theme.textSecondary,
    },
    factorGroup: {
      gap: 8,
    },
    groupLabel: {
      fontSize: 11.5,
      fontWeight: '800',
      letterSpacing: 0.6,
      color: theme.textMuted,
      textTransform: 'uppercase',
    },
    factorChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    factorText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    noteInput: {
      minHeight: 74,
      borderRadius: 18,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      padding: 14,
      fontSize: 14,
      color: theme.textPrimary,
      textAlignVertical: 'top',
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 14,
      borderRadius: 18,
      marginTop: 4,
    },
    primaryBtnText: {
      fontSize: 14.5,
      fontWeight: '800',
      color: '#0A1410',
    },
    receiptWrap: {
      gap: 12,
      paddingTop: 10,
    },
    receiptCard: {
      alignItems: 'center',
      padding: 22,
      gap: 10,
    },
    mascotCircle: {
      width: 110,
      height: 110,
      borderRadius: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mascotImg: {
      width: 96,
      height: 96,
    },
    receiptTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: theme.textPrimary,
      textAlign: 'center',
    },
    receiptMsg: {
      fontSize: 14,
      lineHeight: 20,
      color: theme.textSecondary,
      textAlign: 'center',
    },
    suggestHeading: {
      fontSize: 13,
      fontWeight: '800',
      letterSpacing: 0.4,
      color: theme.textMuted,
      marginTop: 4,
      textTransform: 'uppercase',
    },
    actionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 20,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    actionIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    actionSub: {
      fontSize: 12,
      color: theme.textSecondary,
      marginTop: 1,
    },
    doneLink: {
      alignItems: 'center',
      paddingVertical: 14,
    },
    doneLinkText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
  });
