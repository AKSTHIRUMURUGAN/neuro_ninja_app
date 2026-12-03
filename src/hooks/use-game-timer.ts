import { useEffect, useRef, useState, useCallback } from 'react';
import { AppState } from 'react-native';

interface UseGameTimerOptions {
  mode: 'countdown' | 'stopwatch';
  initialSeconds?: number;
  active: boolean;
  allowPause?: boolean;
  onExpire?: () => void;
}

export function useGameTimer({
  mode,
  initialSeconds = 120,
  active,
  allowPause = true,
  onExpire,
}: UseGameTimerOptions) {
  const [seconds, setSeconds] = useState(mode === 'countdown' ? initialSeconds : 0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const secondsRef = useRef(seconds);
  const elapsedRef = useRef(elapsedSeconds);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  // Auto-pause when app backgrounds in Solo/Bot mode (anti-cheat)
  useEffect(() => {
    if (!allowPause) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if ((nextState === 'background' || nextState === 'inactive') && active) {
        setIsPaused(true);
      }
    });
    return () => sub.remove();
  }, [allowPause, active]);

  useEffect(() => {
    if (!active || isPaused) return;
    const iv = setInterval(() => {
      setElapsedSeconds((e) => e + 1);
      if (mode === 'countdown') {
        setSeconds((s) => {
          if (s <= 1) {
            clearInterval(iv);
            onExpireRef.current?.();
            return 0;
          }
          return s - 1;
        });
      } else {
        setSeconds((s) => s + 1);
      }
    }, 1000);
    return () => clearInterval(iv);
  }, [active, isPaused, mode]);

  const pause = useCallback(() => {
    if (allowPause && active) setIsPaused(true);
  }, [allowPause, active]);

  const resume = useCallback(() => {
    setIsPaused(false);
  }, []);

  const reset = useCallback(
    (nextInitial = initialSeconds) => {
      setIsPaused(false);
      setElapsedSeconds(0);
      setSeconds(mode === 'countdown' ? nextInitial : 0);
    },
    [initialSeconds, mode]
  );

  return {
    seconds,
    elapsedSeconds,
    secondsRef,
    elapsedRef,
    isPaused,
    pause,
    resume,
    reset,
  };
}
