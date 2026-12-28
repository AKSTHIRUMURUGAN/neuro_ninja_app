import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { VisionItem } from '../../types/vision-board';
import { IllustratedPlaceSvg, VisionStickerSvg } from './IllustratedPlaceSvg';

interface VisionItemNodeProps {
  item: VisionItem;
  isSelected: boolean;
  isEditMode: boolean;
  snapToGrid: boolean;
  onSelect: (id: string) => void;
  onInspect: (item: VisionItem) => void;
  onCommitTransform: (
    id: string,
    patch: { x?: number; y?: number; width?: number; height?: number; rotation?: number }
  ) => void;
}

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });

export function VisionItemNode({
  item,
  isSelected,
  isEditMode,
  snapToGrid,
  onSelect,
  onInspect,
  onCommitTransform,
}: VisionItemNodeProps) {
  const reduceMotion = useReducedMotion();
  const tx = useSharedValue(item.x);
  const ty = useSharedValue(item.y);
  const w = useSharedValue(item.width);
  const h = useSharedValue(item.height);
  const rot = useSharedValue(item.rotation);
  const isDragging = useSharedValue(false);
  const dragTilt = useSharedValue(0);

  const startX = useSharedValue(item.x);
  const startY = useSharedValue(item.y);
  const startW = useSharedValue(item.width);
  const startH = useSharedValue(item.height);
  const startRot = useSharedValue(item.rotation);

  // Sync when external state updates (undo/redo/template)
  if (!isDragging.value) {
    tx.value = item.x;
    ty.value = item.y;
    w.value = item.width;
    h.value = item.height;
    rot.value = item.rotation;
  }

  const tapGesture = Gesture.Tap().onEnd(() => {
    if (isEditMode) {
      runOnJS(onSelect)(item.id);
    } else {
      runOnJS(onInspect)(item);
    }
  });

  const dragGesture = Gesture.Pan()
    .enabled(isEditMode && !item.locked)
    .activateAfterLongPress(140)
    .onStart(() => {
      isDragging.value = true;
      startX.value = tx.value;
      startY.value = ty.value;
      runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Light);
      runOnJS(onSelect)(item.id);
    })
    .onUpdate((e) => {
      let nx = startX.value + e.translationX;
      let ny = startY.value + e.translationY;
      if (snapToGrid) {
        nx = Math.round(nx / 20) * 20;
        ny = Math.round(ny / 20) * 20;
      }
      tx.value = Math.max(0, Math.min(1160 - w.value, nx));
      ty.value = Math.max(0, Math.min(860 - h.value, ny));
      dragTilt.value = Math.max(-4, Math.min(4, e.velocityX / 350));
    })
    .onEnd(() => {
      isDragging.value = false;
      dragTilt.value = withSpring(0);
      runOnJS(onCommitTransform)(item.id, { x: tx.value, y: ty.value });
    });

  const resizeGesture = Gesture.Pan()
    .enabled(isEditMode && isSelected && !item.locked)
    .onStart(() => {
      isDragging.value = true;
      startW.value = w.value;
      startH.value = h.value;
    })
    .onUpdate((e) => {
      w.value = Math.max(90, Math.min(520, startW.value + e.translationX));
      h.value = Math.max(70, Math.min(460, startH.value + e.translationY));
    })
    .onEnd(() => {
      isDragging.value = false;
      runOnJS(onCommitTransform)(item.id, { width: w.value, height: h.value });
    });

  const pinchGesture = Gesture.Pinch()
    .enabled(isEditMode && isSelected && !item.locked)
    .onStart(() => {
      startW.value = w.value;
      startH.value = h.value;
    })
    .onUpdate((e) => {
      w.value = Math.max(90, Math.min(520, startW.value * e.scale));
      h.value = Math.max(70, Math.min(460, startH.value * e.scale));
    })
    .onEnd(() => {
      runOnJS(onCommitTransform)(item.id, { width: w.value, height: h.value });
    });

  const rotateGesture = Gesture.Rotation()
    .enabled(isEditMode && isSelected && !item.locked)
    .onStart(() => {
      startRot.value = rot.value;
    })
    .onUpdate((e) => {
      rot.value = startRot.value + (e.rotation * 180) / Math.PI;
    })
    .onEnd(() => {
      runOnJS(onCommitTransform)(item.id, { rotation: Math.round(rot.value) });
    });

  const composed = Gesture.Simultaneous(
    Gesture.Race(dragGesture, tapGesture),
    pinchGesture,
    rotateGesture
  );

  const animStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: tx.value,
    top: ty.value,
    width: w.value,
    height: h.value,
    zIndex: isSelected ? item.zIndex + 200 : item.zIndex,
      transform: [
        { rotate: `${rot.value + (reduceMotion ? 0 : dragTilt.value)}deg` },
        { scale: reduceMotion ? 1 : withSpring(isDragging.value ? 1.04 : 1) },
      ],
  }));

  return (
    <GestureDetector gesture={composed}>
      <Animated.View
        style={[
          styles.nodeWrap,
          animStyle,
          isSelected && isEditMode && styles.nodeSelected,
        ]}
      >
        {renderNodeBody(item)}

        {item.locked && isEditMode ? (
          <View style={styles.lockBadge}>
            <Ionicons name="lock-closed" size={11} color="#FFF" />
          </View>
        ) : null}

        {isSelected && isEditMode && !item.locked ? (
          <GestureDetector gesture={resizeGesture}>
            <View style={styles.resizeHandle}>
              <Ionicons name="resize" size={12} color="#FFF" />
            </View>
          </GestureDetector>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

function renderNodeBody(item: VisionItem) {
  switch (item.type) {
    case 'photo':
      return (
        <View
          style={[
            styles.polaroid,
            item.frame === 'clean' && { padding: 0, backgroundColor: 'transparent' },
          ]}
        >
          {item.frame === 'taped' ? <View style={styles.washiTape} /> : null}
          {item.frame === 'pinned' ? <View style={styles.pushPin} /> : null}
          <View style={styles.photoBox}>
            {item.imageUri ? (
              <Image
                source={{ uri: item.imageUri }}
                style={[
                  StyleSheet.absoluteFill,
                  { transform: [{ scale: item.crop?.scale ?? 1 }] },
                ]}
                contentFit="cover"
              />
            ) : (
              <IllustratedPlaceSvg placeKey={item.placeFallback ?? 'mountains'} width={260} height={200} />
            )}
          </View>
          {item.caption && item.frame !== 'clean' ? (
            <Text style={styles.caption} numberOfLines={2}>
              {item.caption}
            </Text>
          ) : null}
        </View>
      );

    case 'note':
      return (
        <View style={[styles.stickyNote, { backgroundColor: item.paperColor }]}>
          <View style={styles.pushPin} />
          <Text
            style={[
              styles.noteText,
              item.fontStyle === 'serif' && { fontFamily: SERIF_FONT },
              item.fontStyle === 'handwritten' && { fontFamily: SERIF_FONT, fontStyle: 'italic' },
              { textAlign: item.align },
            ]}
          >
            {item.text}
          </Text>
        </View>
      );

    case 'quote':
      return (
        <View
          style={[
            styles.quoteCard,
            item.quoteStyle === 'framed' && styles.quoteFramed,
            item.quoteStyle === 'strip' && styles.quoteStrip,
          ]}
        >
          <Text
            style={[
              styles.quoteText,
              item.quoteStyle === 'handwritten' && { fontStyle: 'italic' },
            ]}
          >
            {item.text}
          </Text>
        </View>
      );

    case 'place':
      return (
        <View style={styles.placeCard}>
          <View style={styles.placeArt}>
            <IllustratedPlaceSvg placeKey={item.placeKey} width={260} height={160} />
          </View>
          <Text style={styles.placeLabel} numberOfLines={1}>
            {item.label}
          </Text>
        </View>
      );

    case 'goal':
      return (
        <View style={styles.linkedCard}>
          <Text style={styles.linkedKicker}>LINKED GOAL</Text>
          <Text style={styles.linkedTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.min(100, item.progress)}%` }]} />
          </View>
          <Text style={styles.linkedMeta}>{item.progress}% complete</Text>
        </View>
      );

    case 'task':
      return (
        <View style={styles.linkedCard}>
          <Text style={styles.linkedKicker}>MILESTONE</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons
              name={item.completed ? 'checkbox' : 'square-outline'}
              size={16}
              color={item.completed ? '#16A34A' : '#78350F'}
            />
            <Text style={styles.linkedTitle} numberOfLines={2}>
              {item.title}
            </Text>
          </View>
        </View>
      );

    case 'sticker':
      return (
        <View style={styles.stickerWrap}>
          <VisionStickerSvg stickerKey={item.stickerKey} size={68} />
        </View>
      );

    case 'reflection':
      return (
        <View style={styles.reflectionCard}>
          <Text style={styles.reflectionPrompt}>{item.prompt}</Text>
          <Text style={styles.reflectionBody} numberOfLines={5}>
            {item.text}
          </Text>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  nodeWrap: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 5,
  },
  nodeSelected: {
    borderWidth: 2,
    borderColor: '#0EA5E9',
    borderRadius: 12,
  },
  lockBadge: {
    position: 'absolute',
    top: -8,
    left: -8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resizeHandle: {
    position: 'absolute',
    right: -10,
    bottom: -10,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#0EA5E9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  polaroid: {
    flex: 1,
    backgroundColor: '#FFFDF8',
    borderRadius: 6,
    padding: 8,
    paddingBottom: 14,
    gap: 6,
  },
  washiTape: {
    position: 'absolute',
    top: -8,
    alignSelf: 'center',
    width: 56,
    height: 16,
    backgroundColor: 'rgba(251, 191, 36, 0.72)',
    zIndex: 5,
  },
  pushPin: {
    position: 'absolute',
    top: -6,
    alignSelf: 'center',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#DC2626',
    borderWidth: 2,
    borderColor: '#FCA5A5',
    zIndex: 5,
  },
  photoBox: {
    flex: 1,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: '#E5DDD0',
  },
  caption: {
    fontFamily: SERIF_FONT,
    fontSize: 12,
    color: '#3E2E23',
    textAlign: 'center',
  },
  stickyNote: {
    flex: 1,
    borderRadius: 4,
    padding: 14,
    paddingTop: 18,
    justifyContent: 'center',
  },
  noteText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#2C221E',
    fontWeight: '600',
  },
  quoteCard: {
    flex: 1,
    backgroundColor: '#FFFDF8',
    borderRadius: 8,
    padding: 14,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5D8C0',
  },
  quoteFramed: {
    borderWidth: 2,
    borderColor: '#8B6F4E',
  },
  quoteStrip: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  quoteText: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    lineHeight: 21,
    color: '#2C221E',
    textAlign: 'center',
    fontWeight: '700',
  },
  placeCard: {
    flex: 1,
    backgroundColor: '#FFFDF8',
    borderRadius: 10,
    padding: 8,
    gap: 6,
  },
  placeArt: {
    flex: 1,
    borderRadius: 6,
    overflow: 'hidden',
  },
  placeLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: '#2C221E',
    textAlign: 'center',
  },
  linkedCard: {
    flex: 1,
    backgroundColor: '#FFFDF8',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DECBA9',
    justifyContent: 'space-between',
    gap: 4,
  },
  linkedKicker: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
    color: '#9A6B3F',
  },
  linkedTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: '#2C221E',
    flex: 1,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EDE4D3',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#16A34A',
  },
  linkedMeta: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B5847',
  },
  stickerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reflectionCard: {
    flex: 1,
    backgroundColor: '#F5ECD8',
    borderRadius: 10,
    padding: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#9A6B3F',
    gap: 4,
  },
  reflectionPrompt: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: '#785535',
  },
  reflectionBody: {
    fontFamily: SERIF_FONT,
    fontSize: 13,
    lineHeight: 19,
    color: '#2C221E',
  },
});
