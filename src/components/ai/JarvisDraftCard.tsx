import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyPrimaryButton, getCozyCardStyle } from '../ui/CozyGlassKit';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  confirmJarvisDraft,
  type JarvisActionResult,
} from '../../services/ai/jarvis-actions';
import type { NinjaThemeTokens } from '../../constants/theme';

interface JarvisDraftCardProps {
  draft: NonNullable<JarvisActionResult['pendingDraft']>;
  onDone: (confirmed: boolean) => void;
}

export function JarvisDraftCard({ draft, onDone }: JarvisDraftCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const iconName: keyof typeof Ionicons.glyphMap =
    draft.kind === 'COMPOSE_EMAIL'
      ? 'mail-outline'
      : draft.kind === 'SEND_WHATSAPP'
        ? 'logo-whatsapp'
        : draft.kind === 'CALL_CONTACT'
          ? 'call-outline'
          : 'chatbubble-outline';

  const confirmLabel =
    draft.kind === 'COMPOSE_EMAIL'
      ? 'Open in Gmail'
      : draft.kind === 'SEND_WHATSAPP'
        ? 'Open WhatsApp'
        : draft.kind === 'CALL_CONTACT'
          ? 'Call Now'
          : 'Open SMS';

  const handleConfirm = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await confirmJarvisDraft(draft);
    onDone(true);
  };

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.headerRow}>
        <View style={styles.iconCircle}>
          <Ionicons name={iconName} size={18} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{draft.title}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>{draft.subtitle}</Text>
        </View>
      </View>

      {draft.body ? (
        <View style={styles.bodyBox}>
          <Text style={styles.bodyText}>{draft.body}</Text>
        </View>
      ) : null}

      <View style={styles.btnRow}>
        <CozyPrimaryButton
          label={confirmLabel}
          onPress={() => void handleConfirm()}
          style={styles.confirmBtn}
        />
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onDone(false)}
          style={styles.cancelBtn}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 14, marginVertical: 8 },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    iconCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: `${theme.primary}1F`,
    },
    title: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    subtitle: { fontSize: 12, color: theme.textSecondary, marginTop: 1 },
    bodyBox: {
      marginTop: 10,
      padding: 10,
      borderRadius: 12,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    bodyText: { fontSize: 13, color: theme.textPrimary, lineHeight: 18 },
    btnRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
    confirmBtn: { flex: 1, height: 44 },
    cancelBtn: {
      paddingHorizontal: 16,
      height: 44,
      borderRadius: 999,
      backgroundColor: theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelText: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
  });
