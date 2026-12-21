import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import {
  BUDDY_META,
  resolveMascotSource,
  type MascotBuddy,
  type MascotPose,
} from '../../constants/mascots';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export type NinjaStageMode = 'walk' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'celebrate';

const MODE_TO_POSE: Record<NinjaStageMode, MascotPose> = {
  walk: 'walking',
  idle: 'idle',
  listening: 'listening',
  thinking: 'thinking',
  speaking: 'speaking',
  celebrate: 'celebrating',
};

const KAGE_SPRITE_SHEETS: Partial<Record<NinjaStageMode, { source: ImageSource; frames: number }>> = {
  walk: { source: require('../../../assets/moscot-sheets/kage_walk_right.webp'), frames: 6 },
  listening: { source: require('../../../assets/moscot-sheets/kage_listening.webp'), frames: 4 },
  thinking: { source: require('../../../assets/moscot-sheets/kage_thinking.webp'), frames: 4 },
  speaking: { source: require('../../../assets/moscot-sheets/kage_speaking.webp'), frames: 4 },
};

const KAGE_WALK_LEFT_SHEET: { source: ImageSource; frames: number } = {
  source: require('../../../assets/moscot-sheets/kage_walk_left.webp'),
  frames: 6,
};

const MODE_FRAME_MS: Record<NinjaStageMode, number> = {
  walk: 135,
  idle: 1200,
  listening: 480,
  thinking: 620,
  speaking: 260,
  celebrate: 360,
};

interface NinjaMascotStageProps {
  mode?: NinjaStageMode;
  walkDirection?: 'right' | 'left';
  buddy?: MascotBuddy;
  pose?: MascotPose;
  size?: number;
  hintText?: string;
  transparent?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
}

export function NinjaMascotStage({
  mode = 'idle',
  walkDirection = 'right',
  buddy,
  pose,
  size = 96,
  hintText,
  transparent = false,
  onPress,
  onLongPress,
}: NinjaMascotStageProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [walkX] = useState(() => new Animated.Value(0));
  const [bobY] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [tiltAnim] = useState(() => new Animated.Value(0));
  const [frameIdx, setFrameIdx] = useState(0);

  const spriteSheet =
    !pose && (!buddy || buddy === 'kage')
      ? mode === 'walk' && walkDirection === 'left'
        ? KAGE_WALK_LEFT_SHEET
        : KAGE_SPRITE_SHEETS[mode]
      : undefined;

  useEffect(() => {
    if (!spriteSheet) return;
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % spriteSheet.frames);
    }, MODE_FRAME_MS[mode]);
    return () => clearInterval(id);
  }, [mode, spriteSheet]);

  useEffect(() => {
    walkX.stopAnimation();
    bobY.stopAnimation();
    scaleAnim.stopAnimation();
    tiltAnim.stopAnimation();

    if (mode === 'walk') {
      const startX = walkDirection === 'left' ? 160 : -160;
      walkX.setValue(startX);
      tiltAnim.setValue(0);
      Animated.timing(walkX, {
        toValue: 0,
        duration: 950,
        useNativeDriver: true,
      }).start();
      return;
    }

    walkX.setValue(0);

    if (mode === 'listening') {
      bobY.setValue(0);
      tiltAnim.setValue(0);
      Animated.loop(
        Animated.sequence([
          Animated.timing(scaleAnim, { toValue: 1.05, duration: 520, useNativeDriver: true }),
          Animated.timing(scaleAnim, { toValue: 1.0, duration: 520, useNativeDriver: true }),
        ])
      ).start();
    } else if (mode === 'thinking') {
      scaleAnim.setValue(1);
      Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(bobY, { toValue: -4, duration: 750, useNativeDriver: true }),
            Animated.timing(bobY, { toValue: 0, duration: 750, useNativeDriver: true }),
          ]),
          Animated.sequence([
            Animated.timing(tiltAnim, { toValue: 1, duration: 750, useNativeDriver: true }),
            Animated.timing(tiltAnim, { toValue: -1, duration: 750, useNativeDriver: true }),
          ]),
        ])
      ).start();
    } else if (mode === 'speaking') {
      scaleAnim.setValue(1);
      tiltAnim.setValue(0);
      Animated.loop(
        Animated.sequence([
          Animated.timing(bobY, { toValue: -2.5, duration: 190, useNativeDriver: true }),
          Animated.timing(bobY, { toValue: 0, duration: 190, useNativeDriver: true }),
        ])
      ).start();
    } else if (mode === 'celebrate') {
      tiltAnim.setValue(0);
      Animated.sequence([
        Animated.timing(bobY, { toValue: -9, duration: 220, useNativeDriver: true }),
        Animated.spring(bobY, { toValue: 0, stiffness: 280, damping: 16, useNativeDriver: true }),
      ]).start();
      scaleAnim.setValue(1.04);
    } else {
      bobY.setValue(0);
      scaleAnim.setValue(1);
      tiltAnim.setValue(0);
    }
  }, [bobY, mode, scaleAnim, tiltAnim, walkDirection, walkX]);

  const resolvedPose: MascotPose =
    pose ?? (buddy ? BUDDY_META[buddy].defaultPose : MODE_TO_POSE[mode]);
  const singleSource = resolveMascotSource(resolvedPose, size);

  const rotate = tiltAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-3deg', '3deg'],
  });

  const renderArtwork = (drawSize: number) => {
    if (spriteSheet) {
      const frameCount = spriteSheet.frames;
      const activeIdx = frameIdx % frameCount;
      return (
        <View style={{ width: drawSize, height: drawSize, overflow: 'hidden' }}>
          <View
            style={{
              width: drawSize * frameCount,
              height: drawSize,
              transform: [{ translateX: -activeIdx * drawSize }],
            }}
          >
            <Image
              source={spriteSheet.source}
              style={{ width: drawSize * frameCount, height: drawSize }}
              contentFit="fill"
              cachePolicy="memory-disk"
            />
          </View>
        </View>
      );
    }
    return (
      <Image
        source={singleSource}
        style={{ width: drawSize, height: drawSize }}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={140}
      />
    );
  };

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

  const content = (
    <Animated.View
      style={[
        styles.stage,
        {
          transform: [
            { translateX: walkX },
            { translateY: bobY },
            { scale: scaleAnim },
            { rotate },
          ],
        },
      ]}
    >
      {transparent ? (
        renderArtwork(size)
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
          {renderArtwork(size * 0.94)}
        </View>
      )}
      {hintText ? <Text style={styles.hint}>{hintText}</Text> : null}
    </Animated.View>
  );

  if (onPress || onLongPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={350}
        activeOpacity={0.82}
      >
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
