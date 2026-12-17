/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { useNinjaTheme } from '@/context/theme-context';

export function useTheme() {
  const { theme } = useNinjaTheme();
  return {
    text: theme.textPrimary,
    textSecondary: theme.textSecondary,
    textMuted: theme.textMuted,
    background: theme.bg,
    backgroundElement: theme.surface,
    backgroundSelected: theme.surfaceElevated,
    card: theme.card,
    cardBorder: theme.cardBorder,
    primary: theme.primary,
    primaryDark: theme.primaryDark,
    primaryLight: theme.primarySoft,
    accent: theme.accent,
    danger: theme.danger,
    warning: theme.warning,
  };
}
