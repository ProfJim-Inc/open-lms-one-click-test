'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { enrolRoundAction } from '../_actions/actions';
import type { Candidate } from '../_actions/enrol';
import { canRetry, enrolInRounds, type Enrolled } from './rounds';

export type Step =
  | { kind: 'choosing' }
  | { kind: 'running'; done: number; total: number }
  | { kind: 'finished'; results: Enrolled[] };

/** Who is chosen, and enrolling them. Choices outlive a search, so they are kept with names. */
export function useEnrolment(courseId: string) {
  const router = useRouter();
  const [chosen, setChosen] = useState<ReadonlyMap<string, Candidate>>(new Map());
  const [step, setStep] = useState<Step>({ kind: 'choosing' });
  const running = useRef(false);

  const choose = (people: readonly Candidate[], on: boolean) =>
    setChosen((before) => {
      const next = new Map(before);
      people.forEach((person) => (on ? next.set(person.id, person) : next.delete(person.id)));
      return next;
    });

  const enrol = async (ids: readonly string[], settled: readonly Enrolled[] = []) => {
    if (running.current || ids.length === 0) {
      return;
    }
    running.current = true;
    const total = ids.length;
    setStep({ kind: 'running', done: 0, total });
    const results = await enrolInRounds(
      ids,
      (round) => enrolRoundAction(courseId, round),
      (done) => setStep({ kind: 'running', done, total }),
    );
    running.current = false;
    setStep({ kind: 'finished', results: [...settled, ...results] });
    router.refresh();
  };

  return {
    chosen,
    step,
    choose,
    clear: () => setChosen(new Map()),
    start: () => enrol([...chosen.keys()]),
    /** Sends again only those that can end differently; the others keep their answer. */
    retry: (results: readonly Enrolled[]) =>
      enrol(
        results.filter(canRetry).map(({ userId }) => userId),
        results.filter((result) => !canRetry(result)),
      ),
  };
}

export type Enrolment = ReturnType<typeof useEnrolment>;
