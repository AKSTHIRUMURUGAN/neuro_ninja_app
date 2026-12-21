import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

interface CozyAlertLeadPickerProps {
  valueMinutes: number; // -1 = Off, 0 = At start, >0 = minutes before
  onChange: (minutes: number) => void;
  presets?: { label: string; value: number }[];
}

const DEFAULT_PRESETS = [
  { label: 'Off', value: -1 },
  { label: 'At Start', value: 0 },
  { label: '5m', value: 5 },
  { label: '10m', value: 10 },
  { label: '30m', value: 30 },
];

export function CozyAlertLeadPicker({
  valueMinutes,
  onChange,
  presets = DEFAULT_PRESETS,
}: CozyAlertLeadPickerProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const isPreset = presets.some((p) => p.value === valueMinutes);
  const [expanded, setExpanded] = useState(!isPreset && valueMinutes > 0);
  const [draft, setDraft] = useState(valueMinutes > 0 ? String(valueMinutes) : '15');

  const applyCustom = () => {
    const parsed = parseInt(draft.replace(/\D/g, ''), 10);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(1, Math.min(1440, parsed));
    setDraft(String(clamped));
    onChange(clamped);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {presets.map((p) => {
          const active = valueMinutes === p.value;
          return (
            <TouchableOpacity
              key={p.value}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                onChange(p.value);
              }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{p.label}</Text>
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
            name="notifications-outline"
            size={13}
            color={!isPreset || expanded ? theme.primary : theme.textSecondary}
          />
          <Text
            style={[
              styles.chipText,
              (!isPreset || expanded) && { color: theme.primary, fontWeight: '800' },
            ]}
          >
            {!isPreset && valueMinutes > 0 ? `${valueMinutes}m before` : 'Custom'}
          </Text>
        </TouchableOpacity>
      </View>

      {expanded && (
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            value={draft}
            onChangeText={setDraft}
            placeholder="Minutes before (e.g. 7)"
            placeholderTextColor={theme.textMuted}
            returnKeyType="done"
            onSubmitEditing={applyCustom}
          />
          <Text style={styles.unitText}>min before</Text>
          <TouchableOpacity style={styles.okBtn} onPress={applyCustom}>
            <Ionicons name="checkmark" size={18} color={theme.primaryText} />
          </TouchableOpacity>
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
    inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    input: {
      width: 96,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 7,
      fontSize: 13.5,
      fontWeight: '800',
      color: theme.textPrimary,
      textAlign: 'center',
    },
    unitText: { fontSize: 12.5, fontWeight: '600', color: theme.textSecondary, flex: 1 },
    okBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
