import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { NinjaMascotStage } from '../../components/voice/NinjaMascotStage';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import {
  clearSoftOverride,
  getConfiguredPersonalityMode,
  getSoftOverrideRemainingMs,
  hasSeenSavageBanner,
  markSavageBannerSeen,
  setPersonalityMode,
  type KagePersonalityMode,
} from '../../services/ai/roast-mode-service';
import type { NinjaThemeTokens } from '../../constants/theme';

const MODE_OPTIONS: {
  id: KagePersonalityMode;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    id: 'soft',
    title: 'Soft (Default)',
    subtitle: 'Calm, supportive, zero teasing or roasts',
    icon: 'heart-outline',
  },
  {
    id: 'roast',
    title: 'Roast',
    subtitle: 'Playful teasing about app behavior only (snoozes, streaks, focus)',
    icon: 'flame-outline',
  },
  {
    id: 'savage',
    title: 'Savage',
    subtitle: 'Stronger punchlines, still behavior only & joke-first',
    icon: 'flame',
  },
];

export default function KagePersonalityScreen() {
  const router = useRouter();
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { language } = usePersonalityLanguage();

  const [mode, setMode] = useState<KagePersonalityMode>('soft');
  const [overrideLeftMs, setOverrideLeftMs] = useState(0);
  const [showSavageBanner, setShowSavageBanner] = useState(false);

  useEffect(() => {
    void Promise.all([
      getConfiguredPersonalityMode(),
      getSoftOverrideRemainingMs(),
    ]).then(([m, left]) => {
      setMode(m);
      setOverrideLeftMs(left);
    });
  }, []);

  const handleSelect = async (next: KagePersonalityMode) => {
    void Haptics.selectionAsync();
    if (next === 'savage') {
      const seen = await hasSeenSavageBanner();
      if (!seen) {
        setShowSavageBanner(true);
        await markSavageBannerSeen();
      }
    } else {
      setShowSavageBanner(false);
    }
    setMode(next);
    setOverrideLeftMs(0);
    await setPersonalityMode(next);
  };

  const sampleText =
    mode === 'soft'
      ? language === 'tanglish'
        ? 'Paravala bro, konjam konjama mudichidalam.'
        : 'No rush — let us take one small step.'
      : mode === 'roast'
        ? language === 'tanglish'
          ? 'Dei, indha task ah 3 vaati thallita bro, naalaiku varadhu.'
          : 'Snoozed 3 times already — tomorrow never arrives by itself.'
        : language === 'tanglish'
          ? 'Focus nu sollitu phone ah 5 vaati thotta bro. Timer start pannu!'
          : '5 unlocks during focus? Put the phone face-down and win one round.';

  const isRoasty = mode !== 'soft' && overrideLeftMs === 0;
  const overrideHours = Math.ceil(overrideLeftMs / 3600_000);

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Kage Personality</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <CozyGlassCard blurred style={styles.previewCard}>
          <View style={styles.previewRow}>
            <View
              style={[
                styles.avatarWrap,
                isRoasty && {
                  backgroundColor: `${theme.warning}22`,
                  borderColor: `${theme.warning}66`,
                },
              ]}
            >
              <NinjaMascotStage
                buddy="kage"
                pose={
                  overrideLeftMs > 0
                    ? 'smiling'
                    : mode === 'savage'
                      ? 'laughing'
                      : mode === 'roast'
                        ? 'mischievous'
                        : 'smiling'
                }
                mode={isRoasty ? 'thinking' : 'speaking'}
                size={64}
              />
              {isRoasty && (
                <View style={styles.flameBadge}>
                  <Ionicons name="flame" size={13} color="#FFF" />
                </View>
              )}
            </View>
            <View style={styles.speechBubble}>
              <Text style={styles.speechLabel}>
                {overrideLeftMs > 0 ? 'SOFT OVERRIDE ACTIVE' : `${mode.toUpperCase()} PREVIEW`}
              </Text>
              <Text style={styles.speechText} numberOfLines={3}>
                &ldquo;{sampleText}&rdquo;
              </Text>
            </View>
          </View>
        </CozyGlassCard>

        {showSavageBanner && (
          <View style={styles.jokeBanner}>
            <Ionicons name="flame" size={18} color={theme.warning} />
            <Text style={styles.jokeBannerText}>
              {language === 'tanglish'
                ? 'Kage roast pannuvan, aana hurt panna maatan bro.'
                : 'Kage will tease your habits, never hurt you.'}
            </Text>
          </View>
        )}

        {overrideLeftMs > 0 && (
          <View style={styles.overrideBanner}>
            <Text style={styles.overrideText}>
              Soft mode safety pause active (~{overrideHours}h left).
            </Text>
            <TouchableOpacity
              onPress={async () => {
                await clearSoftOverride();
                setOverrideLeftMs(0);
              }}
            >
              <Text style={styles.overrideAction}>Clear</Text>
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.sectionLabel}>CHOOSE PERSONALITY</Text>

        <CozyGlassCard style={styles.listCard}>
          {MODE_OPTIONS.map((opt, idx) => {
            const selected = mode === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.82}
                onPress={() => void handleSelect(opt.id)}
                style={[
                  styles.radioRow,
                  idx < MODE_OPTIONS.length - 1 && styles.radioDivider,
                  selected && { backgroundColor: `${theme.primary}14` },
                ]}
              >
                <View style={styles.iconCircle}>
                  <Ionicons
                    name={opt.icon}
                    size={18}
                    color={opt.id === 'soft' ? theme.primary : theme.warning}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.optTitle}>{opt.title}</Text>
                  <Text style={styles.optSub}>{opt.subtitle}</Text>
                </View>
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                  color={selected ? theme.primary : theme.textMuted}
                />
              </TouchableOpacity>
            );
          })}
        </CozyGlassCard>

        <Text style={styles.safetyNote}>
          Behavior only: Kage never roasts mental health, body, family, money status, education, gender, caste, or religion. Say &ldquo;stop&rdquo;, &ldquo;hurt aachu&rdquo;, or &ldquo;soft aagu&rdquo; anytime to pause roasts for 24 hours. Max 1/30m, 3/day, quiet after 10 PM.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: `${theme.surface}AA`,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    scroll: { padding: 16, paddingBottom: 40 },
    previewCard: { marginBottom: 14 },
    previewRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatarWrap: {
      width: 72,
      height: 72,
      borderRadius: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    flameBadge: {
      position: 'absolute',
      top: 0,
      right: 0,
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: theme.danger,
      alignItems: 'center',
      justifyContent: 'center',
    },
    speechBubble: {
      flex: 1,
      backgroundColor: `${theme.primary}14`,
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: `${theme.primary}30`,
    },
    speechLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: theme.primary,
      marginBottom: 4,
    },
    speechText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: theme.textPrimary,
      lineHeight: 18,
    },
    jokeBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 16,
      backgroundColor: `${theme.warning}1F`,
      borderWidth: 1,
      borderColor: `${theme.warning}55`,
      marginBottom: 14,
    },
    jokeBannerText: {
      flex: 1,
      fontSize: 12.5,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    overrideBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: `${theme.primary}18`,
      marginBottom: 14,
    },
    overrideText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    overrideAction: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.primary,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: theme.textMuted,
      marginBottom: 8,
      marginLeft: 4,
    },
    listCard: { padding: 0, overflow: 'hidden' },
    radioRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 15,
      gap: 12,
    },
    radioDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
    },
    iconCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: `${theme.surfaceElevated}`,
    },
    optTitle: { fontSize: 15.5, fontWeight: '700', color: theme.textPrimary },
    optSub: { fontSize: 12.5, color: theme.textSecondary, marginTop: 2 },
    safetyNote: {
      fontSize: 11.5,
      color: theme.textMuted,
      marginTop: 14,
      marginHorizontal: 6,
      lineHeight: 17,
    },
  });
