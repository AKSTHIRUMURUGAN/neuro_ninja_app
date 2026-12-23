import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CrystalWaterGlass } from './CrystalWaterGlass';
import {
  HYDRATION_VARIANTS,
  type HydrationVariant,
} from './water-physics';

interface HydrationShowcaseModalProps {
  visible: boolean;
  initialVariant: HydrationVariant;
  currentMl: number;
  goalMl: number;
  onClose: () => void;
  onAddWater: (deltaMl: number) => void;
}

export function HydrationShowcaseModal({
  visible,
  initialVariant,
  currentMl,
  goalMl,
  onClose,
  onAddWater,
}: HydrationShowcaseModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [variant, setVariant] = useState<HydrationVariant>(initialVariant);
  const [autoLoop, setAutoLoop] = useState(true);
  const [pourCount, setPourCount] = useState(0);
  const [drinkCount, setDrinkCount] = useState(0);

  if (!visible) return null;

  const pct = Math.max(0.06, Math.min(1, currentMl / Math.max(1, goalMl)));
  const palette = HYDRATION_VARIANTS[variant];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.card,
            { backgroundColor: theme.bg },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>HYDRATION STUDIO</Text>
              <Text style={styles.title}>{palette.label} Water Glass</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Variant Switcher */}
          <View style={styles.segment}>
            {(['morning', 'workout', 'night'] as HydrationVariant[]).map((v) => {
              const active = variant === v;
              return (
                <TouchableOpacity
                  key={v}
                  style={[styles.segBtn, active && styles.segBtnActive]}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setVariant(v);
                  }}
                >
                  <Text style={[styles.segText, active && styles.segTextActive]}>
                    {HYDRATION_VARIANTS[v].label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Center 3D Skia Glass Stage */}
          <View
            style={[
              styles.stage,
              { backgroundColor: palette.backdropTint },
            ]}
          >
            <CrystalWaterGlass
              level={pct}
              variant={variant}
              width={210}
              height={260}
              autoLoop={autoLoop}
              pourTrigger={pourCount}
              drinkTrigger={drinkCount}
              goalReached={currentMl >= goalMl}
            />
            <Text style={styles.caption}>
              {autoLoop
                ? '6s Loop: Idle → Pour → Settle → Drink → Glow'
                : `${currentMl} / ${goalMl} ml (${Math.round(pct * 100)}%)`}
            </Text>
          </View>

          {/* Interactive Controls */}
          <View style={styles.controls}>
            <TouchableOpacity
              style={[styles.secBtn, autoLoop && styles.secBtnActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                setAutoLoop((p) => !p);
              }}
            >
              <Ionicons
                name={autoLoop ? 'pause-circle-outline' : 'play-circle-outline'}
                size={17}
                color={autoLoop ? theme.primary : theme.textSecondary}
              />
              <Text style={[styles.secText, autoLoop && { color: theme.primary }]}>
                {autoLoop ? 'Loop On' : '6s Loop'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secBtn}
              onPress={() => {
                setAutoLoop(false);
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setDrinkCount((c) => c + 1);
              }}
            >
              <Ionicons name="wine-outline" size={16} color="#0EA5E9" />
              <Text style={[styles.secText, { color: '#0EA5E9' }]}>Drink</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setAutoLoop(false);
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setPourCount((c) => c + 1);
                onAddWater(250);
              }}
            >
              <Ionicons name="water" size={16} color={theme.primaryText} />
              <Text style={styles.primaryText}>+250ml</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'center', padding: 18 },
    backdrop: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: 'rgba(0,0,0,0.45)',
    },
    card: {
      borderRadius: 28,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 18,
      gap: 12,
    },
    header: { flexDirection: 'row', alignItems: 'center' },
    kicker: { fontSize: 9.5, fontWeight: '800', color: '#0EA5E9', letterSpacing: 1.2 },
    title: { fontSize: 20, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segment: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
    segBtnActive: { backgroundColor: theme.primary },
    segText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    segTextActive: { color: theme.primaryText, fontWeight: '800' },
    stage: {
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 24,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingVertical: 14,
      gap: 6,
    },
    caption: { fontSize: 11, fontWeight: '700', color: theme.textSecondary },
    controls: { flexDirection: 'row', gap: 8 },
    secBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingHorizontal: 13,
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    secBtnActive: {
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.2 : 0.1),
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    secText: { fontSize: 12.5, fontWeight: '800', color: theme.textSecondary },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    primaryText: { fontSize: 13.5, fontWeight: '900', color: theme.primaryText },
  });
