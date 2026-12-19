import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage } from '../voice/NinjaMascotStage';
import { CozyPrimaryButton } from '../ui/CozyGlassKit';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { reportRoastTooHarsh } from '../../services/ai/roast-mode-service';
import { getRoastPraiseLine, type RoastPayload } from '../../services/ai/roast-triggers';
import type { NinjaThemeTokens } from '../../constants/theme';

interface RoastReplyCardProps {
  payload: RoastPayload;
  onStartNow: () => void;
  onLater: () => void;
  completed?: boolean;
}

export function RoastReplyCard({
  payload,
  onStartNow,
  onLater,
  completed = false,
}: RoastReplyCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { language } = usePersonalityLanguage();
  const { showAlert, showToast } = useNinjaAlert();
  const [praiseShown] = useState(completed);

  const handleLongPressReport = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    showAlert({
      title: 'Too harsh?',
      message: 'We can lower Kage’s roast level right away.',
      type: 'info',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Lower Level',
          onPress: async () => {
            const nextMode = await reportRoastTooHarsh();
            showToast({
              title: 'Roast Level Lowered',
              message: `Kage switched to ${nextMode.toUpperCase()} mode.`,
              type: 'success',
              icon: 'heart',
            });
          },
        },
      ],
    });
  };

  if (completed || praiseShown) {
    return (
      <View style={styles.praiseCard}>
        <NinjaMascotStage buddy="kage" pose="celebrating" mode="celebrate" size={52} />
        <View style={{ flex: 1 }}>
          <Text style={styles.praiseTitle}>{getRoastPraiseLine(language)}</Text>
          <Text style={styles.statText}>Completed · Zero shame</Text>
        </View>
      </View>
    );
  }

  return (
    <Pressable onLongPress={handleLongPressReport} style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.avatarWrap}>
          <NinjaMascotStage
            buddy="kage"
            pose={payload.mode === 'savage' ? 'laughing' : 'mischievous'}
            mode="thinking"
            size={48}
          />
          <View style={styles.flameBadge}>
            <Ionicons name="flame" size={11} color="#FFF" />
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.badgeRow}>
            <Text style={styles.badgeLabel}>
              {payload.mode === 'savage' ? 'SAVAGE' : 'ROAST'} · {payload.statLabel}
            </Text>
          </View>
          {/* Line 1: Roast with real stat */}
          <Text style={styles.roastLine}>{payload.roastLine}</Text>
          {/* Line 2: Real help action */}
          <Text style={styles.helpLine}>{payload.helpLine}</Text>
        </View>
      </View>

      {/* Line 3: Two buttons (Start now primary, Later soft) */}
      <View style={styles.actionsRow}>
        <CozyPrimaryButton
          label={payload.primaryLabel}
          onPress={onStartNow}
          style={styles.startBtn}
        />
        <TouchableOpacity onPress={onLater} activeOpacity={0.8} style={styles.laterBtn}>
          <Text style={styles.laterText}>{payload.laterLabel}</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.hintText}>Long press to report too harsh</Text>
    </Pressable>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      borderRadius: 22,
      padding: 14,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: `${theme.warning}55`,
      marginVertical: 8,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    avatarWrap: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: `${theme.warning}1E`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    flameBadge: {
      position: 'absolute',
      top: -2,
      right: -2,
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: theme.danger,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 3,
    },
    badgeLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.6,
      color: theme.warning,
    },
    roastLine: {
      fontSize: 14,
      fontWeight: '800',
      color: theme.textPrimary,
      lineHeight: 19,
    },
    helpLine: {
      fontSize: 12.5,
      color: theme.textSecondary,
      marginTop: 4,
      lineHeight: 17,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 12,
    },
    startBtn: {
      flex: 1,
      height: 44,
    },
    laterBtn: {
      paddingHorizontal: 18,
      height: 44,
      borderRadius: 999,
      backgroundColor: `${theme.surfaceElevated}`,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    laterText: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    hintText: {
      fontSize: 10,
      color: theme.textMuted,
      textAlign: 'right',
      marginTop: 6,
    },
    praiseCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 22,
      padding: 14,
      backgroundColor: `${theme.primary}18`,
      borderWidth: 1,
      borderColor: `${theme.primary}45`,
      marginVertical: 8,
    },
    praiseTitle: {
      fontSize: 14.5,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    statText: {
      fontSize: 12,
      color: theme.primary,
      fontWeight: '700',
      marginTop: 2,
    },
  });
