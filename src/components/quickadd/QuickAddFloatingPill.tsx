import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useQuickAdd } from '../../context/quickadd-context';
import { getTabBarClearance } from '../navigation/MagicTabBar';
import type { NinjaThemeTokens } from '../../constants/theme';

export function QuickAddFloatingPill() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { openQuickAdd } = useQuickAdd();

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        openQuickAdd('type', false);
      }}
      accessibilityRole="button"
      accessibilityLabel="Quick Add"
      style={[
        styles.pill,
        {
          bottom: getTabBarClearance(insets.bottom),
        },
      ]}
    >
      <Ionicons name="add" size={24} color={theme.primary} />
      <Text style={styles.label}>Quick Add</Text>
    </TouchableOpacity>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    pill: {
      position: 'absolute',
      right: 16,
      height: 44,
      borderRadius: 999,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.glassSurface ?? `${theme.surface}E6`,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      shadowColor: theme.ambientGlow ?? theme.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.22,
      shadowRadius: 12,
      elevation: 6,
      zIndex: 40,
    },
    label: {
      fontSize: 13,
      fontWeight: '800',
      color: theme.textPrimary,
    },
  });
