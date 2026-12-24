import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { COZY_DETAIL_ICONS } from '../../constants/cozy-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyGlassCard } from '../ui/CozyGlassKit';

export type ScrollGuardCardMode = 'first_time' | 'turned_off' | 'active';

interface ScrollGuardActivationCardProps {
  mode: ScrollGuardCardMode;
  todayReels: number;
  dailyBudget: number;
  brainScore: number;
  onPressTurnOn: () => void;
  onPressOpenHub: () => void;
}

export function ScrollGuardActivationCard({
  mode,
  todayReels,
  dailyBudget,
  brainScore,
  onPressTurnOn,
  onPressOpenHub,
}: ScrollGuardActivationCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  if (mode === 'active') {
    const over = dailyBudget > 0 && todayReels > dailyBudget;
    const tint = over ? '#E57373' : '#10B981';
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        style={[
          styles.compactPill,
          {
            backgroundColor: hexToRgba(tint, theme.isDark ? 0.16 : 0.11),
            borderColor: hexToRgba(tint, 0.38),
          },
        ]}
        onPress={() => {
          void Haptics.selectionAsync();
          onPressOpenHub();
        }}
      >
        <Image source={COZY_DETAIL_ICONS.scroll_guard} style={styles.pillIcon} contentFit="contain" />
        <Text style={styles.pillText}>
          Scroll Guard · <Text style={{ color: tint, fontWeight: '800' }}>{todayReels}/{dailyBudget}</Text> · {brainScore}% Focus
        </Text>
        <Ionicons name="chevron-forward" size={14} color={tint} />
      </TouchableOpacity>
    );
  }

  const isPaused = mode === 'turned_off';
  const accent = isPaused ? '#F2B84B' : '#10B981';

  return (
    <CozyGlassCard moduleColor={accent} style={styles.card}>
      <View style={styles.topRow}>
        <Image source={COZY_DETAIL_ICONS.scroll_guard} style={styles.icon} contentFit="contain" />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.kicker, { color: accent }]}>
            {isPaused ? 'SCROLL GUARD PAUSED' : 'REELS & SHORTS SHIELD'}
          </Text>
          <Text style={styles.title}>
            {isPaused ? 'Re-bind Accessibility to count' : 'Track Reels & Shorts gently'}
          </Text>
          <Text style={styles.sub}>
            {isPaused
              ? 'Android paused the listener. Turn it back on in 2 taps.'
              : 'Counts IG Reels & YT Shorts while keeping DMs and Search untouched.'}
          </Text>
        </View>
      </View>

      <View style={styles.btnRow}>
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: accent }]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onPressTurnOn();
          }}
        >
          <Ionicons name={isPaused ? 'refresh-outline' : 'shield-checkmark-outline'} size={16} color="#06120E" />
          <Text style={styles.primaryText}>
            {isPaused ? 'Re-bind Shield' : 'Turn On Scroll Guard'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secBtn} onPress={onPressOpenHub}>
          <Text style={styles.secText}>Open</Text>
        </TouchableOpacity>
      </View>
    </CozyGlassCard>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    compactPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 999,
      borderWidth: 1.2,
      marginBottom: 12,
    },
    pillIcon: { width: 22, height: 22 },
    pillText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
    card: { padding: 15, gap: 12, marginBottom: 12 },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    icon: { width: 52, height: 52 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
    title: { fontSize: 15.5, fontWeight: '800', color: theme.textPrimary },
    sub: { fontSize: 12, color: theme.textSecondary, lineHeight: 16.5 },
    btnRow: { flexDirection: 'row', gap: 8 },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 15,
    },
    primaryText: { fontSize: 13, fontWeight: '800', color: '#06120E' },
    secBtn: {
      paddingHorizontal: 15,
      justifyContent: 'center',
      borderRadius: 15,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    secText: { fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
  });
