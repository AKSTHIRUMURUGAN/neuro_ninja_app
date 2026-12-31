import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  PanResponder,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import {
  KAGE_LIVING_FRAMES,
  type KageAnimState,
  type KageDockEdge,
  type KageMascotScale,
} from '../../services/ai/floating-kage-types';

interface LivingKageCompanionProps {
  enabled?: boolean;
  peekEnabled?: boolean;
  scale?: KageMascotScale;
}

const SCALE_PX: Record<KageMascotScale, number> = {
  small: 56,
  medium: 68,
  large: 82,
};

/**
 * Modular in-app Living Kage Companion for iOS (respecting iOS overlay limits)
 * and web/preview parity using the exact same 16 Nano Banana Kage sprite frames.
 */
export function LivingKageCompanion({
  enabled = true,
  peekEnabled = true,
  scale = 'medium',
}: LivingKageCompanionProps) {
  const router = useRouter();
  const { width: sw, height: sh } = Dimensions.get('window');
  const size = SCALE_PX[scale];

  const [dockEdge, setDockEdge] = useState<KageDockEdge>('RIGHT');
  const [animState, setAnimState] = useState<KageAnimState>('IDLE');
  const [isBlinking, setIsBlinking] = useState(false);
  const [hoverVariant, setHoverVariant] = useState<'left' | 'right' | 'tilt'>('left');
  const [tapBounce, setTapBounce] = useState(false);
  const [isHidingShy, setIsHidingShy] = useState(false);

  const [pos] = useState(
    () =>
      new Animated.ValueXY({
        x: Math.max(8, sw - size - 4),
        y: Math.round(sh * 0.48),
      })
  );
  const currentPosRef = useRef({ x: Math.max(8, sw - size - 4), y: Math.round(sh * 0.48) });
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const id = pos.addListener((v) => {
      currentPosRef.current = v;
    });
    return () => {
      pos.removeListener(id);
    };
  }, [pos]);

  useEffect(() => {
    if (!enabled) return;
    const blinkLoop = setInterval(() => {
      if (animState !== 'IDLE') return;
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 145);
    }, 4200);
    return () => clearInterval(blinkLoop);
  }, [enabled, animState]);

  useEffect(() => {
    if (!enabled) return;
    const lookLoop = setInterval(() => {
      if (animState !== 'IDLE' && animState !== 'HOVER_LOOK') return;
      const variants: ('left' | 'right' | 'tilt')[] = ['left', 'right', 'tilt'];
      setHoverVariant(variants[Math.floor(Math.random() * variants.length)]);
      setAnimState('HOVER_LOOK');
      setTimeout(() => {
        setAnimState((cur) => (cur === 'HOVER_LOOK' ? 'IDLE' : cur));
      }, 1800);
    }, 6500);
    return () => clearInterval(lookLoop);
  }, [enabled, animState]);

  const scheduleIdlePeek = () => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (!peekEnabled) return;
    idleTimerRef.current = setTimeout(() => {
      setAnimState('PEEK_FULL');
      idleTimerRef.current = setTimeout(() => {
        setAnimState('HIDDEN_EYES');
      }, 3000);
    }, 4500);
  };

  useEffect(() => {
    if (!enabled || !peekEnabled) return;
    const t = setTimeout(() => {
      setAnimState('PEEK_FULL');
      idleTimerRef.current = setTimeout(() => {
        setAnimState('HIDDEN_EYES');
      }, 3000);
    }, 4500);
    return () => {
      clearTimeout(t);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [enabled, peekEnabled]);

  const [panHandlers, setPanHandlers] = useState<ReturnType<typeof PanResponder.create>['panHandlers'] | null>(null);

  useEffect(() => {
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
      onPanResponderGrant: () => {
        if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
        setAnimState('DRAGGING');
      },
      onPanResponderMove: (_, g) => {
        pos.setValue({
          x: Math.max(0, Math.min(sw - size, currentPosRef.current.x + g.dx * 0.25)),
          y: Math.max(40, Math.min(sh - size - 60, currentPosRef.current.y + g.dy * 0.25)),
        });
      },
      onPanResponderRelease: (_, g) => {
        const curX = currentPosRef.current.x;
        const curY = currentPosRef.current.y;
        let nextEdge: KageDockEdge = 'CENTER';
        let tx = curX;
        let ty = curY;

        if (curX < sw * 0.22 || g.vx < -1.1) {
          nextEdge = 'LEFT';
          tx = 0;
        } else if (curX > sw * 0.65 || g.vx > 1.1) {
          nextEdge = 'RIGHT';
          tx = sw - size;
        } else if (curY < sh * 0.16 || g.vy < -1.1) {
          nextEdge = 'TOP';
          ty = 44;
        } else if (curY > sh * 0.8 || g.vy > 1.1) {
          nextEdge = 'BOTTOM';
          ty = sh - size - 64;
        }

        setDockEdge(nextEdge);
        Animated.spring(pos, {
          toValue: { x: tx, y: ty },
          useNativeDriver: false,
          bounciness: 6,
        }).start();

        setAnimState('IDLE');
        if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
        if (peekEnabled) {
          const isFastSwipe = Math.abs(g.vx) > 1.1 || Math.abs(g.vy) > 1.1;
          if (isFastSwipe && nextEdge !== 'CENTER') {
            setIsHidingShy(true);
            idleTimerRef.current = setTimeout(() => {
              setIsHidingShy(false);
              setAnimState('HIDDEN_EYES');
            }, 260);
          } else {
            idleTimerRef.current = setTimeout(() => {
              setAnimState('PEEK_FULL');
              idleTimerRef.current = setTimeout(() => {
                setAnimState('HIDDEN_EYES');
              }, 3000);
            }, 4500);
          }
        }
      },
    });
    setPanHandlers(responder.panHandlers);
  }, [pos, sw, sh, size, peekEnabled]);

  if (!enabled) return null;

  const spriteSource = (() => {
    if (isHidingShy) return KAGE_LIVING_FRAMES.hide_shy;
    if (tapBounce) return KAGE_LIVING_FRAMES.happy_bounce;
    if (animState === 'DRAGGING') return KAGE_LIVING_FRAMES.drag_lifted;
    if (animState === 'APPEAR_WAVE') return KAGE_LIVING_FRAMES.wave;
    if (animState === 'SLEEPY') return KAGE_LIVING_FRAMES.sleepy;
    if (animState === 'HOVER_LOOK') {
      if (hoverVariant === 'left') return KAGE_LIVING_FRAMES.look_left;
      if (hoverVariant === 'right') return KAGE_LIVING_FRAMES.look_right;
      return KAGE_LIVING_FRAMES.curious_tilt;
    }
    if (animState === 'PEEK_FULL') {
      if (dockEdge === 'LEFT') return KAGE_LIVING_FRAMES.peek_left;
      if (dockEdge === 'RIGHT') return KAGE_LIVING_FRAMES.peek_right;
      if (dockEdge === 'TOP') return KAGE_LIVING_FRAMES.peek_top_hang;
      if (dockEdge === 'BOTTOM') return KAGE_LIVING_FRAMES.peek_bottom;
      return KAGE_LIVING_FRAMES.curious_tilt;
    }
    if (animState === 'HIDDEN_EYES') {
      if (dockEdge === 'LEFT') return KAGE_LIVING_FRAMES.peek_left_eyes;
      if (dockEdge === 'RIGHT') return KAGE_LIVING_FRAMES.peek_right_eyes;
      if (dockEdge === 'TOP') return KAGE_LIVING_FRAMES.peek_top_hang;
      if (dockEdge === 'BOTTOM') return KAGE_LIVING_FRAMES.peek_bottom;
      return KAGE_LIVING_FRAMES.sleepy;
    }
    return isBlinking ? KAGE_LIVING_FRAMES.idle_blink : KAGE_LIVING_FRAMES.idle_neutral;
  })();

  const handlePress = () => {
    if (animState === 'HIDDEN_EYES' || animState === 'PEEK_FULL') {
      setAnimState('APPEAR_WAVE');
      setTimeout(() => {
        setAnimState('IDLE');
        scheduleIdlePeek();
      }, 900);
      return;
    }
    setTapBounce(true);
    setTimeout(() => {
      setTapBounce(false);
      router.push('/lifeos/ai' as any);
    }, 150);
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.container,
        {
          width: size,
          height: size,
          transform: pos.getTranslateTransform(),
        },
      ]}
      {...(panHandlers ?? {})}
    >
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={handlePress}
        style={{ width: size, height: size }}
      >
        <View style={{ width: size, height: size }}>
          <Image
            source={spriteSource}
            style={{ width: size, height: size }}
            contentFit="contain"
          />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 999,
  },
});
