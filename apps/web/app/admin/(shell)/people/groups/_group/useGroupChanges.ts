'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import type { Refused } from '../_actions/outcome';

/** Where on the page a change was made, so its answer is shown next to it. */
export type Place = 'details' | 'add' | 'members' | 'delete' | 'page';

export interface Message {
  place: Place;
  tone: 'done' | 'problem';
  text: string;
  /** No clear answer came, so the page offers to show things as they are now. */
  unsure?: boolean;
}

export interface GroupChanges {
  /** Where a change is on its way; while set, nothing else on the page can be changed. */
  pending: Place | null;
  message: Message | null;
  say: (message: Message | null) => void;
  /** Null when another change was already on its way. */
  run: <R extends { kind: string }>(
    place: Place,
    call: () => Promise<R>,
  ) => Promise<R | Refused | null>;
}

/** A change made at another place is on its way, so this one's control would do nothing. */
export const busyElsewhere = ({ pending }: GroupChanges, place: Place): boolean =>
  pending !== null && pending !== place;

// The call never came back, or the page is older than the server's code.
const NO_ANSWER: Refused = { kind: 'refused', reason: 'unreachable', requestId: null };

const signedOut = (result: { kind: string; reason?: unknown }): boolean =>
  result.kind === 'refused' && result.reason === 'signed_out';

/** Sends one change at a time for one group and keeps what to say about the last one. */
export function useGroupChanges(): GroupChanges {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState<Place | null>(null);
  const [message, say] = useState<Message | null>(null);
  const run = useCallback<GroupChanges['run']>(
    async (place, call) => {
      // A second click lands before the first render that disables the control.
      if (busy.current) {
        return null;
      }
      busy.current = true;
      setPending(place);
      say(null);
      const result = await call().catch(() => NO_ANSWER);
      busy.current = false;
      setPending(null);
      if (signedOut(result)) {
        router.refresh();
      }
      return result;
    },
    [router],
  );
  return { pending, message, say, run };
}
