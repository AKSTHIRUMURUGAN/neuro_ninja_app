import React from 'react';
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
  getPersonalityLine,
  type AppPersonalityLanguage,
} from '../../services/i18n/personality-strings';
import type { NinjaThemeTokens } from '../../constants/theme';

const LANGUAGE_OPTIONS: {
  id: AppPersonalityLanguage;
  title: string;
  subtitle: string;
  sample: string;
}[] = [
  {
    id: 'en',
    title: 'English',
    subtitle: 'Friendly, clear English coach lines',
    sample: 'Tell me, what should I add?',
  },
  {
    id: 'tanglish',
    title: 'Tanglish',
    subtitle: 'Tamil-English mix for Kage, greetings & toasts',
    sample: 'Sollu bro, enna add pannanum?',
  },
  {
    id: 'ta',
    title: 'Tamil',
    subtitle: 'Tamil script for Kage, greetings & reminders',
    sample: 'சொல்லுங்க, என்ன add பண்ணனும்?',
  },
];

export default function LanguageSettingsScreen() {
  const router = useRouter();
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { language, setLanguage, userName } = usePersonalityLanguage();

  const livePreview = getPersonalityLine('mascot.quickadd.open', language, {
    name: userName,
  });

  const handleSelect = async (lang: AppPersonalityLanguage) => {
    await Haptics.selectionAsync().catch(() => {});
    await setLanguage(lang);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Language</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <CozyGlassCard blurred style={styles.previewCard}>
          <View style={styles.previewRow}>
            <NinjaMascotStage mode="speaking" size={68} />
            <View style={styles.speechBubble}>
              <Text style={styles.speechLabel}>LIVE KAGE PREVIEW</Text>
              <Text style={styles.speechText} numberOfLines={2}>
                &ldquo;{livePreview}&rdquo;
              </Text>
            </View>
          </View>
        </CozyGlassCard>

        <Text style={styles.sectionLabel}>PERSONALITY VIBE</Text>

        <CozyGlassCard style={styles.listCard}>
          {LANGUAGE_OPTIONS.map((opt, idx) => {
            const selected = language === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.8}
                onPress={() => void handleSelect(opt.id)}
                style={[
                  styles.radioRow,
                  idx < LANGUAGE_OPTIONS.length - 1 && styles.radioDivider,
                  selected && { backgroundColor: `${theme.primary}14` },
                ]}
              >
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

        <Text style={styles.scopeNote}>
          Core navigation, buttons, settings, dates, and currency amounts always stay in English for clarity.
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
    previewCard: { marginBottom: 20 },
    previewRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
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
      fontSize: 15,
      fontWeight: '700',
      color: theme.textPrimary,
      lineHeight: 20,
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
      paddingHorizontal: 18,
      paddingVertical: 16,
      gap: 12,
    },
    radioDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.cardBorder,
    },
    optTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    optSub: {
      fontSize: 13,
      color: theme.textSecondary,
      marginTop: 2,
    },
    scopeNote: {
      fontSize: 12,
      color: theme.textMuted,
      marginTop: 14,
      marginHorizontal: 6,
      lineHeight: 18,
    },
  });
