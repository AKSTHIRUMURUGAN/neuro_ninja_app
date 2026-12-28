import React, { useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import type { VisionBoard, VisionItem } from '../../types/vision-board';
import { IllustratedPlaceSvg } from './IllustratedPlaceSvg';

interface VisionSlideshowModalProps {
  visible: boolean;
  board: VisionBoard | null;
  onClose: () => void;
}

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });

export function VisionSlideshowModal({
  visible,
  board,
  onClose,
}: VisionSlideshowModalProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const items = (board?.items ?? []).filter((i) => i.type !== 'sticker');
  const safeIdx = items.length > 0 ? index % items.length : 0;
  const current: VisionItem | null = items[safeIdx] ?? null;

  useEffect(() => {
    if (!visible || paused || items.length <= 1) return;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % items.length);
    }, 4500);
    return () => clearInterval(id);
  }, [visible, paused, items.length]);

  if (!board || !visible) return null;

  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.kicker}>{board.title.toUpperCase()}</Text>
            <Text style={styles.counter}>
              {items.length > 0 ? `${safeIdx + 1} / ${items.length}` : 'Empty'}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color="#FFF" />
          </TouchableOpacity>
        </View>

        <View style={styles.center}>
          {!current ? (
            <Text style={styles.emptyText}>Add photos, notes, or quotes to start a slideshow.</Text>
          ) : current.type === 'photo' ? (
            <View style={styles.slideCard}>
              <View style={styles.photoBox}>
                {current.imageUri ? (
                  <Image source={{ uri: current.imageUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <IllustratedPlaceSvg placeKey={current.placeFallback ?? 'mountains'} width={300} height={240} />
                )}
              </View>
              {current.caption ? <Text style={styles.caption}>{current.caption}</Text> : null}
            </View>
          ) : current.type === 'place' ? (
            <View style={styles.slideCard}>
              <IllustratedPlaceSvg placeKey={current.placeKey} width={300} height={200} />
              <Text style={styles.caption}>{current.label}</Text>
            </View>
          ) : (
            <View style={styles.quoteBox}>
              <Text style={styles.quoteText}>
                {'text' in current
                  ? current.text
                  : 'title' in current
                    ? current.title
                    : ''}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.controls}>
          <TouchableOpacity
            onPress={() => setIndex((i) => (i - 1 + items.length) % Math.max(1, items.length))}
            style={styles.ctrlBtn}
          >
            <Ionicons name="play-skip-back" size={18} color="#FFF" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setPaused((p) => !p)} style={styles.playBtn}>
            <Ionicons name={paused ? 'play' : 'pause'} size={20} color="#1A120E" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setIndex((i) => (i + 1) % Math.max(1, items.length))}
            style={styles.ctrlBtn}
          >
            <Ionicons name="play-skip-forward" size={18} color="#FFF" />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#1A120E',
    paddingHorizontal: 20,
    paddingVertical: 16,
    justifyContent: 'space-between',
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { color: '#FCD34D', fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  counter: { color: '#E2D5C3', fontSize: 13, fontWeight: '700' },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: '#CBD5E1', fontSize: 14 },
  slideCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFDF8',
    borderRadius: 16,
    padding: 14,
    gap: 12,
    alignItems: 'center',
  },
  photoBox: { width: '100%', height: 240, borderRadius: 8, overflow: 'hidden' },
  caption: { fontFamily: SERIF_FONT, fontSize: 18, fontWeight: '700', color: '#2C221E', textAlign: 'center' },
  quoteBox: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FAF4EA',
    borderRadius: 18,
    padding: 26,
  },
  quoteText: { fontFamily: SERIF_FONT, fontSize: 22, lineHeight: 32, color: '#2C221E', textAlign: 'center', fontWeight: '700' },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 18 },
  ctrlBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FCD34D',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
