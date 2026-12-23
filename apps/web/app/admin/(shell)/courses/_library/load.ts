import 'server-only';
import { fetchLibrary, type LibraryItem } from '../../../../_api/library';
import { loadPage, type PageLoad } from '../../../_list/load-page';
import { libraryApiQuery, type LibraryState } from './library-state';

export type ShownLibraryKind = LibraryItem['content']['kind'];

/** What a card of the library shows. Nothing else about an item is sent to the browser. */
export interface LibraryCard {
  id: string;
  title: string;
  kind: ShownLibraryKind;
  thumbnailUrl: string | null;
}

export type LibraryView = PageLoad<LibraryState, LibraryCard> & {
  /** How many items fit the search and the type, over all pages. */
  total: number;
};

export const toLibraryCard = ({ id, title, content, thumbnailUrl }: LibraryItem): LibraryCard => ({
  id,
  title,
  kind: content.kind,
  thumbnailUrl,
});

/** The items for the state in the address, or the reason there are none. */
export async function loadLibrary(state: LibraryState): Promise<LibraryView> {
  let total = 0;
  const view = await loadPage(state, async (asked) => {
    const answer = await fetchLibrary(libraryApiQuery(asked));
    if (!answer.ok) {
      return answer;
    }
    total = answer.data.total;
    const { items, nextCursor } = answer.data;
    return { ok: true, data: { items: items.map(toLibraryCard), nextCursor } };
  });
  return { ...view, total };
}
