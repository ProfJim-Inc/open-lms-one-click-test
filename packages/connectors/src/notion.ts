import { notion } from '@corsair-dev/notion';
import { z } from 'zod';
import { catalogProvider, type CatalogSource } from './catalog.js';
import { linkAt, parsed, readPages } from './recent.js';
import { titleOf } from './title.js';
import { type PersonalProvider } from './types.js';

const Pages = z.object({
  next_cursor: z.string().nullish(),
  results: z.array(
    z.object({
      id: z.string().regex(/^[0-9a-f-]{32,36}$/),
      url: z.string().optional(),
      properties: z.record(z.string(), z.unknown()),
    }),
  ),
});
// A page keeps its title in whichever of its properties has this type.
const Title = z.object({
  type: z.literal('title'),
  title: z.array(z.object({ plain_text: z.string() })),
});

function nameOf(properties: Record<string, unknown>): string {
  for (const property of Object.values(properties)) {
    const found = Title.safeParse(property);
    if (found.success) {
      return found.data.title.map(({ plain_text }) => plain_text).join('');
    }
  }
  return '';
}

const records: CatalogSource['records'] = async function* (read) {
  const query = {
    filter: { property: 'object', value: 'page' },
    sort: { timestamp: 'last_edited_time', direction: 'descending' },
    page_size: 100,
  };
  const pages = readPages(async (start_cursor) => {
    const page = parsed(Pages, await read('pages.searchPage', { ...query, start_cursor }));
    return { items: page.results, next: page.next_cursor ?? undefined };
  });
  for await (const { id, url, properties } of pages) {
    const title = titleOf(nameOf(properties));
    yield { kind: 'doc', id, title, url: linkAt(['notion.so', 'notion.com'], url) };
  }
};

/** The pages a person picked for the LMS when they signed in to Notion, latest edited first. */
export const notionProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'notion',
    name: 'Notion',
    package: notion({}),
    // Notion has no scopes: what an app may do is set on the app, and the person picks the pages.
    oauth: { scopes: [], tokenBody: 'json', appInHeader: true, extra: { owner: 'user' } },
    records,
  });
