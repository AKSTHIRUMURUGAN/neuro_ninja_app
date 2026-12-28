import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  daysUntilIso,
  formatUnlockDisplay,
  LETTER_FONTS,
  PAPER_PALETTES,
  SEAL_PALETTES,
  type FutureLetter,
} from '../../../types/future-letter';
import { useThemedStyles } from '../../../context/theme-context';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { WaxSealSvg } from './WaxSealSvg';

interface EnvelopeCardProps {
  letter: FutureLetter;
  unlocked: boolean;
  onPressOpen: (letter: FutureLetter) => void;
  onPressLocked: (letter: FutureLetter) => void;
  onDelete: (id: string) => void;
}

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });

export function EnvelopeCard({
  letter,
  unlocked,
  onPressOpen,
  onPressLocked,
  onDelete,
}: EnvelopeCardProps) {
  const styles = useThemedStyles(createStyles);
  const wiggle = useSharedValue(0);

  const paper = PAPER_PALETTES[letter.paperStyle ?? 'classic_cream'];
  const seal = SEAL_PALETTES[letter.sealColor ?? 'crimson'];
  const fontMeta = LETTER_FONTS[letter.fontStyle ?? 'classic_serif'];
  const daysLeft = daysUntilIso(letter.unlockDate);
  const isNoLock = letter.lockMode === 'none';

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${wiggle.value}deg` }],
  }));

  const handlePress = () => {
    if (unlocked) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onPressOpen(letter);
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    wiggle.value = withSequence(
      withTiming(-3, { duration: 55 }),
      withTiming(3, { duration: 65 }),
      withTiming(-2, { duration: 55 }),
      withTiming(0, { duration: 55 })
    );
    onPressLocked(letter);
  };

  return (
    <Animated.View style={animStyle}>
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={handlePress}
        style={[
          styles.envelope,
          {
            backgroundColor: paper.envelopeBody,
            borderColor: unlocked ? seal.highlight : paper.border,
          },
          unlocked && styles.envelopeUnlocked,
        ]}
      >
        {/* Envelope Flap & Fold Seams */}
        <View pointerEvents="none" style={styles.flapBg}>
          <Svg width="100%" height="76" viewBox="0 0 320 76" preserveAspectRatio="none">
            <Polygon points="0,0 320,0 160,68" fill={paper.envelopeFlap} />
            <Line x1="0" y1="0" x2="160" y2="68" stroke={paper.border} strokeWidth="1.2" />
            <Line x1="320" y1="0" x2="160" y2="68" stroke={paper.border} strokeWidth="1.2" />
          </Svg>
        </View>

        {/* Top Bar: Quiet Status (Left) & Perforated Date Stamp + Delete (Right) */}
        <View style={styles.topRow}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: unlocked
                  ? 'rgba(16, 185, 129, 0.16)'
                  : 'rgba(15, 23, 42, 0.08)',
              },
            ]}
          >
            <Ionicons
              name={unlocked ? 'lock-open-outline' : 'lock-closed-outline'}
              size={11}
              color={unlocked ? '#059669' : paper.mutedInk}
            />
            <Text
              style={[
                styles.statusText,
                { color: unlocked ? '#059669' : paper.mutedInk },
              ]}
            >
              {isNoLock
                ? 'Open Anytime'
                : unlocked
                  ? 'Ready to unseal'
                  : daysLeft === 0
                    ? formatUnlockDisplay(letter)
                    : daysLeft === 1
                      ? 'Tomorrow'
                      : `${daysLeft}d left`}
            </Text>
          </View>

          <TouchableOpacity
            hitSlop={10}
            onPress={() => onDelete(letter.id)}
            style={styles.deleteBtn}
          >
            <Ionicons name="trash-outline" size={15} color={paper.mutedInk} />
          </TouchableOpacity>
        </View>

        {/* Centered Organic Wax Seal on Flap Apex (no text overlap) */}
        <View pointerEvents="none" style={styles.sealCenter}>
          <WaxSealSvg
            color={letter.sealColor ?? 'crimson'}
            emblem={letter.sealEmblem ?? 'crest'}
            size={42}
          />
        </View>

        {/* Bottom Postal Address Block */}
        <View style={styles.bottomBlock}>
          <Text style={[styles.toLabel, { color: paper.mutedInk }]}>TO: FUTURE ME</Text>
          <Text
            style={[styles.title, { color: paper.ink, fontFamily: fontMeta.fontFamily }]}
            numberOfLines={1}
          >
            {letter.title}
          </Text>
          <Text style={[styles.meta, { color: paper.mutedInk }]}>
            Written {letter.createdAt.slice(0, 10)} · {isNoLock ? 'Open Anytime' : `Opens ${formatUnlockDisplay(letter)}`}
          </Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const createStyles = (_theme: NinjaThemeTokens) =>
  StyleSheet.create({
    envelope: {
      borderRadius: 14,
      borderWidth: 1.5,
      padding: 16,
      minHeight: 168,
      justifyContent: 'space-between',
      overflow: 'hidden',
      position: 'relative',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 10,
      elevation: 3,
    },
    envelopeUnlocked: {
      borderWidth: 2,
    },
    flapBg: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 76,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      zIndex: 3,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
    },
    statusText: { fontSize: 10.5, fontWeight: '700' },
    deleteBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sealCenter: {
      position: 'absolute',
      top: 44,
      alignSelf: 'center',
      zIndex: 2,
    },
    bottomBlock: {
      marginTop: 52,
      gap: 2,
    },
    toLabel: {
      fontSize: 9.5,
      fontWeight: '800',
      letterSpacing: 1.2,
    },
    title: {
      fontFamily: SERIF_FONT,
      fontSize: 17,
      fontWeight: '700',
    },
    meta: {
      fontSize: 11.5,
      fontWeight: '600',
    },
  });
