'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Failure } from '../../_actions/outcome';
import { findItemsAction } from './actions';
import type { FindResult, LibraryPick } from './find-items';

interface Found {
  items: LibraryPick[];
  next: string | null;
}

export interface LibraryItems extends Found {
  /** The search the items are an answer to. */
  search: string;
  loading: boolean;
  failure: Failure | null;
  find: (search: string) => void;
  more: () => void;
  /** Asks again for what failed: the search, or its next page. */
  retry: () => void;
}

const NOTHING: Found = { items: [], next: null };

const ask = (search: string, cursor: string | null): Promise<FindResult> =>
  findItemsAction({
    ...(search === '' ? {} : { search }),
    ...(cursor === null ? {} : { cursor }),
  }).catch(() => ({ kind: 'unreachable' }));

/** The library, a page at a time. Only the answer to the latest question is shown. */
export function useLibraryItems(): LibraryItems {
  const [found, setFound] = useState<Found>(NOTHING);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const asked = useRef({ turn: 0, search: '', cursor: null as string | null });

  const load = useCallback(async (search: string, cursor: string | null) => {
    const turn = asked.current.turn + 1;
    asked.current = { turn, search, cursor };
    setLoading(true);
    setFailure(null);
    const result = await ask(search, cursor);
    if (asked.current.turn !== turn) {
      return;
    }
    setLoading(false);
    if (result.kind === 'found') {
      const { items, next } = result;
      setFound((before) => ({ next, items: cursor ? [...before.items, ...items] : items }));
      return;
    }
    setFailure(result);
    if (cursor === null) {
      // The items of the search before are not an answer to this one.
      setFound(NOTHING);
    }
  }, []);

  useEffect(() => {
    void load('', null);
  }, [load]);

  return {
    ...found,
    search: asked.current.search,
    loading,
    failure,
    find: (search) => void load(search.trim(), null),
    more: () => void load(asked.current.search, found.next),
    retry: () => void load(asked.current.search, asked.current.cursor),
  };
}
