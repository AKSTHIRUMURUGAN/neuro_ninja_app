import React, { memo, useCallback, useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NAV_ICONS, type NavIconKey } from '../../constants/cozy-icons';
import { useNinjaTheme } from '../../context/theme-context';
import { useScrollNavbar } from '../../context/scroll-navbar-context';

const SPRING_CONFIG = {
  stiffness: 320,
  damping: 22,
  mass: 0.9,
} as const;

const ROUTE_TO_NAV_KEY: Record<string, NavIconKey> = {
  lifeos: 'lifeos',
  blocklist: 'armory',
  index: 'dojo',
  stats: 'analytics',
  settings: 'settings',
};

const ROUTE_LABELS: Record<string, string> = {
  lifeos: 'LifeOS',
  blocklist: 'Armory',
  index: 'Dojo',
  stats: 'Analytics',
  settings: 'Settings',
};

interface SideTabItemProps {
  routeKey: string;
  routeName: string;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onMeasure: (x: number, width: number) => void;
  reduceMotion: boolean;
  activeColor: string;
  mutedColor: string;
}

const SideTabItem = memo(function SideTabItem({
  routeName,
  focused,
  onPress,
  onLongPress,
  onMeasure,
  reduceMotion,
  activeColor,
  mutedColor,
}: SideTabItemProps) {
  const pressScale = useSharedValue(1);
  const focusProgress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    focusProgress.value = reduceMotion
      ? withTiming(focused ? 1 : 0, { duration: 150 })
      : withSpring(focused ? 1 : 0, SPRING_CONFIG);
  }, [focused, focusProgress, reduceMotion]);

  const iconAnimStyle = useAnimatedStyle(() => {
    const ty = reduceMotion ? 0 : -8 * focusProgress.value;
    const sc = reduceMotion ? 1 : 1 + 0.15 * focusProgress.value;
    return {
      transform: [{ translateY: ty }, { scale: sc * pressScale.value }],
      opacity: 0.55 + 0.45 * focusProgress.value,
    };
  });

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      onMeasure(e.nativeEvent.layout.x, e.nativeEvent.layout.width);
    },
    [onMeasure]
  );

  const navKey = ROUTE_TO_NAV_KEY[routeName] ?? 'lifeos';
  const label = ROUTE_LABELS[routeName] ?? routeName;

  return (
    <Pressable
      onLayout={handleLayout}
      onPressIn={() => {
        pressScale.value = withTiming(0.85, { duration: 16 });
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }}
      onPressOut={() => {
        pressScale.value = reduceMotion
          ? withTiming(1, { duration: 120 })
          : withSpring(1, SPRING_CONFIG);
      }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.sideTab}
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={label}
    >
      <Animated.View style={[styles.iconWrap, iconAnimStyle]}>
        <Image
          source={NAV_ICONS[navKey]}
          style={styles.navIcon}
          contentFit="contain"
          cachePolicy="memory-disk"
        />
      </Animated.View>
      <Text
        style={[
          styles.tabLabel,
          { color: focused ? activeColor : mutedColor, fontWeight: focused ? '800' : '600' },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
});

interface AppleGlassTabBarProps {
  state: {
    index: number;
    routes: { key: string; name: string; params?: object }[];
  };
  descriptors: Record<string, { options?: object }>;
  emitter?: {
    emit: (options: { type: 'tabPress' | 'tabLongPress'; target: string; canPreventDefault?: boolean }) => object;
  };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: { type: string; target: string; canPreventDefault?: boolean }) => {
      defaultPrevented?: boolean;
    };
    navigate: (name: string, params?: object) => void;
  };
}

export function AppleGlassTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  navigation,
}: AppleGlassTabBarProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useNinjaTheme();
  const { isScrollingDown } = useScrollNavbar();
  const reduceMotion = useReducedMotion();

  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});

  const pillX = useSharedValue(0);
  const pillWidth = useSharedValue(64);
  const pillStretch = useSharedValue(1);
  const pillOpacity = useSharedValue(0);

  const centerFloat = useSharedValue(0);
  const centerScale = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      centerFloat.value = 0;
      return;
    }
    centerFloat.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
        withTiming(3, { duration: 1200, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
  }, [centerFloat, reduceMotion]);

  const visibleRoutes = state.routes.filter((r) => {
    const opts = descriptors[r.key]?.options as { href?: string | null } | undefined;
    return opts?.href !== null && r.name in ROUTE_TO_NAV_KEY;
  });

  const activeRoute = state.routes[state.index];

  useEffect(() => {
    if (!activeRoute || activeRoute.name === 'index') {
      pillOpacity.value = withTiming(0, { duration: 160 });
      return;
    }
    const rect = layouts[activeRoute.key];
    if (!rect) return;
    pillOpacity.value = withTiming(1, { duration: 160 });
    if (reduceMotion) {
      pillX.value = withTiming(rect.x + 4, { duration: 180 });
      pillWidth.value = withTiming(Math.max(40, rect.width - 8), { duration: 180 });
      return;
    }
    pillX.value = withSpring(rect.x + 4, SPRING_CONFIG);
    pillWidth.value = withSpring(Math.max(40, rect.width - 8), SPRING_CONFIG);
    pillStretch.value = withSequence(
      withTiming(1.12, { duration: 110 }),
      withSpring(1.0, SPRING_CONFIG)
    );
  }, [activeRoute, layouts, pillOpacity, pillStretch, pillWidth, pillX, reduceMotion]);

  const liquidPillStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.value,
    transform: [{ translateX: pillX.value }, { scaleX: pillStretch.value }],
    width: pillWidth.value,
  }));

  const centerBtnAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: centerFloat.value },
      { scale: centerScale.value },
    ],
  }));

  const navbarScrollStyle = useAnimatedStyle(() => {
    const down = isScrollingDown ? isScrollingDown.value : 0;
    return {
      transform: [
        { scale: withSpring(down ? 0.96 : 1, SPRING_CONFIG) },
        { translateY: withSpring(down ? 6 : 0, SPRING_CONFIG) },
      ],
      opacity: withTiming(down ? 0.98 : 1, { duration: 180 }),
    };
  });

  const bottomOffset = Math.max(insets.bottom, 10);
  const blurTint = theme.statusBarStyle === 'dark' ? 'light' : 'dark';
  const glassOverlay = theme.statusBarStyle === 'dark' ? `${theme.surface}B8` : `${theme.surface}BF`;

  const dojoRoute = visibleRoutes.find((r) => r.name === 'index');
  const dojoFocused = activeRoute?.name === 'index';

  const navigateToRoute = (route: typeof visibleRoutes[number], focused: boolean) => {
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
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: bottomOffset }, navbarScrollStyle]}
    >
      {/* Floating Glass Pill */}
      <View
        style={[
          styles.pillShell,
          {
            borderColor: theme.cardBorder,
            shadowColor: theme.bg,
          },
        ]}
      >
        <BlurView
          intensity={24}
          tint={blurTint}
          experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
          style={StyleSheet.absoluteFill}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: glassOverlay }]} />
        {/* 1px specular top edge highlight */}
        <View style={styles.specularTop} pointerEvents="none" />

        {/* Sliding Liquid Glass Selection Pill */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.liquidPill,
            { backgroundColor: theme.primarySoft, borderColor: 'rgba(255,255,255,0.28)' },
            liquidPillStyle,
          ]}
        />

        <View style={styles.tabsRow}>
          {visibleRoutes.map((route) => {
            const focused = activeRoute?.key === route.key;
            if (route.name === 'index') {
              return (
                <Pressable
                  key={route.key}
                  onPress={() => navigateToRoute(route, focused)}
                  style={styles.centerSlot}
                  accessibilityRole="button"
                  accessibilityState={focused ? { selected: true } : {}}
                  accessibilityLabel="Dojo"
                >
                  <View style={{ height: 28 }} />
                  <Text
                    style={[
                      styles.tabLabel,
                      {
                        color: focused ? theme.primary : theme.textMuted,
                        fontWeight: focused ? '800' : '600',
                      },
                    ]}
                  >
                    Dojo
                  </Text>
                </Pressable>
              );
            }

            return (
              <SideTabItem
                key={route.key}
                routeKey={route.key}
                routeName={route.name}
                focused={focused}
                reduceMotion={reduceMotion}
                activeColor={theme.primary}
                mutedColor={theme.textMuted}
                onMeasure={(x, width) => {
                  setLayouts((prev) => {
                    const curr = prev[route.key];
                    if (curr && curr.x === x && curr.width === width) return prev;
                    return { ...prev, [route.key]: { x, width } };
                  });
                }}
                onPress={() => navigateToRoute(route, focused)}
                onLongPress={() => {
                  if (emitter) {
                    emitter.emit({ type: 'tabLongPress', target: route.key });
                  } else {
                    navigation?.emit({ type: 'tabLongPress', target: route.key });
                  }
                }}
              />
            );
          })}
        </View>
      </View>

      {/* Raised Center Dojo Mascot Button */}
      {dojoRoute ? (
        <Animated.View style={[styles.centerOrbWrap, centerBtnAnimStyle]} pointerEvents="box-none">
          <Pressable
            onPressIn={() => {
              centerScale.set(withTiming(0.88, { duration: 16 }));
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
            onPressOut={() => {
              centerScale.set(
                reduceMotion
                  ? withTiming(1, { duration: 120 })
                  : withSequence(
                      withSpring(1.08, SPRING_CONFIG),
                      withSpring(1.0, SPRING_CONFIG)
                    )
              );
            }}
            onPress={() => navigateToRoute(dojoRoute, dojoFocused)}
            style={[
              styles.centerOrb,
              {
                borderColor: dojoFocused ? theme.primary : theme.cardBorder,
                shadowColor: theme.primary,
                backgroundColor: theme.surface,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Dojo Home"
          >
            <BlurView
              intensity={24}
              tint={blurTint}
              experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: glassOverlay }]} />
            <View style={styles.orbSpecular} pointerEvents="none" />
            <Image
              source={NAV_ICONS.dojo}
              style={styles.centerMascot}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          </Pressable>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  pillShell: {
    width: '100%',
    height: 64,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
  specularTop: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.40)',
  },
  liquidPill: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    borderRadius: 999,
    borderTopWidth: 1,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
    paddingHorizontal: 6,
  },
  sideTab: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  centerSlot: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIcon: {
    width: 28,
    height: 28,
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 13,
    textAlign: 'center',
  },
  centerOrbWrap: {
    position: 'absolute',
    top: -22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerOrb: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 14,
  },
  orbSpecular: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  centerMascot: {
    width: 44,
    height: 44,
  },
});
