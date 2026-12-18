import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyIcon } from '../ui/CozyIcon';
import { CozyPrimaryButton } from '../ui/CozyGlassKit';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';

export type GhostCardMode = 'first_time' | 'active' | 'turned_off';

interface GhostHomeActivationCardProps {
  mode: GhostCardMode;
  pickerDismissedHelper?: boolean;
  onPressSetDefault: () => void;
  onPressOpenGhostSettings: () => void;
}

export function GhostHomeActivationCard({
  mode,
  pickerDismissedHelper = false,
  onPressSetDefault,
  onPressOpenGhostSettings,
}: GhostHomeActivationCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [floatAnim] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (reduceMotion || mode === 'active') {
      floatAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -4,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim, mode, reduceMotion]);

  if (mode === 'active') {
    return (
      <TouchableOpacity
        activeOpacity={0.82}
        onPress={() => {
          void Haptics.selectionAsync();
          onPressOpenGhostSettings();
        }}
        style={styles.activeStrip}
      >
        <View style={styles.activeLeft}>
          <CozyIcon name="ghost" size={28} />
          <Text style={styles.activeTitle}>Ghost Home Active</Text>
          <View style={styles.greenDot} />
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
      </TouchableOpacity>
    );
  }

  const isTurnedOff = mode === 'turned_off';
  const title = isTurnedOff ? 'Ghost is OFF' : 'Make Ghost your Home';
  const subtitle = isTurnedOff
    ? 'Your old home screen is back. Distractions are visible again.'
    : 'Open your phone to Dojo, not distractions. Shorts and reels stay hidden.';
  const buttonLabel = isTurnedOff ? 'Turn Ghost back ON' : 'Set as Default Home';

  return (
    <View style={styles.fullCard}>
      <View style={styles.topRow}>
        <Animated.View style={{ transform: [{ translateY: floatAnim }] }}>
          <CozyIcon name="ghost" size={64} />
        </Animated.View>
        <View style={styles.textCol}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
      </View>

      <CozyPrimaryButton
        label={buttonLabel}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onPressSetDefault();
        }}
        style={styles.ctaBtn}
      />

      {pickerDismissedHelper && (
        <View style={styles.helperRow}>
          <Text style={styles.helperText}>
            Choose NeuroNinja Ghost in the list, tap Always.
          </Text>
          <TouchableOpacity onPress={onPressSetDefault} hitSlop={8}>
            <Text style={styles.tryAgainText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    fullCard: {
      borderRadius: 28,
      padding: 24,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1.5,
      borderColor: `${theme.primary}66`,
      shadowColor: theme.ambientGlow ?? theme.primary,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: theme.isDark ? 0.35 : 0.16,
      shadowRadius: 22,
      elevation: 6,
      marginBottom: 14,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    textCol: {
      flex: 1,
    },
    title: {
      fontSize: 17,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    subtitle: {
      fontSize: 13,
      color: theme.textSecondary,
      lineHeight: 18,
      marginTop: 4,
    },
    ctaBtn: {
      width: '100%',
      height: 56,
      marginTop: 16,
    },
    helperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 12,
      gap: 8,
    },
    helperText: {
      flex: 1,
      fontSize: 12,
      color: theme.textMuted,
      fontWeight: '600',
    },
    tryAgainText: {
      fontSize: 12.5,
      fontWeight: '800',
      color: theme.primary,
    },
    activeStrip: {
      height: 52,
      borderRadius: 20,
      paddingHorizontal: 16,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    activeLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    activeTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    greenDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.success ?? '#10B981',
    },
  });
