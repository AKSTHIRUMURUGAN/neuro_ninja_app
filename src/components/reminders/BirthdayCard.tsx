import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyGlassCard } from '../ui/CozyGlassKit';
import { CozyIcon } from '../ui/CozyIcon';
import {
  formatBirthdayDate,
  getDaysUntilBirthday,
  getTurningAge,
  RELATIONSHIP_LABELS,
  type BirthdayColorKey,
  type BirthdayEntry,
} from '../../services/reminders/birthday-service';

export function resolveBirthdayColor(theme: NinjaThemeTokens, key: BirthdayColorKey): string {
  switch (key) {
    case 'secondary':
      return theme.secondary ?? theme.primary;
    case 'accent':
      return theme.accent;
    case 'warning':
      return theme.warning;
    case 'info':
      return theme.info;
    case 'danger':
      return theme.danger;
    default:
      return theme.primary;
  }
}

interface BirthdayCardProps {
  entry: BirthdayEntry;
  onPress: (entry: BirthdayEntry) => void;
  onToggleMidnight: (entry: BirthdayEntry) => void;
  onWish: (entry: BirthdayEntry) => void;
}

export const BirthdayCard = memo(function BirthdayCard({
  entry,
  onPress,
  onToggleMidnight,
  onWish,
}: BirthdayCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const days = getDaysUntilBirthday(entry.birthMonth, entry.birthDay);
  const age = getTurningAge(entry.birthYear, entry.birthMonth, entry.birthDay);
  const accent = resolveBirthdayColor(theme, entry.colorKey);
  const isToday = days === 0;
  const isTomorrow = days === 1;
  const badgeText = isToday ? 'TODAY 🎉' : isTomorrow ? '1d left' : `${days}d`;

  return (
    <CozyGlassCard
      moduleColor={accent}
      onPress={() => onPress(entry)}
      style={[
        styles.card,
        isToday && {
          borderColor: accent,
          borderWidth: 1.5,
        },
      ]}
    >
      <View style={styles.row}>
        <View
          style={[
            styles.avatar,
            { backgroundColor: hexToRgba(accent, theme.isDark ? 0.22 : 0.14) },
          ]}
        >
          {isToday || isTomorrow ? (
            <CozyIcon name="birthday" size={34} bare />
          ) : (
            <Text style={[styles.initial, { color: accent }]}>
              {entry.name.trim().charAt(0).toUpperCase() || '🎂'}
            </Text>
          )}
        </View>

        <View style={styles.info}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {entry.name}
            </Text>
            <View
              style={[
                styles.countdownPill,
                {
                  backgroundColor: isToday
                    ? accent
                    : isTomorrow
                      ? hexToRgba(theme.warning, 0.2)
                      : theme.glassChipBg,
                },
              ]}
            >
              <Text
                style={[
                  styles.countdownText,
                  {
                    color: isToday
                      ? theme.primaryText
                      : isTomorrow
                        ? theme.warning
                        : theme.textSecondary,
                  },
                ]}
              >
                {badgeText}
              </Text>
            </View>
          </View>

          <Text style={styles.meta} numberOfLines={1}>
            {formatBirthdayDate(entry.birthMonth, entry.birthDay)}
            {age != null && age > 0 ? ` · Turns ${age}` : ''} ·{' '}
            {RELATIONSHIP_LABELS[entry.relationship]}
          </Text>

          {entry.giftIdea ? (
            <Text style={styles.gift} numberOfLines={1}>
              🎁 {entry.giftIdea}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[
            styles.actionPill,
            entry.midnightAlarmEnabled && {
              backgroundColor: theme.primarySoft,
              borderColor: theme.primary,
            },
          ]}
          onPress={() => {
            void Haptics.selectionAsync();
            onToggleMidnight(entry);
          }}
        >
          <MaterialCommunityIcons
            name={entry.midnightAlarmEnabled ? 'alarm-check' : 'alarm-plus'}
            size={14}
            color={entry.midnightAlarmEnabled ? theme.primary : theme.textSecondary}
          />
          <Text
            style={[
              styles.actionText,
              entry.midnightAlarmEnabled && { color: theme.primary, fontWeight: '800' },
            ]}
          >
            {entry.midnightAlarmEnabled ? '12 AM Alarm ON' : 'Set 12 AM Alarm'}
          </Text>
        </TouchableOpacity>

        {isToday && (
          <TouchableOpacity
            style={[styles.wishBtn, { backgroundColor: accent }]}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onWish(entry);
            }}
          >
            <MaterialCommunityIcons name="send-outline" size={14} color={theme.primaryText} />
            <Text style={[styles.wishText, { color: theme.primaryText }]}>Send Wish</Text>
          </TouchableOpacity>
        )}
      </View>
    </CozyGlassCard>
  );
});

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      padding: 14,
      marginBottom: 10,
      gap: 10,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initial: {
      fontSize: 20,
      fontWeight: '900',
    },
    info: {
      flex: 1,
      gap: 3,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    name: {
      color: theme.textPrimary,
      fontSize: 15.5,
      fontWeight: '800',
      flex: 1,
    },
    countdownPill: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
    },
    countdownText: {
      fontSize: 11,
      fontWeight: '800',
    },
    meta: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '600',
    },
    gift: {
      color: theme.textMuted,
      fontSize: 11.5,
      fontWeight: '600',
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.cardBorder,
      gap: 8,
    },
    actionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    actionText: {
      color: theme.textSecondary,
      fontSize: 11.5,
      fontWeight: '700',
    },
    wishBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
    },
    wishText: {
      fontSize: 12,
      fontWeight: '800',
    },
  });
