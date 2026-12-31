import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';
import type { PendingApprovalItem } from '../../services/ai/neuro-ai-router';

interface AiPendingApprovalsBarProps {
  items?: PendingApprovalItem[];
  onApprove: (item: PendingApprovalItem) => void;
  onCancel: (item: PendingApprovalItem) => void;
}

export function AiPendingApprovalsBar({
  items,
  onApprove,
  onCancel,
}: AiPendingApprovalsBarProps) {
  const styles = useThemedStyles(createStyles);
  if (!items || items.length === 0) return null;

  return (
    <View style={styles.wrap}>
      {items.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.badge}>CONFIRM ACTION</Text>
          <Text style={styles.reason}>{item.reason}</Text>
          <View style={styles.row}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.approveBtn}
              onPress={() => onApprove(item)}
            >
              <Text style={styles.approveText}>Approve</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.cancelBtn}
              onPress={() => onCancel(item)}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: {
      marginTop: 8,
      gap: 6,
    },
    card: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
      backgroundColor: theme.primarySoft,
      padding: 10,
      gap: 6,
    },
    badge: {
      fontSize: 9.5,
      fontWeight: '900',
      letterSpacing: 0.9,
      color: theme.primary,
    },
    reason: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    row: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 2,
    },
    approveBtn: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    approveText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: theme.primaryText,
    },
    cancelBtn: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
    },
    cancelText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
  });
