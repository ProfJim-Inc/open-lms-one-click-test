'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { previousPage, rememberPage, type PreviousPage } from './trail';

/** What every paged list's state has: the API's cursor for the page shown, null on the first. */
export interface Paged {
  after: string | null;
}

/** `replace` for a search as it is typed, so Back does not step through every letter. */
export type NavigateHow = 'push' | 'replace';
/** A change worked out from the list as last asked for, which may not be on screen yet. */
export type ListChange<S extends Paged> = (asked: S) => S;
export type Navigate<S extends Paged> = (change: ListChange<S>, how: NavigateHow) => void;

export interface ListNavigation<S extends Paged> {
  /** True from a change of search, filter or page until its rows are on screen. */
  pending: boolean;
  go: Navigate<S>;
}

/**
 * Every change of the list is a change of address. Next.js drops the answer to an older change
 * when a newer one was made, so a slow search can never overwrite a later one.
 */
export function useListNavigation<S extends Paged>(
  shown: S,
  hrefOf: (state: S) => string,
): ListNavigation<S> {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const asked = useRef(shown);
  const href = useRef(hrefOf);
  const shownHref = hrefOf(shown);
  useEffect(() => {
    href.current = hrefOf;
  });
  useEffect(() => {
    // Next.js shows only the answer to the last change asked for, or the page Back led to.
    asked.current = shown;
  }, [shownHref]);
  const go = useCallback<Navigate<S>>(
    (change, how) => {
      const next = change(asked.current);
      asked.current = next;
      startTransition(() => router[how](href.current(next), { scroll: false }));
    },
    [router],
  );
  return { pending, go };
}

function readTrail(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeTrail(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Storage can be turned off. "Previous" then falls back to "First page".
  }
}

const UNKNOWN: PreviousPage = { known: false };

export interface TrailPlace {
  /** Where this tab keeps the list's trail. */
  key: string;
  /** The list's address without the page position. */
  filters: string;
  after: string | null;
  next: string | null;
}

/** Notes the page being shown, and says which page came before it when this tab knows. */
export function usePreviousPage({ key, filters, after, next }: TrailPlace): PreviousPage {
  const [previous, setPrevious] = useState<PreviousPage>(UNKNOWN);
  useEffect(() => {
    const stored = readTrail(key);
    const updated = rememberPage(stored, { filters, after, next });
    if (updated !== null && updated !== stored) {
      writeTrail(key, updated);
    }
    setPrevious(after === null ? UNKNOWN : previousPage(updated, filters, after));
  }, [key, filters, after, next]);
  return previous;
}
