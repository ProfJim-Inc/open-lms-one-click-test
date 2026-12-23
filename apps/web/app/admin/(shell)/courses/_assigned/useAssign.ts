'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { assignCourseAction, countAssignmentAction } from '../_actions/actions';
import type { Audience, CountResult } from '../_actions/assign';
import type { Failure } from '../_actions/outcome';
import { targetOf } from './model';

const UNREACHABLE = { kind: 'unreachable' } as const;

export interface Choice {
  audience: Audience;
  includeBelow: boolean;
}

/** `count` is null while people are being counted. Only the answer for the latest choice is kept. */
function useCount(courseId: string) {
  const [count, setCount] = useState<CountResult | null>(null);
  const turn = useRef(0);
  const ask = async ({ audience, includeBelow }: Choice): Promise<void> => {
    turn.current += 1;
    const mine = turn.current;
    setCount(null);
    const target = targetOf(audience, includeBelow);
    const result = await countAssignmentAction(courseId, target).catch(() => UNREACHABLE);
    if (turn.current === mine) {
      setCount(result);
    }
  };
  return { count, ask };
}

export type OnAssigned = (name: string, created: boolean) => void;

/** Choosing who gets the course: every choice is counted first, and can be saved only then. */
export function useAssign(courseId: string, onAssigned: OnAssigned) {
  const router = useRouter();
  const { count, ask } = useCount(courseId);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const sending = useRef(false);
  const unsure = useRef(false);

  const choose = (next: Choice): void => {
    setChoice(next);
    setFailure(null);
    void ask(next);
  };

  const save = async (): Promise<void> => {
    if (sending.current || choice === null || count?.kind !== 'counted') {
      return;
    }
    sending.current = true;
    setSaving(true);
    setFailure(null);
    const target = targetOf(choice.audience, choice.includeBelow);
    const result = await assignCourseAction(courseId, target).catch(() => UNREACHABLE);
    sending.current = false;
    setSaving(false);
    if (result.kind === 'assigned') {
      router.refresh();
      onAssigned(choice.audience.name, result.created);
    } else {
      unsure.current ||= result.kind === 'unreachable';
      setFailure(result);
    }
  };

  /**
   * On leaving without a yes. A save that got no answer may be in the list by now. The page is not
   * read again before this: while the LMS is down, that would take the popup and its message away.
   */
  const leave = (): void => {
    if (unsure.current) {
      router.refresh();
    }
  };

  return { choice, count, failure, saving, choose, save, leave };
}

export type Assign = ReturnType<typeof useAssign>;
