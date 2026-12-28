import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import {
  FOCUS_VISUAL_THEMES,
  type FocusThemeCategory,
  type FocusThemeId,
} from '../../constants/focus-themes';
import {
  getFocusEngineConfig,
  saveFocusEngineConfig,
} from '../../services/focus/focus-settings-service';
import { focusAudioEngine } from '../../services/audio/focus-audio-engine';
import type { AudioVaultTrack } from '../../services/audio/audio-vault-engine';
import { FocusPreviewModal } from '../../components/focus/FocusPreviewModal';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';

const CATEGORIES: ('All' | FocusThemeCategory)[] = [
  'All',
  'Nature',
  'Cozy',
  'Dojo',
  'Minimal',
];

export default function FocusThemesScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [selectedThemeId, setSelectedThemeId] = useState<FocusThemeId>('aurora');
  const [activeCategory, setActiveCategory] = useState<'All' | FocusThemeCategory>('All');
  const [previewVisible, setPreviewVisible] = useState(false);
  const [activeTrack, setActiveTrack] = useState<AudioVaultTrack | null>(
    () => focusAudioEngine.getSnapshot().activeTrack
  );

  useEffect(() => {
    void getFocusEngineConfig().then((cfg) => {
      setSelectedThemeId(cfg.themeId);
    });
    void focusAudioEngine.ensureLoaded().then((t) => {
      if (t) setActiveTrack(t);
    });
  }, []);

  const filtered =
    activeCategory === 'All'
      ? FOCUS_VISUAL_THEMES
      : FOCUS_VISUAL_THEMES.filter((t) => t.category === activeCategory);

  const handleSelectTheme = (id: FocusThemeId) => {
    void Haptics.selectionAsync();
    setSelectedThemeId(id);
  };

  const handleConfirm = async () => {
    await saveFocusEngineConfig({ themeId: selectedThemeId });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Focus Themes</Text>
          <Text style={styles.headerSub}>Tap any scene to select, Preview to test live</Text>
        </View>
        <TouchableOpacity onPress={() => setPreviewVisible(true)} style={styles.previewChip}>
          <Ionicons name="play-circle" size={16} color={theme.primary} />
          <Text style={styles.previewChipText}>Preview</Text>
        </TouchableOpacity>
      </View>

      {/* Category Filter Pills (wrapped so chips never squeeze) */}
      <View style={styles.catRow}>
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat;
          return (
            <TouchableOpacity
              key={cat}
              onPress={() => setActiveCategory(cat)}
              style={[styles.catPill, active && styles.catPillActive]}
            >
              <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                {cat}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 2-Column 9:16 Scene Gallery */}
      <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
        {filtered.map((item) => {
          const active = selectedThemeId === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.86}
              onPress={() => handleSelectTheme(item.id)}
              style={[
                styles.card,
                { backgroundColor: item.bgColor },
                active && { borderColor: item.accent, borderWidth: 2.5 },
              ]}
            >
              {item.image ? (
                <Image
                  source={item.image}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : null}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: item.overlayColor }]} />

              <View style={styles.cardInner}>
                {/* Top Category & Checkmark */}
                <View style={styles.cardTop}>
                  <View style={styles.catBadge}>
                    <Text style={styles.catBadgeText}>{item.category}</Text>
                  </View>
                  {active ? (
                    <View style={[styles.checkCircle, { backgroundColor: item.accent }]}>
                      <Ionicons name="checkmark" size={14} color="#071014" />
                    </View>
                  ) : null}
                </View>

                {/* Center Mini Timer Ring */}
                <View
                  style={[
                    styles.miniRing,
                    {
                      borderColor: item.accent,
                      backgroundColor: item.surfaceTint,
                    },
                  ]}
                >
                  <Text style={[styles.miniTime, { color: item.textPrimary }]}>25:00</Text>
                </View>

                {/* Bottom Title & Tagline */}
                <View style={styles.cardFooter}>
                  <Text style={[styles.cardTitle, { color: item.textPrimary }]} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text style={[styles.cardTagline, { color: item.textMuted }]} numberOfLines={1}>
                    {item.tagline}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Bottom Confirm Bar */}
      <View style={styles.footer}>
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => void handleConfirm()}
          style={styles.saveBtn}
        >
          <Ionicons name="sparkles" size={18} color={theme.bg} />
          <Text style={styles.saveBtnText}>Use Theme</Text>
        </TouchableOpacity>
      </View>

      <FocusPreviewModal
        visible={previewVisible}
        themeId={selectedThemeId}
        track={activeTrack}
        confirmLabel="Use This Theme"
        onClose={() => setPreviewVisible(false)}
        onConfirmUse={() => {
          setPreviewVisible(false);
          void handleConfirm();
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleWrap: { flex: 1, minWidth: 0 },
    headerTitle: { fontSize: 18, fontWeight: '800', color: theme.textPrimary },
    headerSub: { fontSize: 12, fontWeight: '600', color: theme.textMuted },
    previewChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, 0.14),
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.32),
    },
    previewChipText: { fontSize: 12, fontWeight: '800', color: theme.primary },
    catRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    catPill: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    catPillActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    catPillText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    catPillTextActive: { color: theme.bg, fontWeight: '800' },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 100,
      gap: 12,
    },
    card: {
      width: '48%',
      aspectRatio: 9 / 14,
      borderRadius: 20,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    cardInner: {
      flex: 1,
      justifyContent: 'space-between',
      padding: 12,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    catBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: 'rgba(0,0,0,0.42)',
    },
    catBadgeText: { fontSize: 10, fontWeight: '700', color: '#F8FAFC' },
    checkCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    miniRing: {
      alignSelf: 'center',
      width: 82,
      height: 82,
      borderRadius: 41,
      borderWidth: 3,
      alignItems: 'center',
      justifyContent: 'center',
    },
    miniTime: {
      fontSize: 16,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
    },
    cardFooter: {
      padding: 8,
      borderRadius: 12,
      backgroundColor: 'rgba(0,0,0,0.38)',
      gap: 2,
    },
    cardTitle: { fontSize: 14, fontWeight: '800' },
    cardTagline: { fontSize: 11, fontWeight: '600' },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      padding: 16,
      backgroundColor: theme.bg,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
    },
    saveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 15,
      borderRadius: 16,
      backgroundColor: theme.primary,
    },
    saveBtnText: { fontSize: 15, fontWeight: '800', color: theme.bg },
  });
