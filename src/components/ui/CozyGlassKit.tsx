import React, { memo, useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme } from '../../context/theme-context';
import { CozyIcon } from './CozyIcon';
import type { CozyIconName } from '../../constants/cozy-icons';

const SPRING_SNAPPY = { stiffness: 320, damping: 22, mass: 0.9 } as const;

/* -------------------------------------------------------------------------- */
/* 1. CozyGlassCard                                                           */
/* -------------------------------------------------------------------------- */

interface CozyGlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  blurred?: boolean;
  moduleColor?: string;
  onPress?: () => void;
}

export function getCozyCardStyle(
  theme: NinjaThemeTokens,
  opts?: { radius?: number; padding?: number; subCard?: boolean; moduleColor?: string }
): ViewStyle {
  const isSub = Boolean(opts?.subCard);
  const radius = opts?.radius ?? (isSub ? 20 : Math.max(24, theme.cardRadius ?? 28));
  const glowColor = opts?.moduleColor
    ? hexToRgba(opts.moduleColor, theme.isDark ? 0.26 : 0.16)
    : theme.ambientGlow ?? theme.primarySoft;
  const highlightBorder =
    theme.cardHighlightBorder ?? (theme.isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.75)');

  return {
    backgroundColor: isSub ? theme.glassChipBg ?? theme.surfaceElevated : theme.glassSurface ?? theme.card,
    borderRadius: radius,
    padding: opts?.padding ?? (isSub ? 14 : 20),
    borderWidth: 1.25,
    borderTopColor: highlightBorder,
    borderLeftColor: highlightBorder,
    borderRightColor: theme.cardBorder,
    borderBottomColor: theme.cardBorder,
    shadowColor: glowColor,
    shadowOffset: { width: 0, height: isSub ? 6 : 10 },
    shadowOpacity: 1,
    shadowRadius: isSub ? 14 : 24,
    elevation: isSub ? 2 : theme.isDark ? 5 : 3,
  };
}

export const CozyGlassCard = memo(function CozyGlassCard({
  children,
  style,
  blurred = false,
  moduleColor,
  onPress,
}: CozyGlassCardProps) {
  const { theme } = useNinjaTheme();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const glowColor = moduleColor
    ? hexToRgba(moduleColor, theme.isDark ? 0.26 : 0.16)
    : theme.ambientGlow ?? theme.primarySoft;

  const cardSurface = theme.glassSurface ?? theme.card;
  const blurTint = theme.isDark ? 'dark' : 'light';
  const radius = Math.max(24, theme.cardRadius ?? 28);
  const highlightBorder =
    theme.cardHighlightBorder ?? (theme.isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.78)');
  const glossStart = theme.cardGlossStart ?? (theme.isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.56)');
  const glossEnd = theme.cardGlossEnd ?? (theme.isDark ? 'rgba(255, 255, 255, 0.02)' : 'rgba(255, 255, 255, 0.06)');
  const topRim = theme.cardTopRim ?? (theme.isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.85)');

  const flatStyle = StyleSheet.flatten(style) ?? {};
  const {
    flexDirection,
    alignItems,
    justifyContent,
    flexWrap,
    gap,
    rowGap,
    columnGap,
    padding,
    paddingHorizontal,
    paddingVertical,
    paddingTop,
    paddingBottom,
    paddingLeft,
    paddingRight,
    ...outerStyle
  } = flatStyle;

  const innerLayoutStyle: ViewStyle = {
    ...(flexDirection !== undefined ? { flexDirection } : {}),
    ...(alignItems !== undefined ? { alignItems } : {}),
    ...(justifyContent !== undefined ? { justifyContent } : {}),
    ...(flexWrap !== undefined ? { flexWrap } : {}),
    ...(gap !== undefined ? { gap } : {}),
    ...(rowGap !== undefined ? { rowGap } : {}),
    ...(columnGap !== undefined ? { columnGap } : {}),
    ...(padding !== undefined ? { padding } : {}),
    ...(paddingHorizontal !== undefined ? { paddingHorizontal } : {}),
    ...(paddingVertical !== undefined ? { paddingVertical } : {}),
    ...(paddingTop !== undefined ? { paddingTop } : {}),
    ...(paddingBottom !== undefined ? { paddingBottom } : {}),
    ...(paddingLeft !== undefined ? { paddingLeft } : {}),
    ...(paddingRight !== undefined ? { paddingRight } : {}),
  };

  const inner = (
    <View
      style={[
        styles.glassCardOuter,
        {
          borderRadius: radius,
          shadowColor: glowColor,
          elevation: theme.isDark ? 6 : 4,
        },
        outerStyle,
      ]}
    >
      <View
        style={[
          styles.glassCardShell,
          {
            borderRadius: radius,
            backgroundColor: cardSurface,
            borderTopColor: highlightBorder,
            borderLeftColor: highlightBorder,
            borderRightColor: theme.cardBorder,
            borderBottomColor: theme.cardBorder,
          },
          innerLayoutStyle,
        ]}
      >
        {blurred && Platform.OS === 'ios' ? (
          <BlurView
            intensity={20}
            tint={blurTint}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {/* Soft glossy specular sheen */}
        <View pointerEvents="none" style={[styles.cardGlossTopBand, { backgroundColor: glossStart }]} />
        <View pointerEvents="none" style={[styles.cardGlossMidBand, { backgroundColor: glossEnd }]} />
        {/* Specular top rim highlight */}
        <View pointerEvents="none" style={[styles.cardTopHighlight, { backgroundColor: topRim }]} />
        {children}
      </View>
    </View>
  );

  if (!onPress) return inner;

  return (
    <Animated.View style={animStyle}>
      <Pressable
        onPressIn={() => {
          scale.set(withSpring(0.97, SPRING_SNAPPY));
        }}
        onPressOut={() => {
          scale.set(withSpring(1, SPRING_SNAPPY));
        }}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress();
        }}
      >
        {inner}
      </Pressable>
    </Animated.View>
  );
});

export const CozySubCard = memo(function CozySubCard({
  children,
  style,
  moduleColor,
  onPress,
}: Omit<CozyGlassCardProps, 'blurred'>) {
  const { theme } = useNinjaTheme();
  const cardStyle = getCozyCardStyle(theme, { subCard: true, moduleColor });
  const glossStart = theme.cardGlossStart ?? (theme.isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.42)');

  const content = (
    <View style={[cardStyle, { overflow: 'hidden' }, style]}>
      <View pointerEvents="none" style={[styles.cardGlossTopBand, { backgroundColor: glossStart }]} />
      {children}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => [pressed && { transform: [{ scale: 0.98 }], opacity: 0.94 }]}
    >
      {content}
    </Pressable>
  );
});

/* -------------------------------------------------------------------------- */
/* 2. CozyPrimaryButton (Chunky 3D Squash) & CozySecondaryButton              */
/* -------------------------------------------------------------------------- */

interface CozyButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  moduleColor?: string;
  style?: StyleProp<ViewStyle>;
  leftIcon?: React.ReactNode;
}

export const CozyPrimaryButton = memo(function CozyPrimaryButton({
  label,
  onPress,
  disabled = false,
  moduleColor,
  style,
  leftIcon,
}: CozyButtonProps) {
  const { theme } = useNinjaTheme();
  const pressY = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pressY.value }],
  }));

  const bg = moduleColor ?? theme.primary;
  const bottomShadow = theme.buttonShadowDark ?? theme.primaryDark;
  const glow = moduleColor ? hexToRgba(moduleColor, theme.isDark ? 0.5 : 0.34) : theme.primaryGlow;

  return (
    <Animated.View style={[animStyle, style]}>
      <Pressable
        disabled={disabled}
        onPressIn={() => {
          pressY.set(withTiming(4, { duration: 40 }));
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }}
        onPressOut={() => {
          pressY.set(withSpring(0, SPRING_SNAPPY));
        }}
        onPress={onPress}
        style={[
          styles.primaryBtn,
          {
            backgroundColor: bg,
            borderBottomColor: bottomShadow,
            shadowColor: glow,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        {leftIcon}
        <Text style={[styles.primaryBtnText, { color: theme.primaryText }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

export const CozySecondaryButton = memo(function CozySecondaryButton({
  label,
  onPress,
  disabled = false,
  style,
  leftIcon,
}: CozyButtonProps) {
  const { theme } = useNinjaTheme();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[animStyle, style]}>
      <Pressable
        disabled={disabled}
        onPressIn={() => {
          scale.set(withTiming(0.97, { duration: 40 }));
        }}
        onPressOut={() => {
          scale.set(withSpring(1, SPRING_SNAPPY));
        }}
        onPress={onPress}
        style={[
          styles.secondaryBtn,
          {
            backgroundColor: theme.glassSurface ?? theme.surface,
            borderColor: theme.cardBorder,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        {leftIcon}
        <Text style={[styles.secondaryBtnText, { color: theme.primary }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

/* -------------------------------------------------------------------------- */
/* 3. CozyChip                                                                */
/* -------------------------------------------------------------------------- */

interface CozyChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const CozyChip = memo(function CozyChip({
  label,
  selected = false,
  onPress,
  icon,
  style,
}: CozyChipProps) {
  const { theme } = useNinjaTheme();
  const scale = useSharedValue(selected ? 1.05 : 1);

  useEffect(() => {
    scale.set(withSpring(selected ? 1.05 : 1, SPRING_SNAPPY));
  }, [scale, selected]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[animStyle, style]}>
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync();
          onPress();
        }}
        style={[
          styles.chip,
          {
            backgroundColor: selected ? theme.primary : theme.glassChipBg ?? theme.surface,
            borderColor: selected ? theme.primary : theme.cardBorder,
          },
        ]}
      >
        {icon}
        <Text
          style={[
            styles.chipText,
            { color: selected ? theme.primaryText : theme.textMuted },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

/* -------------------------------------------------------------------------- */
/* 4. CozyListCard & CozyListRow                                              */
/* -------------------------------------------------------------------------- */

export const CozyListCard = memo(function CozyListCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useNinjaTheme();
  return (
    <View
      style={[
        styles.listCard,
        {
          backgroundColor: theme.glassSurface ?? theme.card,
          borderColor: theme.cardBorder,
          shadowColor: theme.ambientGlow ?? theme.primarySoft,
        },
        style,
      ]}
    >
      <View pointerEvents="none" style={styles.cardTopHighlight} />
      {children}
    </View>
  );
});

interface CozyListRowProps {
  title: string;
  subtitle?: string;
  clayIcon?: CozyIconName;
  moduleColor?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  isLast?: boolean;
}

export const CozyListRow = memo(function CozyListRow({
  title,
  subtitle,
  clayIcon,
  moduleColor,
  right,
  onPress,
  isLast = false,
}: CozyListRowProps) {
  const { theme } = useNinjaTheme();
  const scale = useSharedValue(1);
  const [pressed, setPressed] = useState(false);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const iconTint = hexToRgba(moduleColor ?? theme.primary, 0.12);

  return (
    <Animated.View style={animStyle}>
      <Pressable
        disabled={!onPress}
        onPressIn={() => {
          setPressed(true);
          scale.set(withTiming(0.99, { duration: 40 }));
        }}
        onPressOut={() => {
          setPressed(false);
          scale.set(withSpring(1, SPRING_SNAPPY));
        }}
        onPress={onPress}
        style={[
          styles.listRow,
          !isLast && { borderBottomWidth: 1, borderBottomColor: theme.cardBorder },
          pressed && { backgroundColor: hexToRgba(theme.primary, 0.08) },
        ]}
      >
        {clayIcon ? (
          <View style={[styles.rowIconWrap, { backgroundColor: iconTint }]}>
            <CozyIcon name={clayIcon} size={34} bare />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: theme.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.rowSub, { color: theme.textMuted }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={theme.textMuted} /> : null)}
      </Pressable>
    </Animated.View>
  );
});

/* -------------------------------------------------------------------------- */
/* 5. CozyInput, CozyToggle & CozyProgressBar                                 */
/* -------------------------------------------------------------------------- */

interface CozyInputProps extends TextInputProps {
  label: string;
}

export const CozyInput = memo(function CozyInput({ label, style, ...rest }: CozyInputProps) {
  const { theme } = useNinjaTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.inputGroup}>
      <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>{label}</Text>
      <TextInput
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        placeholderTextColor={theme.textMuted}
        style={[
          styles.inputBox,
          {
            color: theme.textPrimary,
            backgroundColor: theme.glassSurface ?? theme.surface,
            borderColor: focused ? hexToRgba(theme.primary, 0.6) : theme.cardBorder,
            shadowColor: focused ? theme.primaryGlow : 'transparent',
          },
          style,
        ]}
      />
    </View>
  );
});

interface CozyToggleProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
}

export const CozyToggle = memo(function CozyToggle({ value, onValueChange }: CozyToggleProps) {
  const { theme } = useNinjaTheme();
  const thumbX = useSharedValue(value ? 24 : 2);

  useEffect(() => {
    thumbX.set(withSpring(value ? 24 : 2, SPRING_SNAPPY));
  }, [thumbX, value]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));

  return (
    <Pressable
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onValueChange(!value);
      }}
      style={[
        styles.toggleTrack,
        {
          backgroundColor: value ? theme.primary : hexToRgba(theme.textMuted, 0.25),
        },
      ]}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
    >
      <Animated.View
        style={[
          styles.toggleThumb,
          { backgroundColor: theme.surfaceElevated },
          thumbStyle,
        ]}
      />
    </Pressable>
  );
});

interface CozyProgressBarProps {
  progress: number; // 0..1
  moduleColor?: string;
}

export const CozyProgressBar = memo(function CozyProgressBar({
  progress,
  moduleColor,
}: CozyProgressBarProps) {
  const { theme } = useNinjaTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  const fillColor = moduleColor ?? theme.primary;

  return (
    <View
      style={[
        styles.progressTrack,
        { backgroundColor: hexToRgba(theme.textMuted, 0.16), borderColor: theme.cardBorder },
      ]}
    >
      <View
        style={[
          styles.progressFill,
          { width: `${Math.round(clamped * 100)}%`, backgroundColor: fillColor },
        ]}
      />
    </View>
  );
});

/* -------------------------------------------------------------------------- */
/* 6. CozyBottomSheet, CozyEmptyState & CozyWinCard                           */
/* -------------------------------------------------------------------------- */

interface CozyBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const CozyBottomSheet = memo(function CozyBottomSheet({
  visible,
  onClose,
  children,
}: CozyBottomSheetProps) {
  const { theme } = useNinjaTheme();
  const blurTint = theme.isDark ? 'dark' : 'light';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetRoot}>
        <Pressable
          style={[styles.sheetBackdrop, { backgroundColor: hexToRgba(theme.textPrimary, 0.30) }]}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheetBody,
            {
              backgroundColor: theme.glassSheetSurface ?? theme.surface,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <BlurView
            intensity={28}
            tint={blurTint}
            experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
            style={StyleSheet.absoluteFill}
          />
          <View style={[styles.dragHandle, { backgroundColor: hexToRgba(theme.textMuted, 0.45) }]} />
          {children}
        </View>
      </View>
    </Modal>
  );
});

export const CozyEmptyState = memo(function CozyEmptyState({
  icon = 'ghost',
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  icon?: CozyIconName;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme } = useNinjaTheme();
  return (
    <View style={styles.emptyBox}>
      <CozyIcon name={icon} size={96} bare variant="detail" />
      <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>{title}</Text>
      <Text style={[styles.emptySub, { color: theme.textMuted }]}>{subtitle}</Text>
      {actionLabel && onAction ? (
        <CozyPrimaryButton label={actionLabel} onPress={onAction} style={{ width: '100%', marginTop: 8 }} />
      ) : null}
    </View>
  );
});

export const CozyWinCard = memo(function CozyWinCard({
  title,
  subtitle,
  icon = 'habit',
}: {
  title: string;
  subtitle: string;
  icon?: CozyIconName;
}) {
  const { theme } = useNinjaTheme();
  const pop = useSharedValue(0.8);

  useEffect(() => {
    pop.set(
      withSequence(
        withSpring(1.05, SPRING_SNAPPY),
        withSpring(1, SPRING_SNAPPY)
      )
    );
  }, [pop]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }],
  }));

  return (
    <Animated.View style={animStyle}>
      <CozyGlassCard blurred>
        <View style={styles.winRow}>
          <CozyIcon name={icon} size={56} bare />
          <View style={{ flex: 1 }}>
            <Text style={[styles.winTitle, { color: theme.textPrimary }]}>{title}</Text>
            <Text style={[styles.winSub, { color: theme.textSecondary }]}>{subtitle}</Text>
          </View>
        </View>
      </CozyGlassCard>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  glassCardOuter: {
    borderRadius: 28,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 24,
  },
  glassCardShell: {
    borderRadius: 28,
    padding: 20,
    borderWidth: 1.25,
    overflow: 'hidden',
  },
  cardGlossTopBand: {
    position: 'absolute',
    top: -18,
    left: -20,
    right: '22%',
    height: 46,
    borderRadius: 46,
    opacity: 0.55,
    transform: [{ rotate: '-6deg' }],
  },
  cardGlossMidBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
    opacity: 0.38,
  },
  cardTopHighlight: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1.5,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
  },
  primaryBtn: {
    height: 56,
    borderRadius: 999,
    borderBottomWidth: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 20,
  },
  primaryBtnText: { fontSize: 15.5, fontWeight: '900' },
  secondaryBtn: {
    height: 52,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  secondaryBtnText: { fontSize: 14.5, fontWeight: '800' },
  chip: {
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  chipText: { fontSize: 12.5, fontWeight: '800' },
  listCard: {
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 20,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '800' },
  rowSub: { fontSize: 12, marginTop: 2 },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  inputBox: {
    height: 56,
    borderRadius: 20,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    fontSize: 15,
    fontWeight: '600',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 12,
  },
  toggleTrack: {
    width: 56,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetBody: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 32,
    overflow: 'hidden',
    gap: 12,
  },
  dragHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    marginBottom: 6,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 10,
  },
  emptyTitle: { fontSize: 18, fontWeight: '900', textAlign: 'center' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  winRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  winTitle: { fontSize: 16.5, fontWeight: '900' },
  winSub: { fontSize: 12.5, marginTop: 2 },
});
