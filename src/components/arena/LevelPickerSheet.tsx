import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  getDailySeed,
  getEloTier,
  getGameProgression,
  getLevelSeed,
  type GameProgressionState,
} from '../../services/games/arena-progression-service';

interface LevelPickerSheetProps {
  visible: boolean;
  slug: string;
  gameTitle: string;
  onClose: () => void;
  onSelectLevel: (opts: { level: number; seed: number; isDaily: boolean }) => void;
}

const LEVELS = Array.from({ length: 30 }, (_, i) => i + 1);

export function LevelPickerSheet({
  visible,
  slug,
  gameTitle,
  onClose,
  onSelectLevel,
}: LevelPickerSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [state, setState] = useState<GameProgressionState | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void getGameProgression(slug).then((st) => {
      if (active) setState(st);
    });
    return () => {
      active = false;
    };
  }, [visible, slug]);

  const unlocked = state?.unlockedLevel ?? 1;
  const elo = state?.elo ?? 1000;
  const tier = getEloTier(elo);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>
                {tier.toUpperCase()} · {elo} ELO
              </Text>
              <Text style={styles.title}>{gameTitle}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.dailyCard}
            activeOpacity={0.86}
            onPress={() => {
              onSelectLevel({ level: 1, seed: getDailySeed(slug), isDaily: true });
              onClose();
            }}
          >
            <View style={styles.dailyIcon}>
              <Ionicons name="sunny-outline" size={20} color="#E09F3E" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.dailyTitle}>Daily Challenge</Text>
              <Text style={styles.dailySub}>
                Shared puzzle seed · {state?.dailyStreak ?? 0}d streak
              </Text>
            </View>
            <View style={styles.playPill}>
              <Text style={styles.playPillText}>Play</Text>
            </View>
          </TouchableOpacity>

          <Text style={styles.sectionLbl}>PROGRESSIVE LEVELS (1–30)</Text>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.grid}>
            {LEVELS.map((lv) => {
              const rec = state?.levels[lv];
              const isUnlocked = lv <= unlocked;
              const stars = rec?.stars ?? 0;
              return (
                <TouchableOpacity
                  key={lv}
                  disabled={!isUnlocked}
                  style={[
                    styles.cell,
                    !isUnlocked && styles.cellLocked,
                    lv === unlocked && styles.cellCurrent,
                  ]}
                  onPress={() => {
                    onSelectLevel({ level: lv, seed: getLevelSeed(slug, lv), isDaily: false });
                    onClose();
                  }}
                >
                  {isUnlocked ? (
                    <>
                      <Text
                        style={[
                          styles.cellNum,
                          lv === unlocked && { color: theme.primary },
                        ]}
                      >
                        {lv}
                      </Text>
                      <View style={styles.starsRow}>
                        {[0, 1, 2].map((i) => (
                          <Ionicons
                            key={i}
                            name={i < stars ? 'star' : 'star-outline'}
                            size={9}
                            color={i < stars ? '#E09F3E' : theme.textMuted}
                          />
                        ))}
                      </View>
                    </>
                  ) : (
                    <Ionicons name="lock-closed-outline" size={16} color={theme.textMuted} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 24,
      maxHeight: '80%',
      gap: 10,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
    },
    header: { flexDirection: 'row', alignItems: 'center' },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dailyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: hexToRgba('#E09F3E', theme.isDark ? 0.16 : 0.12),
      borderRadius: 18,
      borderWidth: 1,
      borderColor: hexToRgba('#E09F3E', 0.38),
      padding: 12,
    },
    dailyIcon: {
      width: 40,
      height: 40,
      borderRadius: 14,
      backgroundColor: hexToRgba('#E09F3E', 0.2),
      alignItems: 'center',
      justifyContent: 'center',
    },
    dailyTitle: { fontSize: 14.5, fontWeight: '800', color: theme.textPrimary },
    dailySub: { fontSize: 11.5, color: theme.textSecondary },
    playPill: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: '#E09F3E',
    },
    playPillText: { fontSize: 12, fontWeight: '900', color: '#FFFFFF' },
    sectionLbl: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingBottom: 20,
    },
    cell: {
      width: '18%',
      aspectRatio: 1,
      borderRadius: 16,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    cellLocked: { opacity: 0.45 },
    cellCurrent: {
      borderColor: theme.primary,
      backgroundColor: theme.primarySoft,
    },
    cellNum: { fontSize: 15, fontWeight: '900', color: theme.textPrimary },
    starsRow: { flexDirection: 'row', gap: 1 },
  });
