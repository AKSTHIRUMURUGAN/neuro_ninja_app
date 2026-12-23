import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource, type MascotPose } from '../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyGlassCard } from '../ui/CozyGlassKit';

interface AmaidhiHeroCardProps {
  badge: string;
  title: string;
  message: string;
  pose: MascotPose;
  accentColor?: string;
  streakDays?: number;
  ctaLabel: string;
  onPressCta: () => void;
  secondaryLabel?: string;
  onPressSecondary?: () => void;
}

export function AmaidhiHeroCard({
  badge,
  title,
  message,
  pose,
  accentColor,
  streakDays = 0,
  ctaLabel,
  onPressCta,
  secondaryLabel,
  onPressSecondary,
}: AmaidhiHeroCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const tint = accentColor ?? theme.moduleColors?.health ?? '#6AB592';

  return (
    <CozyGlassCard moduleColor={tint} style={styles.card}>
      <View style={styles.topRow}>
        <View style={[styles.badgePill, { backgroundColor: hexToRgba(tint, theme.isDark ? 0.22 : 0.16) }]}>
          <Text style={[styles.badgeText, { color: tint }]}>{badge}</Text>
        </View>
        {streakDays > 0 && (
          <View style={styles.streakPill}>
            <Ionicons name="leaf" size={12} color={theme.primary} />
            <Text style={styles.streakText}>{streakDays}d gentle rhythm</Text>
          </View>
        )}
      </View>

      <View style={styles.bodyRow}>
        <View style={styles.copyCol}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
        </View>
        <View style={[styles.mascotWrap, { backgroundColor: hexToRgba(tint, theme.isDark ? 0.18 : 0.12) }]}>
          <Image
            source={resolveMascotSource(pose, 82)}
            style={styles.mascot}
            contentFit="contain"
          />
        </View>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={[styles.primaryBtn, { backgroundColor: tint }]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onPressCta();
          }}
        >
          <Text style={styles.primaryBtnText}>{ctaLabel}</Text>
          <Ionicons name="arrow-forward" size={16} color="#0A1410" />
        </TouchableOpacity>
        {secondaryLabel && onPressSecondary ? (
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.secondaryBtn}
            onPress={() => {
              void Haptics.selectionAsync();
              onPressSecondary();
            }}
          >
            <Text style={styles.secondaryBtnText}>{secondaryLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </CozyGlassCard>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      padding: 18,
      gap: 14,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    badgePill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    streakPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    streakText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    bodyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    copyCol: {
      flex: 1,
      gap: 6,
    },
    title: {
      fontSize: 20,
      fontWeight: '800',
      color: theme.textPrimary,
      letterSpacing: -0.3,
    },
    message: {
      fontSize: 13.5,
      lineHeight: 19,
      color: theme.textSecondary,
    },
    mascotWrap: {
      width: 92,
      height: 92,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mascot: {
      width: 82,
      height: 82,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 16,
    },
    primaryBtnText: {
      fontSize: 13.5,
      fontWeight: '800',
      color: '#0A1410',
    },
    secondaryBtn: {
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 16,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    secondaryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textPrimary,
    },
  });
