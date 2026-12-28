import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import {
  audioVaultEngine,
  type AudioVaultTrack,
  type SoundCategory,
} from '../../services/audio/audio-vault-engine';
import { focusAudioEngine } from '../../services/audio/focus-audio-engine';
import {
  getFocusEngineConfig,
  saveFocusEngineConfig,
  type FocusAudioCategory,
} from '../../services/focus/focus-settings-service';
import { resolveFocusTheme, type FocusThemeId } from '../../constants/focus-themes';
import { FocusPreviewModal } from '../../components/focus/FocusPreviewModal';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';

const SOUND_CATEGORIES: { id: 'All' | SoundCategory; label: string }[] = [
  { id: 'All', label: 'All' },
  { id: 'neural', label: 'Neural' },
  { id: 'nature', label: 'Nature' },
  { id: 'lofi', label: 'Lo-Fi' },
  { id: 'noise', label: 'Noise' },
];

const VOLUMES: { level: 1 | 2 | 3; label: string; scalar: number }[] = [
  { level: 1, label: '33%', scalar: 0.33 },
  { level: 2, label: '66%', scalar: 0.66 },
  { level: 3, label: '100%', scalar: 1.0 },
];

function mapSoundCategoryToPref(cat?: SoundCategory): FocusAudioCategory {
  if (cat === 'nature') return 'nature';
  if (cat === 'lofi') return 'lofi';
  if (cat === 'noise') return 'white_noise';
  return 'rain';
}

export default function FocusMusicScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [tracks, setTracks] = useState<AudioVaultTrack[]>([]);
  const [selectedTrack, setSelectedTrack] = useState<AudioVaultTrack | null>(
    () => focusAudioEngine.getSnapshot().activeTrack
  );
  const [isPlaying, setIsPlaying] = useState(() => focusAudioEngine.getSnapshot().isPlaying);
  const [volumeLevel, setVolumeLevel] = useState<1 | 2 | 3>(
    () => focusAudioEngine.getSnapshot().volumeLevel
  );
  const [syncWithTimer, setSyncWithTimer] = useState(true);
  const [themeId, setThemeId] = useState<FocusThemeId>('aurora');
  const [activeCategory, setActiveCategory] = useState<'All' | SoundCategory>('All');
  const [previewVisible, setPreviewVisible] = useState(false);

  const wasPlayingOnEntryRef = useRef(focusAudioEngine.getSnapshot().isPlaying);

  const loadData = useCallback(async () => {
    const [allTracks, cfg, currentTrack] = await Promise.all([
      audioVaultEngine.getAllTracks(),
      getFocusEngineConfig(),
      focusAudioEngine.ensureLoaded(),
    ]);
    setTracks(allTracks);
    setThemeId(cfg.themeId);
    setSyncWithTimer(cfg.audioPrefs.syncWithTimer);
    if (currentTrack) {
      setSelectedTrack(currentTrack);
    } else if (allTracks.length > 0) {
      setSelectedTrack(allTracks.find((t) => t.isUnlocked) ?? allTracks[0]);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    const unsub = focusAudioEngine.subscribe((snap) => {
      setIsPlaying(snap.isPlaying);
      setVolumeLevel(snap.volumeLevel);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [loadData]);

  const stopAuditionIfNeeded = () => {
    if (!wasPlayingOnEntryRef.current) {
      focusAudioEngine.pause();
    }
  };

  const handleBack = () => {
    stopAuditionIfNeeded();
    router.back();
  };

  const handleSelectTrack = (track: AudioVaultTrack) => {
    if (!track.isUnlocked) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      if (track.unlockType === 'coins' && track.priceCoins > 0) {
        Alert.alert(
          'Unlock Soundscape',
          `Unlock "${track.title}" for ${track.priceCoins} Focus Coins?`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: `Unlock (${track.priceCoins})`,
              onPress: () => {
                void audioVaultEngine.unlockTrackWithCoins(track.trackId).then((res) => {
                  if (res.success && res.track) {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    setSelectedTrack(res.track);
                    void focusAudioEngine.play(res.track);
                    void loadData();
                  } else {
                    Alert.alert('Cannot Unlock', res.error || 'Not enough Focus Coins.');
                  }
                });
              },
            },
          ]
        );
      } else {
        Alert.alert(
          'Milestone Locked',
          track.unlockRequirement || 'Complete Focus streaks or dojo milestones to unlock this track.'
        );
      }
      return;
    }

    void Haptics.selectionAsync();
    setSelectedTrack(track);
    void focusAudioEngine.play(track);
  };

  const handleToggleCurrent = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!isPlaying && selectedTrack) {
      void focusAudioEngine.play(selectedTrack);
    } else {
      void focusAudioEngine.togglePlay();
    }
  };

  const handleVolumeSelect = (level: 1 | 2 | 3) => {
    void Haptics.selectionAsync();
    setVolumeLevel(level);
    focusAudioEngine.setVolumeLevel(level);
  };

  const handleSave = async () => {
    if (selectedTrack) {
      await focusAudioEngine.selectTrack(selectedTrack);
    }
    const volObj = VOLUMES.find((v) => v.level === volumeLevel) ?? VOLUMES[1];
    await saveFocusEngineConfig({
      audioPrefs: {
        category: mapSoundCategoryToPref(selectedTrack?.category),
        volume: volObj.scalar,
        syncWithTimer,
      },
    });
    stopAuditionIfNeeded();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const visualTheme = resolveFocusTheme(themeId);
  const unlockedCount = tracks.filter((t) => t.isUnlocked).length;
  const filtered =
    activeCategory === 'All'
      ? tracks
      : tracks.filter((t) => t.category === activeCategory);

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Focus Music</Text>
          <Text style={styles.headerSub}>
            {unlockedCount} / {tracks.length} soundscapes unlocked
          </Text>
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
          onPress={handleToggleCurrent}
          style={styles.usingCard}
        >
          <View style={styles.playBadge}>
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={16}
              color={theme.bg}
            />
          </View>
          <View style={styles.usingInfo}>
            <Text style={styles.usingTitle} numberOfLines={1}>
              {selectedTrack?.title || 'Kyoto Cedar Bamboo Rain'}
            </Text>
            <Text style={styles.usingSub} numberOfLines={1}>
              {isPlaying ? 'Playing live · Tap to pause' : 'Tap to audition soundscape'}
            </Text>
          </View>
          <View style={[styles.thumbWrap, { backgroundColor: visualTheme.bgColor }]}>
            {visualTheme.image ? (
              <Image
                source={visualTheme.image}
                style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
                contentFit="cover"
              />
            ) : null}
          </View>
        </TouchableOpacity>

        {/* Category Filter Pills */}
        <View style={styles.catRow}>
          {SOUND_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setActiveCategory(cat.id)}
                style={[styles.catPill, active && styles.catPillActive]}
              >
                <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Track List */}
        <Text style={styles.sectionLabel}>SOUNDSCAPE LIBRARY</Text>
        <View style={styles.listCard}>
          {filtered.map((track, idx) => {
            const isSelected = selectedTrack?.trackId === track.trackId;
            return (
              <TouchableOpacity
                key={track.trackId}
                activeOpacity={0.84}
                onPress={() => handleSelectTrack(track)}
                style={[
                  styles.trackRow,
                  idx < filtered.length - 1 && styles.trackRowBorder,
                  isSelected && styles.trackRowActive,
                ]}
              >
                <View
                  style={[
                    styles.trackIconBox,
                    isSelected && styles.trackIconBoxActive,
                  ]}
                >
                  <MaterialCommunityIcons
                    name={(track.icon as any) || 'headphones'}
                    size={18}
                    color={isSelected ? theme.primary : theme.textSecondary}
                  />
                </View>

                <View style={styles.trackMeta}>
                  <View style={styles.trackTitleRow}>
                    <Text
                      style={[
                        styles.trackTitle,
                        !track.isUnlocked && styles.trackTitleLocked,
                      ]}
                      numberOfLines={1}
                    >
                      {track.title}
                    </Text>
                    {track.frequencyHz ? (
                      <View style={styles.hzBadge}>
                        <Text style={styles.hzBadgeText}>{track.frequencyHz}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.trackDesc} numberOfLines={1}>
                    {track.isUnlocked
                      ? track.description
                      : track.unlockType === 'coins'
                        ? `Unlock with ${track.priceCoins} Focus Coins`
                        : track.unlockRequirement || 'Milestone unlock'}
                  </Text>
                </View>

                {track.isUnlocked ? (
                  <View
                    style={[
                      styles.radioOuter,
                      isSelected && styles.radioOuterActive,
                    ]}
                  >
                    {isSelected ? <View style={styles.radioInner} /> : null}
                  </View>
                ) : (
                  <View style={styles.lockPill}>
                    <Ionicons name="lock-closed" size={12} color={theme.warning} />
                    {track.priceCoins > 0 ? (
                      <Text style={styles.lockText}>{track.priceCoins}</Text>
                    ) : null}
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Playback Controls */}
        <Text style={styles.sectionLabel}>PLAYBACK &amp; TIMER SYNC</Text>
        <View style={styles.controlsCard}>
          <Text style={styles.controlLabel}>Volume</Text>
          <View style={styles.segmentRow}>
            {VOLUMES.map((v) => {
              const active = volumeLevel === v.level;
              return (
                <TouchableOpacity
                  key={v.level}
                  onPress={() => handleVolumeSelect(v.level)}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {v.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.syncRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.syncTitle}>Sync with Pomodoro Timer</Text>
              <Text style={styles.syncSub}>
                Automatically start and pause music with focus sessions
              </Text>
            </View>
            <Switch
              value={syncWithTimer}
              onValueChange={(val) => {
                void Haptics.selectionAsync();
                setSyncWithTimer(val);
              }}
              trackColor={{ false: theme.cardBorder, true: theme.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>
      </ScrollView>

      {/* Bottom Save Bar */}
      <View style={styles.footer}>
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => void handleSave()}
          style={styles.saveBtn}
        >
          <Ionicons name="checkmark-circle" size={18} color={theme.bg} />
          <Text style={styles.saveBtnText}>Use Soundscape</Text>
        </TouchableOpacity>
      </View>

      <FocusPreviewModal
        visible={previewVisible}
        themeId={themeId}
        track={selectedTrack}
        confirmLabel="Use This Soundscape"
        onClose={() => setPreviewVisible(false)}
        onConfirmUse={() => {
          setPreviewVisible(false);
          void handleSave();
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
    body: { padding: 16, paddingBottom: 100, gap: 12 },
    sectionLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
      color: theme.textMuted,
      marginTop: 6,
    },
    usingCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: 18,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.45),
    },
    playBadge: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    usingInfo: { flex: 1, minWidth: 0 },
    usingTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    usingSub: { fontSize: 12, fontWeight: '600', color: theme.textMuted, marginTop: 2 },
    thumbWrap: {
      width: 44,
      height: 54,
      borderRadius: 10,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    catRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 4,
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
    listCard: {
      borderRadius: 18,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      overflow: 'hidden',
    },
    trackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 13,
    },
    trackRowBorder: {
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    trackRowActive: {
      backgroundColor: hexToRgba(theme.primary, 0.08),
    },
    trackIconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    trackIconBoxActive: {
      backgroundColor: hexToRgba(theme.primary, 0.16),
    },
    trackMeta: { flex: 1, minWidth: 0 },
    trackTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    trackTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: theme.textPrimary,
      flexShrink: 1,
    },
    trackTitleLocked: { color: theme.textSecondary },
    hzBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
      backgroundColor: hexToRgba(theme.info, 0.15),
    },
    hzBadgeText: { fontSize: 10, fontWeight: '800', color: theme.info },
    trackDesc: { fontSize: 12, fontWeight: '500', color: theme.textMuted, marginTop: 2 },
    radioOuter: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOuterActive: { borderColor: theme.primary },
    radioInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: theme.primary,
    },
    lockPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.warning, 0.14),
    },
    lockText: { fontSize: 11, fontWeight: '800', color: theme.warning },
    controlsCard: {
      padding: 14,
      borderRadius: 18,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 12,
    },
    controlLabel: { fontSize: 13, fontWeight: '700', color: theme.textPrimary },
    segmentRow: { flexDirection: 'row', gap: 8 },
    segmentBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: hexToRgba(theme.primary, 0.16),
      borderColor: theme.primary,
    },
    segmentText: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
    segmentTextActive: { color: theme.primary, fontWeight: '800' },
    syncRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
    },
    syncTitle: { fontSize: 14, fontWeight: '700', color: theme.textPrimary },
    syncSub: { fontSize: 12, fontWeight: '500', color: theme.textMuted, marginTop: 2 },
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
