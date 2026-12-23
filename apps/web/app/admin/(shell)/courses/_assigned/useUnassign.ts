'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { unassignCourseAction } from '../_actions/actions';
import type { SectionMessage } from '../_course/section-parts';
import { removedText, removeFailed } from './assign-copy';
import type { AssignedRow } from './model';

const UNREACHABLE = { kind: 'unreachable' } as const;

/** The Remove button goes with its row, and focus with it. Focus then moves to the list. */
function useFocusKept(rows: readonly AssignedRow[], asking: AssignedRow | null) {
  const list = useRef<HTMLDivElement>(null);
  const removed = useRef(false);
  useEffect(() => {
    if (removed.current && asking === null && document.activeElement === document.body) {
      removed.current = false;
      list.current?.focus();
    }
  }, [rows, asking]);
  return { list, removed };
}

/** Taking the course from a group or team: asks first, then says what came of it. */
export function useUnassign(courseId: string, rows: readonly AssignedRow[]) {
  const router = useRouter();
  const [asking, setAsking] = useState<AssignedRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<SectionMessage | null>(null);
  const sending = useRef(false);
  const { list, removed } = useFocusKept(rows, asking);

  const remove = async (): Promise<void> => {
    if (asking === null || sending.current) {
      return;
    }
    sending.current = true;
    setBusy(true);
    setMessage(null);
    const result = await unassignCourseAction(courseId, asking.id).catch(() => UNREACHABLE);
    const ok = result.kind === 'done';
    sending.current = false;
    removed.current = ok || result.kind === 'gone';
    setMessage({ ok, text: ok ? removedText(asking.name) : removeFailed(result) });
    setBusy(false);
    setAsking(null);
    // After no answer it may still be removed later. Reading the page again while the LMS is down
    // would take this message away, and the message says to check.
    if (removed.current) {
      router.refresh();
    }
  };

  return {
    asking,
    busy,
    message,
    list,
    ask: setAsking,
    cancel: () => setAsking(null),
    remove,
    say: (text: string) => setMessage({ ok: true, text }),
  };
}

export type Unassign = ReturnType<typeof useUnassign>;
