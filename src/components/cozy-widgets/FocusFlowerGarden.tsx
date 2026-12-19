import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface FocusFlowerGardenProps {
  sessionsThisWeek: number;
  weeklyGoal?: number;
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function FocusFlowerGarden({
  sessionsThisWeek,
  weeklyGoal = 7,
}: FocusFlowerGardenProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const count = Math.max(0, Math.min(weeklyGoal, sessionsThisWeek));
  const fullGarden = count >= weeklyGoal;

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.kicker}>FOCUS GARDEN</Text>
          <Text style={styles.title}>
            {fullGarden ? 'Full Bloom Week!' : `${count} of ${weeklyGoal} flowers bloomed`}
          </Text>
        </View>
        <MaterialCommunityIcons
          name={fullGarden ? 'flower-tulip' : 'sprout'}
          size={22}
          color={theme.primary}
        />
      </View>

      <View style={styles.bed}>
        {DAY_LABELS.slice(0, weeklyGoal).map((d, idx) => {
          const bloomed = idx < count;
          return (
            <View key={`${d}_${idx}`} style={styles.plot}>
              <View
                style={[
                  styles.flowerCircle,
                  {
                    backgroundColor: bloomed ? `${theme.primary}26` : `${theme.textMuted}18`,
                    borderColor: bloomed ? theme.primary : 'transparent',
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name={bloomed ? 'flower' : 'seed-outline'}
                  size={20}
                  color={bloomed ? theme.primary : theme.textMuted}
                />
              </View>
              <Text style={styles.dayText}>{d}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 14, marginBottom: 12 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    title: { fontSize: 15.5, fontWeight: '800', color: theme.textPrimary, marginTop: 2 },
    bed: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: 4,
    },
    plot: { alignItems: 'center', gap: 4 },
    flowerCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayText: { fontSize: 10.5, fontWeight: '700', color: theme.textMuted },
  });
