'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Answer, Problem } from './answer';
import { askData, type DataQuery } from './client';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface Pages<T> {
  items: readonly T[];
  hasMore: boolean;
  status: 'idle' | 'loading' | 'loaded' | 'failed';
  problem: Problem | null;
  /** Loads the next page, or the page that failed again. */
  more: () => void;
  /** Reads the list again from its first page, after something in it was changed. */
  again: () => void;
}

interface Held<T> {
  items: readonly T[];
  next: string | null;
  status: Pages<T>['status'];
  problem: Problem | null;
}

const NOTHING = { items: [], next: null, status: 'idle', problem: null } as const;

function after<T>(held: Held<T>, answer: Answer<Page<T>>, more: boolean): Held<T> {
  if (!answer.ok) {
    return { ...held, status: 'failed', problem: answer.problem };
  }
  const { items, nextCursor } = answer.data;
  return {
    items: more ? [...held.items, ...items] : items,
    next: nextCursor,
    status: 'loaded',
    problem: null,
  };
}

function shown<T>({ next, ...held }: Held<T>, ask: (cursor: string | null) => void): Pages<T> {
  return { ...held, hasMore: next !== null, more: () => ask(next), again: () => ask(null) };
}

/**
 * A list read page by page. A new query starts it again, and an answer to an older query is
 * dropped, so a slow search can never replace a later one. `first` is the first page of the
 * query it starts with, when the server has already read it.
 */
export function usePages<T>(query: DataQuery | null, first?: Answer<Page<T>>): Pages<T> {
  const key = query === null ? null : JSON.stringify(query);
  const [held, setHeld] = useState<Held<T>>(() => (first ? after(NOTHING, first, false) : NOTHING));
  const call = useRef<AbortController | null>(null);
  const answered = useRef(first ? key : null);

  const ask = useCallback(
    async (cursor: string | null) => {
      call.current?.abort();
      const mine = new AbortController();
      call.current = mine;
      // The page asked for is the one to ask for again if this fails, never one of an older query.
      setHeld((now) => ({ ...now, next: cursor, status: 'loading', problem: null }));
      const asked = { ...(JSON.parse(key ?? '{}') as DataQuery), ...(cursor ? { cursor } : {}) };
      const answer = await askData<Page<T>>(asked, mine.signal);
      if (call.current === mine) {
        setHeld((now) => after(now, answer, cursor !== null));
      }
    },
    [key],
  );

  useEffect(() => {
    if (key === answered.current) {
      return;
    }
    answered.current = key;
    if (key === null) {
      call.current?.abort();
      call.current = null;
      setHeld(NOTHING);
    } else {
      void ask(null);
    }
  }, [key, ask]);

  return shown(held, (cursor) => void ask(cursor));
}
