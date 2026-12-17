import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SpriteSheetAnimator } from '../gamification/SpriteSheetAnimator';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export type NinjaStageMode = 'walk' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'celebrate';

const WALK_FRAMES = [
  require('../../../assets/game/v2/characters/ninja/walk/frame_00.png'),
  require('../../../assets/game/v2/characters/ninja/walk/frame_01.png'),
  require('../../../assets/game/v2/characters/ninja/walk/frame_02.png'),
  require('../../../assets/game/v2/characters/ninja/walk/frame_03.png'),
  require('../../../assets/game/v2/characters/ninja/walk/frame_04.png'),
  require('../../../assets/game/v2/characters/ninja/walk/frame_05.png'),
  require('../../../assets/game/v2/characters/ninja/walk/frame_06.png'),
  require('../../../assets/game/v2/characters/ninja/walk/frame_07.png'),
];

const IDLE_FRAMES = [
  require('../../../assets/game/v2/characters/ninja/idle/frame_00.png'),
  require('../../../assets/game/v2/characters/ninja/idle/frame_01.png'),
  require('../../../assets/game/v2/characters/ninja/idle/frame_02.png'),
  require('../../../assets/game/v2/characters/ninja/idle/frame_03.png'),
  require('../../../assets/game/v2/characters/ninja/idle/frame_04.png'),
  require('../../../assets/game/v2/characters/ninja/idle/frame_05.png'),
];

const VICTORY_FRAMES = [
  require('../../../assets/game/v2/characters/ninja/victory/frame_00.png'),
  require('../../../assets/game/v2/characters/ninja/victory/frame_01.png'),
  require('../../../assets/game/v2/characters/ninja/victory/frame_02.png'),
  require('../../../assets/game/v2/characters/ninja/victory/frame_03.png'),
  require('../../../assets/game/v2/characters/ninja/victory/frame_04.png'),
  require('../../../assets/game/v2/characters/ninja/victory/frame_05.png'),
];

const LISTENING_FRAMES = [
  require('../../../assets/game/v2/characters/ninja/listening/frame_00.png'),
  require('../../../assets/game/v2/characters/ninja/listening/frame_01.png'),
  require('../../../assets/game/v2/characters/ninja/listening/frame_02.png'),
  require('../../../assets/game/v2/characters/ninja/listening/frame_03.png'),
];

const THINKING_FRAMES = [
  require('../../../assets/game/v2/characters/ninja/thinking/frame_00.png'),
  require('../../../assets/game/v2/characters/ninja/thinking/frame_01.png'),
  require('../../../assets/game/v2/characters/ninja/thinking/frame_02.png'),
  require('../../../assets/game/v2/characters/ninja/thinking/frame_03.png'),
];

const SPEAKING_FRAMES = [
  require('../../../assets/game/v2/characters/ninja/speaking/frame_00.png'),
  require('../../../assets/game/v2/characters/ninja/speaking/frame_01.png'),
  require('../../../assets/game/v2/characters/ninja/speaking/frame_02.png'),
  require('../../../assets/game/v2/characters/ninja/speaking/frame_03.png'),
];

interface NinjaMascotStageProps {
  mode: NinjaStageMode;
  size?: number;
  hintText?: string;
  transparent?: boolean;
  onPress?: () => void;
}

export function NinjaMascotStage({
  mode,
  size = 96,
  hintText,
  transparent = false,
  onPress,
}: NinjaMascotStageProps) {
  const styles = useThemedStyles(createStyles);
  const [walkX] = useState(() => new Animated.Value(0));
  const [bobY] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    walkX.stopAnimation();
    bobY.stopAnimation();
    scaleAnim.stopAnimation();

    if (mode === 'walk') {
      walkX.setValue(-48);
      Animated.parallel([
        Animated.timing(walkX, { toValue: 0, duration: 650, useNativeDriver: true }),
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
          Animated.timing(bobY, { toValue: -2.5, duration: 180, useNativeDriver: true }),
          Animated.timing(bobY, { toValue: 0, duration: 180, useNativeDriver: true }),
        ])
      ).start();
    } else if (mode === 'celebrate') {
      Animated.sequence([
        Animated.timing(bobY, { toValue: -8, duration: 240, useNativeDriver: true }),
        Animated.timing(bobY, { toValue: 0, duration: 240, useNativeDriver: true }),
      ]).start();
      scaleAnim.setValue(1.04);
    } else {
      bobY.setValue(0);
      scaleAnim.setValue(1);
    }
  }, [bobY, mode, scaleAnim, walkX]);

  const frames =
    mode === 'walk'
      ? WALK_FRAMES
      : mode === 'listening'
        ? LISTENING_FRAMES
        : mode === 'thinking'
          ? THINKING_FRAMES
          : mode === 'speaking'
            ? SPEAKING_FRAMES
            : mode === 'celebrate'
              ? VICTORY_FRAMES
              : IDLE_FRAMES;

  const ringColor =
    mode === 'listening'
      ? '#38BDF8'
      : mode === 'thinking'
        ? '#F59E0B'
        : mode === 'speaking' || mode === 'celebrate'
          ? '#10B981'
          : '#334155';

  const stageBg =
    mode === 'listening'
      ? 'rgba(56, 189, 248, 0.12)'
      : mode === 'thinking'
        ? 'rgba(245, 158, 11, 0.12)'
        : mode === 'speaking' || mode === 'celebrate'
          ? 'rgba(16, 185, 129, 0.12)'
          : '#0B1220';

  // Inner sprite sized at 94% so the dedicated listening/thinking/speaking poses read clearly
  const boxSize = size + 12;
  const spriteSize = Math.round(size * 0.94);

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
        <SpriteSheetAnimator
          frames={frames}
          fps={mode === 'walk' ? 10 : mode === 'speaking' ? 7 : mode === 'listening' ? 6 : mode === 'thinking' ? 5 : 6}
          size={size}
        />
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
          <SpriteSheetAnimator
            frames={frames}
            fps={mode === 'walk' ? 10 : mode === 'speaking' ? 7 : mode === 'listening' ? 6 : mode === 'thinking' ? 5 : 6}
            size={spriteSize}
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

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  stage: { alignItems: 'center', justifyContent: 'center' },
  avatarFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tabBarBg,
    borderWidth: 2.5,
    padding: 2,
    overflow: 'hidden',
  },
  auraLayer: {
    position: 'absolute',
    opacity: 0.65,
  },
  hint: {
    marginTop: 5,
    fontSize: 10.5,
    fontWeight: '700',
    color: theme.textSecondary,
  },
});
