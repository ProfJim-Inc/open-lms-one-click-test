import type { RemotePage, RemotePageRequest, SelectOption } from '@open-lms/maker-ui';
import { useRef } from 'react';
import { findAudiencesAction } from '../_actions/actions';
import type { Audience } from '../_actions/assign';
import { describe } from './assign-copy';
import { FIRST_PAGE, placesFor, takePage, withAnswer, type PageStart } from './audience-pages';

const optionOf = (audience: Audience): SelectOption => ({
  value: audience.id,
  label: audience.name,
  description: describe(audience),
});

/** Groups and teams in one list, page by page, keeping each so the one picked can be used. */
export function useAudiencePages(): {
  loadPage: (request: RemotePageRequest) => Promise<RemotePage>;
  found: (id: string) => Audience | undefined;
} {
  const seen = useRef(new Map<string, Audience>());
  const starts = useRef(new Map<string, PageStart>());
  const loadPage = async ({ query, page, pageSize }: RemotePageRequest): Promise<RemotePage> => {
    const start = (page > 1 && starts.current.get(`${page}:${query}`)) || FIRST_PAGE;
    const asked = placesFor(start, pageSize);
    const answer = await findAudiencesAction(query, asked);
    if (answer.kind === 'failed') {
      throw new Error('search failed');
    }
    const { items, rest, hasMore } = takePage(withAnswer(start, asked, answer), pageSize);
    starts.current.set(`${page + 1}:${query}`, rest);
    items.forEach((audience) => seen.current.set(audience.id, audience));
    return { options: items.map(optionOf), hasMore };
  };
  return { loadPage, found: (id) => seen.current.get(id) };
}
