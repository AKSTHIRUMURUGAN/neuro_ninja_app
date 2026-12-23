import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import { FocusJarCanvas } from '../focus-jar/FocusJarCanvas';
import { FocusJarShowcaseModal } from '../focus-jar/FocusJarShowcaseModal';
import { getTimeOfDayJarVariant } from '../focus-jar/focus-jar-physics';
import type { NinjaThemeTokens } from '../../constants/theme';

interface FillTheJarCardProps {
  title?: string;
  currentAmount: number;
  targetAmount: number;
  stepAmount?: number;
  onAddCoin?: (delta: number) => void;
}

export function FillTheJarCard({
  title = 'Savings & Focus Jar',
  currentAmount,
  targetAmount,
  stepAmount = 50,
  onAddCoin,
}: FillTheJarCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [dropTrigger, setDropTrigger] = useState(0);
  const [showcaseOpen, setShowcaseOpen] = useState(false);

  const variant = useMemo(() => getTimeOfDayJarVariant(), []);
  const pct = Math.max(0, Math.min(1, currentAmount / Math.max(1, targetAmount)));
  const isFull = pct >= 1;

  const handleTap = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDropTrigger((c) => c + 1);
    onAddCoin?.(stepAmount);
  };

  return (
    <>
      <Pressable onPress={handleTap}>
        <View style={[getCozyCardStyle(theme), styles.card]}>
          <FocusJarCanvas
            level={pct}
            variant={variant}
            coinDropTrigger={dropTrigger}
            showStarSticker={isFull}
            width={88}
            height={112}
          />

          <View style={{ flex: 1 }}>
            <View style={styles.topRow}>
              <Text style={styles.kicker}>FILL THE JAR</Text>
              <TouchableOpacity
                style={styles.expandBtn}
                hitSlop={8}
                onPress={() => setShowcaseOpen(true)}
              >
                <Ionicons name="expand-outline" size={14} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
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
        </View>
      </Pressable>

      <FocusJarShowcaseModal
        visible={showcaseOpen}
        initialVariant={variant}
        currentLevel={pct}
        onClose={() => setShowcaseOpen(false)}
        onAddCoin={() => onAddCoin?.(stepAmount)}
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
    },
    stampText: { fontSize: 10, fontWeight: '900', color: theme.primary, letterSpacing: 0.8 },
  });
