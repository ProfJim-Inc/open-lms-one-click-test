'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { SectionMessage } from '../../_course/section-parts';
import { unassignPathAction } from '../_actions/actions';
import { pathFailure } from '../_copy/reasons';
import { removedText } from './copy';
import type { AssignmentRow } from './model';

const NO_ANSWER = { kind: 'unreachable' } as const;

/** Taking the path from someone: asks first, then says what came of it. */
export function useTake(pathId: string, rows: readonly AssignmentRow[]) {
  const router = useRouter();
  const [asking, setAsking] = useState<AssignmentRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<SectionMessage | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const removed = useRef(false);
  useEffect(() => {
    // The menu that had focus went with its row.
    if (removed.current && asking === null && document.activeElement === document.body) {
      removed.current = false;
      list.current?.focus();
    }
  }, [rows, asking]);
  const take = async (): Promise<void> => {
    if (asking === null || busy) {
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await unassignPathAction(pathId, asking.id).catch(() => NO_ANSWER);
    // Taken away by someone else in the meantime comes to the same.
    const ok = result.kind === 'done' || result.kind === 'gone';
    removed.current = ok;
    setMessage({ ok, text: ok ? removedText(asking.name) : pathFailure(result) });
    setBusy(false);
    setAsking(null);
    if (ok) {
      router.refresh();
    }
  };
  return { asking, busy, message, list, ask: setAsking, take, say: setMessage };
}
