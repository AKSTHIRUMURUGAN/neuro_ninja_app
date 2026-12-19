import React, { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage, type NinjaStageMode } from '../voice/NinjaMascotStage';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import type { QuickAddLaunchMode } from '../../context/quickadd-context';

interface LivingDojoSceneProps {
  completedHabitsToday: number;
  totalHabitsToday: number;
  kageAddCount: number;
  dojoBubbleOverride: string | null;
  isUserInteracting?: boolean;
  onOpenQuickAdd: (mode: QuickAddLaunchMode, viaMascot: boolean) => void;
}

type DayPhase = 'sunrise' | 'day' | 'sunset' | 'night';

const IDLE_BUBBLE_PROMPTS = [
  'Try: gym tomorrow 6am',
  'Try: coffee 50rs',
  'Hold me and speak',
];

function getDayPhase(hour: number): DayPhase {
  if (hour >= 5 && hour < 11) return 'sunrise';
  if (hour >= 11 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'sunset';
  return 'night';
}

function getTimeSceneColors(
  phase: DayPhase,
  theme: NinjaThemeTokens
): { base: string; tint: string } {
  if (theme.isDark) {
    switch (phase) {
      case 'sunrise':
        return { base: '#2D1E2F', tint: `${theme.primary}28` };
      case 'day':
        return { base: '#1B2838', tint: `${theme.primary}24` };
      case 'sunset':
        return { base: '#331D2C', tint: `${theme.accent}22` };
      case 'night':
        return { base: '#12182B', tint: `${theme.primary}22` };
    }
  }
  switch (phase) {
    case 'sunrise':
      return { base: '#FFE8D6', tint: `${theme.primary}24` };
    case 'day':
      return { base: '#E6F4FE', tint: `${theme.primary}22` };
    case 'sunset':
      return { base: '#FDE2E4', tint: `${theme.primary}24` };
    case 'night':
      return { base: '#D8DCF2', tint: `${theme.primary}26` };
  }
}

export function LivingDojoScene({
  completedHabitsToday,
  totalHabitsToday,
  kageAddCount,
  dojoBubbleOverride,
  isUserInteracting = false,
  onOpenQuickAdd,
}: LivingDojoSceneProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { tPersona } = usePersonalityLanguage();

  const [reduceMotion, setReduceMotion] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);

  const [floatAnim] = useState(() => new Animated.Value(0));
  const [mascotScale] = useState(() => new Animated.Value(1));
  const [hintBounce] = useState(() => new Animated.Value(0));
  const [flickerAnim] = useState(() => new Animated.Value(0.85));

  const now = new Date();
  const hour = now.getHours();
  const phase = getDayPhase(hour);
  const isSleepyNight = hour >= 22 || hour < 5;
  const isAllDone = totalHabitsToday > 0 && completedHabitsToday >= totalHabitsToday;
  const isLanternMode = phase === 'sunset' || phase === 'night';

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      setReduceMotion
    );
    return () => sub?.remove?.();
  }, []);

  useEffect(() => {
    if (isUserInteracting || dojoBubbleOverride) return;
    const t = setInterval(() => {
      setPromptIndex((prev) => (prev + 1) % IDLE_BUBBLE_PROMPTS.length);
    }, 6000);
    return () => clearInterval(t);
  }, [isUserInteracting, dojoBubbleOverride]);

  useEffect(() => {
    if (reduceMotion) {
      floatAnim.setValue(0);
      hintBounce.setValue(0);
      flickerAnim.setValue(1);
      return;
    }

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -3,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const flickerLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(flickerAnim, {
          toValue: 1,
          duration: 1100,
          useNativeDriver: true,
        }),
        Animated.timing(flickerAnim, {
          toValue: 0.72,
          duration: 1100,
          useNativeDriver: true,
        }),
      ])
    );

    const hintLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(3600),
        Animated.timing(hintBounce, {
          toValue: -2,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(hintBounce, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ])
    );

    floatLoop.start();
    flickerLoop.start();
    hintLoop.start();

    return () => {
      floatLoop.stop();
      flickerLoop.stop();
      hintLoop.stop();
    };
  }, [reduceMotion, floatAnim, flickerAnim, hintBounce]);

  const greetingKey =
    phase === 'sunrise'
      ? 'greeting.morning'
      : phase === 'day'
        ? 'greeting.afternoon'
        : phase === 'sunset'
          ? 'greeting.evening'
          : 'greeting.night';

  const greetingText = useMemo(
    () => tPersona(greetingKey),
    [greetingKey, tPersona]
  );

  const dateLabel = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const cappedTotal = Math.min(8, Math.max(1, totalHabitsToday || 8));
  const cappedDone = Math.min(cappedTotal, Math.max(0, completedHabitsToday));

  const mascotMode: NinjaStageMode = isAllDone
    ? 'celebrate'
    : phase === 'sunrise'
      ? 'walk'
      : 'idle';

  const sceneColors = getTimeSceneColors(phase, theme);

  const handleMascotTap = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!reduceMotion) {
      Animated.sequence([
        Animated.spring(mascotScale, {
          toValue: 1.08,
          useNativeDriver: true,
          speed: 35,
          bounciness: 10,
        }),
        Animated.spring(mascotScale, {
          toValue: 1,
          useNativeDriver: true,
          speed: 25,
          bounciness: 8,
        }),
      ]).start();
    }
    onOpenQuickAdd('type', true);
  };

  const handleMascotLongPress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onOpenQuickAdd('voice', true);
  };

  const bubbleText = dojoBubbleOverride || IDLE_BUBBLE_PROMPTS[promptIndex];
  const showHintPill = kageAddCount < 3;

  return (
    <View style={styles.wrapper}>
      <View style={[styles.sceneCard, { backgroundColor: sceneColors.base }]}>
        <View
          pointerEvents="none"
          style={[styles.sceneTintOverlay, { backgroundColor: sceneColors.tint }]}
        />

        {/* Top Row: Greeting + Progress + Moon/Sun */}
        <View style={styles.topRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.greetingText} numberOfLines={1}>
              {greetingText}
            </Text>
            <Text style={styles.dateText} numberOfLines={1}>
              {dateLabel} · {completedHabitsToday} of {totalHabitsToday || 8} done today
            </Text>
          </View>

          <View style={styles.celestialPill}>
            <Ionicons
              name={
                phase === 'night'
                  ? 'moon'
                  : phase === 'sunset'
                    ? 'partly-sunny'
                    : 'sunny'
              }
              size={16}
              color={phase === 'night' ? theme.accent : theme.warning}
            />
          </View>
        </View>

        {/* Middle Row: 8 Lanterns/Flowers + Kage 120px Touch Target + Speech Bubble */}
        <View style={styles.stageRow}>
          <View style={styles.leftStage}>
            <View style={styles.bloomRow}>
              {Array.from({ length: cappedTotal }).map((_, idx) => {
                const lit = idx < cappedDone;
                return (
                  <Animated.View
                    key={idx}
                    style={[
                      styles.bloomNode,
                      {
                        opacity: lit ? flickerAnim : 0.35,
                        backgroundColor: lit
                          ? `${theme.primary}28`
                          : `${theme.textMuted}18`,
                        borderColor: lit ? theme.primary : 'transparent',
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={
                        isLanternMode
                          ? lit
                            ? 'lightbulb-on'
                            : 'lightbulb-outline'
                          : lit
                            ? 'flower'
                            : 'flower-outline'
                      }
                      size={14}
                      color={lit ? theme.primary : theme.textMuted}
                    />
                  </Animated.View>
                );
              })}
            </View>

            <View style={styles.speechBubble}>
              <Text style={styles.speechText} numberOfLines={2}>
                {bubbleText}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={handleMascotTap}
            onLongPress={handleMascotLongPress}
            delayLongPress={400}
            hitSlop={16}
            accessibilityRole="button"
            accessibilityLabel="Kage, tap to add task expense or habit, long press to speak"
            style={styles.mascotTouchTarget}
          >
            <Animated.View
              style={{
                transform: [{ translateY: floatAnim }, { scale: mascotScale }],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <NinjaMascotStage
                buddy="kage"
                pose={isAllDone ? 'celebrating' : isSleepyNight ? 'sleepy' : 'waving'}
                mode={mascotMode}
                size={76}
              />
              {isSleepyNight && !isAllDone && (
                <View style={styles.nightCapBadge}>
                  <Text style={styles.nightCapText}>zZ</Text>
                </View>
              )}
            </Animated.View>
          </Pressable>
        </View>

        {showHintPill && (
          <Animated.View
            style={[styles.hintPill, { transform: [{ translateY: hintBounce }] }]}
          >
            <Ionicons name="sparkles" size={12} color={theme.primary} />
            <Text style={styles.hintText} numberOfLines={1}>
              Tap Kage to add anything, type or speak
            </Text>
          </Animated.View>
        )}
      </View>

      <TouchableOpacity
        activeOpacity={0.82}
        onPress={() => onOpenQuickAdd('type', false)}
        style={styles.searchBar}
      >
        <Ionicons name="search" size={16} color={theme.textMuted} />
        <Text style={styles.searchPlaceholder} numberOfLines={1}>
          Type anything... gym 6am, coffee 50rs, drank water
        </Text>
        <Ionicons name="mic-outline" size={16} color={theme.primary} />
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrapper: {
      marginBottom: 12,
    },
    sceneCard: {
      maxHeight: 240,
      borderRadius: 24,
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      overflow: 'hidden',
      position: 'relative',
    },
    sceneTintOverlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    greetingText: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    dateText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
      marginTop: 2,
    },
    celestialPill: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: `${theme.surface}AA`,
    },
    stageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 6,
    },
    leftStage: {
      flex: 1,
      paddingRight: 8,
      gap: 8,
    },
    bloomRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 5,
    },
    bloomNode: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    speechBubble: {
      backgroundColor: `${theme.surface}CC`,
      borderRadius: 14,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignSelf: 'flex-start',
      maxWidth: '98%',
    },
    speechText: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.textPrimary,
      lineHeight: 16,
    },
    mascotTouchTarget: {
      minWidth: 120,
      minHeight: 104,
      padding: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    nightCapBadge: {
      position: 'absolute',
      top: 0,
      right: 6,
      backgroundColor: theme.accent,
      borderRadius: 10,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    nightCapText: {
      fontSize: 10,
      fontWeight: '900',
      color: theme.surface,
    },
    hintPill: {
      height: 32,
      borderRadius: 16,
      backgroundColor: `${theme.surface}CC`,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
      marginTop: 4,
    },
    hintText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    searchBar: {
      marginTop: 8,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      gap: 8,
    },
    searchPlaceholder: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: theme.textMuted,
    },
  });
