'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { Pages } from '../_data/usePages';

const TAKES_FOCUS = 'a[href], button:not([disabled])';

/**
 * "Show more" goes away with the last page, and the keyboard would be left on nothing. When that
 * happens, the first row the page brought takes the focus. Gives the `more` to call in its place.
 */
export function useMoreFocus(
  list: RefObject<HTMLElement | null> | undefined,
  pages: Pick<Pages<unknown>, 'items' | 'more'>,
): () => void {
  const askedFrom = useRef<number | null>(null);
  const count = pages.items.length;
  useEffect(() => {
    const from = askedFrom.current;
    if (from === null || count <= from) {
      return;
    }
    askedFrom.current = null;
    const row = list?.current?.children[from];
    // On the button still, or wherever the person went meanwhile: then it is not lost.
    if (document.activeElement === document.body && row instanceof HTMLElement) {
      (row.querySelector<HTMLElement>(TAKES_FOCUS) ?? row).focus();
    }
  }, [count, list]);
  return () => {
    askedFrom.current = count;
    pages.more();
  };
}
