import { useEffect, useState } from 'react';

export type PresenceState = 'open' | 'closing' | 'closed';

/** Keeps an overlay mounted for `exitMs` after `open` turns false, so it can animate out. */
export function usePresence(open: boolean, exitMs: number): PresenceState {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) {
    setMounted(true);
  }
  useEffect(() => {
    if (open || !mounted) {
      return undefined;
    }
    if (exitMs <= 0) {
      setMounted(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [open, mounted, exitMs]);
  if (open) {
    return 'open';
  }
  return mounted ? 'closing' : 'closed';
}
