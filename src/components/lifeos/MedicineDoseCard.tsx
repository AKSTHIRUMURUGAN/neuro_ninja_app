import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { COZY_TIMING_MICRO } from '../../constants/motion';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyGlassCard } from '../ui/CozyGlassKit';
import {
  formatDosage,
  formatTime12h,
  getDaysSupplyRemaining,
  isDoseSlotOverdue,
} from '../../services/medicine/medicine-service';
import {
  FOOD_TIMING_LABELS,
  MEDICATION_FORM_META,
  type MedicationColorKey,
  type ScheduledDoseSlot,
} from '../../services/medicine/medicine-types';

export function resolveMedColor(theme: NinjaThemeTokens, colorKey: MedicationColorKey): string {
  switch (colorKey) {
    case 'secondary':
      return theme.secondary ?? theme.primary;
    case 'accent':
      return theme.accent;
    case 'warning':
      return theme.warning;
    case 'success':
      return theme.primary;
    case 'danger':
      return theme.danger;
    case 'info':
      return theme.info;
    default:
      return theme.primary;
  }
}

interface MedicineDoseCardProps {
  slot: ScheduledDoseSlot;
  onTake: (slot: ScheduledDoseSlot) => void;
  onSkip: (slot: ScheduledDoseSlot) => void;
  onSnooze: (slot: ScheduledDoseSlot) => void;
  onUndo: (slot: ScheduledDoseSlot) => void;
  onEdit: (slot: ScheduledDoseSlot) => void;
}

export const MedicineDoseCard = memo(function MedicineDoseCard({
  slot,
  onTake,
  onSkip,
  onSnooze,
  onUndo,
  onEdit,
}: MedicineDoseCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const accent = resolveMedColor(theme, slot.medication.colorKey);
  const meta = MEDICATION_FORM_META[slot.medication.form] ?? MEDICATION_FORM_META.other;
  const isTaken = slot.status === 'taken';
  const isSkipped = slot.status === 'skipped';
  const isSnoozed = slot.status === 'snoozed';
  const isOverdue = isDoseSlotOverdue(slot);
  const daysLeft = getDaysSupplyRemaining(slot.medication);

  const triggerBounce = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    scale.value = withTiming(0.97, COZY_TIMING_MICRO, () => {
      scale.value = withTiming(1, COZY_TIMING_MICRO);
    });
  };

  return (
    <Animated.View style={animStyle}>
      <CozyGlassCard
        moduleColor={accent}
        onPress={() => onEdit(slot)}
        style={[
          styles.card,
          isTaken && { opacity: 0.78 },
        ]}
      >
        <View style={styles.topRow}>
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: hexToRgba(accent, theme.isDark ? 0.22 : 0.14),
                borderColor: hexToRgba(accent, 0.35),
              },
            ]}
          >
            <MaterialCommunityIcons name={meta.icon as any} size={22} color={accent} />
          </View>

          <View style={styles.infoCol}>
            <View style={styles.titleRow}>
              <Text style={[styles.medName, isTaken && styles.medNameTaken]} numberOfLines={1}>
                {slot.medication.name}
              </Text>
              {slot.isLowStock && (
                <View style={[styles.stockPill, { backgroundColor: hexToRgba(theme.warning, 0.18) }]}>
                  <Text style={[styles.stockPillText, { color: theme.warning }]}>
                    {daysLeft != null ? `Low · ~${daysLeft}d` : 'Low'}
                  </Text>
                </View>
              )}
              {!slot.isLowStock && daysLeft != null && !isTaken && (
                <View style={[styles.metaChip]}>
                  <Text style={styles.metaChipText}>~{daysLeft}d supply</Text>
                </View>
              )}
            </View>

            <Text style={styles.medMeta} numberOfLines={1}>
              {formatDosage(slot.medication)} · {FOOD_TIMING_LABELS[slot.medication.foodTiming]}
            </Text>

            <View style={styles.chipsRow}>
              {slot.scheduledTime && (
                <View style={styles.metaChip}>
                  <MaterialCommunityIcons name="clock-outline" size={12} color={theme.textSecondary} />
                  <Text style={styles.metaChipText}>{formatTime12h(slot.scheduledTime)}</Text>
                </View>
              )}
              {isTaken && (
                <View style={[styles.statusBadge, { backgroundColor: hexToRgba(theme.primary, 0.16) }]}>
                  <Text style={[styles.statusBadgeText, { color: theme.primary }]}>Taken ✓</Text>
                </View>
              )}
              {isSkipped && (
                <View style={[styles.statusBadge, { backgroundColor: theme.glassChipBg }]}>
                  <Text style={[styles.statusBadgeText, { color: theme.textMuted }]}>Skipped</Text>
                </View>
              )}
              {isSnoozed && (
                <View style={[styles.statusBadge, { backgroundColor: hexToRgba(theme.warning, 0.16) }]}>
                  <Text style={[styles.statusBadgeText, { color: theme.warning }]}>Snoozed 15m</Text>
                </View>
              )}
              {isOverdue && !isSnoozed && (
                <View style={[styles.statusBadge, { backgroundColor: hexToRgba(theme.danger, 0.16) }]}>
                  <Text style={[styles.statusBadgeText, { color: theme.danger }]}>Overdue</Text>
                </View>
              )}
            </View>
          </View>

          {isTaken || isSkipped ? (
            <TouchableOpacity
              style={styles.undoBtn}
              onPress={() => {
                triggerBounce();
                onUndo(slot);
              }}
              hitSlop={8}
            >
              <MaterialCommunityIcons name="undo-variant" size={18} color={theme.textSecondary} />
              <Text style={styles.undoText}>Undo</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.takeBtn,
                {
                  backgroundColor: accent,
                },
              ]}
              onPress={() => {
                triggerBounce();
                onTake(slot);
              }}
              activeOpacity={0.85}
            >
              <MaterialCommunityIcons name="check" size={18} color={theme.primaryText} />
              <Text style={[styles.takeBtnText, { color: theme.primaryText }]}>Take</Text>
            </TouchableOpacity>
          )}
        </View>

        {!isTaken && !isSkipped && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.secondaryAction}
              onPress={() => {
                void Haptics.selectionAsync();
                onSnooze(slot);
              }}
            >
              <MaterialCommunityIcons name="bell-sleep-outline" size={14} color={theme.textSecondary} />
              <Text style={styles.secondaryActionText}>Snooze 15m</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryAction}
              onPress={() => {
                void Haptics.selectionAsync();
                onSkip(slot);
              }}
            >
              <MaterialCommunityIcons name="skip-next-outline" size={14} color={theme.textSecondary} />
              <Text style={styles.secondaryActionText}>Skip gently</Text>
            </TouchableOpacity>
          </View>
        )}
      </CozyGlassCard>
    </Animated.View>
  );
});

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      padding: 14,
      marginBottom: 10,
      gap: 10,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    iconCircle: {
      width: 46,
      height: 46,
      borderRadius: 16,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    infoCol: {
      flex: 1,
      gap: 3,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    medName: {
      color: theme.textPrimary,
      fontSize: 15.5,
      fontWeight: '800',
      flexShrink: 1,
    },
    medNameTaken: {
      textDecorationLine: 'line-through',
      color: theme.textSecondary,
    },
    stockPill: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
    },
    stockPillText: {
      fontSize: 10,
      fontWeight: '800',
    },
    medMeta: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '600',
    },
    chipsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 2,
    },
    metaChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.glassChipBg,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    metaChipText: {
      color: theme.textSecondary,
      fontSize: 11,
      fontWeight: '700',
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: '800',
    },
    takeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
    },
    takeBtnText: {
      fontSize: 13,
      fontWeight: '800',
    },
    undoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    undoText: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 8,
      paddingTop: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.cardBorder,
    },
    secondaryAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
    },
    secondaryActionText: {
      color: theme.textSecondary,
      fontSize: 11.5,
      fontWeight: '700',
    },
  });
