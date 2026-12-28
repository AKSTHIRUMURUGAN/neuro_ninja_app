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
  ALARM_SOUNDS,
  type AlarmSoundCategory,
  previewSound,
  stopPreviewSound,
} from '../../services/alarms/alarm-engine';
import { getAlarmWallpaper } from '../../components/alarms/alarm-wallpapers';
import {
  getAlarmStudioSelection,
  setAlarmStudioSelection,
} from '../../components/alarms/alarm-studio-draft';
import { AlarmRingPreviewModal } from '../../components/alarms/AlarmRingPreviewModal';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';

const SOUND_CATEGORIES: Array<'All' | AlarmSoundCategory> = [
  'All',
  'Calm & Zen',
  'Nature',
  'Ninja Dojo',
  'Loud & Tactical',
];

const VOLUMES = [40, 65, 85, 100];
const GENTLE_OPTIONS = [0, 15, 30, 60];

export default function AlarmSoundsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const initial = getAlarmStudioSelection();
  const [selectedSoundId, setSelectedSoundId] = useState(initial.soundId);
  const [volumePercent, setVolumePercent] = useState(initial.volumePercent);
  const [gentleWakeSeconds, setGentleWakeSeconds] = useState(initial.gentleWakeSeconds);
  const [activeCategory, setActiveCategory] = useState<'All' | AlarmSoundCategory>('All');
  const [previewVisible, setPreviewVisible] = useState(false);

  const wallpaper = getAlarmWallpaper(initial.wallpaperId);
  const activeSound = ALARM_SOUNDS.find((s) => s.id === selectedSoundId) || ALARM_SOUNDS[0];

  useEffect(() => {
    return () => {
      void stopPreviewSound();
    };
  }, []);

  const filtered =
    activeCategory === 'All'
      ? ALARM_SOUNDS
      : ALARM_SOUNDS.filter((s) => s.category === activeCategory);

  const handleSelectSound = (soundId: string) => {
    void Haptics.selectionAsync();
    setSelectedSoundId(soundId);
    void previewSound(soundId, false, volumePercent, gentleWakeSeconds);
  };

  const handleSave = () => {
    void stopPreviewSound();
    setAlarmStudioSelection({
      soundId: selectedSoundId,
      volumePercent,
      gentleWakeSeconds,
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
          <Text style={styles.headerTitle}>Alarm Sounds</Text>
          <Text style={styles.headerSub}>{ALARM_SOUNDS.length} curated wake tones</Text>
        </View>
        <TouchableOpacity onPress={() => setPreviewVisible(true)} style={styles.previewChip}>
          <Ionicons name="play-circle" size={16} color={theme.primary} />
          <Text style={styles.previewChipText}>Preview</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Currently Using Card */}
        <Text style={styles.sectionLabel}>CURRENTLY USING</Text>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => void previewSound(selectedSoundId, false, volumePercent, gentleWakeSeconds)}
          style={styles.usingCard}
        >
          <View style={styles.radioDotActive}>
            <View style={styles.radioDotInner} />
          </View>
          <View style={styles.usingInfo}>
            <Text style={styles.usingTitle}>{activeSound.name}</Text>
            <Text style={styles.usingSub}>
              {activeSound.description} · Tap to replay
            </Text>
          </View>
          <View style={[styles.thumbWrap, { backgroundColor: wallpaper.bgColor }]}>
            {wallpaper.image ? (
              <Image source={wallpaper.image} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : null}
          </View>
        </TouchableOpacity>

        {/* Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRow}
        >
          {SOUND_CATEGORIES.map((cat) => {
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

        {/* Sound List */}
        <View style={styles.listCard}>
          {filtered.map((s, idx) => {
            const active = s.id === selectedSoundId;
            return (
              <TouchableOpacity
                key={s.id}
                onPress={() => handleSelectSound(s.id)}
                style={[styles.soundRow, idx > 0 && styles.soundRowBorder]}
              >
                <View style={active ? styles.radioDotActive : styles.radioDot}>
                  {active ? <View style={styles.radioDotInner} /> : null}
                </View>
                <View style={styles.soundInfo}>
                  <Text style={styles.soundTitle}>{s.name}</Text>
                  <Text style={styles.soundDesc}>{s.description}</Text>
                </View>
                <View
                  style={[
                    styles.intensityPill,
                    s.intensity === 'Loud' && styles.intensityLoud,
                  ]}
                >
                  <Text
                    style={[
                      styles.intensityText,
                      s.intensity === 'Loud' && styles.intensityLoudText,
                    ]}
                  >
                    {s.intensity}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Volume & Gentle Wake Controls */}
        <View style={styles.controlsCard}>
          <Text style={styles.controlTitle}>Alarm Volume</Text>
          <View style={styles.chipRow}>
            {VOLUMES.map((v) => (
              <TouchableOpacity
                key={v}
                onPress={() => {
                  setVolumePercent(v);
                  void previewSound(selectedSoundId, false, v, gentleWakeSeconds);
                }}
                style={[styles.smallChip, volumePercent === v && styles.smallChipActive]}
              >
                <Text
                  style={[
                    styles.smallChipText,
                    volumePercent === v && styles.smallChipTextActive,
                  ]}
                >
                  {v}%
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.controlTitle, { marginTop: 12 }]}>Gentle Wake Fade-In</Text>
          <View style={styles.chipRow}>
            {GENTLE_OPTIONS.map((sec) => (
              <TouchableOpacity
                key={sec}
                onPress={() => setGentleWakeSeconds(sec)}
                style={[styles.smallChip, gentleWakeSeconds === sec && styles.smallChipActive]}
              >
                <Text
                  style={[
                    styles.smallChipText,
                    gentleWakeSeconds === sec && styles.smallChipTextActive,
                  ]}
                >
                  {sec === 0 ? 'Instant' : `${sec}s`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom CTA */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => setPreviewVisible(true)}>
          <Ionicons name="eye-outline" size={18} color={theme.textPrimary} />
          <Text style={styles.secondaryBtnText}>Full Preview</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.primaryBtn} onPress={handleSave}>
          <Text style={styles.primaryBtnText}>Use Sound</Text>
        </TouchableOpacity>
      </View>

      <AlarmRingPreviewModal
        visible={previewVisible}
        wallpaperId={initial.wallpaperId}
        soundId={selectedSoundId}
        volumePercent={volumePercent}
        gentleWakeSeconds={gentleWakeSeconds}
        onClose={() => setPreviewVisible(false)}
        onConfirmUse={() => {
          setPreviewVisible(false);
          handleSave();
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
    body: { padding: 16, gap: 14, paddingBottom: 28 },
    sectionLabel: {
      color: t.textMuted,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
    },
    usingCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 18,
      backgroundColor: t.surface,
      borderWidth: 1.5,
      borderColor: hexToRgba(t.primary, 0.45),
    },
    usingInfo: { flex: 1 },
    usingTitle: { color: t.textPrimary, fontSize: 15, fontWeight: '800' },
    usingSub: { color: t.textMuted, fontSize: 12, marginTop: 2 },
    thumbWrap: {
      width: 44,
      height: 58,
      borderRadius: 10,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: t.cardBorder,
    },
    catRow: { gap: 8, paddingVertical: 2 },
    catPill: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.cardBorder,
    },
    catPillActive: { backgroundColor: t.primary, borderColor: t.primary },
    catPillText: { color: t.textMuted, fontSize: 12, fontWeight: '700' },
    catPillTextActive: { color: '#FFFFFF' },
    listCard: {
      borderRadius: 18,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.cardBorder,
      overflow: 'hidden',
    },
    soundRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 13,
    },
    soundRowBorder: { borderTopWidth: 1, borderTopColor: t.cardBorder },
    radioDot: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: t.textMuted,
    },
    radioDotActive: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: t.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioDotInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: t.primary,
    },
    soundInfo: { flex: 1 },
    soundTitle: { color: t.textPrimary, fontSize: 14, fontWeight: '700' },
    soundDesc: { color: t.textMuted, fontSize: 12, marginTop: 1 },
    intensityPill: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: hexToRgba(t.primary, 0.12),
    },
    intensityLoud: { backgroundColor: 'rgba(239, 68, 68, 0.14)' },
    intensityText: { color: t.primary, fontSize: 11, fontWeight: '800' },
    intensityLoudText: { color: '#EF4444' },
    controlsCard: {
      padding: 14,
      borderRadius: 18,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.cardBorder,
    },
    controlTitle: { color: t.textPrimary, fontSize: 13, fontWeight: '800', marginBottom: 8 },
    chipRow: { flexDirection: 'row', gap: 8 },
    smallChip: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: t.bg,
      borderWidth: 1,
      borderColor: t.cardBorder,
      alignItems: 'center',
    },
    smallChipActive: { backgroundColor: t.primary, borderColor: t.primary },
    smallChipText: { color: t.textMuted, fontSize: 12, fontWeight: '800' },
    smallChipTextActive: { color: '#FFFFFF' },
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
