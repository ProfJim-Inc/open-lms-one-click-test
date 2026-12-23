import { linear } from '@corsair-dev/linear';
import { z } from 'zod';
import { catalogProvider, type CatalogSource } from './catalog.js';
import { linkAt, parsed, readPages, recentSince } from './recent.js';
import { titleOf } from './title.js';
import { type PersonalProvider } from './types.js';

const Issues = z.object({
  nodes: z.array(
    z.object({
      id: z.string().regex(/^[\w-]{1,100}$/),
      identifier: z.string(),
      title: z.string(),
      url: z.string().optional(),
    }),
  ),
  pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullish() }),
});

const records: CatalogSource['records'] = async function* (read) {
  const query = {
    assignee: 'me',
    updatedAfter: recentSince(),
    orderBy: 'updatedAt',
    first: 100,
  };
  const issues = readPages(async (after) => {
    const { nodes, pageInfo } = parsed(Issues, await read('issues.list', { ...query, after }));
    return {
      items: nodes,
      next: pageInfo.hasNextPage ? (pageInfo.endCursor ?? undefined) : undefined,
    };
  });
  for await (const { id, identifier, title, url } of issues) {
    const name = titleOf(`${identifier} ${title}`);
    yield { kind: 'ticket', id, title: name, url: linkAt(['linear.app'], url) };
  }
};

/** The issues assigned to a person in Linear. */
export const linearProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'linear',
    name: 'Linear',
    package: linear({}),
    oauth: { scopes: ['read'], revokeUrl: 'https://api.linear.app/oauth/revoke' },
    records,
  });
