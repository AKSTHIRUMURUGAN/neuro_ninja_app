import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  BUCKET_CATEGORY_META,
  type BucketListItem,
} from '../../services/bucket-list/bucket-list-service';

interface BucketItemCardProps {
  item: BucketListItem;
  onPress: () => void;
  onQuickAchieve: () => void;
}

const STATUS_LABEL: Record<BucketListItem['status'], string> = {
  dream: 'Dream',
  planned: 'Planned',
  'in-progress': 'Active',
  achieved: 'Achieved',
};

export function BucketItemCard({
  item,
  onPress,
  onQuickAchieve,
}: BucketItemCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const meta = BUCKET_CATEGORY_META[item.category];
  const doneCount = item.milestones.filter((m) => m.done).length;
  const isAchieved = item.status === 'achieved';

  return (
    <TouchableOpacity
      style={[
        styles.card,
        isAchieved && { borderColor: hexToRgba(meta.color, 0.4) },
      ]}
      activeOpacity={0.86}
      onPress={onPress}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: hexToRgba(meta.color, theme.isDark ? 0.2 : 0.12) },
          ]}
        >
          <Ionicons name={meta.icon as any} size={18} color={meta.color} />
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.badgeRow}>
            <Text style={[styles.catLabel, { color: meta.color }]}>
              {meta.label.toUpperCase()}
            </Text>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: isAchieved
                    ? hexToRgba('#10B981', theme.isDark ? 0.24 : 0.14)
                    : hexToRgba(theme.textMuted, theme.isDark ? 0.2 : 0.12),
                },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  { color: isAchieved ? '#10B981' : theme.textSecondary },
                ]}
              >
                {STATUS_LABEL[item.status]}
              </Text>
            </View>
            {item.priority === 'dream' && (
              <Ionicons name="sparkles" size={11} color="#F59E0B" />
            )}
          </View>

          <Text
            style={[
              styles.title,
              isAchieved && { textDecorationLine: 'line-through', opacity: 0.72 },
            ]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          {item.description ? (
            <Text style={styles.desc} numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
        </View>

        {!isAchieved ? (
          <TouchableOpacity
            style={styles.checkBtn}
            onPress={onQuickAchieve}
            hitSlop={8}
          >
            <Ionicons name="checkmark-circle-outline" size={22} color={theme.textMuted} />
          </TouchableOpacity>
        ) : (
          <Ionicons name="checkmark-circle" size={22} color="#10B981" />
        )}
      </View>

      {(item.location || item.estimatedCost || item.targetDate) && (
        <View style={styles.metaRow}>
          {item.location ? (
            <View style={styles.metaChip}>
              <Ionicons name="location-outline" size={11} color={theme.textMuted} />
              <Text style={styles.metaText} numberOfLines={1}>
                {item.location}
              </Text>
            </View>
          ) : null}
          {item.estimatedCost ? (
            <View style={styles.metaChip}>
              <Ionicons name="cash-outline" size={11} color={theme.textMuted} />
              <Text style={styles.metaText}>{item.estimatedCost}</Text>
            </View>
          ) : null}
          {item.targetDate ? (
            <View style={styles.metaChip}>
              <Ionicons name="calendar-outline" size={11} color={theme.textMuted} />
              <Text style={styles.metaText}>{item.targetDate}</Text>
            </View>
          ) : null}
        </View>
      )}

      {item.milestones.length > 0 && (
        <View style={styles.progressWrap}>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${Math.min(100, item.progress)}%`, backgroundColor: meta.color },
              ]}
            />
          </View>
          <Text style={styles.stepCount}>
            {doneCount}/{item.milestones.length}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 10,
    },
    topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
    iconCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    catLabel: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.9 },
    statusPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    statusText: { fontSize: 9.5, fontWeight: '800' },
    title: { fontSize: 15.5, fontWeight: '800', color: theme.textPrimary },
    desc: { fontSize: 12.5, color: theme.textMuted, lineHeight: 17 },
    checkBtn: { padding: 2 },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    metaChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    metaText: { fontSize: 11, fontWeight: '600', color: theme.textSecondary },
    progressWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    track: {
      flex: 1,
      height: 6,
      borderRadius: 3,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    fill: { height: '100%', borderRadius: 3 },
    stepCount: { fontSize: 11, fontWeight: '800', color: theme.textSecondary },
  });
