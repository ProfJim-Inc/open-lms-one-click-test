'use client';

import { useRef, useState } from 'react';
import type { ConnectorChange } from '../_actions/change';
import { problemText, type ShownChange } from './copy';

export interface Change {
  busy: boolean;
  /** Why the last change was not made, or null. */
  problem: string | null;
  run: (send: () => Promise<ConnectorChange>) => Promise<void>;
}

async function resultOf(send: () => Promise<ConnectorChange>): Promise<ShownChange> {
  try {
    return await send();
  } catch {
    return { kind: 'not_sent' };
  }
}

/** Sends one change at a time, and says why when it was not made. */
export function useChange(onDone: () => void): Change {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);
  const run: Change['run'] = async (send) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const result = await resultOf(send);
    sending.current = false;
    setBusy(false);
    setProblem(problemText(result));
    if (result.kind === 'done') {
      onDone();
    }
  };
  return { busy, problem, run };
}
