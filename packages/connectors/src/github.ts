import { github } from '@corsair-dev/github';
import { z } from 'zod';
import { catalogProvider, type CatalogSource } from './catalog.js';
import { linkAt, MAX_RECENT, parsed, readPages, recentSince } from './recent.js';
import { titleOf } from './title.js';
import { type PersonalProvider } from './types.js';

const PAGE_SIZE = 50;
// GitHub refuses a search for both at once.
const KINDS = ['is:issue', 'is:pull-request'];

const Found = z.object({
  items: z.array(z.object({ id: z.number().int(), title: z.string(), htmlUrl: z.string() })),
});

const records: CatalogSource['records'] = async function* (read) {
  const since = recentSince().slice(0, 10);
  for (const kind of KINDS) {
    const query = {
      q: `${kind} involves:@me updated:>=${since}`,
      sort: 'updated',
      order: 'desc',
      perPage: PAGE_SIZE,
    };
    const issues = readPages(async (at) => {
      const page = Number(at ?? 1);
      const { items } = parsed(Found, await read('search.issues', { ...query, page }));
      return { items, next: items.length === PAGE_SIZE ? String(page + 1) : undefined };
    }, MAX_RECENT / KINDS.length);
    for await (const { id, title, htmlUrl } of issues) {
      const url = linkAt(['github.com'], htmlUrl);
      yield { kind: 'ticket', id: String(id), title: titleOf(title), url };
    }
  }
};

/** The issues and pull requests a person takes part in on GitHub. */
export const githubProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'github',
    name: 'GitHub',
    package: github({}),
    // Needs a GitHub App, whose own permissions are read-only. An OAuth app could only ask to write.
    oauth: { scopes: ['offline_access'], unnamedScopes: ['offline_access'] },
    records,
  });
