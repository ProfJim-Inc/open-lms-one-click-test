import type { RemotePage, RemotePageRequest, SelectOption } from '@open-lms/maker-ui';
import { useRef } from 'react';
import { nameOf, statusLine } from '../../_copy/people';
import { FIND_COPY } from '../_copy/groups';
import { FIND_PATH, type FindResult, type PersonPick } from './find';

/** Why the people could not be searched, in words the picker can show. */
class SearchFailed extends Error {}

export const searchProblem = (problem: unknown): string =>
  problem instanceof SearchFailed ? problem.message : FIND_COPY.failed;

function optionOf(person: PersonPick): SelectOption {
  const email = person.name === null ? [] : [person.email];
  const status = person.status === 'active' ? [] : [statusLine(person.status)];
  return {
    value: person.id,
    label: nameOf(person),
    description: [...email, ...status].join(' · ') || undefined,
    disabled: person.status === 'deactivated',
  };
}

async function ask(query: string, after: string | null, signal: AbortSignal): Promise<FindResult> {
  const params = new URLSearchParams({ q: query, ...(after === null ? {} : { after }) });
  const answer = await fetch(`${FIND_PATH}?${params.toString()}`, { signal }).catch(
    (error: unknown) => {
      // The picker drops a search it gave up on; anything else is the network.
      throw signal.aborted ? error : new SearchFailed(FIND_COPY.unreachable);
    },
  );
  if (!answer.ok) {
    throw new SearchFailed(FIND_COPY.failed);
  }
  return (await answer.json()) as FindResult;
}

/** The picker asks for numbered pages and the API gives cursors, so each one is remembered. */
export function usePeoplePages(): (request: RemotePageRequest) => Promise<RemotePage> {
  const cursors = useRef(new Map<string, string | null>());
  return async ({ query, page, signal }) => {
    const cursor = page === 1 ? null : (cursors.current.get(`${page}:${query}`) ?? null);
    const result = await ask(query, cursor, signal);
    if (result.kind === 'problem') {
      throw new SearchFailed(FIND_COPY[result.reason]);
    }
    cursors.current.set(`${page + 1}:${query}`, result.next);
    return { options: result.people.map(optionOf), hasMore: result.next !== null };
  };
}
