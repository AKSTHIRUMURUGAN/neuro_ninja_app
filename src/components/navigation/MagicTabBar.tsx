import React, { memo, useCallback, useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Svg, { Path } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolateColor,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { COZY_EASE, COZY_MS, COZY_TIMING_MICRO } from '../../constants/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NAV_ICONS, type NavIconKey } from '../../constants/cozy-icons';
import { useNinjaTheme } from '../../context/theme-context';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const SPRING_CONFIG = {
  stiffness: 280,
  damping: 26,
  mass: 1,
} as const;

const BAR_HEIGHT = 68;
const BAR_RADIUS = 24;
const BUBBLE_SIZE = 56;
const NOTCH_DEPTH = 32;
const NOTCH_HALF = 34;

/**
 * Single source of truth for floating tab bar vertical clearance across
 * Android 3-button navigation bars, gesture pills, and iOS home indicators.
 */
export function getTabBarBottomOffset(bottomInset: number): number {
  if (Platform.OS === 'android') {
    return Math.max(bottomInset, 20) + 12;
  }
  return Math.max(bottomInset, 12);
}

export function getTabBarClearance(bottomInset: number): number {
  return getTabBarBottomOffset(bottomInset) + BAR_HEIGHT + 16;
}

const TAB_META: { name: string; navKey: NavIconKey; label: string; isDojo?: boolean }[] = [
  { name: 'lifeos', navKey: 'lifeos', label: 'LifeOS' },
  { name: 'blocklist', navKey: 'armory', label: 'Armory' },
  { name: 'index', navKey: 'dojo', label: 'Dojo', isDojo: true },
  { name: 'stats', navKey: 'analytics', label: 'Analytics' },
  { name: 'settings', navKey: 'settings', label: 'Settings' },
];

interface MagicTabBarProps {
  state: {
    index: number;
    routes: { key: string; name: string; params?: object }[];
  };
  descriptors: Record<string, { options?: object }>;
  emitter?: {
    emit: (options: {
      type: 'tabPress' | 'tabLongPress';
      target: string;
      canPreventDefault?: boolean;
    }) => object;
  };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: { type: string; target: string; canPreventDefault?: boolean }) => {
      defaultPrevented?: boolean;
    };
    navigate: (name: string, params?: object) => void;
  };
}

interface SlotProps {
  slotIndex: number;
  slotWidth: number;
  meta: (typeof TAB_META)[number];
  bubbleX: SharedValue<number>;
  reduceMotion: boolean;
  activeColor: string;
  mutedColor: string;
  onPressInSlot: () => void;
  onPressOutSlot: () => void;
  onSelectSlot: (slotIndex: number) => void;
}

const MagicSlot = memo(function MagicSlot({
  slotIndex,
  slotWidth,
  meta,
  bubbleX,
  reduceMotion,
  activeColor,
  mutedColor,
  onPressInSlot,
  onPressOutSlot,
  onSelectSlot,
}: SlotProps) {
  const centerX = slotWidth * (slotIndex + 0.5);

  const proximity = useDerivedValue(() => {
    if (slotWidth <= 0) return 0;
    const dist = Math.abs(bubbleX.value - centerX);
    return Math.max(0, 1 - dist / (slotWidth * 0.72));
  });

  // Flat icon inside bar: fades out and shrinks 1.0 -> 0.6 as bubble arrives
  const barIconStyle = useAnimatedStyle(() => {
    const p = proximity.value;
    return {
      opacity: (1 - p) * 0.55,
      transform: [{ scale: 1 - 0.4 * p }],
    };
  });

  const labelAnimStyle = useAnimatedStyle(() => {
    const p = proximity.value;
    return {
      color: interpolateColor(p, [0, 1], [mutedColor, activeColor]),
      transform: [{ translateY: reduceMotion ? 0 : -2 * p }],
      opacity: 0.78 + 0.22 * p,
    };
  });

  return (
    <Pressable
      onPressIn={onPressInSlot}
      onPressOut={onPressOutSlot}
      onPress={() => onSelectSlot(slotIndex)}
      style={styles.slot}
      accessibilityRole="button"
      accessibilityLabel={meta.label}
    >
      <Animated.View style={[styles.barIconBox, barIconStyle]}>
        <Image
          source={NAV_ICONS[meta.navKey]}
          style={styles.barIcon}
          contentFit="contain"
          cachePolicy="memory-disk"
        />
      </Animated.View>
      <Animated.Text style={[styles.slotLabel, labelAnimStyle]} numberOfLines={1}>
        {meta.label}
      </Animated.Text>
    </Pressable>
  );
});

interface BubbleIconLayerProps {
  slotIndex: number;
  slotWidth: number;
  meta: (typeof TAB_META)[number];
  bubbleX: SharedValue<number>;
  bubbleVx: SharedValue<number>;
  reduceMotion: boolean;
}

const BubbleIconLayer = memo(function BubbleIconLayer({
  slotIndex,
  slotWidth,
  meta,
  bubbleX,
  bubbleVx,
  reduceMotion,
}: BubbleIconLayerProps) {
  const centerX = slotWidth * (slotIndex + 0.5);
  const iconSize = meta.isDojo ? 42 : 34;

  const iconStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: 0 };
    const dx = bubbleX.value - centerX;
    const p = Math.max(0, 1 - Math.abs(dx) / (slotWidth * 0.65));
    const scale = reduceMotion ? 1 : 0.6 + 0.4 * p;
    const rot = reduceMotion ? 0 : -8 * (1 - p) * (dx >= 0 ? 1 : -1);
    const parallaxX = reduceMotion ? 0 : Math.max(-2, Math.min(2, -bubbleVx.value / 1200));
    return {
      opacity: p,
      transform: [
        { translateX: parallaxX },
        { scale },
        { rotate: `${rot}deg` },
      ],
    };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.bubbleIconAbs, iconStyle]}>
      <Image
        source={NAV_ICONS[meta.navKey]}
        style={{ width: iconSize, height: iconSize }}
        contentFit="contain"
        cachePolicy="memory-disk"
      />
    </Animated.View>
  );
});

export function MagicTabBar({
  state,
  emitter,
  navigateToTab,
  navigation,
}: MagicTabBarProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useNinjaTheme();
  const reduceMotion = useReducedMotion();

  const [barWidth, setBarWidth] = useState(0);
  const slotWidth = barWidth > 0 ? barWidth / TAB_META.length : 0;

  const activeRoute = state.routes[state.index];
  const activeSlotIndex = Math.max(
    0,
    TAB_META.findIndex((m) => m.name === activeRoute?.name)
  );

  const bubbleX = useSharedValue(0);
  const prevBubbleX = useSharedValue(0);
  const bubbleVx = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const dragStartX = useSharedValue(0);
  const lastHapticSlot = useSharedValue(activeSlotIndex);
  const reduceOpacity = useSharedValue(1);

  // Track horizontal velocity on UI thread for squash-stretch & parallax
  useDerivedValue(() => {
    const vx = (bubbleX.value - prevBubbleX.value) * 60;
    prevBubbleX.value = bubbleX.value;
    bubbleVx.value = vx;
  });

  // Sync bubbleX when active tab changes
  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = slotWidth * (activeSlotIndex + 0.5);
    if (bubbleX.value === 0) {
      bubbleX.set(targetX);
      prevBubbleX.set(targetX);
      return;
    }
    if (reduceMotion) {
      reduceOpacity.set(0.4);
      bubbleX.set(targetX);
      reduceOpacity.set(withTiming(1, COZY_TIMING_MICRO));
    } else {
      bubbleX.set(withTiming(targetX, { duration: COZY_MS.card, easing: COZY_EASE }));
    }
  }, [activeSlotIndex, bubbleX, prevBubbleX, reduceMotion, reduceOpacity, slotWidth]);

  const navigateToSlot = useCallback(
    (slotIdx: number, withMediumHaptic = false) => {
      const meta = TAB_META[slotIdx];
      if (!meta) return;
      const route = state.routes.find((r) => r.name === meta.name);
      if (!route) return;

      void Haptics.impactAsync(
        withMediumHaptic ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light
      );

      const focused = activeRoute?.key === route.key;
      const event = emitter
        ? emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
        : navigation?.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      const prevented = (event as { defaultPrevented?: boolean } | undefined)?.defaultPrevented;
      if (!focused && !prevented) {
        if (navigateToTab) {
          navigateToTab(route.key);
        } else {
          navigation?.navigate(route.name, route.params);
        }
      }
    },
    [activeRoute?.key, emitter, navigateToTab, navigation, state.routes]
  );

  const triggerDragTick = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const handlePressIn = useCallback(() => {
    pressScale.set(withTiming(0.94, COZY_TIMING_MICRO));
  }, [pressScale]);

  const handlePressOut = useCallback(() => {
    pressScale.set(withTiming(1, COZY_TIMING_MICRO));
  }, [pressScale]);

  const handleSelectSlot = useCallback(
    (slotIdx: number) => {
      if (slotWidth > 0) {
        const targetX = slotWidth * (slotIdx + 0.5);
        if (reduceMotion) {
          bubbleX.set(targetX);
        } else {
          bubbleX.set(withTiming(targetX, { duration: COZY_MS.card, easing: COZY_EASE }));
        }
      }
      navigateToSlot(slotIdx, false);
    },
    [bubbleX, navigateToSlot, reduceMotion, slotWidth]
  );

  const panGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-14, 14])
    .onStart(() => {
      dragStartX.set(bubbleX.value);
      pressScale.set(withTiming(0.95, COZY_TIMING_MICRO));
      if (slotWidth > 0) {
        lastHapticSlot.set(
          Math.max(0, Math.min(TAB_META.length - 1, Math.floor(bubbleX.value / slotWidth)))
        );
      }
    })
    .onUpdate((e) => {
      if (slotWidth <= 0) return;
      const minX = slotWidth * 0.5;
      const maxX = slotWidth * (TAB_META.length - 0.5);
      const raw = dragStartX.value + e.translationX;
      // Rubber-band resistance outside outer tab centers
      let clamped = raw;
      if (raw < minX) clamped = minX - (minX - raw) * 0.25;
      else if (raw > maxX) clamped = maxX + (raw - maxX) * 0.25;
      bubbleX.set(clamped);

      const crossedSlot = Math.max(
        0,
        Math.min(TAB_META.length - 1, Math.floor(clamped / slotWidth))
      );
      if (crossedSlot !== lastHapticSlot.value) {
        lastHapticSlot.set(crossedSlot);
        runOnJS(triggerDragTick)();
      }
    })
    .onEnd((e) => {
      pressScale.set(withTiming(1, COZY_TIMING_MICRO));
      if (slotWidth <= 0) return;
      const projected = bubbleX.value + e.velocityX * 0.08;
      const nearest = Math.max(
        0,
        Math.min(TAB_META.length - 1, Math.floor(projected / slotWidth))
      );
      const targetX = slotWidth * (nearest + 0.5);
      bubbleX.set(withTiming(targetX, { duration: COZY_MS.card, easing: COZY_EASE }));
      runOnJS(navigateToSlot)(nearest, true);
    });

  // Animated SVG concave semicircle notch synchronized 1:1 with bubbleX
  const notchedFillProps = useAnimatedProps(() => {
    const w = barWidth;
    if (w <= 0) return { d: '' };
    const cx = Math.max(BUBBLE_SIZE / 2, Math.min(w - BUBBLE_SIZE / 2, bubbleX.value));
    const leftEdge = cx - NOTCH_HALF;
    const rightEdge = cx + NOTCH_HALF;

    const parts: string[] = [`M 0 ${BAR_RADIUS}`];

    if (leftEdge >= BAR_RADIUS) {
      parts.push(
        `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${BAR_RADIUS} 0`,
        `L ${leftEdge} 0`,
        `C ${cx - 32} 18 ${cx - 18} ${NOTCH_DEPTH} ${cx} ${NOTCH_DEPTH}`
      );
    } else if (leftEdge > 0) {
      const dx = BAR_RADIUS - leftEdge;
      const cornerY = BAR_RADIUS - Math.sqrt(Math.max(0, BAR_RADIUS * BAR_RADIUS - dx * dx));
      parts.push(
        `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${leftEdge} ${cornerY}`,
        `C ${cx - 32} ${Math.max(cornerY + 6, 18)} ${cx - 18} ${NOTCH_DEPTH} ${cx} ${NOTCH_DEPTH}`
      );
    } else {
      parts.push(
        `C 0 ${Math.max(BAR_RADIUS + 4, 26)} ${cx * 0.5} ${NOTCH_DEPTH} ${cx} ${NOTCH_DEPTH}`
      );
    }

    if (rightEdge <= w - BAR_RADIUS) {
      parts.push(
        `C ${cx + 18} ${NOTCH_DEPTH} ${cx + 32} 18 ${rightEdge} 0`,
        `L ${w - BAR_RADIUS} 0`,
        `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${w} ${BAR_RADIUS}`
      );
    } else if (rightEdge < w) {
      const dx = rightEdge - (w - BAR_RADIUS);
      const cornerY = BAR_RADIUS - Math.sqrt(Math.max(0, BAR_RADIUS * BAR_RADIUS - dx * dx));
      parts.push(
        `C ${cx + 18} ${NOTCH_DEPTH} ${cx + 32} ${Math.max(cornerY + 6, 18)} ${rightEdge} ${cornerY}`,
        `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${w} ${BAR_RADIUS}`
      );
    } else {
      parts.push(
        `C ${cx + (w - cx) * 0.5} ${NOTCH_DEPTH} ${w} ${Math.max(BAR_RADIUS + 4, 26)} ${w} ${BAR_RADIUS}`
      );
    }

    parts.push(
      `L ${w} ${BAR_HEIGHT - BAR_RADIUS}`,
      `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${w - BAR_RADIUS} ${BAR_HEIGHT}`,
      `L ${BAR_RADIUS} ${BAR_HEIGHT}`,
      `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 0 ${BAR_HEIGHT - BAR_RADIUS}`,
      'Z'
    );
    return { d: parts.join(' ') };
  });

  const notchRimProps = useAnimatedProps(() => {
    const w = barWidth;
    if (w <= 0) return { d: '' };
    const cx = Math.max(BUBBLE_SIZE / 2, Math.min(w - BUBBLE_SIZE / 2, bubbleX.value));
    const leftEdge = cx - NOTCH_HALF;
    const rightEdge = cx + NOTCH_HALF;

    const parts: string[] = [`M 0.75 ${BAR_RADIUS}`];

    if (leftEdge >= BAR_RADIUS) {
      parts.push(
        `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${BAR_RADIUS} 0.75`,
        `L ${leftEdge} 0.75`,
        `C ${cx - 32} 18.5 ${cx - 18} ${NOTCH_DEPTH + 0.5} ${cx} ${NOTCH_DEPTH + 0.5}`
      );
    } else if (leftEdge > 0.75) {
      const dx = BAR_RADIUS - leftEdge;
      const cornerY = Math.max(
        0.75,
        BAR_RADIUS - Math.sqrt(Math.max(0, BAR_RADIUS * BAR_RADIUS - dx * dx))
      );
      parts.push(
        `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${leftEdge} ${cornerY}`,
        `C ${cx - 32} ${Math.max(cornerY + 6, 18.5)} ${cx - 18} ${NOTCH_DEPTH + 0.5} ${cx} ${NOTCH_DEPTH + 0.5}`
      );
    } else {
      parts.push(
        `C 0.75 ${Math.max(BAR_RADIUS + 4, 26)} ${cx * 0.5} ${NOTCH_DEPTH + 0.5} ${cx} ${NOTCH_DEPTH + 0.5}`
      );
    }

    if (rightEdge <= w - BAR_RADIUS) {
      parts.push(
        `C ${cx + 18} ${NOTCH_DEPTH + 0.5} ${cx + 32} 18.5 ${rightEdge} 0.75`,
        `L ${w - BAR_RADIUS} 0.75`,
        `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${w - 0.75} ${BAR_RADIUS}`
      );
    } else if (rightEdge < w - 0.75) {
      const dx = rightEdge - (w - BAR_RADIUS);
      const cornerY = Math.max(
        0.75,
        BAR_RADIUS - Math.sqrt(Math.max(0, BAR_RADIUS * BAR_RADIUS - dx * dx))
      );
      parts.push(
        `C ${cx + 18} ${NOTCH_DEPTH + 0.5} ${cx + 32} ${Math.max(cornerY + 6, 18.5)} ${rightEdge} ${cornerY}`,
        `A ${BAR_RADIUS} ${BAR_RADIUS} 0 0 1 ${w - 0.75} ${BAR_RADIUS}`
      );
    } else {
      parts.push(
        `C ${cx + (w - cx) * 0.5} ${NOTCH_DEPTH + 0.5} ${w - 0.75} ${Math.max(BAR_RADIUS + 4, 26)} ${w - 0.75} ${BAR_RADIUS}`
      );
    }

    return { d: parts.join(' ') };
  });

  // Floating bubble transform: position + velocity squash-stretch + press scale
  const bubbleAnimStyle = useAnimatedStyle(() => {
    const absVx = Math.abs(bubbleVx.value);
    const stretchX = reduceMotion ? 1 : 1 + Math.min(0.18, absVx / 3800);
    const squashY = reduceMotion ? 1 : 1 - Math.min(0.08, absVx / 6500);
    const ps = pressScale.value;
    return {
      opacity: reduceOpacity.value,
      transform: [
        { translateX: bubbleX.value - BUBBLE_SIZE / 2 },
        { scaleX: stretchX * ps },
        { scaleY: squashY * ps },
      ],
    };
  });

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    setBarWidth(e.nativeEvent.layout.width);
  }, []);

  const bottomMargin = getTabBarBottomOffset(insets.bottom);
  const blurTint = theme.isDark ? 'dark' : 'light';
  const surfaceGlass = theme.glassSurface ?? theme.surface;

  return (
    <View pointerEvents="box-none" style={[styles.outerWrap, { bottom: bottomMargin }]}>
      <GestureDetector gesture={panGesture}>
        <View
          onLayout={handleLayout}
          style={[
            styles.barContainer,
            { shadowColor: theme.ambientGlow ?? theme.primarySoft },
          ]}
        >
          {/* Lower glass blur layer (stays below the 22px concave notch so notch is 100% open) */}
          <View style={styles.blurStrip} pointerEvents="none">
            <BlurView
              intensity={24}
              tint={blurTint}
              experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
              style={StyleSheet.absoluteFill}
            />
          </View>

          {/* Animated SVG notched bar shape + specular top/notch rim */}
          {barWidth > 0 ? (
            <Svg
              width={barWidth}
              height={BAR_HEIGHT}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              <AnimatedPath
                animatedProps={notchedFillProps}
                fill={surfaceGlass}
                stroke={theme.cardBorder}
                strokeWidth={1}
              />
              <AnimatedPath
                animatedProps={notchRimProps}
                fill="none"
                stroke="rgba(255, 255, 255, 0.42)"
                strokeWidth={1.2}
              />
            </Svg>
          ) : null}

          {/* Floating Glass Circle Bubble (56x56, translateY -28 above bar top edge) */}
          {slotWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.bubbleShadowWrap,
                { shadowColor: theme.primaryGlow },
                bubbleAnimStyle,
              ]}
            >
              <View style={[styles.bubbleCircle, { borderColor: theme.cardBorder }]}>
                <BlurView
                  intensity={24}
                  tint={blurTint}
                  experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
                  style={StyleSheet.absoluteFill}
                />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: surfaceGlass }]} />
                {TAB_META.map((meta, idx) => (
                  <BubbleIconLayer
                    key={meta.name}
                    slotIndex={idx}
                    slotWidth={slotWidth}
                    meta={meta}
                    bubbleX={bubbleX}
                    bubbleVx={bubbleVx}
                    reduceMotion={reduceMotion}
                  />
                ))}
              </View>
            </Animated.View>
          ) : null}

          {/* 5 Equal-Width Tab Slots */}
          <View style={styles.slotsRow}>
            {TAB_META.map((meta, idx) => (
              <MagicSlot
                key={meta.name}
                slotIndex={idx}
                slotWidth={slotWidth}
                meta={meta}
                bubbleX={bubbleX}
                reduceMotion={reduceMotion}
                activeColor={theme.primary}
                mutedColor={theme.textMuted}
                onPressInSlot={handlePressIn}
                onPressOutSlot={handlePressOut}
                onSelectSlot={handleSelectSlot}
              />
            ))}
          </View>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: BAR_HEIGHT,
    overflow: 'visible',
    zIndex: 50,
  },
  barContainer: {
    width: '100%',
    height: BAR_HEIGHT,
    borderRadius: BAR_RADIUS,
    overflow: 'visible',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 24,
  },
  blurStrip: {
    position: 'absolute',
    top: NOTCH_DEPTH,
    left: 0,
    right: 0,
    bottom: 0,
    borderBottomLeftRadius: BAR_RADIUS,
    borderBottomRightRadius: BAR_RADIUS,
    overflow: 'hidden',
  },
  bubbleShadowWrap: {
    position: 'absolute',
    top: -28,
    left: 0,
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 1,
    shadowRadius: 32,
    zIndex: 20,
    elevation: 10,
  },
  bubbleCircle: {
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleIconAbs: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotsRow: {
    flexDirection: 'row',
    height: BAR_HEIGHT,
    alignItems: 'center',
  },
  slot: {
    flex: 1,
    height: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 10,
    gap: 3,
  },
  barIconBox: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barIcon: {
    width: 26,
    height: 26,
  },
  slotLabel: {
    width: '100%',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 13,
  },
});
