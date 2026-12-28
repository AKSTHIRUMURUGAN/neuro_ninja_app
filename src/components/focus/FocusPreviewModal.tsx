import React, { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { resolveFocusTheme, type FocusThemeId } from '../../constants/focus-themes';
import { MASCOT_LG } from '../../constants/mascots';
import type { AudioVaultTrack } from '../../services/audio/audio-vault-engine';
import { focusAudioEngine } from '../../services/audio/focus-audio-engine';

interface FocusPreviewModalProps {
  visible: boolean;
  themeId: FocusThemeId;
  track?: AudioVaultTrack | null;
  confirmLabel?: string;
  onClose: () => void;
  onConfirmUse?: () => void;
}

export function FocusPreviewModal({
  visible,
  themeId,
  track,
  confirmLabel = 'Apply & Return',
  onClose,
  onConfirmUse,
}: FocusPreviewModalProps) {
  const visualTheme = resolveFocusTheme(themeId);
  const [isPlaying, setIsPlaying] = useState(() => focusAudioEngine.getSnapshot().isPlaying);
  const [engineTrack, setEngineTrack] = useState<AudioVaultTrack | null>(
    () => focusAudioEngine.getSnapshot().activeTrack
  );
  const activeTrack = track ?? engineTrack;
  const wasPlayingOnOpenRef = useRef(false);

  useEffect(() => {
    const unsub = focusAudioEngine.subscribe((snap) => {
      setIsPlaying(snap.isPlaying);
      if (snap.activeTrack) {
        setEngineTrack(snap.activeTrack);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!visible) return;
    wasPlayingOnOpenRef.current = focusAudioEngine.getSnapshot().isPlaying;
    if (track) {
      void focusAudioEngine.play(track);
    }
    return () => {
      if (!wasPlayingOnOpenRef.current) {
        focusAudioEngine.pause();
      }
    };
  }, [visible, track]);

  const handleToggleAudio = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!isPlaying && activeTrack) {
      void focusAudioEngine.play(activeTrack);
    } else {
      void focusAudioEngine.togglePlay();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={[styles.root, { backgroundColor: visualTheme.bgColor }]}>
        {visualTheme.image ? (
          <Image
            source={visualTheme.image}
            style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
            contentFit="cover"
          />
        ) : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: visualTheme.overlayColor }]} />

        <SafeAreaView style={styles.safe}>
          {/* Top Bar */}
          <View style={styles.topRow}>
            <View
              style={[
                styles.scenePill,
                {
                  backgroundColor: visualTheme.surfaceTint,
                  borderColor: visualTheme.borderTint,
                },
              ]}
            >
              <Ionicons name="sparkles" size={14} color={visualTheme.accent} />
              <Text style={[styles.scenePillText, { color: visualTheme.textPrimary }]}>
                {visualTheme.label} · {visualTheme.category}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#FFF" />
            </TouchableOpacity>
          </View>

          {/* Center Simulated Focus Ring */}
          <View style={styles.center}>
            <Text style={[styles.previewTag, { color: visualTheme.accent }]}>
              LIVE FOCUS PREVIEW
            </Text>

            <View
              style={[
                styles.ringOuter,
                {
                  borderColor: visualTheme.accent,
                  backgroundColor: visualTheme.surfaceTint,
                },
              ]}
            >
              <Image
                source={MASCOT_LG.focused}
                style={styles.mascot}
                contentFit="contain"
              />
              <Text style={[styles.timerText, { color: visualTheme.textPrimary }]}>
                25:00
              </Text>
              <Text style={[styles.timerSub, { color: visualTheme.textMuted }]}>
                {visualTheme.tagline}
              </Text>
            </View>
          </View>

          {/* Bottom Music Bar & Actions */}
          <View style={styles.bottomStack}>
            <TouchableOpacity
              activeOpacity={0.86}
              onPress={handleToggleAudio}
              style={[
                styles.musicCard,
                {
                  backgroundColor: visualTheme.surfaceTint,
                  borderColor: visualTheme.borderTint,
                },
              ]}
            >
              <View
                style={[
                  styles.musicIconBox,
                  { backgroundColor: `${visualTheme.accent}22` },
                ]}
              >
                <MaterialCommunityIcons
                  name={(activeTrack?.icon as any) || 'headphones'}
                  size={20}
                  color={visualTheme.accent}
                />
              </View>
              <View style={styles.musicInfo}>
                <Text style={[styles.musicKicker, { color: visualTheme.textMuted }]}>
                  {isPlaying ? 'NOW PLAYING' : 'SOUNDSCAPE READY'}
                </Text>
                <Text
                  style={[styles.musicTitle, { color: visualTheme.textPrimary }]}
                  numberOfLines={1}
                >
                  {activeTrack?.title || 'Kyoto Cedar Bamboo Rain'}
                </Text>
              </View>
              <View
                style={[styles.playCircle, { backgroundColor: visualTheme.accent }]}
              >
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={16}
                  color="#071014"
                />
              </View>
            </TouchableOpacity>

            <View style={styles.actionsRow}>
              <TouchableOpacity onPress={onClose} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Close</Text>
              </TouchableOpacity>
              {onConfirmUse ? (
                <TouchableOpacity
                  onPress={() => {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    onConfirmUse();
                  }}
                  style={[styles.primaryBtn, { backgroundColor: visualTheme.accent }]}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#071014" />
                  <Text style={styles.primaryBtnText}>{confirmLabel}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scenePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  scenePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    gap: 18,
  },
  previewTag: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  ringOuter: {
    width: 244,
    height: 244,
    borderRadius: 122,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 6,
  },
  mascot: {
    width: 72,
    height: 72,
  },
  timerText: {
    fontSize: 44,
    fontWeight: '900',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  timerSub: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  bottomStack: {
    gap: 12,
  },
  musicCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  musicIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  musicInfo: {
    flex: 1,
    minWidth: 0,
  },
  musicKicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  musicTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  playCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#071014',
    fontSize: 14,
    fontWeight: '800',
  },
});
