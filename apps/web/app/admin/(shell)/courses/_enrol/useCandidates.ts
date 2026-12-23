'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { searchPeopleAction } from '../_actions/actions';
import type { Candidate, SearchResult } from '../_actions/enrol';
import type { Failure } from '../_actions/outcome';

export interface Candidates {
  people: Candidate[];
  next: string | null;
  loading: boolean;
  failure: Failure | null;
  search: (q: string) => void;
  more: () => void;
  /** Asks the last search again, after it failed. */
  retry: () => void;
}

interface Found {
  people: Candidate[];
  next: string | null;
}

const NOBODY: Found = { people: [], next: null };

const questionOf = (q: string, after: string | null) => ({
  ...(q === '' ? {} : { q }),
  ...(after === null ? {} : { after }),
});

const searchPeople = (q: string, after: string | null): Promise<SearchResult> =>
  searchPeopleAction(questionOf(q, after)).catch(() => ({ kind: 'unreachable' }));

/** The people found, a page at a time. Only the answer to the latest question is shown. */
export function useCandidates(): Candidates {
  const [found, setFound] = useState<Found>(NOBODY);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const asked = useRef({ turn: 0, q: '' });

  const ask = useCallback(async (q: string, after: string | null) => {
    const turn = asked.current.turn + 1;
    asked.current = { turn, q };
    setLoading(true);
    setFailure(null);
    const result = await searchPeople(q, after);
    if (asked.current.turn !== turn) {
      return;
    }
    setLoading(false);
    if (result.kind !== 'people') {
      setFailure(result);
      if (after === null) {
        // The people of the search before are not an answer to this one.
        setFound(NOBODY);
      }
      return;
    }
    setFound((before) => ({
      people: after === null ? result.people : [...before.people, ...result.people],
      next: result.next,
    }));
  }, []);

  useEffect(() => {
    void ask('', null);
  }, [ask]);

  return {
    ...found,
    loading,
    failure,
    search: (q) => void ask(q.trim(), null),
    more: () => void ask(asked.current.q, found.next),
    retry: () => void ask(asked.current.q, null),
  };
}
