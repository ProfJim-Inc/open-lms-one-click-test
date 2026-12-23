'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useTransition } from 'react';

/** The page's own address with a position in the list, keeping what else the address holds. */
export function pageHref(base: string, after: string | null): string {
  const [path = base, query] = base.split('?');
  const params = new URLSearchParams(query);
  if (after !== null) {
    params.set('after', after);
  }
  return params.size === 0 ? path : `${path}?${params}`;
}

/** Paging that keeps the place on the page and moves focus to the new learners. */
export function usePages(base: string, after: string | null) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const paged = useRef(false);
  useEffect(() => {
    if (paged.current) {
      paged.current = false;
      list.current?.focus();
    }
  }, [after]);
  const go = (to: string | null) => {
    paged.current = true;
    start(() => router.push(pageHref(base, to), { scroll: false }));
  };
  return { pending, list, go };
}
