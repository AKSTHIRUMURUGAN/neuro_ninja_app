import React, { useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  formatUnlockDisplay,
  LETTER_FONTS,
  PAPER_PALETTES,
  SEAL_PALETTES,
  type FutureLetter,
} from '../../../types/future-letter';
import { WaxSealSvg } from './WaxSealSvg';

interface LetterOpenModalProps {
  letter: FutureLetter | null;
  onClose: () => void;
}

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

export function LetterOpenModal({ letter, onClose }: LetterOpenModalProps) {
  const reduceMotion = useReducedMotion();
  const [phaseLabel, setPhaseLabel] = useState('Breaking wax seal...');

  const sealScale = useSharedValue(1);
  const sealOpacity = useSharedValue(1);
  const sheetY = useSharedValue(64);
  const sheetScaleY = useSharedValue(0.35);
  const sheetOpacity = useSharedValue(0);

  useEffect(() => {
    if (!letter) return;

    if (reduceMotion) {
      const tInit = setTimeout(() => setPhaseLabel('Opened'), 0);
      sealOpacity.value = 0;
      sheetY.value = 0;
      sheetScaleY.value = 1;
      sheetOpacity.value = 1;
      return () => clearTimeout(tInit);
    }

    sealScale.value = 1;
    sealOpacity.value = 1;
    sheetY.value = 64;
    sheetScaleY.value = 0.35;
    sheetOpacity.value = 0;
    const tInit = setTimeout(() => setPhaseLabel('Breaking wax seal...'), 0);

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    sealScale.value = withTiming(1.35, { duration: 240, easing: EASE_OUT });
    sealOpacity.value = withTiming(0, { duration: 260 });

    const tUnfold = setTimeout(() => setPhaseLabel('Unfolding letter...'), 260);
    sheetOpacity.value = withDelay(260, withTiming(1, { duration: 220 }));
    sheetY.value = withDelay(260, withTiming(0, { duration: 480, easing: EASE_OUT }));
    sheetScaleY.value = withDelay(300, withTiming(1, { duration: 480, easing: EASE_OUT }));

    const tDone = setTimeout(() => setPhaseLabel('From Past You'), 780);
    return () => {
      clearTimeout(tInit);
      clearTimeout(tUnfold);
      clearTimeout(tDone);
    };
  }, [letter, reduceMotion, sealScale, sealOpacity, sheetY, sheetScaleY, sheetOpacity]);

  const sealStyle = useAnimatedStyle(() => ({
    opacity: sealOpacity.value,
    transform: [{ scale: sealScale.value }],
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: sheetOpacity.value,
    transform: [{ translateY: sheetY.value }, { scaleY: sheetScaleY.value }],
  }));

  if (!letter) return null;

  const paper = PAPER_PALETTES[letter.paperStyle ?? 'classic_cream'];
  const seal = SEAL_PALETTES[letter.sealColor ?? 'crimson'];
  const fontMeta = LETTER_FONTS[letter.fontStyle ?? 'classic_serif'];

  return (
    <Modal visible={Boolean(letter)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.safe}>
          <View style={styles.topBar}>
            <Text style={styles.phaseText}>{phaseLabel}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#FFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.center}>
            <Animated.View pointerEvents="none" style={[styles.breakingSeal, sealStyle]}>
              <WaxSealSvg
                color={letter.sealColor ?? 'crimson'}
                emblem={letter.sealEmblem ?? 'crest'}
                size={64}
              />
            </Animated.View>

            <Animated.View
              style={[
                styles.letterPaper,
                { backgroundColor: paper.bg, borderColor: paper.border },
                sheetStyle,
              ]}
            >
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.paperScroll}>
                <View style={styles.paperHead}>
                  <View>
                    <Text style={[styles.postmark, { color: paper.mutedInk }]}>
                      WRITTEN {letter.createdAt.slice(0, 10)}
                    </Text>
                    <Text style={[styles.postmark, { color: paper.mutedInk }]}>
                      {letter.lockMode === 'none'
                        ? 'KEEPSAKE · OPEN ANYTIME'
                        : `UNLOCKED ${formatUnlockDisplay(letter).toUpperCase()}`}
                    </Text>
                  </View>
                  <WaxSealSvg
                    color={letter.sealColor ?? 'crimson'}
                    emblem={letter.sealEmblem ?? 'crest'}
                    size={36}
                  />
                </View>

                <Text style={[styles.letterTitle, { color: paper.ink, fontFamily: fontMeta.fontFamily }]}>
                  {letter.title}
                </Text>
                <View style={[styles.divider, { backgroundColor: paper.ruleLine }]} />
                <View pointerEvents="none" style={[styles.foldCrease, { backgroundColor: paper.ruleLine }]} />
                {Boolean(letter.salutation) && (
                  <Text style={[styles.salutationText, { color: paper.ink, fontFamily: fontMeta.fontFamily }]}>
                    {letter.salutation}
                  </Text>
                )}
                <Text
                  style={[
                    styles.letterBody,
                    {
                      color: paper.ink,
                      fontFamily: fontMeta.fontFamily,
                      fontSize: fontMeta.bodySize,
                      lineHeight: fontMeta.lineHeight,
                    },
                  ]}
                >
                  {letter.body}
                </Text>
                <Text style={[styles.signOff, { color: paper.mutedInk, fontFamily: fontMeta.fontFamily }]}>
                  {letter.signOff || 'Yours, Past Me'}
                </Text>
              </ScrollView>
            </Animated.View>
          </View>

          <TouchableOpacity onPress={onClose} style={[styles.doneBtn, { backgroundColor: seal.fill }]}>
            <Text style={styles.doneText}>Keep in Archive</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 12, 18, 0.9)',
  },
  safe: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 14,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  phaseText: {
    fontFamily: SERIF_FONT,
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
  },
  breakingSeal: {
    position: 'absolute',
    zIndex: 5,
  },
  letterPaper: {
    width: '100%',
    maxHeight: '88%',
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 8,
  },
  paperScroll: { gap: 14 },
  paperHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  postmark: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  letterTitle: { fontFamily: SERIF_FONT, fontSize: 22, fontWeight: '700' },
  divider: { height: 1, width: '100%' },
  foldCrease: { height: 1, width: '100%', opacity: 0.45, marginVertical: 2 },
  salutationText: { fontSize: 16, fontWeight: '600' },
  letterBody: { fontFamily: SERIF_FONT, fontSize: 16, lineHeight: 27 },
  signOff: { fontFamily: SERIF_FONT, fontSize: 14, fontStyle: 'italic', alignSelf: 'flex-end' },
  doneBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  doneText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
