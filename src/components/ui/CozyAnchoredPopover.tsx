import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { COZY_EASE, COZY_MS } from '../../constants/motion';

export interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CozyAnchoredPopoverProps {
  visible: boolean;
  onClose: () => void;
  anchorRect?: AnchorRect | null;
  children: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  panelPositionStyle?: StyleProp<ViewStyle>;
}

/**
 * Button-originated menu/popover for React Native:
 * - Scales 0.9 -> 1 from the tapped button center in 250ms ease-out
 * - Exits 1 -> 0.9 back into the button in 150ms ease-out
 */
export function CozyAnchoredPopover({
  visible,
  onClose,
  anchorRect,
  children,
  contentStyle,
  panelPositionStyle,
}: CozyAnchoredPopoverProps) {
  const [mounted, setMounted] = useState(visible);
  const [panelLayout, setPanelLayout] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, {
        duration: COZY_MS.popover,
        easing: COZY_EASE,
      });
    } else if (mounted) {
      progress.value = withTiming(
        0,
        {
          duration: COZY_MS.exit,
          easing: COZY_EASE,
        },
        (finished) => {
          if (finished) {
            runOnJS(setMounted)(false);
          }
        }
      );
    }
  }, [visible, mounted, progress]);

  const onPanelLayout = (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    setPanelLayout({ x, y, width, height });
  };

  let originOffsetX = 0;
  let originOffsetY = 0;
  if (anchorRect && panelLayout && panelLayout.width > 0 && panelLayout.height > 0) {
    const anchorCx = anchorRect.x + anchorRect.width / 2;
    const anchorCy = anchorRect.y + anchorRect.height / 2;
    const panelCx = panelLayout.x + panelLayout.width / 2;
    const panelCy = panelLayout.y + panelLayout.height / 2;
    originOffsetX = Math.max(-panelLayout.width / 2, Math.min(panelLayout.width / 2, anchorCx - panelCx));
    originOffsetY = Math.max(-panelLayout.height / 2, Math.min(panelLayout.height / 2, anchorCy - panelCy));
  }

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const panelStyle = useAnimatedStyle(() => {
    const s = 0.9 + 0.1 * progress.value;
    return {
      opacity: progress.value,
      transform: [
        { translateX: originOffsetX * (1 - s) },
        { translateY: originOffsetY * (1 - s) },
        { scale: s },
      ],
    };
  });

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>
        <Animated.View
          onLayout={onPanelLayout}
          style={[styles.panelBase, panelPositionStyle, contentStyle, panelStyle]}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
  },
  panelBase: {
    position: 'absolute',
  },
});
