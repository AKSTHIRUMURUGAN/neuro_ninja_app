import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage } from '../voice/NinjaMascotStage';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import type { GlassMedalDefinition, MedalRarity } from '../../services/gamification/medal-catalog';

interface GlassMedalModalProps {
  medal: GlassMedalDefinition | null;
  onDismiss: () => void;
}

function getRarityColor(rarity: MedalRarity, theme: NinjaThemeTokens): string {
  switch (rarity) {
    case 'mythic':
    case 'legendary':
      return theme.warning;
    case 'epic':
      return theme.accent;
    case 'rare':
      return theme.primary;
    default:
      return theme.textSecondary;
  }
}

export function GlassMedalModal({ medal, onDismiss }: GlassMedalModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [scaleAnim] = useState(() => new Animated.Value(0.85));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!medal) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (reduceMotion) {
      scaleAnim.setValue(1);
      return;
    }
    scaleAnim.setValue(0.82);
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 22,
      bounciness: 10,
    }).start();
  }, [medal, reduceMotion, scaleAnim]);

  if (!medal) return null;
  const rarityColor = getRarityColor(medal.rarity, theme);

  return (
    <Modal visible={Boolean(medal)} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <Animated.View
          style={[
            styles.card,
            {
              borderColor: `${rarityColor}55`,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <View style={styles.rarityPill}>
            <Text style={[styles.rarityText, { color: rarityColor }]}>
              {medal.rarity.toUpperCase()} GLASS MEDAL
            </Text>
          </View>

          <View style={[styles.medalOrb, { backgroundColor: `${rarityColor}22`, borderColor: rarityColor }]}>
            <MaterialCommunityIcons name={medal.icon as any} size={42} color={rarityColor} />
          </View>

          <Text style={styles.title}>{medal.title}</Text>
          <Text style={styles.desc}>{medal.description}</Text>

          <View style={{ marginTop: 10 }}>
            <NinjaMascotStage buddy="kage" pose="celebrating" mode="celebrate" size={64} />
          </View>

          <TouchableOpacity onPress={onDismiss} activeOpacity={0.85} style={styles.btn}>
            <Text style={styles.btnText}>Collect Medal</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.48)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    card: {
      width: '100%',
      maxWidth: 340,
      borderRadius: 28,
      backgroundColor: theme.surface,
      borderWidth: 1.5,
      padding: 24,
      alignItems: 'center',
    },
    rarityPill: {
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: `${theme.primary}14`,
      marginBottom: 14,
    },
    rarityText: {
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
    medalOrb: {
      width: 84,
      height: 84,
      borderRadius: 42,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    title: {
      fontSize: 20,
      fontWeight: '800',
      color: theme.textPrimary,
      textAlign: 'center',
    },
    desc: {
      fontSize: 13.5,
      color: theme.textSecondary,
      textAlign: 'center',
      marginTop: 6,
      lineHeight: 19,
    },
    btn: {
      marginTop: 16,
      width: '100%',
      height: 50,
      borderRadius: 999,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnText: {
      fontSize: 15,
      fontWeight: '800',
      color: theme.primaryText,
    },
  });
