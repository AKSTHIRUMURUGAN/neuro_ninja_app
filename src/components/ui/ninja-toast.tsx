import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Easing,
  type GestureResponderEvent,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import {
  BUDDY_META,
  resolveMascotSource,
  type MascotBuddy,
  type MascotPose,
} from '../../constants/mascots';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaAlertType } from './ninja-alert-modal';

export type NinjaToastMood =
  | 'happy'
  | 'celebrate'
  | 'calm'
  | 'thinking'
  | 'sad'
  | 'angry'
  | 'protective'
  | 'roast'
  | 'sleepy';

export interface NinjaToastOptions {
  title: string;
  message?: string;
  type?: NinjaAlertType;
  mood?: NinjaToastMood;
  buddy?: MascotBuddy;
  pose?: MascotPose;
  icon?: string;
  duration?: number;
  actionLabel?: string;
  onAction?: () => void;
  onPress?: () => void;
  interactiveHint?: string;
}

interface NinjaToastProps {
  toast: NinjaToastOptions | null;
  onDismiss: () => void;
}

interface MoodVisual {
  buddy: MascotBuddy;
  pose: MascotPose;
  accent: (theme: NinjaThemeTokens) => string;
  motion: 'pop' | 'shake' | 'droop' | 'smirk' | 'float';
  badge: string;
}

const MOOD_VISUALS: Record<NinjaToastMood, MoodVisual> = {
  celebrate: {
    buddy: 'kage',
    pose: 'celebrating',
    accent: (t) => t.primary,
    motion: 'pop',
    badge: 'YAY',
  },
  happy: {
    buddy: 'kage',
    pose: 'smiling',
    accent: (t) => t.primary,
    motion: 'pop',
    badge: 'NICE',
  },
  calm: {
    buddy: 'amaidhi',
    pose: 'relieved',
    accent: (t) => t.accent,
    motion: 'float',
    badge: 'CALM',
  },
  thinking: {
    buddy: 'kage',
    pose: 'thinking',
    accent: (t) => t.accent,
    motion: 'float',
    badge: 'NOTE',
  },
  sad: {
    buddy: 'amaidhi',
    pose: 'sad',
    accent: () => '#D96B78',
    motion: 'droop',
    badge: 'OH NO',
  },
  angry: {
    buddy: 'kage',
    pose: 'angry',
    accent: () => '#E15B64',
    motion: 'shake',
    badge: 'WAIT!',
  },
  protective: {
    buddy: 'kaval',
    pose: 'kaval',
    accent: (t) => t.primary,
    motion: 'float',
    badge: 'SAFE',
  },
  roast: {
    buddy: 'kage',
    pose: 'mischievous',
    accent: () => '#E09F3E',
    motion: 'smirk',
    badge: 'ROAST',
  },
  sleepy: {
    buddy: 'uyir',
    pose: 'sleepy',
    accent: (t) => t.accent,
    motion: 'float',
    badge: 'REST',
  },
};

function inferToastMood(toast: NinjaToastOptions): NinjaToastMood {
  if (toast.mood) return toast.mood;

  const text = `${toast.title} ${toast.message ?? ''}`.toLowerCase();

  if (
    /(delete|deleted|drop|dropped|remove|removed|quit|cancel|cancelled|streak lost|give up|dare fail|failed dare|discard|reset|abort)/.test(
      text
    )
  ) {
    return 'angry';
  }
  if (
    toast.type === 'error' ||
    /(error|fail|failed|couldn't|unable|offline|unavailable|denied|missed|sorry|oops|broken)/.test(
      text
    )
  ) {
    return 'sad';
  }
  if (
    toast.type === 'shield' ||
    /(shield|blocked|locked|guard|protect|strict)/.test(text)
  ) {
    return 'protective';
  }
  if (toast.type === 'warning') {
    return 'angry';
  }
  if (
    toast.type === 'success' ||
    /(done|complete|completed|saved|updated|created|added|unlocked|streak|goal|welcome|restored|applied|won)/.test(
      text
    )
  ) {
    return 'celebrate';
  }
  if (/(sleep|bedtime|night|nap|rest)/.test(text)) {
    return 'sleepy';
  }
  return 'thinking';
}

export function NinjaToast({ toast, onDismiss }: NinjaToastProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();

  const [translateY] = useState(() => new Animated.Value(-130));
  const [opacity] = useState(() => new Animated.Value(0));
  const [shakeX] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(0.92));
  const [tiltAnim] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(1));
  const dismissingRef = useRef(false);

  const dismissToast = useCallback(() => {
    if (dismissingRef.current) return;
    dismissingRef.current = true;
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -130,
        duration: 210,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      dismissingRef.current = false;
      onDismiss();
    });
  }, [opacity, translateY, onDismiss]);

  const touchStartYRef = useRef<number | null>(null);

  const handleTouchStart = useCallback((e: GestureResponderEvent) => {
    touchStartYRef.current = e.nativeEvent.pageY;
  }, []);

  const handleTouchEnd = useCallback(
    (e: GestureResponderEvent) => {
      if (touchStartYRef.current !== null && e.nativeEvent.pageY - touchStartYRef.current < -18) {
        dismissToast();
      }
      touchStartYRef.current = null;
    },
    [dismissToast]
  );

  useEffect(() => {
    if (!toast) return;
    dismissingRef.current = false;

    const mood = inferToastMood(toast);
    const visual = MOOD_VISUALS[mood];
    const duration = toast.duration ?? (mood === 'angry' || mood === 'sad' ? 4000 : 3400);

    // Emotion-matched subtle haptic (NO TTS)
    if (mood === 'angry') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (mood === 'sad') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else if (mood === 'celebrate' || mood === 'happy') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    // Reset animated values
    translateY.setValue(-120);
    opacity.setValue(0);
    shakeX.setValue(0);
    scaleAnim.setValue(0.9);
    tiltAnim.setValue(0);
    progress.setValue(1);

    const targetY = Math.max(insets.top + 8, 16);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: targetY,
        friction: 7,
        tension: 72,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }),
      visual.motion === 'pop'
        ? Animated.sequence([
            Animated.spring(scaleAnim, {
              toValue: 1.04,
              friction: 6,
              tension: 120,
              useNativeDriver: true,
            }),
            Animated.spring(scaleAnim, {
              toValue: 1,
              friction: 7,
              tension: 90,
              useNativeDriver: true,
            }),
          ])
        : Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 180,
            useNativeDriver: true,
          }),
    ]).start();

    if (visual.motion === 'shake') {
      Animated.sequence([
        Animated.timing(shakeX, { toValue: -7, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 7, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -5, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 5, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 0, duration: 45, useNativeDriver: true }),
      ]).start();
    } else if (visual.motion === 'droop') {
      Animated.sequence([
        Animated.timing(tiltAnim, { toValue: -5, duration: 160, useNativeDriver: true }),
        Animated.spring(tiltAnim, { toValue: -2, friction: 6, useNativeDriver: true }),
      ]).start();
    } else if (visual.motion === 'smirk') {
      Animated.sequence([
        Animated.timing(tiltAnim, { toValue: 6, duration: 120, useNativeDriver: true }),
        Animated.spring(tiltAnim, { toValue: 0, friction: 6, useNativeDriver: true }),
      ]).start();
    }

    const barAnim = Animated.timing(progress, {
      toValue: 0,
      duration,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    barAnim.start();

    const timer = setTimeout(() => {
      dismissToast();
    }, duration);

    return () => {
      clearTimeout(timer);
      barAnim.stop();
    };
  }, [toast, insets.top, translateY, opacity, shakeX, scaleAnim, tiltAnim, progress, dismissToast]);

  if (!toast) return null;

  const mood = inferToastMood(toast);
  const visual = MOOD_VISUALS[mood];
  const buddy = toast.buddy ?? visual.buddy;
  const pose = toast.pose ?? visual.pose;
  const buddyName = BUDDY_META[buddy].name.toUpperCase();
  const accent = visual.accent(theme);
  const mascotSource = resolveMascotSource(pose, 52);

  const rotate = tiltAnim.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        style={[
          styles.outerWrap,
          {
            opacity,
            transform: [{ translateY }, { translateX: shakeX }],
          },
        ]}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <TouchableOpacity
          activeOpacity={0.94}
          onPress={() => {
            toast.onPress?.();
            dismissToast();
          }}
          style={[
            styles.card,
            {
              backgroundColor: theme.glassSurface ?? theme.card,
              borderColor: hexToRgba(accent, theme.isDark ? 0.5 : 0.34),
              borderTopColor: theme.cardHighlightBorder ?? hexToRgba(accent, 0.4),
              shadowColor: theme.isDark ? '#000000' : accent,
            },
          ]}
        >
          {/* Mascot avatar with emotion micro-animation */}
          <Animated.View
            style={[
              styles.mascotWrap,
              {
                backgroundColor: hexToRgba(accent, theme.isDark ? 0.22 : 0.14),
                borderColor: hexToRgba(accent, 0.35),
                transform: [{ scale: scaleAnim }, { rotate }],
              },
            ]}
          >
            <Image
              source={mascotSource}
              style={styles.mascotImg}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          </Animated.View>

          {/* Speech bubble tail */}
          <View
            style={[
              styles.bubbleTail,
              {
                backgroundColor: hexToRgba(accent, theme.isDark ? 0.14 : 0.08),
              },
            ]}
          />

          {/* Conversational bubble content */}
          <View
            style={[
              styles.bubbleBody,
              {
                backgroundColor: hexToRgba(accent, theme.isDark ? 0.12 : 0.07),
                borderColor: hexToRgba(accent, theme.isDark ? 0.24 : 0.14),
              },
            ]}
          >
            <View style={styles.metaRow}>
              <Text style={[styles.kicker, { color: accent }]}>{buddyName}</Text>
              <View
                style={[
                  styles.moodPill,
                  { backgroundColor: hexToRgba(accent, theme.isDark ? 0.24 : 0.14) },
                ]}
              >
                <Text style={[styles.moodPillText, { color: accent }]}>{visual.badge}</Text>
              </View>
            </View>
            <Text style={styles.title} numberOfLines={2}>
              {toast.title}
            </Text>
            {!!toast.message && (
              <Text style={styles.message} numberOfLines={2}>
                {toast.message}
              </Text>
            )}
            {!!toast.interactiveHint && (
              <Text style={[styles.hintText, { color: accent }]} numberOfLines={1}>
                {toast.interactiveHint}
              </Text>
            )}
          </View>

          {/* Optional quick action pill (Undo / Retry / View) */}
          {toast.actionLabel && toast.onAction ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                toast.onAction?.();
                dismissToast();
              }}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: hexToRgba(accent, theme.isDark ? 0.24 : 0.15),
                  borderColor: hexToRgba(accent, 0.55),
                },
              ]}
            >
              <Text style={[styles.actionBtnText, { color: accent }]}>
                {toast.actionLabel}
              </Text>
            </TouchableOpacity>
          ) : null}

          {/* Subtle auto-dismiss progress bar */}
          <View style={styles.progressTrack} pointerEvents="none">
            <Animated.View
              style={[
                styles.progressFill,
                {
                  width: barWidth,
                  backgroundColor: hexToRgba(accent, 0.72),
                },
              ]}
            />
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    outerWrap: {
      position: 'absolute',
      top: 0,
      left: 14,
      right: 14,
      zIndex: 99999,
      elevation: 40,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 24,
      borderWidth: 1.2,
      paddingHorizontal: 10,
      paddingTop: 10,
      paddingBottom: 13,
      gap: 8,
      overflow: 'hidden',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: theme.isDark ? 0.45 : 0.18,
      shadowRadius: 20,
      elevation: 18,
    },
    mascotWrap: {
      width: 52,
      height: 52,
      borderRadius: 26,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    mascotImg: {
      width: 48,
      height: 48,
    },
    bubbleTail: {
      position: 'absolute',
      left: 65,
      width: 10,
      height: 10,
      transform: [{ rotate: '45deg' }],
      borderRadius: 2,
    },
    bubbleBody: {
      flex: 1,
      borderRadius: 16,
      borderWidth: 1,
      paddingHorizontal: 11,
      paddingVertical: 8,
      gap: 2,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    kicker: {
      fontSize: 9.5,
      fontWeight: '900',
      letterSpacing: 1,
    },
    moodPill: {
      paddingHorizontal: 6,
      paddingVertical: 1.5,
      borderRadius: 999,
    },
    moodPillText: {
      fontSize: 8.5,
      fontWeight: '900',
      letterSpacing: 0.6,
    },
    title: {
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '800',
      lineHeight: 17,
    },
    message: {
      color: theme.textSecondary,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '500',
    },
    hintText: {
      fontSize: 10.5,
      fontWeight: '700',
      marginTop: 2,
    },
    actionBtn: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      alignSelf: 'center',
    },
    actionBtnText: {
      fontSize: 11.5,
      fontWeight: '800',
    },
    progressTrack: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 3,
      backgroundColor: hexToRgba(theme.textMuted, 0.12),
    },
    progressFill: {
      height: '100%',
      borderRadius: 2,
    },
  });
