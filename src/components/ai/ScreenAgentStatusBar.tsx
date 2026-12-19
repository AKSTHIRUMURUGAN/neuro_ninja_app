import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { ScreenAgentState } from '../../services/ai/screen-agent/screen-agent-types';
import type { NinjaThemeTokens } from '../../constants/theme';

interface ScreenAgentStatusBarProps {
  state: ScreenAgentState;
  onStop: () => void;
  onApprove?: () => void;
  onReject?: () => void;
}

export function ScreenAgentStatusBar({
  state,
  onStop,
  onApprove,
  onReject,
}: ScreenAgentStatusBarProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  if (state.status === 'idle') return null;

  const isConfirm = state.status === 'paused_confirm';
  const isError = state.status === 'blocked_safety' || state.status === 'paused_captcha' || state.status === 'error';

  return (
    <View
      style={[
        getCozyCardStyle(theme),
        styles.bar,
        isError && { borderColor: theme.danger },
        isConfirm && { borderColor: theme.warning },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.badgeRow}>
          <Ionicons
            name={isError ? 'shield-outline' : isConfirm ? 'hand-left-outline' : 'navigate-circle-outline'}
            size={18}
            color={isError ? theme.danger : isConfirm ? theme.warning : theme.primary}
          />
          <Text style={styles.title}>
            Kage Pilot · {state.step}/{state.maxSteps}
          </Text>
        </View>

        <TouchableOpacity onPress={onStop} style={styles.stopBtn}>
          <Text style={styles.stopText}>Stop</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.thought} numberOfLines={2}>
        {state.currentThought}
      </Text>

      {isConfirm && (
        <View style={styles.confirmRow}>
          <TouchableOpacity onPress={onApprove} style={styles.approveBtn}>
            <Text style={styles.approveText}>Approve Step</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onReject} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    bar: { padding: 12, marginVertical: 8 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    title: { fontSize: 13, fontWeight: '800', color: theme.textPrimary },
    stopBtn: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: `${theme.danger}22`,
    },
    stopText: { fontSize: 11.5, fontWeight: '800', color: theme.danger },
    thought: { fontSize: 12.5, color: theme.textSecondary, marginTop: 6, lineHeight: 17 },
    confirmRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
    approveBtn: {
      flex: 1,
      height: 38,
      borderRadius: 999,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    approveText: { fontSize: 12.5, fontWeight: '800', color: theme.primaryText },
    cancelBtn: {
      paddingHorizontal: 16,
      height: 38,
      borderRadius: 999,
      backgroundColor: theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
  });
