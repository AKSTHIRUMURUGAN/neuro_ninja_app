import React, { createContext, useCallback, useContext, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

interface ScrollNavbarContextValue {
  isScrollingDown: SharedValue<number>;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  resetScrollNav: () => void;
}

const ScrollNavbarContext = createContext<ScrollNavbarContextValue | null>(null);

export function ScrollNavbarProvider({ children }: { children: React.ReactNode }) {
  const isScrollingDown = useSharedValue(0);
  const lastYRef = useRef(0);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      const dy = y - lastYRef.current;
      lastYRef.current = y;
      if (y <= 12) {
        isScrollingDown.set(0);
        return;
      }
      if (dy > 6) {
        isScrollingDown.set(1);
      } else if (dy < -6) {
        isScrollingDown.set(0);
      }
    },
    [isScrollingDown]
  );

  const resetScrollNav = useCallback(() => {
    lastYRef.current = 0;
    isScrollingDown.set(0);
  }, [isScrollingDown]);

  return (
    <ScrollNavbarContext.Provider value={{ isScrollingDown, onScroll, resetScrollNav }}>
      {children}
    </ScrollNavbarContext.Provider>
  );
}

export function useScrollNavbar() {
  const ctx = useContext(ScrollNavbarContext);
  if (!ctx) {
    return {
      isScrollingDown: null,
      onScroll: undefined,
      resetScrollNav: () => {},
    };
  }
  return ctx;
}
