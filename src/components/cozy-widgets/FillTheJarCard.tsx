import React, { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, Rect } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface FillTheJarCardProps {
  title?: string;
  currentAmount: number;
  targetAmount: number;
  stepAmount?: number;
  onAddCoin?: (delta: number) => void;
}

export function FillTheJarCard({
  title = 'Savings & Dare Jar',
  currentAmount,
  targetAmount,
  stepAmount = 50,
  onAddCoin,
}: FillTheJarCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [bounce] = useState(() => new Animated.Value(1));

  const pct = Math.max(0, Math.min(1, currentAmount / Math.max(1, targetAmount)));
  const fillH = 66 * pct;
  const fillY = 86 - fillH;
  const isFull = pct >= 1;

  const handleTap = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.sequence([
      Animated.spring(bounce, { toValue: 0.94, useNativeDriver: true, speed: 40 }),
      Animated.spring(bounce, { toValue: 1, useNativeDriver: true, speed: 24, bounciness: 10 }),
    ]).start();
    onAddCoin?.(stepAmount);
  };

  return (
    <Pressable onPress={handleTap}>
      <Animated.View
        style={[
          getCozyCardStyle(theme),
          styles.card,
          { transform: [{ scale: bounce }] },
        ]}
      >
        <Svg width={74} height={98} viewBox="0 0 74 98">
          <Defs>
            <ClipPath id="jarClip">
              <Rect x="11" y="20" width="52" height="68" rx="14" />
            </ClipPath>
          </Defs>
          {/* Lid */}
          <Rect x="19" y="8" width="36" height="10" rx="4" fill={theme.warning} />
          {/* Jar body */}
          <Rect
            x="10"
            y="20"
            width="54"
            height="70"
            rx="15"
            fill={theme.bg}
            stroke={theme.cardBorder}
            strokeWidth={2}
          />
          {/* Coins fill */}
          <Rect
            x="10"
            y={fillY}
            width="54"
            height={fillH + 4}
            fill={theme.warning}
            opacity={0.85}
            clipPath="url(#jarClip)"
          />
        </Svg>

        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>FILL THE JAR</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.amount}>
            Rs {Math.round(currentAmount)} / Rs {Math.round(targetAmount)}
          </Text>
          {isFull ? (
            <View style={styles.stampBadge}>
              <Text style={styles.stampText}>COMPLETE!</Text>
            </View>
          ) : (
            <Text style={styles.hint}>Tap jar to drop +Rs {stepAmount} coin</Text>
          )}
        </View>
      </Animated.View>
    </Pressable>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      gap: 14,
      marginBottom: 12,
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.warning },
    title: { fontSize: 15.5, fontWeight: '800', color: theme.textPrimary, marginTop: 2 },
    amount: { fontSize: 13.5, fontWeight: '700', color: theme.textSecondary, marginTop: 2 },
    hint: { fontSize: 11.5, color: theme.textMuted, marginTop: 6 },
    stampBadge: {
      marginTop: 6,
      alignSelf: 'flex-start',
      borderWidth: 1.5,
      borderColor: theme.primary,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 2,
      transform: [{ rotate: '-4deg' }],
    },
    stampText: { fontSize: 11, fontWeight: '900', color: theme.primary, letterSpacing: 0.8 },
  });
