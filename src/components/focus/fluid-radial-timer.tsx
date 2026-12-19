import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  type GestureResponderEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage } from '../voice/NinjaMascotStage';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export type ClockFace = 'ring' | 'flip' | 'zen';
const CLOCK_FACES: ClockFace[] = ['ring', 'flip', 'zen'];
const SWIPE_THRESHOLD = 48;

interface Props {
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  isBreak: boolean;
  species?: string;
  clockFace: ClockFace;
  hideModeBar?: boolean;
  tagLabel?: string;
  onPressTag?: () => void;
  onTakeBreak?: () => void;
  onChangeClockFace: (face: ClockFace) => void;
  onAdjustMinutes?: (delta: number) => void;
}

const RING_SIZE = 248;
const STROKE_W = 4.5;
const RADIUS = (RING_SIZE - STROKE_W * 2) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function FluidRadialTimer({
  remainingSeconds,
  totalSeconds,
  isRunning,
  isBreak,
  clockFace,
  hideModeBar = false,
  tagLabel = 'Untagged',
  onPressTag,
  onTakeBreak,
  onChangeClockFace,
  onAdjustMinutes,
}: Props) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [swipeX] = useState(() => new Animated.Value(0));
  const [faceOpacity] = useState(() => new Animated.Value(1));
  const faceRef = useRef<ClockFace>(clockFace);

  useEffect(() => {
    faceRef.current = clockFace;
  }, [clockFace]);

  const switchFaceWithSlide = useCallback(
    (nextFace: ClockFace, direction: -1 | 1) => {
      if (nextFace === faceRef.current) return;
      void Haptics.selectionAsync();
      Animated.parallel([
        Animated.timing(swipeX, {
          toValue: direction * 90,
          duration: 120,
          useNativeDriver: true,
        }),
        Animated.timing(faceOpacity, {
          toValue: 0,
          duration: 110,
          useNativeDriver: true,
        }),
      ]).start(() => {
        onChangeClockFace(nextFace);
        swipeX.setValue(-direction * 90);
        Animated.parallel([
          Animated.spring(swipeX, {
            toValue: 0,
            stiffness: 290,
            damping: 24,
            mass: 0.9,
            useNativeDriver: true,
          }),
          Animated.timing(faceOpacity, {
            toValue: 1,
            duration: 160,
            useNativeDriver: true,
          }),
        ]).start();
      });
    },
    [faceOpacity, onChangeClockFace, swipeX]
  );

  const cycleFace = useCallback(
    (step: 1 | -1) => {
      const idx = CLOCK_FACES.indexOf(faceRef.current);
      const nextIdx = (idx + step + CLOCK_FACES.length) % CLOCK_FACES.length;
      const nextFace = CLOCK_FACES[nextIdx];
      switchFaceWithSlide(nextFace, step === 1 ? -1 : 1);
    },
    [switchFaceWithSlide]
  );

  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const resetSwipe = useCallback(() => {
    Animated.parallel([
      Animated.spring(swipeX, {
        toValue: 0,
        stiffness: 320,
        damping: 24,
        useNativeDriver: true,
      }),
      Animated.timing(faceOpacity, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }),
    ]).start();
  }, [faceOpacity, swipeX]);

  const handleTouchStart = useCallback((e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    touchStartRef.current = { x: pageX, y: pageY, time: Date.now() };
  }, []);

  const handleTouchMove = useCallback(
    (e: GestureResponderEvent) => {
      const start = touchStartRef.current;
      if (!start) return;
      const dx = e.nativeEvent.pageX - start.x;
      const dy = e.nativeEvent.pageY - start.y;
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        swipeX.setValue(dx * 0.55);
        faceOpacity.setValue(Math.max(0.45, 1 - Math.abs(dx) / 260));
      }
    },
    [faceOpacity, swipeX]
  );

  const handleTouchEnd = useCallback(
    (e: GestureResponderEvent) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start) return;
      const dx = e.nativeEvent.pageX - start.x;
      const dy = e.nativeEvent.pageY - start.y;
      const dt = Math.max(1, Date.now() - start.time);
      const vx = dx / dt;
      const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.2;

      if (isHorizontal && (dx < -SWIPE_THRESHOLD || vx < -0.45)) {
        cycleFace(1);
      } else if (isHorizontal && (dx > SWIPE_THRESHOLD || vx > 0.45)) {
        cycleFace(-1);
      } else {
        resetSwipe();
      }
    },
    [cycleFace, resetSwipe]
  );

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    if (isRunning) {
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.03,
            duration: 1800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 0.985,
            duration: 1800,
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
    } else {
      pulseAnim.setValue(1);
    }
    return () => {
      if (loop) loop.stop();
    };
  }, [isRunning, pulseAnim]);

  const progress =
    totalSeconds > 0 ? Math.max(0, Math.min(1, 1 - remainingSeconds / totalSeconds)) : 0;
  const progressPercent = Math.round(progress * 100);
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);

  const m = Math.floor(remainingSeconds / 60);
  const s = remainingSeconds % 60;
  const minutes = `${m < 10 ? '0' : ''}${m}`;
  const seconds = `${s < 10 ? '0' : ''}${s}`;

  const handleAdjust = async (delta: number) => {
    if (isRunning) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onAdjustMinutes) onAdjustMinutes(delta);
  };

  return (
    <View style={styles.container}>
      {/* Visual Clock Face Mode Switcher */}
      {!hideModeBar && (
        <View style={styles.clockModeRow}>
          {[
            { id: 'ring' as const, label: 'Fluid Arc', icon: 'circle-slice-8' },
            { id: 'flip' as const, label: 'Cyber Flip', icon: 'numeric' },
            { id: 'zen' as const, label: 'Zen HUD', icon: 'eye-off-outline' },
          ].map((item) => {
            const active = clockFace === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.clockModeBtn, active && styles.clockModeBtnActive]}
                onPress={() => onChangeClockFace(item.id)}
              >
                <MaterialCommunityIcons
                  name={item.icon as any}
                  size={14}
                  color={active ? theme.primary : theme.textMuted}
                />
                <Text style={[styles.clockModeText, active && styles.clockModeTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Swipeable Watch-Face Stage */}
      <Animated.View
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => {
          touchStartRef.current = null;
          resetSwipe();
        }}
        style={[
          styles.swipeStage,
          {
            opacity: faceOpacity,
            transform: [
              { translateX: swipeX },
              {
                scale: swipeX.interpolate({
                  inputRange: [-120, 0, 120],
                  outputRange: [0.94, 1, 0.94],
                  extrapolate: 'clamp',
                }),
              },
            ],
          },
        ]}
      >
      {/* 1. FLUID ARC (Regain-Style SVG Circular Ring) */}
      {clockFace === 'ring' && (
        <Animated.View style={[styles.arcWrap, { transform: [{ scale: pulseAnim }] }]}>
          <Svg width={RING_SIZE} height={RING_SIZE} style={styles.svgAbsolute}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={theme.cardBorder}
              strokeWidth={STROKE_W}
              fill={theme.glassSurface ?? theme.card}
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={isBreak ? theme.warning : theme.primary}
              strokeWidth={STROKE_W}
              fill="none"
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              rotation="-90"
              origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
            />
          </Svg>

          <View style={styles.arcInner}>
            <TouchableOpacity
              style={styles.tagSelectorBtn}
              onPress={onPressTag}
              disabled={!onPressTag}
            >
              <Text style={styles.tagSelectorText}>{tagLabel}</Text>
              {onPressTag && <Ionicons name="chevron-down" size={14} color={theme.textSecondary} />}
            </TouchableOpacity>

            <Text style={styles.timerKicker}>
              {isBreak ? 'Break' : isRunning ? 'Timer' : 'Ready'}
            </Text>

            <Text style={styles.timeDisplay}>
              {minutes}:{seconds}
            </Text>

            {isRunning && onTakeBreak ? (
              <TouchableOpacity style={styles.breakPill} onPress={onTakeBreak}>
                <Text style={styles.breakPillText}>
                  {isBreak ? 'Resume Focus' : 'Take a break'}
                </Text>
              </TouchableOpacity>
            ) : !isRunning && onAdjustMinutes ? (
              <View style={styles.adjustRow}>
                <TouchableOpacity style={styles.adjustBtn} onPress={() => void handleAdjust(-5)}>
                  <Text style={styles.adjustBtnText}>-5m</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.adjustBtn} onPress={() => void handleAdjust(+5)}>
                  <Text style={styles.adjustBtnText}>+5m</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.phaseBadge}>
                <Text style={styles.phaseText}>{progressPercent}%</Text>
              </View>
            )}
          </View>
        </Animated.View>
      )}

      {/* 2. CYBER FLIP (Split-Flap Cards) */}
      {clockFace === 'flip' && (
        <View style={styles.flipWrap}>
          <View style={styles.flipContainer}>
            <View style={styles.flipCard}>
              <View style={styles.flipTopRim} />
              <Text style={styles.flipDigit}>{minutes}</Text>
              <View style={styles.flipDivider} />
              <Text style={styles.flipLabel}>MIN</Text>
            </View>
            <Text style={styles.flipColon}>:</Text>
            <View style={styles.flipCard}>
              <View style={styles.flipTopRim} />
              <Text style={styles.flipDigit}>{seconds}</Text>
              <View style={styles.flipDivider} />
              <Text style={styles.flipLabel}>SEC</Text>
            </View>
          </View>
          <View style={styles.flipProgressTrack}>
            <View style={[styles.flipProgressFill, { width: `${progressPercent}%` }]} />
          </View>
          <View style={styles.flipMetaRow}>
            <TouchableOpacity onPress={onPressTag} style={styles.tagSelectorBtn}>
              <Text style={styles.tagSelectorText}>{tagLabel}</Text>
              {onPressTag && <Ionicons name="chevron-down" size={13} color={theme.textSecondary} />}
            </TouchableOpacity>
            <Text style={styles.flipPctText}>{progressPercent}% Complete</Text>
          </View>
        </View>
      )}

      {/* 3. ZEN HUD (Breathing Aura + Ninja Coach) */}
      {clockFace === 'zen' && (
        <Animated.View style={[styles.zenContainer, { transform: [{ scale: pulseAnim }] }]}>
          <View style={styles.zenAuraRing}>
            <NinjaMascotStage
              buddy="padippu"
              pose={isRunning ? 'focused' : 'padippu'}
              mode={isRunning ? 'listening' : 'idle'}
              size={72}
            />
          </View>
          <Text style={styles.zenTime}>
            {minutes}:{seconds}
          </Text>
          <Text style={styles.zenSubtitle}>
            {isBreak ? 'RESTORE MIND' : `${tagLabel.toUpperCase()} · DEEP FLOW`}
          </Text>
        </Animated.View>
      )}
      </Animated.View>

      {/* Smartwatch Face Pagination Dots */}
      <View style={styles.dotsRow}>
        {CLOCK_FACES.map((face) => {
          const active = clockFace === face;
          return (
            <TouchableOpacity
              key={face}
              onPress={() => {
                if (face === clockFace) return;
                const dir =
                  CLOCK_FACES.indexOf(face) > CLOCK_FACES.indexOf(clockFace) ? -1 : 1;
                switchFaceWithSlide(face, dir);
              }}
              hitSlop={8}
              style={[
                styles.faceDot,
                active && styles.faceDotActive,
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    marginVertical: 10,
    gap: 14,
  },
  clockModeRow: {
    flexDirection: 'row',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 4,
  },
  swipeStage: {
    width: '100%',
    minHeight: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: -4,
  },
  faceDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: theme.cardBorder,
  },
  faceDotActive: {
    width: 22,
    backgroundColor: theme.primary,
  },
  clockModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 8,
  },
  clockModeBtnActive: {
    backgroundColor: theme.primarySoft,
  },
  clockModeText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textMuted,
  },
  clockModeTextActive: {
    color: theme.primary,
  },
  arcWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  svgAbsolute: {
    position: 'absolute',
    inset: 0,
  },
  arcInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tagSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  tagSelectorText: {
    color: theme.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  timerKicker: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  timeDisplay: {
    fontSize: 48,
    fontWeight: '900',
    color: theme.textPrimary,
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
  },
  breakPill: {
    backgroundColor: theme.glassChipBg,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 7,
    marginTop: 4,
  },
  breakPillText: {
    color: theme.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  phaseBadge: {
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  phaseText: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textSecondary,
  },
  adjustRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  adjustBtn: {
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  adjustBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.textSecondary,
  },
  flipWrap: {
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
  },
  flipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flipCard: {
    width: 106,
    height: 124,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: hexToRgba(theme.primary, 0.35),
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  flipTopRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: theme.primary,
  },
  flipDigit: {
    fontSize: 52,
    fontWeight: '900',
    color: theme.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  flipDivider: {
    position: 'absolute',
    width: '100%',
    height: 2,
    backgroundColor: theme.bg,
    top: '50%',
  },
  flipLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 1.5,
    marginTop: 2,
  },
  flipColon: {
    fontSize: 40,
    fontWeight: '900',
    color: theme.primary,
  },
  flipProgressTrack: {
    width: 220,
    height: 5,
    borderRadius: 999,
    backgroundColor: theme.cardBorder,
    overflow: 'hidden',
  },
  flipProgressFill: {
    height: '100%',
    backgroundColor: theme.primary,
  },
  flipMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  flipPctText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  zenContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 22,
    gap: 10,
  },
  zenAuraRing: {
    padding: 8,
    borderRadius: 999,
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: hexToRgba(theme.primary, 0.3),
  },
  zenTime: {
    fontSize: 58,
    fontWeight: '200',
    color: theme.textPrimary,
    letterSpacing: 4,
    fontVariant: ['tabular-nums'],
  },
  zenSubtitle: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.primary,
    letterSpacing: 2.2,
  },
});
