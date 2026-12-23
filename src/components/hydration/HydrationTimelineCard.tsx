import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FLUID_TYPES, type WaterEntry } from '../../services/body/body-types';
import { useNinjaTheme } from '../../context/theme-context';

interface HydrationTimelineCardProps {
  entries: WaterEntry[];
  onDelete: (entryId: string) => void;
}

export function HydrationTimelineCard({ entries, onDelete }: HydrationTimelineCardProps) {
  const { theme } = useNinjaTheme();
  const isDark = theme.isDark;
  const cardBg = isDark ? theme.glassSurface ?? theme.card : '#FFFFFF';
  const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
  const ink = isDark ? theme.textPrimary : '#4A3B52';
  const muted = isDark ? theme.textSecondary : '#6B5B73';

  const recent = [...entries].reverse().slice(0, 8);

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
      <Text style={[styles.title, { color: ink }]}>Today&apos;s Drinks ({entries.length})</Text>
      {recent.length === 0 ? (
        <Text style={[styles.empty, { color: muted }]}>
          Tap +250ml, +500ml, or Custom above to start today&apos;s hydration timeline.
        </Text>
      ) : (
        <View style={{ gap: 7 }}>
          {recent.map((e, revIdx) => {
            const origIndex = entries.length - 1 - revIdx;
            const meta = FLUID_TYPES[e.fluidType ?? 'water'] ?? FLUID_TYPES.water;
            const timeStr = e.time ?? '';
            const eff = Math.round(e.amountMl * (meta.multiplier ?? 1));
            return (
              <View
                key={`${e.time}_${origIndex}`}
                style={[
                  styles.row,
                  {
                    backgroundColor: isDark ? theme.surface : '#FFF8F0',
                    borderColor: borderCol,
                  },
                ]}
              >
                <Text style={styles.emoji}>{meta.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: ink }]}>
                    {meta.label} · {e.amountMl}ml
                  </Text>
                  <Text style={[styles.rowSub, { color: muted }]}>
                    {timeStr}
                    {eff !== e.amountMl ? ` · Effective ${eff}ml (${meta.multiplier}x)` : ''}
                  </Text>
                </View>
                <TouchableOpacity
                  hitSlop={8}
                  onPress={() => onDelete(e.time)}
                  style={styles.delBtn}
                >
                  <Ionicons name="trash-outline" size={16} color="#E15B64" />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 15.5, fontWeight: '800' },
  empty: { fontSize: 12, fontStyle: 'italic' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  emoji: { fontSize: 18 },
  rowTitle: { fontSize: 13, fontWeight: '800' },
  rowSub: { fontSize: 11 },
  delBtn: { padding: 4 },
});
