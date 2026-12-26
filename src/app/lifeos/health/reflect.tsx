import React, { useCallback, useState } from 'react';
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
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../../components/ui/CozyGlassKit';
import {
  COGNITIVE_DISTORTIONS,
  buildOfflineGentleReframe,
} from '../../../services/health/mind-catalog';
import {
  getRecentCbtReflections,
  saveCbtReflection,
  type CbtReflection,
} from '../../../services/health/mind-engine';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';
import { useNinjaAlert } from '../../../context/ninja-alert-context';

const QUICK_STARTERS = [
  'I feel behind on everything',
  'Overthinking tomorrow',
  'Comparing myself to others',
  'Low energy and frustrated',
];

export default function CbtReflectScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();

  const [situation, setSituation] = useState('');
  const [selectedTraps, setSelectedTraps] = useState<string[]>([]);
  const [reframe, setReframe] = useState('');
  const [recent, setRecent] = useState<CbtReflection[]>([]);
  const [saving, setSaving] = useState(false);

  const loadRecent = useCallback(() => {
    void getRecentCbtReflections(6).then(setRecent);
  }, []);

  useFocusEffect(loadRecent);

  const accent = '#E58FA8';

  const toggleTrap = (id: string) => {
    void Haptics.selectionAsync();
    setSelectedTraps((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const handleSuggestReframe = () => {
    if (!situation.trim()) {
      showToast({
        title: 'Write a quick thought first',
        message: 'Even one short sentence is enough.',
        type: 'info',
        icon: 'sparkles',
      });
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setReframe(buildOfflineGentleReframe(situation, selectedTraps));
  };

  const handleSave = async () => {
    if (!situation.trim() || !reframe.trim() || saving) {
      showToast({
        title: 'Almost there',
        message: 'Add your thought and a gentle reframe before sealing.',
        type: 'warning',
        icon: 'heart',
      });
      return;
    }
    setSaving(true);
    try {
      await saveCbtReflection({
        situationText: situation,
        distortions: selectedTraps,
        reframeText: reframe,
        preStress: 6,
        postStress: 3,
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        title: 'Thought Untangled',
        message: 'Saved privately on your device (+55 XP)',
        type: 'success',
        icon: 'heart',
      });
      setSituation('');
      setSelectedTraps([]);
      setReframe('');
      loadRecent();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={accent} />

      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>GENTLE CBT REFRAME</Text>
          <Text style={styles.headerTitle}>Untangle a Thought</Text>
        </View>
        <TouchableOpacity
          style={styles.journalChip}
          onPress={() => router.push('/lifeos/journal' as any)}
        >
          <Ionicons name="journal-outline" size={14} color={theme.textPrimary} />
          <Text style={styles.journalChipText}>Journal</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Companion Intro */}
        <CozyGlassCard moduleColor={accent} style={styles.introCard}>
          <Image
            source={resolveMascotSource('listening', 58)}
            style={styles.mascot}
            contentFit="contain"
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.introTitle}>A quiet place to set it down</Text>
            <Text style={styles.introSub}>
              No judgment. Catch the heavy thought, spot any trap, and write a kinder truth.
            </Text>
          </View>
        </CozyGlassCard>

        {/* Step 1 */}
        <CozyGlassCard style={styles.stepCard}>
          <Text style={[styles.stepKicker, { color: accent }]}>1. WHAT’S WEIGHING ON YOU?</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.starterRow}>
            {QUICK_STARTERS.map((s) => (
              <TouchableOpacity
                key={s}
                style={styles.starterChip}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSituation(s);
                }}
              >
                <Text style={styles.starterText}>{s}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TextInput
            style={styles.textArea}
            placeholder="Write the thought as honestly as it feels right now..."
            placeholderTextColor={theme.textMuted}
            value={situation}
            onChangeText={setSituation}
            multiline
          />
        </CozyGlassCard>

        {/* Step 2 */}
        <CozyGlassCard style={styles.stepCard}>
          <Text style={[styles.stepKicker, { color: accent }]}>2. SPOT A THINKING TRAP (OPTIONAL)</Text>
          <View style={styles.trapWrap}>
            {COGNITIVE_DISTORTIONS.map((d) => {
              const isSel = selectedTraps.includes(d.id);
              return (
                <TouchableOpacity
                  key={d.id}
                  style={[
                    styles.trapChip,
                    isSel && {
                      borderColor: accent,
                      backgroundColor: hexToRgba(accent, theme.isDark ? 0.28 : 0.2),
                    },
                  ]}
                  onPress={() => toggleTrap(d.id)}
                >
                  <Text style={[styles.trapTitle, isSel && { color: theme.textPrimary }]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </CozyGlassCard>

        {/* Step 3 */}
        <CozyGlassCard style={styles.stepCard}>
          <View style={styles.rowBetween}>
            <Text style={[styles.stepKicker, { color: accent }]}>3. KINDER, BALANCED VIEW</Text>
            <TouchableOpacity
              style={[styles.helperPill, { backgroundColor: hexToRgba(accent, 0.2) }]}
              onPress={handleSuggestReframe}
            >
              <Ionicons name="sparkles" size={13} color={accent} />
              <Text style={[styles.helperText, { color: accent }]}>Help me reframe</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={[styles.textArea, { minHeight: 96 }]}
            placeholder="What would you tell a close friend carrying this exact thought?"
            placeholderTextColor={theme.textMuted}
            value={reframe}
            onChangeText={setReframe}
            multiline
          />
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: accent }]}
            onPress={() => void handleSave()}
            disabled={saving}
          >
            <Text style={styles.primaryBtnText}>
              {saving ? 'Sealing...' : 'Save Gentle Reframe'}
            </Text>
            <Ionicons name="checkmark" size={18} color="#1A0E12" />
          </TouchableOpacity>
        </CozyGlassCard>

        {/* Recent Reflections */}
        {recent.length > 0 && (
          <View style={{ gap: 10 }}>
            <Text style={styles.sectionTitle}>Recent Reframes</Text>
            {recent.map((item) => (
              <CozyGlassCard key={item.id} style={styles.historyCard}>
                <Text style={styles.historyDate}>{item.date}</Text>
                <Text style={styles.historySit}>“{item.situationText}”</Text>
                <Text style={[styles.historyRef, { color: theme.primary }]}>
                  → {item.reframeText}
                </Text>
              </CozyGlassCard>
            ))}
          </View>
        )}
      </ScrollView>
      <LifeOSMascotChatFab buddy="amaidhi" domain="Reflection & Mood" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 10,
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
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: theme.textMuted },
    headerTitle: { fontSize: 20, fontWeight: '800', color: theme.textPrimary },
    journalChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    journalChipText: { fontSize: 12, fontWeight: '700', color: theme.textPrimary },
    scroll: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
    introCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
    mascot: { width: 58, height: 58 },
    introTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    introSub: { fontSize: 12.5, lineHeight: 18, color: theme.textSecondary },
    stepCard: { padding: 16, gap: 10 },
    stepKicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    starterRow: { gap: 6 },
    starterChip: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    starterText: { fontSize: 11.5, fontWeight: '600', color: theme.textSecondary },
    textArea: {
      minHeight: 74,
      borderRadius: 16,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      padding: 12,
      fontSize: 14,
      color: theme.textPrimary,
      textAlignVertical: 'top',
    },
    trapWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    trapChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    trapTitle: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    helperPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
    },
    helperText: { fontSize: 11.5, fontWeight: '800' },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 14,
      borderRadius: 18,
    },
    primaryBtnText: { fontSize: 14.5, fontWeight: '800', color: '#1A0E12' },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    historyCard: { padding: 14, gap: 5 },
    historyDate: { fontSize: 11, fontWeight: '700', color: theme.textMuted },
    historySit: { fontSize: 13.5, fontWeight: '600', color: theme.textPrimary },
    historyRef: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  });
