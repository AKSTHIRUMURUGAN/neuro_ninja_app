import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import {
  GLASS_MEDAL_CATALOG,
  getUnlockedGlassMedals,
  type GlassMedalDefinition,
} from '../../services/gamification/medal-catalog';
import { GlassMedalModal } from './GlassMedalModal';
import type { NinjaThemeTokens } from '../../constants/theme';

export function GlassMedalsShowcase() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set());
  const [previewMedal, setPreviewMedal] = useState<GlassMedalDefinition | null>(null);

  useEffect(() => {
    void getUnlockedGlassMedals().then((rows) => {
      setUnlockedIds(new Set(rows.map((r) => r.id)));
    });
  }, []);

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.kicker}>COZY GLASS MEDALS</Text>
          <Text style={styles.title}>
            {unlockedIds.size} of {GLASS_MEDAL_CATALOG.length} Collected
          </Text>
        </View>
        <MaterialCommunityIcons name="medal-outline" size={22} color={theme.warning} />
      </View>

      <View style={styles.grid}>
        {GLASS_MEDAL_CATALOG.slice(0, 8).map((medal) => {
          const unlocked = unlockedIds.has(medal.id);
          return (
            <TouchableOpacity
              key={medal.id}
              activeOpacity={0.8}
              onPress={() => setPreviewMedal(medal)}
              style={[
                styles.medalChip,
                unlocked
                  ? { borderColor: theme.primary, backgroundColor: `${theme.primary}18` }
                  : { opacity: 0.55 },
              ]}
            >
              <MaterialCommunityIcons
                name={medal.icon as any}
                size={20}
                color={unlocked ? theme.primary : theme.textMuted}
              />
              <Text style={styles.medalTitle} numberOfLines={1}>
                {medal.title}
              </Text>
              <Text style={styles.medalRarity}>{medal.rarity}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <GlassMedalModal medal={previewMedal} onDismiss={() => setPreviewMedal(null)} />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      padding: 16,
      marginBottom: 20,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    kicker: {
      fontSize: 10.5,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: theme.primary,
    },
    title: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.textPrimary,
      marginTop: 2,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    medalChip: {
      width: '48%',
      borderRadius: 16,
      padding: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.bg,
      gap: 3,
    },
    medalTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    medalRarity: {
      fontSize: 10,
      fontWeight: '800',
      color: theme.textMuted,
      textTransform: 'uppercase',
    },
  });
