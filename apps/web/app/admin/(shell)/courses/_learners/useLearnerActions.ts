'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { enrolRoundAction, removeLearnerAction } from '../_actions/actions';
import { failureText } from '../_copy/reasons';
import { outcomeText } from '../_enrol/enrol-copy';
import { LEARNERS_COPY } from './learners-copy';
import type { LearnerRow } from './model';

export interface LearnerMessage {
  text: string;
  /** False when the change did not happen. */
  ok: boolean;
}

const UNREACHABLE: LearnerMessage = { ok: false, text: failureText({ kind: 'unreachable' }, '') };

async function removed(courseId: string, row: LearnerRow): Promise<LearnerMessage> {
  const result = await removeLearnerAction(courseId, row.userId);
  if (result.kind === 'done') {
    return { ok: true, text: `${row.name} was removed. What they did is kept.` };
  }
  if (result.kind === 'kept') {
    return { ok: false, text: `${row.name} is still enrolled. ${LEARNERS_COPY.keptByRule}` };
  }
  const text =
    result.kind === 'gone'
      ? LEARNERS_COPY.alreadyRemoved
      : failureText(result, `${row.name} is still enrolled. ${LEARNERS_COPY.notRemoved}`);
  return { ok: false, text };
}

async function enrolledAgain(courseId: string, row: LearnerRow): Promise<LearnerMessage> {
  const [answer] = await enrolRoundAction(courseId, [row.userId]);
  const outcome = answer?.outcome ?? 'failed';
  return outcome === 'enrolled'
    ? { ok: true, text: `${row.name} is enrolled again, with the progress they had.` }
    : { ok: false, text: `${row.name} was not enrolled: ${outcomeText(outcome)}` };
}

/** Removing a learner (asked first) and enrolling them again, one change at a time. */
export function useLearnerActions(courseId: string) {
  const router = useRouter();
  const [asking, setAsking] = useState<LearnerRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<LearnerMessage | null>(null);
  const sending = useRef(false);

  const run = async (change: typeof removed, row: LearnerRow) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setBusy(true);
    setMessage(null);
    setMessage(await change(courseId, row).catch(() => UNREACHABLE));
    sending.current = false;
    setBusy(false);
    setAsking(null);
    router.refresh();
  };

  return {
    asking,
    busy,
    message,
    cancel: () => setAsking(null),
    remove: () => (asking ? run(removed, asking) : Promise.resolve()),
    /** The row's one button: asks before removing, enrols a removed person straight away. */
    start: (row: LearnerRow) => {
      if (row.removed) {
        void run(enrolledAgain, row);
      } else if (!sending.current) {
        setAsking(row);
      }
    },
  };
}

export type LearnerActions = ReturnType<typeof useLearnerActions>;
