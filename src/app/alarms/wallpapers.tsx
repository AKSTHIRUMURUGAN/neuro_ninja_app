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
  ALARM_WALLPAPERS,
  type AlarmWallpaperCategory,
} from '../../components/alarms/alarm-wallpapers';
import {
  getAlarmStudioSelection,
  setAlarmStudioSelection,
} from '../../components/alarms/alarm-studio-draft';
import { AlarmRingPreviewModal } from '../../components/alarms/AlarmRingPreviewModal';
import { previewSound, stopPreviewSound } from '../../services/alarms/alarm-engine';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';

const CATEGORIES: Array<'All' | AlarmWallpaperCategory> = [
  'All',
  'Calm Morning',
  'Nature',
  'Ninja Dojo',
  'Loud & Tactical',
  'Simple',
];

export default function AlarmWallpapersScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const initial = getAlarmStudioSelection();
  const [selectedWallpaperId, setSelectedWallpaperId] = useState(initial.wallpaperId);
  const [pairedSoundId, setPairedSoundId] = useState(initial.soundId);
  const [activeCategory, setActiveCategory] = useState<'All' | AlarmWallpaperCategory>('All');
  const [previewVisible, setPreviewVisible] = useState(false);

  useEffect(() => {
    return () => {
      void stopPreviewSound();
    };
  }, []);

  const filtered =
    activeCategory === 'All'
      ? ALARM_WALLPAPERS
      : ALARM_WALLPAPERS.filter((w) => w.category === activeCategory);

  const handleSelectWallpaper = (id: string, soundId: string) => {
    void Haptics.selectionAsync();
    setSelectedWallpaperId(id);
    setPairedSoundId(soundId);
    void previewSound(soundId, false, initial.volumePercent, initial.gentleWakeSeconds);
  };

  const handleConfirm = () => {
    void stopPreviewSound();
    setAlarmStudioSelection({
      wallpaperId: selectedWallpaperId,
      soundId: pairedSoundId,
    });
    router.back();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            void stopPreviewSound();
            router.back();
          }}
          style={styles.backBtn}
        >
          <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Alarm Wallpapers</Text>
          <Text style={styles.headerSub}>Tap any scene to preview its paired sound</Text>
        </View>
        <TouchableOpacity
          onPress={() => setPreviewVisible(true)}
          style={styles.previewChip}
        >
          <Ionicons name="play-circle" size={16} color={theme.primary} />
          <Text style={styles.previewChipText}>Preview</Text>
        </TouchableOpacity>
      </View>

      {/* Category Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.catScroll}
        contentContainerStyle={styles.catRow}
      >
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
      </ScrollView>

      {/* 2-Column 9:16 Gallery */}
      <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
        {filtered.map((w) => {
          const active = selectedWallpaperId === w.id;
          return (
            <TouchableOpacity
              key={w.id}
              activeOpacity={0.86}
              onPress={() => handleSelectWallpaper(w.id, w.pairedSoundId)}
              style={[
                styles.card,
                { backgroundColor: w.bgColor },
                active && styles.cardActive,
              ]}
            >
              {w.image ? (
                <Image source={w.image} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : null}
              <View style={styles.cardOverlay} />

              {active ? (
                <View style={styles.checkBadge}>
                  <Ionicons name="checkmark" size={14} color="#FFF" />
                </View>
              ) : null}

              <View style={styles.cardFooter}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {w.title}
                </Text>
                <View style={styles.soundBadge}>
                  <Ionicons name="musical-note" size={11} color="#FDE68A" />
                  <Text style={styles.soundBadgeText} numberOfLines={1}>
                    {w.pairedSoundLabel}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Sticky Bottom Bar */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => setPreviewVisible(true)}>
          <Ionicons name="eye-outline" size={18} color={theme.textPrimary} />
          <Text style={styles.secondaryBtnText}>Full Preview</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.primaryBtn} onPress={handleConfirm}>
          <Text style={styles.primaryBtnText}>Use Wallpaper</Text>
        </TouchableOpacity>
      </View>

      <AlarmRingPreviewModal
        visible={previewVisible}
        wallpaperId={selectedWallpaperId}
        soundId={pairedSoundId}
        volumePercent={initial.volumePercent}
        gentleWakeSeconds={initial.gentleWakeSeconds}
        onClose={() => setPreviewVisible(false)}
        onConfirmUse={() => {
          setPreviewVisible(false);
          handleConfirm();
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (t: NinjaThemeTokens) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: t.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 10,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleWrap: { flex: 1 },
    headerTitle: { color: t.textPrimary, fontSize: 18, fontWeight: '800' },
    headerSub: { color: t.textMuted, fontSize: 12, marginTop: 1 },
    previewChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: hexToRgba(t.primary, 0.14),
      borderWidth: 1,
      borderColor: hexToRgba(t.primary, 0.35),
    },
    previewChipText: { color: t.primary, fontSize: 12, fontWeight: '800' },
    catScroll: { flexGrow: 0, flexShrink: 0 },
    catRow: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, alignItems: 'center' },
    catPill: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.cardBorder,
    },
    catPillActive: { backgroundColor: t.primary, borderColor: t.primary },
    catPillText: { color: t.textMuted, fontSize: 12, fontWeight: '700' },
    catPillTextActive: { color: '#FFFFFF' },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 24,
      gap: 12,
    },
    card: {
      width: '48%',
      aspectRatio: 9 / 15,
      borderRadius: 20,
      overflow: 'hidden',
      justifyContent: 'flex-end',
      borderWidth: 2,
      borderColor: 'transparent',
    },
    cardActive: { borderColor: t.primary },
    cardOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(6, 10, 18, 0.25)',
    },
    checkBadge: {
      position: 'absolute',
      top: 10,
      right: 10,
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: t.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardFooter: {
      padding: 12,
      backgroundColor: 'rgba(6, 10, 18, 0.58)',
      gap: 3,
    },
    cardTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
    soundBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    soundBadgeText: { color: '#FDE68A', fontSize: 11, fontWeight: '700', flex: 1 },
    footer: {
      flexDirection: 'row',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: t.cardBorder,
      backgroundColor: t.surface,
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 52,
      paddingHorizontal: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: t.cardBorder,
      backgroundColor: t.bg,
    },
    secondaryBtnText: { color: t.textPrimary, fontSize: 14, fontWeight: '700' },
    primaryBtn: {
      flex: 1,
      height: 52,
      borderRadius: 16,
      backgroundColor: '#EF4444',
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  });
