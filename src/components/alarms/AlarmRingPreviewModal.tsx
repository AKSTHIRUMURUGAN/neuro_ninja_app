import React, { useEffect } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getAlarmWallpaper } from './alarm-wallpapers';
import { ALARM_SOUNDS, previewSound, stopPreviewSound } from '../../services/alarms/alarm-engine';
import { MASCOT_LG } from '../../constants/mascots';

interface AlarmRingPreviewModalProps {
  visible: boolean;
  wallpaperId: string;
  soundId: string;
  volumePercent: number;
  gentleWakeSeconds: number;
  label?: string;
  onClose: () => void;
  onConfirmUse?: () => void;
}

export function AlarmRingPreviewModal({
  visible,
  wallpaperId,
  soundId,
  volumePercent,
  gentleWakeSeconds,
  label = 'Morning Wake-Up',
  onClose,
  onConfirmUse,
}: AlarmRingPreviewModalProps) {
  const wallpaper = getAlarmWallpaper(wallpaperId);
  const sound = ALARM_SOUNDS.find((s) => s.id === soundId) || ALARM_SOUNDS[0];

  useEffect(() => {
    if (visible) {
      void previewSound(soundId, false, volumePercent, gentleWakeSeconds);
    } else {
      void stopPreviewSound();
    }
    return () => {
      void stopPreviewSound();
    };
  }, [visible, soundId, volumePercent, gentleWakeSeconds]);

  const now = new Date();
  const hh = String(now.getHours() % 12 || 12).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';

  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: wallpaper.bgColor }]}>
        {wallpaper.image ? (
          <Image source={wallpaper.image} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : null}
        <View style={styles.scrim} />

        <SafeAreaView style={styles.safe}>
          <View style={styles.topRow}>
            <View style={styles.soundPill}>
              <Ionicons name="musical-notes" size={14} color="#FDE68A" />
              <Text style={styles.soundPillText}>{sound.name}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#FFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.center}>
            <Text style={styles.previewTag}>LIVE ALARM PREVIEW</Text>
            <View style={styles.clockRow}>
              <Text style={styles.clockText}>
                {hh}:{mm}
              </Text>
              <Text style={styles.ampmText}>{ampm}</Text>
            </View>
            <Text style={styles.labelText}>{label}</Text>

            <Image
              source={MASCOT_LG.cheering}
              style={styles.mascot}
              contentFit="contain"
            />
          </View>

          <View style={styles.bottomActions}>
            {onConfirmUse ? (
              <TouchableOpacity
                style={styles.useBtn}
                onPress={() => {
                  void stopPreviewSound();
                  onConfirmUse();
                }}
              >
                <Ionicons name="checkmark-circle" size={20} color="#FFF" />
                <Text style={styles.useBtnText}>Use This Setup</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={styles.dismissBtn}
              onPress={() => {
                void stopPreviewSound();
                onClose();
              }}
            >
              <Text style={styles.dismissBtnText}>Close Preview</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6, 10, 18, 0.42)' },
  safe: { flex: 1, justifyContent: 'space-between', padding: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  soundPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  soundPillText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { alignItems: 'center', gap: 8 },
  previewTag: {
    color: '#FDE68A',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  clockRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  clockText: { color: '#FFFFFF', fontSize: 68, fontWeight: '900', letterSpacing: -2 },
  ampmText: { color: '#E2E8F0', fontSize: 22, fontWeight: '800' },
  labelText: { color: '#F1F5F9', fontSize: 18, fontWeight: '700' },
  mascot: { width: 110, height: 110, marginTop: 14 },
  bottomActions: { gap: 10 },
  useBtn: {
    height: 54,
    borderRadius: 18,
    backgroundColor: '#EF4444',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  useBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  dismissBtn: {
    height: 46,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissBtnText: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
});
