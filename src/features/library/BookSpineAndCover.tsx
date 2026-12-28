import React, { useEffect } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { CozyBook } from './types';
import { BookCoverPatternSvg } from './BookCoverPatternSvg';

interface BookSpineAndCoverProps {
  book: CozyBook;
  index: number;
  pulledIndex: number | null;
  onPress: () => void;
}

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

export function BookSpineAndCover({
  book,
  index,
  pulledIndex,
  onPress,
}: BookSpineAndCoverProps) {
  const reduceMotion = useReducedMotion();
  const isPulled = pulledIndex === index;

  const pullProgress = useSharedValue(0); // 0 = spine, 1 = pulled front cover
  const tiltDeg = useSharedValue(0);
  const shiftX = useSharedValue(0);

  useEffect(() => {
    const dur = reduceMotion ? 140 : 320;
    pullProgress.value = withTiming(isPulled ? 1 : 0, { duration: dur, easing: EASE_OUT });

    if (pulledIndex === null || isPulled || reduceMotion) {
      tiltDeg.value = withTiming(0, { duration: dur, easing: EASE_OUT });
      shiftX.value = withTiming(0, { duration: dur, easing: EASE_OUT });
      return;
    }

    const diff = index - pulledIndex;
    if (diff === -1) {
      tiltDeg.value = withTiming(-5.5, { duration: dur, easing: EASE_OUT });
      shiftX.value = withTiming(-9, { duration: dur, easing: EASE_OUT });
    } else if (diff === -2) {
      tiltDeg.value = withTiming(-2.5, { duration: dur, easing: EASE_OUT });
      shiftX.value = withTiming(-4, { duration: dur, easing: EASE_OUT });
    } else if (diff === 1) {
      tiltDeg.value = withTiming(5.5, { duration: dur, easing: EASE_OUT });
      shiftX.value = withTiming(9, { duration: dur, easing: EASE_OUT });
    } else if (diff === 2) {
      tiltDeg.value = withTiming(2.5, { duration: dur, easing: EASE_OUT });
      shiftX.value = withTiming(4, { duration: dur, easing: EASE_OUT });
    } else {
      tiltDeg.value = withTiming(0, { duration: dur, easing: EASE_OUT });
      shiftX.value = withTiming(diff < 0 ? -2 : 2, { duration: dur, easing: EASE_OUT });
    }
  }, [index, pulledIndex, isPulled, reduceMotion, pullProgress, tiltDeg, shiftX]);

  const pct = Math.min(100, Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100));
  const targetCoverWidth = 84;
  const baseSpineHeight = Math.max(122, book.spineHeight + 14);

  const containerStyle = useAnimatedStyle(() => {
    const w = interpolate(pullProgress.value, [0, 1], [book.spineWidth, targetCoverWidth]);
    const h = interpolate(pullProgress.value, [0, 1], [baseSpineHeight, baseSpineHeight + 10]);
    const ty = reduceMotion ? 0 : interpolate(pullProgress.value, [0, 1], [0, -16]);
    const sc = reduceMotion ? 1 : interpolate(pullProgress.value, [0, 1], [1, 1.05]);
    const ry = reduceMotion ? 0 : interpolate(pullProgress.value, [0, 0.5, 1], [0, -14, -4]);

    return {
      width: w,
      height: h,
      transform: [
        { perspective: 900 },
        { translateX: shiftX.value },
        { translateY: ty },
        { rotateZ: `${tiltDeg.value}deg` },
        { rotateY: `${ry}deg` },
        { scale: sc },
      ],
    };
  });

  const spineFaceStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pullProgress.value, [0, 0.35], [1, 0]),
  }));

  const coverFaceStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pullProgress.value, [0.25, 0.75], [0, 1]),
  }));

  return (
    <View style={[styles.slot, isPulled && styles.slotRaised]}>
      {isPulled ? (
        <View style={styles.tooltip}>
          <Text style={styles.tooltipTitle} numberOfLines={1}>
            {book.title}
          </Text>
          <Text style={styles.tooltipSub} numberOfLines={1}>
            Tap cover to open · {pct}%
          </Text>
        </View>
      ) : null}

      <TouchableOpacity activeOpacity={0.92} onPress={onPress}>
        <Animated.View
          style={[
            styles.bookBody,
            { backgroundColor: book.coverColor },
            containerStyle,
          ]}
        >
          {/* Top cream paper edge thickness */}
          <View style={styles.topPageEdge} />

          {/* Standing Spine Face */}
          <Animated.View pointerEvents="none" style={[styles.spineFace, spineFaceStyle]}>
            <View style={styles.spineBandTop} />
            <View style={styles.spineBandBot} />
            <Text style={styles.spineText} numberOfLines={1}>
              {book.title.length > 13 ? `${book.title.slice(0, 12)}…` : book.title}
            </Text>
          </Animated.View>

          {/* Revealed 3D Front Cover Face */}
          <Animated.View pointerEvents="none" style={[styles.coverFace, coverFaceStyle]}>
            <BookCoverPatternSvg pattern={book.coverPattern} imageUrl={book.coverImageUrl} />
            <View style={styles.spineCrease} />
            <View style={styles.rightPageBlock} />
            <View style={styles.coverInner}>
              <Text style={styles.coverTitle} numberOfLines={3}>
                {book.title}
              </Text>
              <Text style={styles.coverAuthor} numberOfLines={1}>
                {book.author}
              </Text>
              <View style={styles.coverProgressTrack}>
                <View style={[styles.coverProgressFill, { width: `${pct}%` }]} />
              </View>
            </View>
          </Animated.View>
        </Animated.View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    position: 'relative',
    zIndex: 1,
  },
  slotRaised: {
    zIndex: 10,
  },
  tooltip: {
    position: 'absolute',
    bottom: '100%',
    marginBottom: 20,
    backgroundColor: '#2B161B',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    minWidth: 136,
    alignItems: 'center',
    zIndex: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  tooltipTitle: {
    fontFamily: SERIF_FONT,
    color: '#FAF4EA',
    fontSize: 11.5,
    fontWeight: '700',
  },
  tooltipSub: {
    color: '#E5D3C7',
    fontSize: 9.5,
    fontWeight: '600',
  },
  bookBody: {
    borderRadius: 5,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 6,
  },
  topPageEdge: {
    position: 'absolute',
    top: 0,
    left: 2,
    right: 2,
    height: 3,
    backgroundColor: 'rgba(250, 243, 232, 0.72)',
  },
  spineFace: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spineBandTop: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  spineBandBot: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  spineText: {
    fontFamily: SERIF_FONT,
    color: '#FAF4EA',
    fontSize: 9.5,
    fontWeight: '700',
    width: 82,
    textAlign: 'center',
    transform: [{ rotate: '-90deg' }],
  },
  coverFace: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  spineCrease: {
    position: 'absolute',
    left: 6,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  rightPageBlock: {
    position: 'absolute',
    right: 0,
    top: 3,
    bottom: 3,
    width: 4,
    backgroundColor: '#F3E9D8',
  },
  coverInner: {
    flex: 1,
    paddingLeft: 11,
    paddingRight: 8,
    paddingVertical: 10,
    justifyContent: 'space-between',
  },
  coverTitle: {
    fontFamily: SERIF_FONT,
    color: '#FAF4EA',
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 13,
  },
  coverAuthor: {
    color: 'rgba(250, 244, 234, 0.78)',
    fontSize: 8,
    fontWeight: '600',
  },
  coverProgressTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
  },
  coverProgressFill: {
    height: '100%',
    backgroundColor: '#FCD34D',
  },
});
