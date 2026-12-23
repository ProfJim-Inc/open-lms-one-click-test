'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Navigate, Paged } from './navigation';

export type Step = 'back' | 'next';

export interface Paging<S extends Paged> {
  results: RefObject<HTMLDivElement | null>;
  /** The page change on its way, if the last change asked for is one. */
  paging: Step | null;
  page: (step: Step, after: string | null) => void;
  /** A search or filter: no longer paging, so focus stays where the person is. */
  change: Navigate<S>;
}

/**
 * Starts everyone at the top of the new rows. The focus alone does not: a region already partly
 * in view is not scrolled to, which leaves a long list at its foot, where the pager is. In one
 * move, as a new page arrives: a glide up a long list takes seconds, and was seen to stop
 * part-way when the page had just become shorter.
 */
function showFromTop(rows: HTMLElement | null): void {
  if (!rows) {
    return;
  }
  rows.focus({ preventScroll: true });
  rows.scrollIntoView({ block: 'start', behavior: 'instant' });
}

/**
 * After Previous or Next, brings the new rows into view and starts keyboard and screen-reader
 * users at them. `shown` is what the server sent; a new one means the page asked for is on screen.
 */
export function usePaging<S extends Paged>(
  shown: unknown,
  go: Navigate<S>,
  pending: boolean,
): Paging<S> {
  const results = useRef<HTMLDivElement>(null);
  const [paging, setPaging] = useState<Step | null>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) {
      moved.current = false;
      showFromTop(results.current);
    }
  }, [shown]);
  const page = (step: Step, after: string | null): void => {
    // A page of a search not yet shown would be a page of the wrong rows.
    if (pending) {
      return;
    }
    moved.current = true;
    setPaging(step);
    go((asked) => ({ ...asked, after }), 'push');
  };
  const change: Navigate<S> = (next, how) => {
    moved.current = false;
    setPaging(null);
    go(next, how);
  };
  return { results, paging, page, change };
}

/** The address still names what could not be shown; this puts what is shown there. */
export function useCleanAddress(wrong: boolean, href: string): void {
  useEffect(() => {
    if (wrong) {
      // Not Next.js's own state: given that, it would keep the old address as the current one.
      window.history.replaceState(null, '', href);
    }
  }, [wrong, href]);
}
