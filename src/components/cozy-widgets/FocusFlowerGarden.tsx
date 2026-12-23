import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import { FocusGardenPot } from '../garden/FocusGardenPot';
import { GardenShowcaseModal } from '../garden/GardenShowcaseModal';
import {
  getStageForMinutes,
  getTimeOfDayGardenVariant,
} from '../garden/garden-physics';
import type { NinjaThemeTokens } from '../../constants/theme';

interface FocusFlowerGardenProps {
  sessionsThisWeek: number;
  weeklyGoal?: number;
  focusMinutesToday?: number;
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function FocusFlowerGarden({
  sessionsThisWeek,
  weeklyGoal = 7,
  focusMinutesToday,
}: FocusFlowerGardenProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [waterTrigger, setWaterTrigger] = useState(0);

  const count = Math.max(0, Math.min(weeklyGoal, sessionsThisWeek));
  const fullGarden = count >= weeklyGoal;
  const variant = useMemo(() => getTimeOfDayGardenVariant(), []);
  const stage = getStageForMinutes(
    focusMinutesToday !== undefined ? focusMinutesToday : count * 10
  );

  return (
    <>
      <View style={[getCozyCardStyle(theme), styles.card]}>
        <View style={styles.heroRow}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setWaterTrigger((c) => c + 1);
            }}
          >
            <FocusGardenPot
              stage={stage}
              variant={variant}
              waterTrigger={waterTrigger}
              width={118}
              height={126}
            />
          </TouchableOpacity>

          <View style={styles.infoCol}>
            <View style={styles.topRow}>
              <Text style={styles.kicker}>FOCUS GARDEN</Text>
              <TouchableOpacity
                style={styles.expandBtn}
                hitSlop={8}
                onPress={() => setShowcaseOpen(true)}
              >
                <Ionicons name="expand-outline" size={14} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.title}>
              {fullGarden ? 'Full Bloom Week!' : `${count} of ${weeklyGoal} bloomed`}
            </Text>
            <Text style={styles.sub}>
              Tap pot to water · 5m Seed → 50m Full Bloom
            </Text>
          </View>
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
                    size={18}
                    color={bloomed ? theme.primary : theme.textMuted}
                  />
                </View>
                <Text style={styles.dayText}>{d}</Text>
              </View>
            );
          })}
        </View>
      </View>

      <GardenShowcaseModal
        visible={showcaseOpen}
        initialVariant={variant}
        initialStage={stage}
        onClose={() => setShowcaseOpen(false)}
      />
    </>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 13, marginBottom: 12, gap: 8 },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    infoCol: { flex: 1, gap: 3 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    expandBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    title: { fontSize: 16, fontWeight: '800', color: theme.textPrimary },
    sub: { fontSize: 11.5, color: theme.textSecondary, lineHeight: 16 },
    bed: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: 2,
    },
    plot: { alignItems: 'center', gap: 3 },
    flowerCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayText: { fontSize: 10, fontWeight: '700', color: theme.textMuted },
  });
