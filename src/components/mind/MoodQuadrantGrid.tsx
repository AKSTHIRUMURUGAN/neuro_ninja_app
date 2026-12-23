import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  MOOD_QUADRANTS,
  QUADRANT_ORDER,
  type MoodQuadrant,
} from '../../services/health/mind-catalog';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface MoodQuadrantGridProps {
  selected: MoodQuadrant | null;
  onSelect: (quadrant: MoodQuadrant) => void;
}

const QUADRANT_ICONS: Record<MoodQuadrant, string> = {
  charged: 'flame-outline',
  bright: 'sunny-outline',
  heavy: 'rainy-outline',
  serene: 'leaf-outline',
};

export function MoodQuadrantGrid({ selected, onSelect }: MoodQuadrantGridProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.grid}>
      {QUADRANT_ORDER.map((qId) => {
        const meta = MOOD_QUADRANTS[qId];
        const isSelected = selected === qId;
        return (
          <TouchableOpacity
            key={qId}
            activeOpacity={0.82}
            style={[
              styles.tile,
              {
                backgroundColor: isSelected
                  ? hexToRgba(meta.color, theme.isDark ? 0.3 : 0.26)
                  : hexToRgba(meta.color, theme.isDark ? 0.14 : 0.12),
                borderColor: isSelected ? meta.color : hexToRgba(meta.color, 0.35),
              },
            ]}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onSelect(qId);
            }}
          >
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: hexToRgba(meta.color, isSelected ? 0.34 : 0.2) },
              ]}
            >
              <Ionicons name={QUADRANT_ICONS[qId] as any} size={22} color={meta.color} />
            </View>
            <Text style={styles.title}>{meta.title}</Text>
            <Text style={styles.subtitle}>{meta.subtitle}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    tile: {
      width: '48%',
      flexGrow: 1,
      minHeight: 132,
      borderRadius: 24,
      borderWidth: 1.5,
      padding: 16,
      justifyContent: 'space-between',
      gap: 8,
    },
    iconCircle: {
      width: 42,
      height: 42,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.textPrimary,
      letterSpacing: -0.2,
    },
    subtitle: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
    },
  });
