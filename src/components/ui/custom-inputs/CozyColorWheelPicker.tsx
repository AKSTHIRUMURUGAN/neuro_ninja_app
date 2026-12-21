import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

interface CozyColorWheelPickerProps {
  value: string;
  onChange: (hex: string) => void;
  presets?: string[];
}

const DEFAULT_PRESETS = ['#10B981', '#818CF8', '#38BDF8', '#F59E0B', '#EC4899', '#EF4444'];

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) =>
    Math.round(255 * x)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`.toUpperCase();
}

function isValidHex(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(hex.trim());
}

export function CozyColorWheelPicker({
  value,
  onChange,
  presets = DEFAULT_PRESETS,
}: CozyColorWheelPickerProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const isPreset = useMemo(
    () => presets.some((p) => p.toLowerCase() === value.toLowerCase()),
    [presets, value]
  );

  const [expanded, setExpanded] = useState(!isPreset);
  const [hue, setHue] = useState(160);
  const [lightness, setLightness] = useState(52);
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());
  const [trackWidth, setTrackWidth] = useState(260);

  const handleHueTouch = (e: GestureResponderEvent) => {
    const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / Math.max(1, trackWidth)));
    const nextHue = Math.round(ratio * 360);
    setHue(nextHue);
    const nextHex = hslToHex(nextHue, 78, lightness);
    setHexDraft(nextHex);
    onChange(nextHex);
  };

  const handleLightTouch = (e: GestureResponderEvent) => {
    const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / Math.max(1, trackWidth)));
    const nextL = Math.round(24 + ratio * 58);
    setLightness(nextL);
    const nextHex = hslToHex(hue, 78, nextL);
    setHexDraft(nextHex);
    onChange(nextHex);
  };

  const handleHexChange = (txt: string) => {
    const normalized = txt.startsWith('#') ? txt.toUpperCase() : `#${txt.toUpperCase()}`;
    setHexDraft(normalized.slice(0, 7));
    if (isValidHex(normalized)) {
      onChange(normalized);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {presets.map((c) => {
          const active = value.toLowerCase() === c.toLowerCase();
          return (
            <TouchableOpacity
              key={c}
              style={[
                styles.dot,
                { backgroundColor: c },
                active && styles.dotActive,
              ]}
              onPress={() => {
                void Haptics.selectionAsync();
                setHexDraft(c.toUpperCase());
                onChange(c);
              }}
            />
          );
        })}

        <TouchableOpacity
          activeOpacity={0.85}
          style={[
            styles.customBtn,
            (!isPreset || expanded) && {
              borderColor: theme.primary,
              backgroundColor: theme.primarySoft,
            },
          ]}
          onPress={() => {
            void Haptics.selectionAsync();
            setHexDraft(value.toUpperCase());
            setExpanded((v) => !v);
          }}
        >
          <Ionicons
            name="color-palette-outline"
            size={14}
            color={!isPreset || expanded ? theme.primary : theme.textSecondary}
          />
          <Text
            style={[
              styles.customBtnText,
              (!isPreset || expanded) && { color: theme.primary },
            ]}
          >
            Custom
          </Text>
        </TouchableOpacity>
      </View>

      {expanded && (
        <View style={styles.panel}>
          <Text style={styles.panelLabel}>HUE</Text>
          <View
            style={styles.sliderTouch}
            onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={handleHueTouch}
            onResponderMove={handleHueTouch}
          >
            <Svg width="100%" height={20}>
              <Defs>
                <LinearGradient id="nnHueGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#FF3B30" />
                  <Stop offset="17%" stopColor="#FF9500" />
                  <Stop offset="33%" stopColor="#FFCC00" />
                  <Stop offset="50%" stopColor="#34C759" />
                  <Stop offset="67%" stopColor="#00C7BE" />
                  <Stop offset="83%" stopColor="#5856D6" />
                  <Stop offset="100%" stopColor="#FF2D55" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="20" rx="10" fill="url(#nnHueGrad)" />
            </Svg>
            <View
              style={[
                styles.thumb,
                { left: `${(hue / 360) * 100}%`, backgroundColor: hslToHex(hue, 80, 50) },
              ]}
            />
          </View>

          <Text style={styles.panelLabel}>BRIGHTNESS</Text>
          <View
            style={styles.sliderTouch}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={handleLightTouch}
            onResponderMove={handleLightTouch}
          >
            <Svg width="100%" height={18}>
              <Defs>
                <LinearGradient id="nnLightGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor={hslToHex(hue, 78, 22)} />
                  <Stop offset="50%" stopColor={hslToHex(hue, 78, 52)} />
                  <Stop offset="100%" stopColor={hslToHex(hue, 78, 84)} />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="18" rx="9" fill="url(#nnLightGrad)" />
            </Svg>
            <View
              style={[
                styles.thumb,
                {
                  left: `${Math.max(0, Math.min(100, ((lightness - 24) / 58) * 100))}%`,
                  backgroundColor: value,
                },
              ]}
            />
          </View>

          <View style={styles.hexRow}>
            <View style={[styles.previewRing, { backgroundColor: value }]} />
            <TextInput
              style={styles.hexInput}
              value={hexDraft}
              onChangeText={handleHexChange}
              placeholder="#10B981"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="characters"
              maxLength={7}
            />
            <Text style={styles.hexHint}>
              {isValidHex(hexDraft) ? 'Valid Hex' : 'Enter #RRGGBB'}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: { gap: 10 },
    row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
    dot: { width: 28, height: 28, borderRadius: 14 },
    dotActive: {
      borderWidth: 3,
      borderColor: theme.textPrimary,
      transform: [{ scale: 1.08 }],
    },
    customBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    customBtnText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    panel: {
      backgroundColor: theme.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
      gap: 8,
    },
    panelLabel: {
      fontSize: 9.5,
      fontWeight: '800',
      letterSpacing: 1,
      color: theme.textMuted,
    },
    sliderTouch: {
      justifyContent: 'center',
      height: 26,
      position: 'relative',
    },
    thumb: {
      position: 'absolute',
      width: 22,
      height: 22,
      borderRadius: 11,
      marginLeft: -11,
      borderWidth: 2.5,
      borderColor: '#FFFFFF',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 4,
    },
    hexRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 4,
    },
    previewRing: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 2,
      borderColor: hexToRgba(theme.textPrimary, 0.2),
    },
    hexInput: {
      width: 108,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 6,
      color: theme.textPrimary,
      fontSize: 13,
      fontWeight: '800',
      letterSpacing: 0.6,
    },
    hexHint: {
      fontSize: 11,
      color: theme.textMuted,
      fontWeight: '600',
    },
  });
