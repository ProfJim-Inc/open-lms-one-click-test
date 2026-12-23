'use client';

import type { PathCourse } from '@open-lms/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { findCoursesAction } from '../_actions/actions';

interface Page {
  courses: PathCourse[];
  next: string | null;
}

export interface FoundCourses extends Page {
  loading: boolean;
  failed: boolean;
  search: (q: string) => void;
  more: () => void;
  /** Asks the last search again, after it failed. */
  retry: () => void;
}

const NOTHING: Page = { courses: [], next: null };

/** The courses found, a page at a time. Only the answer to the latest question is shown. */
export function useFoundCourses(): FoundCourses {
  const [found, setFound] = useState<Page>(NOTHING);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const asked = useRef({ turn: 0, q: '' });

  const ask = useCallback(async (q: string, after: string | null): Promise<void> => {
    const turn = asked.current.turn + 1;
    asked.current = { turn, q };
    setLoading(true);
    setFailed(false);
    const result = await findCoursesAction(q, after).catch(() => null);
    if (asked.current.turn !== turn) {
      return;
    }
    setLoading(false);
    if (result?.kind !== 'courses') {
      setFailed(true);
      setFound((before) => (after === null ? NOTHING : before));
      return;
    }
    const { courses, next } = result;
    setFound((before) => ({
      courses: after === null ? courses : [...before.courses, ...courses],
      next,
    }));
  }, []);

  useEffect(() => {
    void ask('', null);
  }, [ask]);

  return {
    ...found,
    loading,
    failed,
    search: (q) => void ask(q.trim(), null),
    more: () => void ask(asked.current.q, found.next),
    retry: () => void ask(asked.current.q, null),
  };
}
