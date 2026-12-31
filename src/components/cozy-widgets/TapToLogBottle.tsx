import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CuteIcon } from '../ui/CuteIcon';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import { CrystalWaterGlass } from '../hydration/CrystalWaterGlass';
import { HydrationShowcaseModal } from '../hydration/HydrationShowcaseModal';
import { getTimeOfDayVariant } from '../hydration/water-physics';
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
  const [pourCount, setPourCount] = useState(0);
  const [drinkCount, setDrinkCount] = useState(0);
  const [showcaseOpen, setShowcaseOpen] = useState(false);

  const variant = useMemo(() => getTimeOfDayVariant(), []);
  const pct = Math.max(0, Math.min(1, currentMl / Math.max(1, goalMl)));
  const glasses = Math.round(currentMl / stepMl);
  const goalReached = currentMl >= goalMl;

  const handleAddGlass = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPourCount((c) => c + 1);
    onAddWater(stepMl);
  };

  const handleSip = () => {
    void Haptics.selectionAsync();
    setDrinkCount((c) => c + 1);
    onAddWater(50);
  };

  return (
    <>
      <View style={[getCozyCardStyle(theme), styles.card]}>
        <CrystalWaterGlass
          level={pct}
          variant={variant}
          width={82}
          height={118}
          pourTrigger={pourCount}
          drinkTrigger={drinkCount}
          popLabel={`+${stepMl}ml`}
          goalReached={goalReached}
        />

        <View style={styles.infoCol}>
          <View style={styles.topRow}>
            <Text style={styles.kicker}>
              {goalReached ? 'GOAL COMPLETED!' : `HYDRATION · +${stepMl}ML`}
            </Text>
            <TouchableOpacity
              style={styles.expandBtn}
              hitSlop={8}
              onPress={() => setShowcaseOpen(true)}
            >
              <Ionicons name="expand-outline" size={14} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.amount}>{currentMl} ml</Text>
          <Text style={styles.sub}>
            {glasses} glass{glasses === 1 ? '' : 'es'} · Goal {goalMl}ml
          </Text>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.tapPill}
              activeOpacity={0.8}
              onPress={handleAddGlass}
            >
              <CuteIcon name="water_drop" size={13} color={theme.primaryText} />
              <Text style={styles.tapText}>+1 Glass</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.sipPill}
              activeOpacity={0.8}
              onPress={handleSip}
            >
              <Text style={styles.sipText}>Sip (+50ml)</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <HydrationShowcaseModal
        visible={showcaseOpen}
        initialVariant={variant}
        currentMl={currentMl}
        goalMl={goalMl}
        onClose={() => setShowcaseOpen(false)}
        onAddWater={(delta) => {
          setPourCount((c) => c + 1);
          onAddWater(delta);
        }}
      />
    </>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      gap: 10,
      marginBottom: 12,
    },
    infoCol: { flex: 1 },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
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
    amount: { fontSize: 22, fontWeight: '900', color: theme.textPrimary, marginTop: 2 },
    sub: { fontSize: 12.5, color: theme.textSecondary, marginTop: 2 },
    actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
    tapPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    tapText: { color: theme.primaryText, fontSize: 11.5, fontWeight: '800' },
    sipPill: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    sipText: { color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' },
  });
