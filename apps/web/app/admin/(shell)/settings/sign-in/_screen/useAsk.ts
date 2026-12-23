'use client';

import { useCallback, useState } from 'react';

export interface Ask<T> {
  /** What was last asked. It stays while its dialog closes, so the dialog keeps its words. */
  asked: T | null;
  open: boolean;
  /** Goes up with each ask: a key for a form that must start empty. */
  times: number;
  ask: (asked: T) => void;
  close: () => void;
}

/** Which of a card's dialogs is open, and what it is about. */
export function useAsk<T>(): Ask<T> {
  const [state, setState] = useState<Pick<Ask<T>, 'asked' | 'open' | 'times'>>({
    asked: null,
    open: false,
    times: 0,
  });
  const ask = useCallback(
    (asked: T) => setState(({ times }) => ({ asked, open: true, times: times + 1 })),
    [],
  );
  const close = useCallback(() => setState((current) => ({ ...current, open: false })), []);
  return { ...state, ask, close };
}
