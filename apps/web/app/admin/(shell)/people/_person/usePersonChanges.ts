'use client';

import type { Person } from '@open-lms/contracts';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { changePersonAction } from '../_actions/actions';
import type { ChangeResult } from '../_actions/change';
import { changedBehindYou, type PersonAction } from './rules';

/** The call never reached the web server, or the page is older than the server's code. */
export type SentResult = ChangeResult | { kind: 'not_sent' };

export interface Outcome {
  action: PersonAction;
  result: SentResult;
}

export interface PersonChanges {
  /** The change on its way; while set, nothing else on the page can be changed. */
  pending: PersonAction | null;
  /** How the last change ended, until the next one starts. */
  outcome: Outcome | null;
  /** The person turned out to differ from what the page showed, beyond the viewer's own change. */
  stale: boolean;
  run: (action: PersonAction) => Promise<SentResult | null>;
  /** Forgets how the last change ended, once the page is asked to show the person afresh. */
  clear: () => void;
}

function isStale(shown: Person, action: PersonAction, result: SentResult): boolean {
  if (result.kind === 'done') {
    return changedBehindYou(shown, action, result.person);
  }
  return result.kind === 'refused' && result.person !== null
    ? changedBehindYou(shown, null, result.person)
    : false;
}

async function send(id: string, action: PersonAction): Promise<SentResult> {
  try {
    return await changePersonAction(id, action);
  } catch {
    return { kind: 'not_sent' };
  }
}

/** Sends one change at a time for one person and keeps how it ended. */
export function usePersonChanges(person: Person): PersonChanges {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState<PersonAction | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [stale, setStale] = useState(false);
  const run = useCallback(
    async (action: PersonAction): Promise<SentResult | null> => {
      // A second click lands before the first render that disables the control.
      if (busy.current) {
        return null;
      }
      busy.current = true;
      setPending(action);
      setOutcome(null);
      const result = await send(person.id, action);
      busy.current = false;
      setPending(null);
      setOutcome({ action, result });
      setStale(isStale(person, action, result));
      if (result.kind === 'signed_out') {
        router.refresh();
      }
      return result;
    },
    [person, router],
  );
  const clear = useCallback(() => setOutcome(null), []);
  return { pending, outcome, stale, run, clear };
}
