import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { socialService, type SocialRoomEvent } from '../services/social/social-service';

/**
 * Polls `/api/realm/rooms/[roomId]/events?afterSequence=N` while the screen is active.
 * Stops automatically on unmount or when app goes to background.
 */
export function useRoomEventsPolling(
  roomId: string | undefined,
  enabled: boolean,
  onEvents: (events: SocialRoomEvent[]) => void
) {
  const cursorRef = useRef(0);
  const onEventsRef = useRef(onEvents);
  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    if (!roomId || !enabled) return;

    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let delayMs = 6000;

    const poll = async () => {
      if (!active || AppState.currentState !== 'active') return;
      const res = await socialService.pollRoomEvents(roomId, cursorRef.current);
      if (!active) return;

      if (res.ok && res.data) {
        delayMs = 6000;
        if (res.data.events.length > 0) {
          cursorRef.current = res.data.nextSequence;
          onEventsRef.current(res.data.events);
        }
      } else {
        delayMs = Math.min(30000, delayMs * 2);
      }

      if (active) {
        timer = setTimeout(() => void poll(), delayMs);
      }
    };

    timer = setTimeout(() => void poll(), 3000);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [roomId, enabled]);
}
