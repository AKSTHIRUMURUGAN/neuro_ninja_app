import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

export type QuickAddLaunchMode = 'type' | 'voice';

interface QuickAddContextValue {
  visible: boolean;
  launchMode: QuickAddLaunchMode;
  viaMascot: boolean;
  dojoBubbleOverride: string | null;
  openQuickAdd: (mode?: QuickAddLaunchMode, viaMascot?: boolean) => void;
  closeQuickAdd: () => void;
  flashDojoBubble: (message: string, durationMs?: number) => void;
}

const QuickAddContext = createContext<QuickAddContextValue>({
  visible: false,
  launchMode: 'type',
  viaMascot: false,
  dojoBubbleOverride: null,
  openQuickAdd: () => {},
  closeQuickAdd: () => {},
  flashDojoBubble: () => {},
});

export function QuickAddProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [launchMode, setLaunchMode] = useState<QuickAddLaunchMode>('type');
  const [viaMascot, setViaMascot] = useState(false);
  const [dojoBubbleOverride, setDojoBubbleOverride] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openQuickAdd = useCallback((mode: QuickAddLaunchMode = 'type', fromMascot = false) => {
    setLaunchMode(mode);
    setViaMascot(fromMascot);
    setVisible(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setVisible(false);
  }, []);

  const flashDojoBubble = useCallback((message: string, durationMs = 4000) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setDojoBubbleOverride(message);
    timerRef.current = setTimeout(() => {
      setDojoBubbleOverride(null);
    }, durationMs);
  }, []);

  const value = useMemo<QuickAddContextValue>(
    () => ({
      visible,
      launchMode,
      viaMascot,
      dojoBubbleOverride,
      openQuickAdd,
      closeQuickAdd,
      flashDojoBubble,
    }),
    [visible, launchMode, viaMascot, dojoBubbleOverride, openQuickAdd, closeQuickAdd, flashDojoBubble]
  );

  return <QuickAddContext.Provider value={value}>{children}</QuickAddContext.Provider>;
}

export function useQuickAdd() {
  return useContext(QuickAddContext);
}
