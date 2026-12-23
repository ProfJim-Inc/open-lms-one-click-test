import type { RemotePage, RemotePageRequest, SelectOption } from '@open-lms/maker-ui';
import { useRef } from 'react';
import type { Found } from './find';

/** Reads one page of matches; `after` is the `next` of the page before, null for the first. */
export type FindPage<T> = (query: string, after: string | null) => Promise<Found<T>>;

/** The picker asks for numbered pages and the API gives cursors, so each one is remembered. */
export function useCursorPages<T>(
  find: FindPage<T>,
  optionOf: (item: T) => SelectOption,
): (request: RemotePageRequest) => Promise<RemotePage> {
  const cursors = useRef(new Map<string, string | null>());
  return async ({ query, page }) => {
    const after = page === 1 ? null : (cursors.current.get(`${page}:${query}`) ?? null);
    const found = await find(query, after);
    if (found.kind === 'failed') {
      throw new Error('search failed');
    }
    cursors.current.set(`${page + 1}:${query}`, found.next);
    return { options: found.items.map(optionOf), hasMore: found.next !== null };
  };
}
