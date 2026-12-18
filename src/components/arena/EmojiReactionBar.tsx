import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const EMOJIS = ['🔥', '😂', '👏', '😱', '⚡', '🥷'];

export interface FloatingEmojiItem {
  id: string;
  emoji: string;
  senderName: string;
}

interface EmojiReactionBarProps {
  incomingReactions?: FloatingEmojiItem[];
  onSendEmoji: (emoji: string) => void;
}

function FloatingBubble({ item }: { item: FloatingEmojiItem }) {
  const styles = useThemedStyles(createStyles);
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 1800,
      useNativeDriver: true,
    }).start();
  }, [anim]);

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -80] });
  const opacity = anim.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] });

  return (
    <Animated.View style={[styles.bubble, { opacity, transform: [{ translateY }] }]}>
      <Text style={styles.bubbleEmoji}>{item.emoji}</Text>
      <Text style={styles.bubbleSender}>{item.senderName}</Text>
    </Animated.View>
  );
}

export function EmojiReactionBar({ incomingReactions = [], onSendEmoji }: EmojiReactionBarProps) {
  const styles = useThemedStyles(createStyles);
  const [localBubbles, setLocalBubbles] = useState<FloatingEmojiItem[]>([]);
  const nextIdRef = useRef(0);

  const visibleBubbles = [...localBubbles, ...incomingReactions].slice(-4);

  const handleTap = (emoji: string) => {
    void Haptics.selectionAsync();
    nextIdRef.current += 1;
    const id = `local_${nextIdRef.current}`;
    setLocalBubbles((prev) => [...prev.slice(-3), { id, emoji, senderName: 'You' }]);
    setTimeout(() => {
      setLocalBubbles((prev) => prev.filter((b) => b.id !== id));
    }, 1850);
    onSendEmoji(emoji);
  };

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View style={styles.bubbleStage} pointerEvents="none">
        {visibleBubbles.map((b) => (
          <FloatingBubble key={b.id} item={b} />
        ))}
      </View>

      <View style={styles.tray}>
        {EMOJIS.map((emoji) => (
          <TouchableOpacity
            key={emoji}
            style={styles.emojiBtn}
            onPress={() => handleTap(emoji)}
            activeOpacity={0.7}
          >
            <Text style={styles.emojiTxt}>{emoji}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    paddingVertical: 6,
    backgroundColor: theme.bg,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
  },
  bubbleStage: {
    position: 'absolute',
    bottom: 48,
    right: 18,
    alignItems: 'flex-end',
    gap: 4,
  },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1,
    borderColor: theme.info,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  bubbleEmoji: { fontSize: 18 },
  bubbleSender: { fontSize: 10.5, fontWeight: '800', color: theme.textPrimary },
  tray: { flexDirection: 'row', gap: 10 },
  emojiBtn: {
    width: 38,
    height: 36,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiTxt: { fontSize: 18 },
});
