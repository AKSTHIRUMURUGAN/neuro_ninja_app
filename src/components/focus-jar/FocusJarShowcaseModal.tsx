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
import { FocusJarCanvas } from './FocusJarCanvas';
import {
  FOCUS_JAR_VARIANTS,
  type FocusJarVariant,
} from './focus-jar-physics';

interface FocusJarShowcaseModalProps {
  visible: boolean;
  initialVariant: FocusJarVariant;
  currentLevel: number;
  onClose: () => void;
  onAddCoin: () => void;
}

export function FocusJarShowcaseModal({
  visible,
  initialVariant,
  currentLevel,
  onClose,
  onAddCoin,
}: FocusJarShowcaseModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [variant, setVariant] = useState<FocusJarVariant>(initialVariant);
  const [autoLoop, setAutoLoop] = useState(true);
  const [dropTrigger, setDropTrigger] = useState(0);
  const [previewLevel, setPreviewLevel] = useState(currentLevel);
  const [onBreak, setOnBreak] = useState(false);

  if (!visible) return null;

  const palette = FOCUS_JAR_VARIANTS[variant];
  const levelToShow = autoLoop ? currentLevel : previewLevel;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.card, { backgroundColor: theme.bg }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>FOCUS JAR STUDIO</Text>
              <Text style={styles.title}>{palette.label} Gold Jar</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.segment}>
            {(['morning', 'rainy', 'night'] as FocusJarVariant[]).map((v) => {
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
                    {FOCUS_JAR_VARIANTS[v].label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.stage, { backgroundColor: palette.backdropTint }]}>
            <FocusJarCanvas
              level={levelToShow}
              variant={variant}
              coinDropTrigger={dropTrigger}
              autoLoop={autoLoop}
              onBreak={onBreak}
              showStarSticker={levelToShow >= 1}
              width={210}
              height={240}
            />
            <Text style={styles.caption}>
              {autoLoop
                ? '2.5s Loop: Coin Drop → Clink → +10% Liquid → Shine Sweep'
                : levelToShow >= 1
                  ? 'Jar Full (100%) — Lid Closed & Gold Star Unlocked!'
                  : onBreak
                    ? 'Break Mode — Liquid dipped -5%'
                    : `Jar Fill: ${Math.round(levelToShow * 100)}%`}
            </Text>
          </View>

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
                {autoLoop ? 'Loop On' : 'Loop'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secBtn}
              onPress={() => {
                setAutoLoop(false);
                setOnBreak(true);
                setPreviewLevel((l) => Math.max(0.05, l - 0.05));
              }}
            >
              <Text style={[styles.secText, onBreak && { color: '#F59E0B' }]}>-5%</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setAutoLoop(false);
                setOnBreak(false);
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setPreviewLevel((l) => Math.min(1, l + 0.1));
                setDropTrigger((c) => c + 1);
                onAddCoin();
              }}
            >
              <Ionicons name="add-circle" size={16} color={theme.primaryText} />
              <Text style={styles.primaryText}>Drop Coin</Text>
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
    kicker: { fontSize: 9.5, fontWeight: '800', color: '#F59E0B', letterSpacing: 1.2 },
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
