import { useEffect, useState } from 'react';

export type Presence = 'hidden' | 'shown' | 'leaving';

/** Where presence goes when `active` changes: back to shown at once, or out via a fade. */
function onChange(presence: Presence, active: boolean): Presence {
  if (active) {
    return presence === 'leaving' ? 'shown' : presence;
  }
  return presence === 'shown' ? 'leaving' : 'hidden';
}

/**
 * Presence for an indicator of a wait: hidden until `active` has lasted `showMs` (fast waits never
 * flash it), then shown, then `leaving` for `exitMs` so it can fade out.
 */
export function useDelayedPresence(active: boolean, showMs: number, exitMs: number): Presence {
  const [presence, setPresence] = useState<Presence>('hidden');
  const [seen, setSeen] = useState(active);
  if (seen !== active) {
    setSeen(active);
    setPresence(onChange(presence, active));
  }
  useEffect(() => {
    if (active && presence === 'hidden') {
      const timer = setTimeout(() => setPresence('shown'), showMs);
      return () => clearTimeout(timer);
    }
    if (!active && presence === 'leaving') {
      const timer = setTimeout(() => setPresence('hidden'), exitMs);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [active, presence, showMs, exitMs]);
  return presence;
}
