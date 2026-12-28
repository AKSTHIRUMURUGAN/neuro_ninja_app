import { Easing, withTiming, type WithTimingConfig } from 'react-native-reanimated';

/**
 * Global Cozy Motion System — Single Source of Truth (Mobile)
 *
 * 1. NEVER use linear, bounce, elastic, or spring overshoot.
 *    Everywhere use ease-out cubic-bezier(0.22, 1, 0.36, 1).
 * 2. Durations: Micro 150ms, Cards/Modals/Sheets 250ms, Page 300ms.
 *    Nothing >= 500ms except background theme crossfade (800ms).
 * 3. Menus/popovers originate from tapped button (transformOrigin = button pos, scale 0.9 -> 1).
 * 4. Exit animations are FASTER than enter: Enter 250ms, Exit 150ms.
 * 5. Close animations strictly reverse enter (no sideways exits).
 */

export const COZY_EASE = Easing.bezier(0.22, 1, 0.36, 1);
export const COZY_EASE_IN_OUT = Easing.inOut(Easing.cubic);

export const COZY_MS = {
  micro: 150,
  windup: 180,
  card: 250,
  modal: 250,
  sheet: 250,
  popover: 250,
  page: 300,
  exit: 150,
  followThrough: 80,
  stagger: 80,
  themeCrossfade: 800,
} as const;

export const COZY_SQUASH_SCALE = 0.95;
export const COZY_RUBBER_MAX = 24;
export const COZY_CTA_HEIGHT = 56;
export const COZY_REWARD_GOLD = '#F5B841';

export function getCozyStaggerDelay(index: number, maxMs = 400): number {
  return Math.min(maxMs, Math.max(0, index) * COZY_MS.stagger);
}

export function cozyRubberClamp(offset: number, max: number = COZY_RUBBER_MAX): number {
  'worklet';
  if (offset === 0) return 0;
  const sign = offset < 0 ? -1 : 1;
  const abs = Math.abs(offset);
  return sign * (max * (1 - Math.exp(-abs / (max * 2))));
}

export const COZY_TIMING_MICRO: WithTimingConfig = {
  duration: COZY_MS.micro,
  easing: COZY_EASE,
};

export const COZY_TIMING_ENTER: WithTimingConfig = {
  duration: COZY_MS.modal,
  easing: COZY_EASE,
};

export const COZY_TIMING_EXIT: WithTimingConfig = {
  duration: COZY_MS.exit,
  easing: COZY_EASE,
};

export const COZY_TIMING_PAGE: WithTimingConfig = {
  duration: COZY_MS.page,
  easing: COZY_EASE,
};

export const COZY_TIMING_THEME_CROSSFADE: WithTimingConfig = {
  duration: COZY_MS.themeCrossfade,
  easing: COZY_EASE,
};

export function cozyEnter<T extends number>(toValue: T, duration: number = COZY_MS.modal) {
  'worklet';
  return withTiming(toValue, { duration, easing: COZY_EASE });
}

export function cozyExit<T extends number>(toValue: T, duration: number = COZY_MS.exit) {
  'worklet';
  return withTiming(toValue, { duration, easing: COZY_EASE });
}

export function cozyMicro<T extends number>(toValue: T) {
  'worklet';
  return withTiming(toValue, { duration: COZY_MS.micro, easing: COZY_EASE });
}
