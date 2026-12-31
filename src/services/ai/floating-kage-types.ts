export type KageDockEdge = 'LEFT' | 'RIGHT' | 'TOP' | 'BOTTOM' | 'CENTER';

export type KageAnimState =
  | 'IDLE'
  | 'HOVER_LOOK'
  | 'DRAGGING'
  | 'PEEK_FULL'
  | 'HIDDEN_EYES'
  | 'APPEAR_WAVE'
  | 'SLEEPY';

export type KageMascotScale = 'small' | 'medium' | 'large';

export interface FloatingKagePrefs {
  enabled: boolean;
  peekEnabled: boolean;
  curiosityPeekEnabled: boolean;
  quietSleepEnabled: boolean;
  scale: KageMascotScale;
  dockEdge: KageDockEdge;
  xPct: number;
  yPct: number;
}

export const KAGE_LIVING_FRAMES = {
  idle_neutral: require('../../../assets/moscot-living/kage_idle_neutral.webp'),
  idle_blink: require('../../../assets/moscot-living/kage_idle_blink.webp'),
  look_left: require('../../../assets/moscot-living/kage_look_left.webp'),
  look_right: require('../../../assets/moscot-living/kage_look_right.webp'),
  wave: require('../../../assets/moscot-living/kage_wave.webp'),
  curious_tilt: require('../../../assets/moscot-living/kage_curious_tilt.webp'),
  sleepy: require('../../../assets/moscot-living/kage_sleepy.webp'),
  happy_bounce: require('../../../assets/moscot-living/kage_happy_bounce.webp'),
  peek_left: require('../../../assets/moscot-living/kage_peek_left.webp'),
  peek_left_eyes: require('../../../assets/moscot-living/kage_peek_left_eyes.webp'),
  peek_right: require('../../../assets/moscot-living/kage_peek_right.webp'),
  peek_right_eyes: require('../../../assets/moscot-living/kage_peek_right_eyes.webp'),
  peek_top_hang: require('../../../assets/moscot-living/kage_peek_top_hang.webp'),
  peek_bottom: require('../../../assets/moscot-living/kage_peek_bottom.webp'),
  drag_lifted: require('../../../assets/moscot-living/kage_drag_lifted.webp'),
  hide_shy: require('../../../assets/moscot-living/kage_hide_shy.webp'),
} as const;
