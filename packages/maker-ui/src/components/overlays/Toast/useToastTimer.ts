import { useEffect, useRef } from 'react';

/** Calls `onExpire` after `duration` ms of unpaused time; pausing keeps the time left. */
export function useToastTimer(
  duration: number | null,
  paused: boolean,
  onExpire: () => void,
): void {
  const left = useRef(duration ?? 0);
  const expire = useRef(onExpire);
  expire.current = onExpire;
  useEffect(() => {
    if (duration === null || paused) {
      return undefined;
    }
    const started = Date.now();
    const timer = window.setTimeout(() => expire.current(), left.current);
    return () => {
      window.clearTimeout(timer);
      left.current -= Date.now() - started;
    };
  }, [duration, paused]);
}
