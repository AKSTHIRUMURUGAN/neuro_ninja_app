import React, { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface TapToLogBottleProps {
  currentMl: number;
  goalMl?: number;
  stepMl?: number;
  onAddWater: (deltaMl: number) => void;
}

export function TapToLogBottle({
  currentMl,
  goalMl = 2000,
  stepMl = 250,
  onAddWater,
}: TapToLogBottleProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [scale] = useState(() => new Animated.Value(1));

  const pct = Math.max(0, Math.min(1, currentMl / Math.max(1, goalMl)));
  const fillHeight = 90 * pct;
  const fillY = 104 - fillHeight;
  const glasses = Math.round(currentMl / stepMl);

  const handleTap = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.sequence([
      Animated.spring(scale, { toValue: 0.94, useNativeDriver: true, speed: 40 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 24, bounciness: 10 }),
    ]).start();
    onAddWater(stepMl);
  };

  return (
    <Pressable onPress={handleTap}>
      <Animated.View
        style={[
          getCozyCardStyle(theme),
          styles.card,
          { transform: [{ scale }] },
        ]}
      >
        <Svg width={70} height={116} viewBox="0 0 70 116">
          <Defs>
            <ClipPath id="bottleClip">
              <Rect x="13" y="22" width="44" height="84" rx="14" />
            </ClipPath>
          </Defs>
          {/* Cap */}
          <Rect x="24" y="4" width="22" height="12" rx="4" fill={theme.primary} />
          {/* Neck */}
          <Rect x="26" y="16" width="18" height="8" rx="2" fill={`${theme.textMuted}55`} />
          {/* Bottle Body */}
          <Rect
            x="12"
            y="22"
            width="46"
            height="86"
            rx="15"
            fill={`${theme.bg}`}
            stroke={theme.cardBorder}
            strokeWidth={2}
          />
          {/* Water Fill */}
          <Rect
            x="12"
            y={fillY}
            width="46"
            height={fillHeight + 4}
            fill={theme.accent}
            opacity={0.78}
            clipPath="url(#bottleClip)"
          />
          {/* Wave gloss */}
          {pct > 0.05 && (
            <Path
              d={`M 14 ${fillY + 2} Q 25 ${fillY - 4}, 35 ${fillY + 2} T 56 ${fillY + 2}`}
              stroke="#FFFFFF"
              strokeWidth={1.6}
              fill="none"
              opacity={0.65}
              clipPath="url(#bottleClip)"
            />
          )}
        </Svg>

        <View style={styles.infoCol}>
          <Text style={styles.kicker}>TAP TO LOG · +{stepMl}ML</Text>
          <Text style={styles.amount}>{currentMl} ml</Text>
          <Text style={styles.sub}>
            {glasses} glass{glasses === 1 ? '' : 'es'} · Goal {goalMl}ml
          </Text>
          <View style={styles.tapPill}>
            <Text style={styles.tapText}>+1 Glass</Text>
          </View>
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
    infoCol: { flex: 1 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    amount: { fontSize: 22, fontWeight: '900', color: theme.textPrimary, marginTop: 2 },
    sub: { fontSize: 12.5, color: theme.textSecondary, marginTop: 2 },
    tapPill: {
      marginTop: 8,
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: `${theme.accent}22`,
    },
    tapText: { fontSize: 12, fontWeight: '800', color: theme.accent },
  });
