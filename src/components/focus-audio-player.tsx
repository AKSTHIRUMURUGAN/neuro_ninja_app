import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  audioVaultEngine,
  type AudioVaultTrack,
} from '../services/audio/audio-vault-engine';
import { focusAudioEngine } from '../services/audio/focus-audio-engine';
import { AudioVaultModal } from './focus/audio-vault-modal';
import type { NinjaThemeTokens } from '../constants/theme';
import { useThemedStyles } from '../context/theme-context';

interface Props {
  isTimerRunning?: boolean;
}

export function FocusAudioPlayer({ isTimerRunning = false }: Props) {
  const styles = useThemedStyles(createStyles);
  const [isPlaying, setIsPlaying] = useState(() => focusAudioEngine.getSnapshot().isPlaying);
  const [tracks, setTracks] = useState<AudioVaultTrack[]>([]);
  const [activeTrack, setActiveTrack] = useState<AudioVaultTrack | null>(
    () => focusAudioEngine.getSnapshot().activeTrack
  );
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState<1 | 2 | 3>(
    () => focusAudioEngine.getSnapshot().volumeLevel
  );

  // Load vault tracks & subscribe to singleton engine (never destroyed when modal closes)
  const loadVaultTracks = useCallback(async () => {
    try {
      const all = await audioVaultEngine.getAllTracks();
      setTracks(all);
      await focusAudioEngine.ensureLoaded();
    } catch (e) {
      console.warn('[FocusAudioPlayer] load error:', e);
    }
  }, []);

  useEffect(() => {
    const unsub = focusAudioEngine.subscribe((snap) => {
      setIsPlaying(snap.isPlaying);
      if (snap.activeTrack) setActiveTrack(snap.activeTrack);
      setVolumeLevel(snap.volumeLevel);
    });
    const timer = setTimeout(() => {
      void loadVaultTracks();
    }, 0);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [loadVaultTracks]);

  const handleTogglePlay = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await focusAudioEngine.togglePlay();
  };

  const handleSelectTrack = async (track: AudioVaultTrack) => {
    await Haptics.selectionAsync();
    await focusAudioEngine.selectTrack(track);
  };

  const handleCycleVolume = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    focusAudioEngine.cycleVolume();
  };

  const unlockedTracks = tracks.filter((t) => t.isUnlocked);
  const totalCount = tracks.length;
  const unlockedCount = unlockedTracks.length;

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.titleRow, { flex: 1, minWidth: 0, marginRight: 8 }]}>
          <View style={[styles.iconBox, (isPlaying || isTimerRunning) && styles.iconBoxActive]}>
            <MaterialCommunityIcons
              name={(activeTrack?.icon as any) || 'headphones'}
              size={20}
              color={isPlaying || isTimerRunning ? '#00E699' : '#94A3B8'}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.badge} numberOfLines={1}>FOCUS SOUNDSCAPES</Text>
            <Text style={styles.title} numberOfLines={1}>
              {activeTrack?.title || 'Kyoto Cedar Bamboo Rain'}
            </Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          {/* Volume Cycler */}
          <TouchableOpacity style={styles.volumeBtn} onPress={() => void handleCycleVolume()}>
            <MaterialCommunityIcons
              name={volumeLevel === 1 ? 'volume-low' : volumeLevel === 2 ? 'volume-medium' : 'volume-high'}
              size={18}
              color="#94A3B8"
            />
            <Text style={styles.volumeText}>{volumeLevel * 33}%</Text>
          </TouchableOpacity>

          {/* Master Play/Pause */}
          <TouchableOpacity
            style={[styles.playBtn, (isPlaying || isTimerRunning) && styles.playBtnActive]}
            onPress={() => void handleTogglePlay()}
          >
            <MaterialCommunityIcons
              name={isPlaying || isTimerRunning ? 'pause' : 'play'}
              size={18}
              color={isPlaying || isTimerRunning ? '#070A11' : '#00E699'}
            />
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.subtext} numberOfLines={1}>
        {activeTrack?.description || 'Gentle binaural rainfall falling over cedar shingles'}
      </Text>

      {/* Preset Soundscape Pills from Unlocked Vault */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillsScroll}>
        {unlockedTracks.map((s) => {
          const isSelected = s.trackId === activeTrack?.trackId;
          return (
            <TouchableOpacity
              key={s.trackId}
              style={[styles.pill, isSelected && styles.pillActive]}
              onPress={() => void handleSelectTrack(s)}
            >
              <MaterialCommunityIcons
                name={s.icon as any}
                size={14}
                color={isSelected ? '#00E699' : '#64748B'}
              />
              <Text style={[styles.pillText, isSelected && styles.pillTextActive]}>
                {s.frequencyHz || s.title.split(' ')[0]}
              </Text>
            </TouchableOpacity>
          );
        })}

        {/* Trigger Audio Vault */}
        <TouchableOpacity
          style={styles.morePill}
          onPress={() => {
            void Haptics.selectionAsync();
            setShowVaultModal(true);
          }}
        >
          <MaterialCommunityIcons name="lock-open-variant-outline" size={12} color="#F59E0B" />
          <Text style={styles.morePillText}>+ Vault ({unlockedCount}/{totalCount})</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Audio Vault Modal */}
      <AudioVaultModal
        visible={showVaultModal}
        activeTrackId={activeTrack?.trackId || ''}
        onDismiss={() => {
          setShowVaultModal(false);
          void loadVaultTracks();
        }}
        onSelectTrack={(t) => void handleSelectTrack(t)}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    width: '100%',
    gap: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  iconBoxActive: {
    borderColor: theme.primary,
    backgroundColor: '#00E69915',
  },
  badge: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 2,
    maxWidth: 160,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vaultTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.bg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#00E69944',
  },
  vaultTriggerText: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.primary,
  },
  volumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  volumeText: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  playBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnActive: {
    backgroundColor: theme.primary,
  },
  subtext: {
    fontSize: 11,
    color: theme.textMuted,
    lineHeight: 16,
  },
  pillsScroll: {
    flexDirection: 'row',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.bg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    marginRight: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  pillActive: {
    borderColor: theme.primary,
    backgroundColor: '#00E69915',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textMuted,
  },
  pillTextActive: {
    color: theme.primary,
  },
  morePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F59E0B12',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F59E0B55',
  },
  morePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.warning,
  },
});
