import { useEffect, useRef, useState } from 'react';

const SAVE_MS = 1200;

/** Example-only fake save: busy for a moment, then `done`. */
export function useExampleSave(done: () => void): { busy: boolean; run: () => void } {
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const run = (): void => {
    setBusy(true);
    timer.current = window.setTimeout(() => {
      setBusy(false);
      done();
    }, SAVE_MS);
  };
  return { busy, run };
}
