import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface RevisionCountCardProps {
  label: string;
  count: number;
  lastChangedAtMs: number;
  onConfirmYes: () => void;
  onCancelNo: () => void;
}

function formatDaysAgo(ms: number): string {
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return '1 day ago';
  return `${days} days ago`;
}

export function RevisionCountCard({
  label,
  count,
  lastChangedAtMs,
  onConfirmYes,
  onCancelNo,
}: RevisionCountCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { language } = usePersonalityLanguage();
  const ago = formatDaysAgo(lastChangedAtMs);

  const message =
    language === 'tanglish'
      ? `${label} maatha sonna ${count}th time, last change ${ago}. Still change pannava?`
      : language === 'ta'
        ? `${label} மாற்ற சொல்லி ${count}-வது முறை (${ago}). மாற்றவா?`
        : `You asked to change "${label}" (${count}x, last ${ago}). Still change it?`;

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.headerRow}>
        <Ionicons name="repeat" size={16} color={theme.accent} />
        <Text style={styles.kicker}>REVISION CHECK · {count}X</Text>
      </View>
      <Text style={styles.message}>{message}</Text>
      <View style={styles.btnRow}>
        <TouchableOpacity onPress={onConfirmYes} style={styles.yesBtn}>
          <Text style={styles.yesText}>Yes</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onCancelNo} style={styles.noBtn}>
          <Text style={styles.noText}>No</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 14, marginVertical: 8 },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
    kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7, color: theme.accent },
    message: { fontSize: 13.5, fontWeight: '700', color: theme.textPrimary, lineHeight: 19 },
    btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
    yesBtn: {
      flex: 1,
      height: 40,
      borderRadius: 999,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    yesText: { fontSize: 13, fontWeight: '800', color: theme.primaryText },
    noBtn: {
      flex: 1,
      height: 40,
      borderRadius: 999,
      backgroundColor: theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    noText: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
  });
