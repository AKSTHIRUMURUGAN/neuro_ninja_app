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
import { FocusGardenPot } from './FocusGardenPot';
import {
  GARDEN_VARIANTS,
  type GardenStage,
  type GardenVariant,
} from './garden-physics';

interface GardenShowcaseModalProps {
  visible: boolean;
  initialVariant: GardenVariant;
  initialStage: GardenStage;
  onClose: () => void;
}

const STAGES: { id: GardenStage; label: string }[] = [
  { id: 'seed', label: '5m Seed' },
  { id: 'sprout', label: '15m Sprout' },
  { id: 'leaves', label: '25m Leaves' },
  { id: 'bloom', label: '50m Bloom' },
];

export function GardenShowcaseModal({
  visible,
  initialVariant,
  initialStage,
  onClose,
}: GardenShowcaseModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [variant, setVariant] = useState<GardenVariant>(initialVariant);
  const [stage, setStage] = useState<GardenStage>(initialStage);
  const [wilted, setWilted] = useState(false);
  const [autoLoop, setAutoLoop] = useState(true);
  const [waterTrigger, setWaterTrigger] = useState(0);

  if (!visible) return null;

  const palette = GARDEN_VARIANTS[variant];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.card, { backgroundColor: theme.bg }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>FOCUS GARDEN STUDIO</Text>
              <Text style={styles.title}>{palette.label} Terracotta Pot</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Variant Switcher */}
          <View style={styles.segment}>
            {(['sunflower', 'rose', 'lavender'] as GardenVariant[]).map((v) => {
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
                    {GARDEN_VARIANTS[v].label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Skia Garden Stage */}
          <View style={[styles.stage, { backgroundColor: palette.backdropTint }]}>
            <FocusGardenPot
              stage={stage}
              variant={variant}
              wilted={wilted}
              waterTrigger={waterTrigger}
              autoLoop={autoLoop}
              width={230}
              height={230}
            />
            <Text style={styles.caption}>
              {autoLoop
                ? '5s Loop: Seed → Drop → Cover → Water → Sprout → Bloom'
                : wilted
                  ? 'On Break — Petals drooped gently. Tap Water to refresh!'
                  : `Stage: ${stage.toUpperCase()}`}
            </Text>
          </View>

          {/* Focus Milestone Chips */}
          <View style={styles.stageRow}>
            {STAGES.map((st) => {
              const active = !autoLoop && stage === st.id;
              return (
                <TouchableOpacity
                  key={st.id}
                  style={[styles.stageChip, active && styles.stageChipActive]}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setAutoLoop(false);
                    setStage(st.id);
                  }}
                >
                  <Text style={[styles.stageChipText, active && styles.stageChipTextActive]}>
                    {st.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Controls */}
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
                size={16}
                color={autoLoop ? theme.primary : theme.textSecondary}
              />
              <Text style={[styles.secText, autoLoop && { color: theme.primary }]}>
                {autoLoop ? 'Loop On' : '5s Loop'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secBtn}
              onPress={() => {
                setAutoLoop(false);
                setWilted((w) => !w);
              }}
            >
              <Ionicons
                name="rainy-outline"
                size={15}
                color={wilted ? '#F59E0B' : theme.textSecondary}
              />
              <Text style={[styles.secText, wilted && { color: '#F59E0B' }]}>
                {wilted ? 'Wilted' : 'Break'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setAutoLoop(false);
                setWilted(false);
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setWaterTrigger((c) => c + 1);
              }}
            >
              <Ionicons name="water" size={16} color={theme.primaryText} />
              <Text style={styles.primaryText}>Water</Text>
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
      gap: 11,
    },
    header: { flexDirection: 'row', alignItems: 'center' },
    kicker: { fontSize: 9.5, fontWeight: '800', color: '#22C55E', letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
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
      paddingVertical: 10,
      gap: 6,
    },
    caption: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textSecondary,
      textAlign: 'center',
      paddingHorizontal: 10,
    },
    stageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    stageChip: {
      flex: 1,
      minWidth: '22%',
      alignItems: 'center',
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    stageChipActive: {
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.22 : 0.12),
      borderColor: theme.primary,
    },
    stageChipText: { fontSize: 10.5, fontWeight: '700', color: theme.textSecondary },
    stageChipTextActive: { color: theme.primary, fontWeight: '800' },
    controls: { flexDirection: 'row', gap: 8 },
    secBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingHorizontal: 12,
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
    secText: { fontSize: 12, fontWeight: '800', color: theme.textSecondary },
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
