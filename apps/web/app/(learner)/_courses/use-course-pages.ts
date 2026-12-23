'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import type { MyCourse, MyCourseList } from '../../_api/my-course';
import { fetchCourses } from '../_client/learner-api';

export interface CoursePages {
  /** The first page these rows grew from; a new one from the server starts the list again. */
  source: MyCourseList;
  items: readonly MyCourse[];
  cursor: string | null;
  status: 'idle' | 'loading' | 'failed';
  /** Where the page added last starts; -1 before any was added. */
  firstAdded: number;
}

// The sign-in ended, or the cursor went stale: the server draws the page again from the start.
const START_AGAIN = new Set(['unauthenticated', 'validation_failed']);

const start = (source: MyCourseList): CoursePages => ({
  source,
  items: source.items,
  cursor: source.nextCursor,
  status: 'idle',
  firstAdded: -1,
});

function append(pages: CoursePages, page: MyCourseList): CoursePages {
  const seen = new Set(pages.items.map((item) => item.enrolmentId));
  const fresh = page.items.filter((item) => !seen.has(item.enrolmentId));
  return {
    ...pages,
    items: [...pages.items, ...fresh],
    cursor: page.nextCursor,
    status: 'idle',
    firstAdded: fresh.length > 0 ? pages.items.length : -1,
  };
}

/** The courses shown so far, and "show more": one page at a time, by the API's cursor. */
export function useCoursePages(first: MyCourseList): { pages: CoursePages; more: () => void } {
  const router = useRouter();
  const [pages, setPages] = useState(() => start(first));
  const busy = useRef(false);
  if (pages.source !== first) {
    setPages(start(first));
  }
  const { source, cursor } = pages;
  const more = useCallback(() => {
    if (busy.current || cursor === null) {
      return;
    }
    busy.current = true;
    const set = (next: (now: CoursePages) => CoursePages) =>
      setPages((now) => (now.source === source ? next(now) : now));
    set((now) => ({ ...now, status: 'loading' }));
    void fetchCourses(cursor).then((result) => {
      busy.current = false;
      if (result.ok) {
        return set((now) => append(now, result.data));
      }
      if (START_AGAIN.has(result.failure.code)) {
        router.refresh();
        return set((now) => ({ ...now, status: 'idle' }));
      }
      return set((now) => ({ ...now, status: 'failed' }));
    });
  }, [cursor, router, source]);
  return { pages, more };
}
