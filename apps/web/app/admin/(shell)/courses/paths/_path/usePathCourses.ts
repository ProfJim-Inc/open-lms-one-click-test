'use client';

import type { PathCourse } from '@open-lms/contracts';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { SectionMessage } from '../../_course/section-parts';
import { changeOrderAction } from '../_actions/actions';
import { changedOrder, type OrderChange } from '../_actions/course-order';
import { orderProblem } from './path-copy';

const NO_ANSWER = { kind: 'unreachable' } as const;

/** The courses as they will be. Added ones show once they are saved: only the API knows them. */
function after(courses: readonly PathCourse[], change: OrderChange): readonly PathCourse[] {
  if (change.kind === 'add') {
    return courses;
  }
  const byId = new Map(courses.map((course) => [course.id, course]));
  const ids = changedOrder([...byId.keys()], change) ?? [];
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export interface PathCoursesState {
  courses: readonly PathCourse[];
  message: SectionMessage | null;
  /** Shows the change at once and saves it. `done` is said once it is saved. */
  change: (change: OrderChange, done: string) => Promise<void>;
}

/**
 * The courses of a path, changed one step at a time. Steps are saved in the order they are made.
 * After one that failed the page shows what is saved.
 */
export function usePathCourses(pathId: string, saved: readonly PathCourse[]): PathCoursesState {
  const router = useRouter();
  const [shown, setShown] = useState({ from: saved, courses: saved });
  const [message, setMessage] = useState<SectionMessage | null>(null);
  const [waiting, setWaiting] = useState(0);
  const last = useRef({ known: saved, turn: 0, queue: Promise.resolve() });
  if (shown.from !== saved && waiting === 0) {
    setShown({ from: saved, courses: saved });
  }
  const show = (courses: readonly PathCourse[]) => setShown((now) => ({ ...now, courses }));

  const send = async (turn: number, change: OrderChange, done: string): Promise<void> => {
    const result = await changeOrderAction(pathId, change).catch(() => NO_ANSWER);
    const ok = result.kind === 'saved';
    if (ok) {
      last.current.known = result.courses;
    }
    setMessage(ok ? { ok, text: done } : { ok, text: orderProblem(result) });
    // While more steps are on their way, the page already shows what comes of them.
    if (!ok || last.current.turn === turn) {
      show(last.current.known);
    }
    setWaiting((count) => count - 1);
    if (ok && last.current.turn === turn) {
      // The totals beside the list changed with it.
      router.refresh();
    }
  };

  const change = (asked: OrderChange, done: string): Promise<void> => {
    last.current.turn += 1;
    const { turn } = last.current;
    if (turn === 1) {
      last.current.known = saved;
    }
    setMessage(null);
    setWaiting((count) => count + 1);
    setShown((now) => ({ ...now, courses: after(now.courses, asked) }));
    last.current.queue = last.current.queue.then(() => send(turn, asked, done));
    return last.current.queue;
  };

  return { courses: shown.courses, message, change };
}
