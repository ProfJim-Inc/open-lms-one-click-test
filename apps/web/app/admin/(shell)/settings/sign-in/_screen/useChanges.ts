'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import type { Refused } from '../_actions/outcome';
import { reasonText } from '../_copy/reasons';

/** How the last change in a card ended. */
export interface Said {
  tone: 'done' | 'problem';
  text: string;
  /** No clear answer came, so the card offers to show things as they are now. */
  unsure?: boolean;
}

export interface Changes {
  /** A change is on its way; while it is, nothing else in the card is sent. */
  pending: boolean;
  said: Said | null;
  say: (said: Said | null) => void;
  /** Null when another change was already on its way. */
  run: <R extends { kind: string }>(call: () => Promise<R>) => Promise<R | Refused | null>;
}

// The call never came back, or the page is older than the server's code.
const NO_ANSWER: Refused = { kind: 'refused', reason: 'unreachable', requestId: null };
// After these the page no longer shows what the API holds.
const STALE: ReadonlySet<string> = new Set(['signed_out', 'gone', 'not_allowed']);

function leavesPageStale(result: { kind: string; reason?: string }): boolean {
  if (result.kind === 'invalid') {
    return false;
  }
  return result.kind !== 'refused' || STALE.has(result.reason ?? '');
}

/** Why a change did not happen, as something to say. */
export const problemOf = ({ reason, requestId }: Refused): Said => ({
  tone: 'problem',
  text: reasonText(reason, requestId),
  unsure: reason === 'unreachable',
});

/** Sends one change at a time for one card and keeps what to say about the last one. */
export function useChanges(): Changes {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [said, say] = useState<Said | null>(null);
  const run = useCallback<Changes['run']>(
    async (call) => {
      // A second click lands before the first render that disables the control.
      if (busy.current) {
        return null;
      }
      busy.current = true;
      setPending(true);
      say(null);
      const result = await call().catch(() => NO_ANSWER);
      busy.current = false;
      setPending(false);
      if (leavesPageStale(result)) {
        router.refresh();
      }
      return result;
    },
    [router],
  );
  return { pending, said, say, run };
}
