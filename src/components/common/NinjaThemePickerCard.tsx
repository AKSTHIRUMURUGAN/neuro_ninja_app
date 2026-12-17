import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '../../context/theme-context';

const QUICK_ACCENTS = [
  '#00E699',
  '#FF5DA2',
  '#FF9E7A',
  '#D8E6A3',
  '#FF7A45',
  '#38BDF8',
  '#F59E0B',
  '#A78BFA',
];

export function NinjaThemePickerCard() {
  const router = useRouter();
  const { theme, themeId, customAccent, presets, setThemeId, setCustomAccent } = useNinjaTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.overline, { color: theme.primary }]}>APPEARANCE & CELEBRATION</Text>
          <Text style={[styles.title, { color: theme.textPrimary }]}>Global App Theme</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Active: {theme.name} · {theme.tagline}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {customAccent ? (
            <TouchableOpacity
              onPress={() => void setCustomAccent(null)}
              style={[styles.resetPill, { borderColor: theme.cardBorder }]}
            >
              <Text style={[styles.resetText, { color: theme.textSecondary }]}>Reset</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={() => router.push('/settings/themes' as any)}
            style={[styles.studioPill, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}
          >
            <Text style={[styles.studioText, { color: theme.primary }]}>All ({presets.length}) →</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.swatchRow}
      >
        {presets.map((preset) => {
          const active = preset.id === themeId;
          return (
            <TouchableOpacity
              key={preset.id}
              activeOpacity={0.85}
              onPress={() => {
                void Haptics.selectionAsync();
                void setThemeId(preset.id);
              }}
              style={[
                styles.swatchCard,
                {
                  backgroundColor: preset.bg,
                  borderColor: active ? theme.primary : preset.cardBorder,
                  borderWidth: active ? 2 : 1,
                },
              ]}
            >
              <View style={[styles.previewStrip, { backgroundColor: preset.surface }]}>
                <View style={[styles.previewDot, { backgroundColor: preset.primary }]} />
                <View style={[styles.previewBar, { backgroundColor: preset.accent }]} />
                {preset.category === 'celebration' ? (
                  <Text style={styles.festBadge}>FEST</Text>
                ) : null}
              </View>
              <Text style={[styles.swatchName, { color: preset.textPrimary }]} numberOfLines={1}>
                {preset.name}
              </Text>
              {active ? (
                <View style={[styles.activeTag, { backgroundColor: theme.primary }]}>
                  <Ionicons name="checkmark" size={11} color={theme.primaryText} />
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.accentRow}>
        <Text style={[styles.accentLabel, { color: theme.textSecondary }]}>Custom Accent</Text>
        <View style={styles.accentDots}>
          {QUICK_ACCENTS.map((hex) => {
            const selected = (customAccent || theme.primary).toLowerCase() === hex.toLowerCase();
            return (
              <TouchableOpacity
                key={hex}
                onPress={() => {
                  void Haptics.selectionAsync();
                  void setCustomAccent(hex);
                }}
                style={[
                  styles.accentDot,
                  { backgroundColor: hex },
                  selected && { borderWidth: 2.5, borderColor: theme.textPrimary },
                ]}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  overline: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  title: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  subtitle: { fontSize: 12, marginTop: 2 },
  resetPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  resetText: { fontSize: 11, fontWeight: '700' },
  studioPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  studioText: { fontSize: 11, fontWeight: '800' },
  swatchRow: { gap: 10, paddingRight: 8 },
  swatchCard: {
    width: 112,
    borderRadius: 14,
    padding: 10,
    gap: 8,
    position: 'relative',
  },
  previewStrip: {
    height: 30,
    borderRadius: 8,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewDot: { width: 12, height: 12, borderRadius: 6 },
  previewBar: { width: 22, height: 6, borderRadius: 3 },
  festBadge: {
    marginLeft: 'auto',
    fontSize: 8.5,
    fontWeight: '900',
    color: '#FBBF24',
  },
  swatchName: { fontSize: 11.5, fontWeight: '800' },
  activeTag: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  accentLabel: { fontSize: 12, fontWeight: '700' },
  accentDots: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accentDot: { width: 22, height: 22, borderRadius: 11 },
});
