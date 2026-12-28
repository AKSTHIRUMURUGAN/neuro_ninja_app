import React, { useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  PAPER_PALETTES,
  SEAL_PALETTES,
  type FutureLetter,
} from '../../../types/future-letter';
import { WaxSealSvg } from './WaxSealSvg';

interface EnvelopeSealStageProps {
  letter: FutureLetter | null;
  onComplete: () => void;
}

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

export function EnvelopeSealStage({ letter, onComplete }: EnvelopeSealStageProps) {
  const reduceMotion = useReducedMotion();
  const [caption, setCaption] = useState('Folding your letter...');

  const topFold = useSharedValue(0);
  const bottomFold = useSharedValue(0);
  const letterSlideY = useSharedValue(-105);
  const flapAngle = useSharedValue(-175);
  const sealScale = useSharedValue(0);
  const sealOpacity = useSharedValue(0);
  const ringScale = useSharedValue(0.6);
  const ringOpacity = useSharedValue(0);
  const stageScale = useSharedValue(0.95);

  useEffect(() => {
    if (!letter) return;

    if (reduceMotion) {
      const tCap = setTimeout(() => setCaption('Envelope sealed'), 0);
      sealScale.value = 1;
      sealOpacity.value = 1;
      flapAngle.value = 0;
      letterSlideY.value = 46;
      const doneTimer = setTimeout(onComplete, 450);
      return () => {
        clearTimeout(tCap);
        clearTimeout(doneTimer);
      };
    }

    topFold.value = 0;
    bottomFold.value = 0;
    letterSlideY.value = -105;
    flapAngle.value = -175;
    sealScale.value = 0;
    sealOpacity.value = 0;
    ringScale.value = 0.6;
    ringOpacity.value = 0;
    stageScale.value = 0.96;

    const tInit = setTimeout(() => setCaption('Folding your letter...'), 0);
    stageScale.value = withTiming(1, { duration: 240, easing: EASE_OUT });

    // 1. Fold top & bottom thirds into compact packet (0 - 380ms)
    topFold.value = withTiming(1, { duration: 360, easing: EASE_OUT });
    bottomFold.value = withDelay(60, withTiming(1, { duration: 340, easing: EASE_OUT }));

    // 2. Slide folded packet strictly behind the front V-pocket (400 - 800ms)
    const tSlide = setTimeout(() => setCaption('Slipping into envelope...'), 380);
    letterSlideY.value = withDelay(400, withTiming(46, { duration: 400, easing: EASE_OUT }));

    // 3. Close triangular flap (820 - 1140ms)
    const tFlap = setTimeout(() => setCaption('Closing the flap...'), 820);
    flapAngle.value = withDelay(820, withTiming(0, { duration: 320, easing: EASE_OUT }));

    // 4. Stamp organic wax seal (1140 - 1540ms)
    const tSeal = setTimeout(() => {
      setCaption('Stamping wax seal...');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, 1140);
    sealOpacity.value = withDelay(1140, withTiming(1, { duration: 110 }));
    sealScale.value = withDelay(
      1140,
      withSequence(
        withTiming(1.32, { duration: 140, easing: EASE_OUT }),
        withTiming(0.93, { duration: 110, easing: EASE_OUT }),
        withTiming(1, { duration: 120, easing: EASE_OUT })
      )
    );
    ringOpacity.value = withDelay(
      1180,
      withSequence(
        withTiming(0.65, { duration: 80 }),
        withTiming(0, { duration: 340, easing: EASE_OUT })
      )
    );
    ringScale.value = withDelay(1180, withTiming(1.85, { duration: 400, easing: EASE_OUT }));

    const tDone = setTimeout(() => {
      setCaption(`Sealed until ${letter.unlockDate}`);
    }, 1520);
    const tFinish = setTimeout(onComplete, 1900);

    return () => {
      clearTimeout(tInit);
      clearTimeout(tSlide);
      clearTimeout(tFlap);
      clearTimeout(tSeal);
      clearTimeout(tDone);
      clearTimeout(tFinish);
    };
  }, [
    letter,
    reduceMotion,
    onComplete,
    topFold,
    bottomFold,
    letterSlideY,
    flapAngle,
    sealScale,
    sealOpacity,
    ringScale,
    ringOpacity,
    stageScale,
  ]);

  const stageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: stageScale.value }],
  }));

  const letterWrapStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: letterSlideY.value }],
  }));

  const topPanelStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 800 },
      { rotateX: `${topFold.value * 82}deg` },
      { scaleY: 1 - topFold.value * 0.78 },
    ],
    opacity: 1 - topFold.value * 0.4,
  }));

  const bottomPanelStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 800 },
      { rotateX: `${-bottomFold.value * 82}deg` },
      { scaleY: 1 - bottomFold.value * 0.78 },
    ],
    opacity: 1 - bottomFold.value * 0.4,
  }));

  const flapStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { translateY: -54 },
      { rotateX: `${flapAngle.value}deg` },
      { translateY: 54 },
    ],
  }));

  const sealStyle = useAnimatedStyle(() => ({
    opacity: sealOpacity.value,
    transform: [{ scale: sealScale.value }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  if (!letter) return null;

  const paper = PAPER_PALETTES[letter.paperStyle ?? 'classic_cream'];
  const seal = SEAL_PALETTES[letter.sealColor ?? 'crimson'];

  return (
    <Modal visible={Boolean(letter)} transparent animationType="fade" onRequestClose={onComplete}>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.stage, stageStyle]}>
          <Text style={styles.caption}>{caption}</Text>

          <View style={styles.envelopeBox}>
            {/* Layer 1: Envelope Back & Inner Liner */}
            <View
              style={[
                styles.envelopeBack,
                { backgroundColor: paper.envelopeFlap, borderColor: paper.border },
              ]}
            />

            {/* Layer 2: Pocket Clip (strictly above bottom seam, behind front pocket) */}
            <View style={styles.pocketClip}>
              <Animated.View style={[styles.letterSheet, letterWrapStyle]}>
                <Animated.View
                  style={[
                    styles.foldPanel,
                    styles.topPanel,
                    { backgroundColor: paper.bg, borderColor: paper.border },
                    topPanelStyle,
                  ]}
                >
                  <Text style={[styles.miniTitle, { color: paper.ink }]} numberOfLines={1}>
                    {letter.title}
                  </Text>
                </Animated.View>
                <View
                  style={[
                    styles.foldPanel,
                    { backgroundColor: paper.bg, borderColor: paper.border },
                  ]}
                >
                  <Text style={[styles.miniBody, { color: paper.mutedInk }]} numberOfLines={2}>
                    {letter.body}
                  </Text>
                </View>
                <Animated.View
                  style={[
                    styles.foldPanel,
                    styles.bottomPanel,
                    { backgroundColor: paper.bg, borderColor: paper.border },
                    bottomPanelStyle,
                  ]}
                >
                  <View style={[styles.miniRule, { backgroundColor: paper.ruleLine }]} />
                </Animated.View>
              </Animated.View>
            </View>

            {/* Layer 3: Opaque Front V-Pocket */}
            <View pointerEvents="none" style={styles.frontPocket}>
              <Svg width="100%" height="100%" viewBox="0 0 280 176" preserveAspectRatio="none">
                <Polygon points="0,0 140,98 0,176" fill={paper.envelopePocket} />
                <Polygon points="280,0 140,98 280,176" fill={paper.envelopePocket} />
                <Polygon points="0,176 140,90 280,176" fill={paper.envelopeBody} />
                <Line x1="0" y1="0" x2="140" y2="98" stroke={paper.border} strokeWidth="1.2" />
                <Line x1="280" y1="0" x2="140" y2="98" stroke={paper.border} strokeWidth="1.2" />
                <Line x1="0" y1="176" x2="140" y2="90" stroke={paper.border} strokeWidth="1.2" />
                <Line x1="280" y1="176" x2="140" y2="90" stroke={paper.border} strokeWidth="1.2" />
              </Svg>
            </View>

            {/* Layer 4: Rotating Top Flap */}
            <Animated.View pointerEvents="none" style={[styles.flapWrap, flapStyle]}>
              <Svg width="100%" height="100%" viewBox="0 0 280 108" preserveAspectRatio="none">
                <Polygon points="0,0 280,0 140,104" fill={paper.envelopeFlap} />
                <Line x1="0" y1="0" x2="140" y2="104" stroke={paper.border} strokeWidth="1.2" />
                <Line x1="280" y1="0" x2="140" y2="104" stroke={paper.border} strokeWidth="1.2" />
              </Svg>
            </Animated.View>

            {/* Layer 5: Organic Wax Seal Stamp */}
            <Animated.View
              pointerEvents="none"
              style={[styles.sealRing, { borderColor: seal.highlight }, ringStyle]}
            />
            <Animated.View pointerEvents="none" style={[styles.sealAnchor, sealStyle]}>
              <WaxSealSvg
                color={letter.sealColor ?? 'crimson'}
                emblem={letter.sealEmblem ?? 'crest'}
                size={52}
              />
            </Animated.View>
          </View>

          <TouchableOpacity onPress={onComplete} style={styles.skipBtn}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 12, 18, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  stage: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 28,
  },
  caption: {
    fontFamily: SERIF_FONT,
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  envelopeBox: {
    width: 280,
    height: 176,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  envelopeBack: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 14,
    borderWidth: 1,
    zIndex: 1,
  },
  pocketClip: {
    position: 'absolute',
    top: -135,
    left: 18,
    right: 18,
    bottom: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 2,
  },
  letterSheet: {
    width: 236,
  },
  foldPanel: {
    height: 44,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  topPanel: {
    borderTopWidth: 1,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  bottomPanel: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  miniTitle: { fontFamily: SERIF_FONT, fontSize: 12.5, fontWeight: '700' },
  miniBody: { fontFamily: SERIF_FONT, fontSize: 10.5, lineHeight: 14 },
  miniRule: { height: 1.5, width: '65%', borderRadius: 1 },
  frontPocket: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 14,
    overflow: 'hidden',
    zIndex: 3,
  },
  flapWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 108,
    overflow: 'hidden',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    zIndex: 4,
  },
  sealRing: {
    position: 'absolute',
    top: 76,
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 3,
    zIndex: 5,
  },
  sealAnchor: {
    position: 'absolute',
    top: 76,
    zIndex: 6,
  },
  skipBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  skipText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
});
