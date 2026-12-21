import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export interface ChipOption {
  value: string;
  label: string;
  icon?: string;
  color?: string;
}

interface CozyCustomChipPickerProps {
  value: string;
  onChange: (value: string) => void;
  options: ChipOption[];
  placeholder?: string;
  numeric?: boolean;
  customLabel?: string;
}

export function CozyCustomChipPicker({
  value,
  onChange,
  options,
  placeholder = 'Type custom...',
  numeric = false,
  customLabel = '+ Custom',
}: CozyCustomChipPickerProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const isPreset = options.some((o) => o.value.toLowerCase() === value.toLowerCase());
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const handleConfirm = () => {
    const clean = draft.trim();
    if (!clean) {
      setAdding(false);
      return;
    }
    void Haptics.selectionAsync();
    onChange(clean);
    setDraft('');
    setAdding(false);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {options.map((opt) => {
          const active = value.toLowerCase() === opt.value.toLowerCase();
          return (
            <TouchableOpacity
              key={opt.value}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                onChange(opt.value);
              }}
            >
              {opt.icon ? (
                <Ionicons
                  name={opt.icon as any}
                  size={13}
                  color={active ? theme.primaryText : opt.color ?? theme.textSecondary}
                />
              ) : null}
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}

        {!isPreset && value ? (
          <TouchableOpacity
            style={[styles.chip, styles.chipActive]}
            onPress={() => {
              setDraft(value);
              setAdding(true);
            }}
          >
            <Text style={[styles.chipText, styles.chipTextActive]}>{value}</Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          style={styles.customPill}
          onPress={() => {
            void Haptics.selectionAsync();
            setAdding((v) => !v);
          }}
        >
          <Text style={styles.customPillText}>{customLabel}</Text>
        </TouchableOpacity>
      </View>

      {adding && (
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={placeholder}
            placeholderTextColor={theme.textMuted}
            keyboardType={numeric ? 'number-pad' : 'default'}
            returnKeyType="done"
            onSubmitEditing={handleConfirm}
            autoFocus
          />
          <TouchableOpacity style={styles.okBtn} onPress={handleConfirm}>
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
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    chipTextActive: { color: theme.primaryText, fontWeight: '800' },
    customPill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.primary,
    },
    customPillText: { fontSize: 12, fontWeight: '800', color: theme.primary },
    inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    input: {
      flex: 1,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 8,
      color: theme.textPrimary,
      fontSize: 13,
      fontWeight: '600',
    },
    okBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
