import type { RemotePage, RemotePageRequest } from '@open-lms/maker-ui';
import { useRef } from 'react';
import { TEAMS_PATH } from './address';
import * as C from './copy';
import type { TeamOption, TeamsFound } from './teams';

/** The choice that takes the filter off. */
export const EVERY_TEAM = 'all';

const optionOf = ({ id, name, path }: TeamOption) => ({
  value: id,
  label: name,
  ...(path === '' ? {} : { description: path }),
});

/** The filter asks for numbered pages and the API gives cursors, so each one is remembered. */
export function useTeamPages(): (request: RemotePageRequest) => Promise<RemotePage> {
  const cursors = useRef(new Map<string, string | null>());
  return async ({ query, page, signal }) => {
    const after = page === 1 ? null : (cursors.current.get(`${page}:${query}`) ?? null);
    const params = new URLSearchParams({ q: query, ...(after === null ? {} : { after }) });
    const answer = await fetch(`${TEAMS_PATH}?${params}`, { signal });
    const found = answer.ok ? ((await answer.json()) as TeamsFound) : null;
    if (found?.kind !== 'found') {
      throw new Error('search failed');
    }
    cursors.current.set(`${page + 1}:${query}`, found.next);
    const first = page === 1 && query.trim() === '';
    const every = first ? [{ value: EVERY_TEAM, label: C.EVERY_TEAM }] : [];
    return { options: [...every, ...found.teams.map(optionOf)], hasMore: found.next !== null };
  };
}
