import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import {
  BOARD_BACKGROUNDS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  type VisionBoard,
  type VisionItem,
} from '../../types/vision-board';
import { VisionItemNode } from './VisionItemNode';

interface VisionCanvasProps {
  board: VisionBoard;
  selectedId: string | null;
  isEditMode: boolean;
  snapToGrid: boolean;
  onSelect: (id: string | null) => void;
  onInspect: (item: VisionItem) => void;
  onCommitTransform: (
    id: string,
    patch: { x?: number; y?: number; width?: number; height?: number; rotation?: number }
  ) => void;
}

export function VisionCanvas({
  board,
  selectedId,
  isEditMode,
  snapToGrid,
  onSelect,
  onInspect,
  onCommitTransform,
}: VisionCanvasProps) {
  const bgMeta = BOARD_BACKGROUNDS[board.background];

  const panX = useSharedValue(-60);
  const panY = useSharedValue(-20);
  const scale = useSharedValue(0.62);
  const startPanX = useSharedValue(-60);
  const startPanY = useSharedValue(-20);
  const startScale = useSharedValue(0.62);

  const bgTap = Gesture.Tap().onEnd(() => {
    runOnJS(onSelect)(null);
  });

  const bgPan = Gesture.Pan()
    .minPointers(1)
    .onStart(() => {
      startPanX.value = panX.value;
      startPanY.value = panY.value;
    })
    .onUpdate((e) => {
      panX.value = Math.max(-900, Math.min(260, startPanX.value + e.translationX));
      panY.value = Math.max(-700, Math.min(260, startPanY.value + e.translationY));
    });

  const bgPinch = Gesture.Pinch()
    .onStart(() => {
      startScale.value = scale.value;
    })
    .onUpdate((e) => {
      scale.value = Math.max(0.35, Math.min(1.8, startScale.value * e.scale));
    });

  const canvasGestures = Gesture.Simultaneous(bgTap, bgPan, bgPinch);

  const boardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: panX.value },
      { translateY: panY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={canvasGestures}>
      <View style={[styles.viewport, { backgroundColor: bgMeta.bg }]}>
        <Animated.View
          style={[
            styles.canvas,
            {
              width: LOGICAL_WIDTH,
              height: LOGICAL_HEIGHT,
              backgroundColor: bgMeta.bg,
              borderColor: bgMeta.dot,
            },
            boardStyle,
          ]}
        >
          {board.items.map((item) => (
            <VisionItemNode
              key={item.id}
              item={item}
              isSelected={selectedId === item.id}
              isEditMode={isEditMode}
              snapToGrid={snapToGrid}
              onSelect={onSelect}
              onInspect={onInspect}
              onCommitTransform={onCommitTransform}
            />
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    overflow: 'hidden',
  },
  canvas: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 24,
    position: 'relative',
  },
});
