import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

export type PixelMood = 'great' | 'good' | 'neutral' | 'low' | 'empty';

interface YearInPixelsCardProps {
  /** Array of length up to 365 (oldest -> newest), rendered in 7-row week columns */
  moods?: PixelMood[];
  onTapPixel?: (index: number) => void;
}

const DEFAULT_SAMPLE: PixelMood[] = Array.from({ length: 84 }, (_, i) => {
  if (i > 78) return 'empty';
  const r = i % 7;
  if (r === 0 || r === 3) return 'great';
  if (r === 1 || r === 4) return 'good';
  if (r === 2) return 'neutral';
  return i % 11 === 0 ? 'low' : 'good';
});

export function YearInPixelsCard({
  moods = DEFAULT_SAMPLE,
  onTapPixel,
}: YearInPixelsCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const moodColor = (m: PixelMood) => {
    switch (m) {
      case 'great':
        return theme.primary;
      case 'good':
        return `${theme.primary}88`;
      case 'neutral':
        return theme.accent;
      case 'low':
        return theme.warning;
      default:
        return `${theme.textMuted}22`;
    }
  };

  const numWeeks = Math.ceil(moods.length / 7);

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.topRow}>
        <Text style={styles.kicker}>YEAR IN PIXELS</Text>
        <View style={styles.legend}>
          {(['great', 'good', 'neutral', 'low'] as const).map((m) => (
            <View key={m} style={[styles.legendDot, { backgroundColor: moodColor(m) }]} />
          ))}
        </View>
      </View>
      <Text style={styles.sub}>Mood color heatmap across your focus streak</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.grid}>
        {Array.from({ length: numWeeks }).map((_, wIdx) => (
          <View key={wIdx} style={styles.weekCol}>
            {Array.from({ length: 7 }).map((__, dIdx) => {
              const idx = wIdx * 7 + dIdx;
              const mood = moods[idx] ?? 'empty';
              return (
                <TouchableOpacity
                  key={dIdx}
                  activeOpacity={0.75}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    onTapPixel?.(idx);
                  }}
                  style={[styles.pixel, { backgroundColor: moodColor(mood) }]}
                />
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 14, marginBottom: 16 },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    legend: { flexDirection: 'row', gap: 5 },
    legendDot: { width: 10, height: 10, borderRadius: 3 },
    sub: { fontSize: 12, color: theme.textSecondary, marginTop: 2, marginBottom: 10 },
    grid: { flexDirection: 'row', gap: 4 },
    weekCol: { gap: 4 },
    pixel: { width: 14, height: 14, borderRadius: 4 },
  });
