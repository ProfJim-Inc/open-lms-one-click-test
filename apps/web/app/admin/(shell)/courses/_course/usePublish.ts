'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { publishCourseAction } from '../_actions/actions';
import type { PublishResult } from '../_actions/change';
import { publishedPath } from './model';

export interface Publishing {
  busy: boolean;
  /** The answer to the last change, with what was asked. Null until one is made. */
  outcome: { asked: boolean; result: PublishResult } | null;
  change: (published: boolean) => Promise<void>;
}

/** Publishes or unpublishes one course, one change at a time. Publishing leads to its own page. */
export function usePublish(id: string): Publishing {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Publishing['outcome']>(null);
  const sending = useRef(false);
  const change = async (published: boolean) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setBusy(true);
    setOutcome(null);
    const result = await publishCourseAction(id, published).catch((): PublishResult => ({
      kind: 'unreachable',
    }));
    if (published && result.kind === 'done') {
      // Busy until the next page is there: this one already offers "Unpublish" underneath.
      router.push(publishedPath(id));
      return;
    }
    sending.current = false;
    setBusy(false);
    setOutcome({ asked: published, result });
  };
  return { busy, outcome, change };
}
