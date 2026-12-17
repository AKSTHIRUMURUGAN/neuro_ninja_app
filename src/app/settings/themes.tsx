import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '../../context/theme-context';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import { CozyIcon } from '../../components/ui/CozyIcon';
import type { NinjaThemeTokens, ThemePresetId } from '../../constants/theme';

type FilterTab = 'all' | 'light' | 'dark' | 'focus' | 'celebration';

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All (22)' },
  { id: 'light', label: 'Cozy Light' },
  { id: 'dark', label: 'Dark & Glass' },
  { id: 'focus', label: 'Focus' },
  { id: 'celebration', label: 'Celebration' },
];

const RECOMMENDED_IDS: ThemePresetId[] = [
  'cozy_clay_ninja',
  'calm_mind_lavender',
  'focus_deep_violet_dark',
  'premium_black_gold',
  'energy_streak_orange',
  'ink_night_teal',
];

const QUICK_ACCENTS = [
  '#2DD4A8',
  '#8B7CF6',
  '#FF7A45',
  '#F5B544',
  '#FF6B8A',
  '#38BDF8',
  '#4C9A4C',
  '#FF5DA2',
];

export default function ThemeStudioScreen() {
  const { theme, themeId, customAccent, presets, setThemeId, setCustomAccent } = useNinjaTheme();
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/settings' });
  const [filter, setFilter] = useState<FilterTab>('all');

  const filteredPresets = useMemo(() => {
    if (filter === 'all') return presets;
    if (filter === 'light') return presets.filter((p) => p.statusBarStyle === 'dark');
    if (filter === 'dark') return presets.filter((p) => p.statusBarStyle === 'light');
    return presets.filter((p) => p.category === filter);
  }, [filter, presets]);

  const recommendedPresets = useMemo(
    () =>
      RECOMMENDED_IDS.map((id) => presets.find((p) => p.id === id)).filter(
        (p): p is NinjaThemeTokens => Boolean(p)
      ),
    [presets]
  );

  const previewRadius = theme.cardRadius ?? 22;
  const previewBorderWidth = theme.cardBorderWidth ?? 1;
  const previewBtnShadow = theme.buttonShadowColor ?? theme.primaryDark;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.cardBorder }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
          onPress={handleSmartBack}
        >
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.overline, { color: theme.primary }]}>COZY COLOR PSYCHOLOGY</Text>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Theme Studio</Text>
        </View>
        {customAccent ? (
          <TouchableOpacity
            onPress={() => void setCustomAccent(null)}
            style={[styles.resetPill, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
          >
            <Text style={[styles.resetText, { color: theme.textSecondary }]}>Reset Accent</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Live Interactive Preview */}
        <View
          style={[
            styles.previewCard,
            {
              backgroundColor: theme.card,
              borderColor: theme.cardBorder,
              borderWidth: previewBorderWidth,
              borderRadius: previewRadius,
            },
          ]}
        >
          <View style={styles.previewTop}>
            <CozyIcon name="habit" size={44} bare />
            <View style={{ flex: 1 }}>
              <Text style={[styles.previewBadge, { color: theme.primary }]}>
                ACTIVE · {theme.statusBarStyle === 'dark' ? 'LIGHT MODE' : 'DARK MODE'}
              </Text>
              <Text style={[styles.previewTitle, { color: theme.textPrimary }]}>{theme.name}</Text>
              <Text style={[styles.previewSub, { color: theme.textSecondary }]} numberOfLines={1}>
                {theme.feeling || theme.tagline}
              </Text>
            </View>
            <View style={[styles.rewardChip, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.rewardText, { color: theme.reward ?? theme.warning }]}>
                ★ +25 XP
              </Text>
            </View>
          </View>

          {theme.typographyHint ? (
            <Text style={[styles.typoHint, { color: theme.textMuted }]}>
              Type pairing: {theme.typographyHint}
            </Text>
          ) : null}

          <View style={styles.previewBtnRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)}
              style={[
                styles.previewCta,
                {
                  backgroundColor: theme.primary,
                  borderRadius: theme.buttonRadius ?? 999,
                  borderBottomWidth: 4,
                  borderBottomColor: previewBtnShadow,
                },
              ]}
            >
              <Text style={[styles.previewCtaText, { color: theme.primaryText }]}>
                Start Cozy Focus
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recommended Modes Strip */}
        <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>RECOMMENDED BY MODE</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.recRow}
        >
          {recommendedPresets.map((preset) => {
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
                  styles.recCard,
                  {
                    backgroundColor: preset.bg,
                    borderColor: active ? theme.primary : preset.cardBorder,
                    borderWidth: active ? 2 : 1.5,
                  },
                ]}
              >
                <Text style={[styles.recBadge, { color: preset.primary }]} numberOfLines={1}>
                  {preset.recommendedBadge || 'RECOMMENDED'}
                </Text>
                <Text style={[styles.recName, { color: preset.textPrimary }]} numberOfLines={1}>
                  {preset.name}
                </Text>
                <View style={styles.swatchDots}>
                  {[preset.primary, preset.secondary ?? preset.accent, preset.reward ?? preset.warning].map(
                    (c, idx) => (
                      <View key={idx} style={[styles.dotSm, { backgroundColor: c }]} />
                    )
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Category Filter Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setFilter(tab.id);
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.primary : theme.surface,
                    borderColor: active ? theme.primary : theme.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? theme.primaryText : theme.textSecondary },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* All Theme Cards */}
        <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
          ALL PALETTES ({filteredPresets.length})
        </Text>
        <View style={styles.listGap}>
          {filteredPresets.map((preset) => {
            const active = preset.id === themeId;
            const swatches = [
              preset.bg,
              preset.surface,
              preset.primary,
              preset.secondary ?? preset.accent,
              preset.reward ?? preset.warning,
            ];
            return (
              <TouchableOpacity
                key={preset.id}
                activeOpacity={0.88}
                onPress={() => {
                  void Haptics.selectionAsync();
                  void setThemeId(preset.id);
                }}
                style={[
                  styles.themeCard,
                  {
                    backgroundColor: preset.bg,
                    borderColor: active ? theme.primary : preset.cardBorder,
                    borderWidth: active ? 2.5 : 1.5,
                    borderRadius: preset.cardRadius ? Math.min(preset.cardRadius, 24) : 20,
                  },
                ]}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.cardName, { color: preset.textPrimary }]}>
                        {preset.name}
                      </Text>
                      {preset.recommendedBadge ? (
                        <View
                          style={[
                            styles.miniBadge,
                            { backgroundColor: preset.primarySoft },
                          ]}
                        >
                          <Text style={[styles.miniBadgeText, { color: preset.primary }]}>
                            {preset.recommendedBadge}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.cardTagline, { color: preset.textSecondary }]}>
                      {preset.tagline}
                    </Text>
                  </View>

                  {active ? (
                    <View style={[styles.checkCircle, { backgroundColor: preset.primary }]}>
                      <Ionicons name="checkmark" size={16} color={preset.primaryText} />
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.applyPill,
                        { backgroundColor: preset.surface, borderColor: preset.cardBorder },
                      ]}
                    >
                      <Text style={[styles.applyText, { color: preset.textPrimary }]}>Apply</Text>
                    </View>
                  )}
                </View>

                {/* Swatch Bar */}
                <View
                  style={[
                    styles.paletteBar,
                    { backgroundColor: preset.surface, borderColor: preset.cardBorder },
                  ]}
                >
                  <View style={styles.swatchDots}>
                    {swatches.map((hex, i) => (
                      <View
                        key={i}
                        style={[
                          styles.swatchLg,
                          { backgroundColor: hex, borderColor: preset.cardBorder },
                        ]}
                      />
                    ))}
                  </View>
                  {preset.inspiration ? (
                    <Text style={[styles.inspiredText, { color: preset.textMuted }]} numberOfLines={1}>
                      {preset.inspiration}
                    </Text>
                  ) : null}
                </View>

                {preset.bestFor ? (
                  <Text style={[styles.metaLine, { color: preset.textSecondary }]} numberOfLines={1}>
                    Best for: {preset.bestFor}
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Custom Accent Override */}
        <View
          style={[
            styles.accentCard,
            { backgroundColor: theme.card, borderColor: theme.cardBorder },
          ]}
        >
          <Text style={[styles.accentTitle, { color: theme.textPrimary }]}>Custom Primary Accent</Text>
          <Text style={[styles.accentSub, { color: theme.textSecondary }]}>
            Fine-tune buttons &amp; active highlights on top of any theme
          </Text>
          <View style={styles.accentRow}>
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
                    selected && { borderWidth: 3, borderColor: theme.textPrimary },
                  ]}
                />
              );
            })}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overline: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  headerTitle: { fontSize: 20, fontWeight: '900' },
  resetPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  resetText: { fontSize: 11.5, fontWeight: '700' },
  scroll: { padding: 18, gap: 14, paddingBottom: 48 },
  previewCard: {
    padding: 16,
    gap: 12,
  },
  previewTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  previewBadge: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  previewTitle: { fontSize: 17, fontWeight: '900', marginTop: 2 },
  previewSub: { fontSize: 12.5, marginTop: 2 },
  rewardChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  rewardText: { fontSize: 11.5, fontWeight: '900' },
  typoHint: { fontSize: 11.5, fontWeight: '600' },
  previewBtnRow: { flexDirection: 'row' },
  previewCta: {
    flex: 1,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCtaText: { fontSize: 14, fontWeight: '900' },
  sectionTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.9, marginTop: 4 },
  recRow: { gap: 10, paddingRight: 8 },
  recCard: {
    width: 152,
    borderRadius: 18,
    padding: 12,
    gap: 6,
  },
  recBadge: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.6 },
  recName: { fontSize: 13.5, fontWeight: '800' },
  filterRow: { gap: 8, paddingVertical: 4 },
  filterPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterText: { fontSize: 12, fontWeight: '800' },
  listGap: { gap: 12 },
  themeCard: {
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  cardName: { fontSize: 15.5, fontWeight: '900' },
  miniBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  miniBadgeText: { fontSize: 9, fontWeight: '900' },
  cardTagline: { fontSize: 12, marginTop: 2 },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  applyText: { fontSize: 11.5, fontWeight: '800' },
  paletteBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  swatchDots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dotSm: { width: 10, height: 10, borderRadius: 5 },
  swatchLg: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },
  inspiredText: { fontSize: 11, fontWeight: '600', flex: 1, textAlign: 'right' },
  metaLine: { fontSize: 11.5, fontWeight: '600' },
  accentCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 8,
    marginTop: 4,
  },
  accentTitle: { fontSize: 14, fontWeight: '800' },
  accentSub: { fontSize: 12 },
  accentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' },
  accentDot: { width: 28, height: 28, borderRadius: 14 },
});
