import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage } from '../voice/NinjaMascotStage';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import {
  getMicroCoachSuggestion,
  type MicroCoachDomain,
  type MicroCoachSuggestion,
} from '../../services/ai/micro-coach-engine';
import type { NinjaThemeTokens } from '../../constants/theme';

interface KageMicroCoachCardProps {
  domain: MicroCoachDomain;
  onApplied?: () => void;
}

export function KageMicroCoachCard({ domain, onApplied }: KageMicroCoachCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const [suggestion, setSuggestion] = useState<MicroCoachSuggestion | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    void getMicroCoachSuggestion(domain).then((s) => {
      if (active) setSuggestion(s);
    });
    return () => {
      active = false;
    };
  }, [domain]);

  if (!suggestion || dismissed) return null;

  const handleApply = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const res = await suggestion.apply();
    setDismissed(true);
    onApplied?.();

    showToast({
      title: 'Kage Updated Your Plan',
      message: suggestion.message,
      type: 'success',
      icon: 'check-circle',
      duration: 5000,
      actionLabel: res.undo ? 'Undo' : undefined,
      onAction: res.undo
        ? () => {
            void res.undo?.().then(() => {
              setDismissed(false);
              onApplied?.();
            });
          }
        : undefined,
    });
  };

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <NinjaMascotStage mode="speaking" size={44} />
      <View style={styles.textCol}>
        <Text style={styles.kicker}>KAGE COACH</Text>
        <Text style={styles.msg} numberOfLines={2}>
          {suggestion.message}
        </Text>
      </View>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => void handleApply()}
        style={styles.actionBtn}
      >
        <Text style={styles.actionText}>{suggestion.actionLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 10,
      marginBottom: 12,
    },
    textCol: {
      flex: 1,
    },
    kicker: {
      fontSize: 9.5,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: theme.primary,
    },
    msg: {
      fontSize: 12.5,
      fontWeight: '600',
      color: theme.textPrimary,
      marginTop: 2,
      lineHeight: 16,
    },
    actionBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    actionText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: theme.primaryText,
    },
  });
