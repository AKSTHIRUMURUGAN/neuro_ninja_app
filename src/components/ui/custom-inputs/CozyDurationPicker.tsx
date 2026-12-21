import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

interface CozyDurationPickerProps {
  valueMinutes: number;
  onChange: (minutes: number) => void;
  presets?: number[];
  minMinutes?: number;
  maxMinutes?: number;
  minutesOnly?: boolean;
}

function formatDurationLabel(mins: number): string {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
  }
  return `${mins}m`;
}

export function CozyDurationPicker({
  valueMinutes,
  onChange,
  presets = [15, 25, 30, 45, 60, 90, 120],
  minMinutes = 1,
  maxMinutes = 1439,
  minutesOnly = false,
}: CozyDurationPickerProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const isPreset = presets.includes(valueMinutes);
  const [expanded, setExpanded] = useState(!isPreset);

  const hours = Math.floor(valueMinutes / 60);
  const mins = valueMinutes % 60;

  const commit = (total: number) => {
    const clamped = Math.max(minMinutes, Math.min(maxMinutes, Math.round(total)));
    onChange(clamped);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {presets.map((p) => {
          const active = valueMinutes === p;
          return (
            <TouchableOpacity
              key={p}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                commit(p);
              }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {formatDurationLabel(p)}
              </Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={[styles.chip, (!isPreset || expanded) && styles.chipCustomActive]}
          onPress={() => {
            void Haptics.selectionAsync();
            setExpanded((v) => !v);
          }}
        >
          <Ionicons
            name="options-outline"
            size={13}
            color={!isPreset || expanded ? theme.primary : theme.textSecondary}
          />
          <Text
            style={[
              styles.chipText,
              (!isPreset || expanded) && { color: theme.primary, fontWeight: '800' },
            ]}
          >
            {!isPreset ? formatDurationLabel(valueMinutes) : 'Custom'}
          </Text>
        </TouchableOpacity>
      </View>

      {expanded && (
        <View style={styles.panel}>
          {!minutesOnly && (
            <View style={styles.col}>
              <Text style={styles.colLabel}>HOURS</Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => commit(Math.max(0, hours - 1) * 60 + mins)}
                >
                  <Ionicons name="remove" size={16} color={theme.textPrimary} />
                </TouchableOpacity>
                <TextInput
                  style={styles.numInput}
                  keyboardType="number-pad"
                  value={String(hours)}
                  onChangeText={(t) => {
                    const h = Math.max(0, Math.min(23, parseInt(t.replace(/\D/g, ''), 10) || 0));
                    commit(h * 60 + mins);
                  }}
                />
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => commit(Math.min(23, hours + 1) * 60 + mins)}
                >
                  <Ionicons name="add" size={16} color={theme.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.col}>
            <Text style={styles.colLabel}>MINUTES</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() =>
                  commit(minutesOnly ? valueMinutes - 5 : hours * 60 + Math.max(0, mins - 5))
                }
              >
                <Ionicons name="remove" size={16} color={theme.textPrimary} />
              </TouchableOpacity>
              <TextInput
                style={styles.numInput}
                keyboardType="number-pad"
                value={String(minutesOnly ? valueMinutes : mins)}
                onChangeText={(t) => {
                  const m = parseInt(t.replace(/\D/g, ''), 10) || 0;
                  commit(minutesOnly ? m : hours * 60 + Math.min(59, m));
                }}
              />
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() =>
                  commit(minutesOnly ? valueMinutes + 5 : hours * 60 + Math.min(59, mins + 5))
                }
              >
                <Ionicons name="add" size={16} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: { gap: 8 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipCustomActive: { backgroundColor: theme.primarySoft, borderColor: theme.primary },
    chipText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    chipTextActive: { color: theme.primaryText, fontWeight: '800' },
    panel: {
      flexDirection: 'row',
      gap: 12,
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 10,
    },
    col: { flex: 1, gap: 6, alignItems: 'center' },
    colLabel: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    stepBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    numInput: {
      minWidth: 44,
      textAlign: 'center',
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 10,
      paddingHorizontal: 6,
      paddingVertical: 5,
      fontSize: 14,
      fontWeight: '800',
      color: theme.textPrimary,
    },
  });
