import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import {
  BUDDY_META,
  resolveMascotSource,
  type MascotBuddy,
  type MascotPose,
} from '../../constants/mascots';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export type NinjaStageMode = 'walk' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'celebrate';

const MODE_SEQUENCE: Record<NinjaStageMode, MascotPose[]> = {
  walk: ['walking', 'waving', 'walking', 'idle'],
  idle: ['idle'],
  listening: ['listening', 'curious', 'listening', 'smiling'],
  thinking: ['thinking', 'confused', 'thinking', 'curious'],
  speaking: ['speaking', 'smiling', 'speaking', 'idle'],
  celebrate: ['celebrating', 'cheering', 'celebrating'],
};

const MODE_FRAME_MS: Record<NinjaStageMode, number> = {
  walk: 320,
  idle: 1200,
  listening: 560,
  thinking: 680,
  speaking: 280,
  celebrate: 360,
};

interface NinjaMascotStageProps {
  mode?: NinjaStageMode;
  buddy?: MascotBuddy;
  pose?: MascotPose;
  size?: number;
  hintText?: string;
  transparent?: boolean;
  onPress?: () => void;
}

export function NinjaMascotStage({
  mode = 'idle',
  buddy,
  pose,
  size = 96,
  hintText,
  transparent = false,
  onPress,
}: NinjaMascotStageProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [walkX] = useState(() => new Animated.Value(0));
  const [bobY] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [frameIdx, setFrameIdx] = useState(0);

  const shouldCycle = !pose && (!buddy || buddy === 'kage') && MODE_SEQUENCE[mode].length > 1;

  useEffect(() => {
    if (!shouldCycle) return;
    const seq = MODE_SEQUENCE[mode];
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % seq.length);
    }, MODE_FRAME_MS[mode]);
    return () => clearInterval(id);
  }, [mode, shouldCycle]);

  useEffect(() => {
    walkX.stopAnimation();
    bobY.stopAnimation();
    scaleAnim.stopAnimation();

    if (mode === 'walk') {
      walkX.setValue(-28);
      Animated.parallel([
        Animated.spring(walkX, {
          toValue: 0,
          stiffness: 180,
          damping: 20,
          useNativeDriver: true,
        }),
        Animated.loop(
          Animated.sequence([
            Animated.timing(bobY, { toValue: -3, duration: 220, useNativeDriver: true }),
            Animated.timing(bobY, { toValue: 0, duration: 220, useNativeDriver: true }),
          ])
        ),
      ]).start();
      return;
    }

    walkX.setValue(0);

    if (mode === 'listening') {
      bobY.setValue(0);
      Animated.loop(
        Animated.sequence([
          Animated.timing(scaleAnim, { toValue: 1.07, duration: 550, useNativeDriver: true }),
          Animated.timing(scaleAnim, { toValue: 1.0, duration: 550, useNativeDriver: true }),
        ])
      ).start();
    } else if (mode === 'thinking') {
      scaleAnim.setValue(1);
      Animated.loop(
        Animated.sequence([
          Animated.timing(bobY, { toValue: -4, duration: 750, useNativeDriver: true }),
          Animated.timing(bobY, { toValue: 0, duration: 750, useNativeDriver: true }),
        ])
      ).start();
    } else if (mode === 'speaking') {
      scaleAnim.setValue(1);
      Animated.loop(
        Animated.sequence([
          Animated.timing(bobY, { toValue: -2.5, duration: 190, useNativeDriver: true }),
          Animated.timing(bobY, { toValue: 0, duration: 190, useNativeDriver: true }),
        ])
      ).start();
    } else if (mode === 'celebrate') {
      Animated.sequence([
        Animated.timing(bobY, { toValue: -9, duration: 220, useNativeDriver: true }),
        Animated.spring(bobY, { toValue: 0, stiffness: 280, damping: 16, useNativeDriver: true }),
      ]).start();
      scaleAnim.setValue(1.04);
    } else {
      bobY.setValue(0);
      scaleAnim.setValue(1);
    }
  }, [bobY, mode, scaleAnim, walkX]);

  const seq = MODE_SEQUENCE[mode];
  const activePoseFromMode = shouldCycle ? seq[frameIdx % seq.length] : seq[0];
  const resolvedPose: MascotPose =
    pose ?? (buddy ? BUDDY_META[buddy].defaultPose : activePoseFromMode);
  const source = resolveMascotSource(resolvedPose, size);

  const ringColor =
    mode === 'listening'
      ? theme.info
      : mode === 'thinking'
        ? theme.warning
        : mode === 'speaking' || mode === 'celebrate'
          ? theme.primary
          : theme.cardBorder;

  const stageBg =
    mode === 'listening'
      ? hexToRgba(theme.info, 0.14)
      : mode === 'thinking'
        ? hexToRgba(theme.warning, 0.14)
        : mode === 'speaking' || mode === 'celebrate'
          ? theme.primarySoft
          : theme.glassChipBg;

  const boxSize = size + 10;

  const imageNode = (
    <Image
      source={source}
      style={{ width: size, height: size }}
      contentFit="contain"
      cachePolicy="memory-disk"
      transition={140}
    />
  );

  const content = (
    <Animated.View
      style={[
        styles.stage,
        {
          transform: [{ translateX: walkX }, { translateY: bobY }, { scale: scaleAnim }],
        },
      ]}
    >
      {transparent ? (
        imageNode
      ) : (
        <View
          style={[
            styles.avatarFrame,
            {
              width: boxSize,
              height: boxSize,
              borderRadius: boxSize / 2,
              borderColor: ringColor,
              backgroundColor: stageBg,
            },
          ]}
        >
          <Image
            source={source}
            style={{ width: size * 0.94, height: size * 0.94 }}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={140}
          />
        </View>
      )}
      {hintText ? <Text style={styles.hint}>{hintText}</Text> : null}
    </Animated.View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.8}>
        {content}
      </TouchableOpacity>
    );
  }
  return content;
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    stage: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarFrame: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      padding: 2,
      overflow: 'hidden',
    },
    hint: {
      marginTop: 5,
      fontSize: 10.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
  });
