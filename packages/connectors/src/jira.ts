import { jira } from '@corsair-dev/jira';
import { z } from 'zod';
import { catalogProvider, type CatalogSource } from './catalog.js';
import { readJson } from './read-json.js';
import { linkAt, parsed, readPages } from './recent.js';
import { titleOf } from './title.js';
import { ConnectorError, type PersonalProvider } from './types.js';

const SITES = 'https://api.atlassian.com/oauth/token/accessible-resources';
const DOMAINS = ['atlassian.net', 'jira.com'];

const Sites = z.array(
  z.object({
    id: z.string().regex(/^[\w-]{1,100}$/),
    url: z.string(),
    scopes: z.array(z.string()),
  }),
);
const Issues = z.object({
  nextPageToken: z.string().min(1).optional(),
  issues: z.array(
    z.object({
      id: z.string().regex(/^\d{1,30}$/),
      key: z.string().regex(/^[A-Z][A-Z0-9_]*-\d+$/),
      fields: z.object({ summary: z.string().nullish() }),
    }),
  ),
});
const QUERY = {
  jql: '(assignee = currentUser() OR reporter = currentUser() OR watcher = currentUser()) AND updated >= -90d ORDER BY updated DESC',
  fields: 'summary',
  max_results: 100,
};

/** One token can open several sites of a company, and each call names the site it is for. */
const accounts: CatalogSource['accounts'] = async ({ token }, options) => {
  const sites = parsed(Sites, await readJson(new URL(SITES), { key: token, ...options }));
  const own = sites.filter(({ scopes }) => scopes.includes('read:jira-work'));
  if (own.length === 0) {
    throw new ConnectorError('missing_access');
  }
  return own.map(({ id, url }) => ({ token: `atlassian-oauth:${id}:${token}`, instanceUrl: url }));
};

const records: CatalogSource['records'] = async function* (read, { token, instanceUrl }) {
  const [, site] = token.split(':');
  const issues = readPages(async (next_page_token) => {
    const page = parsed(Issues, await read('issues.search', { ...QUERY, next_page_token }));
    return { items: page.issues, next: page.nextPageToken };
  });
  for await (const { id, key, fields } of issues) {
    const title = titleOf([key, fields.summary].filter(Boolean).join(' '));
    const url = linkAt(DOMAINS, `${instanceUrl}/browse/${key}`);
    // Two sites can use the same numbers.
    yield { kind: 'ticket', id: `${site}:${id}`, title, url };
  }
};

/** The issues a person has, made or watches in Jira. */
export const jiraProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'jira',
    name: 'Jira',
    package: jira({}),
    oauth: {
      scopes: ['read:jira-work', 'offline_access'],
      unnamedScopes: ['offline_access'],
      tokenBody: 'json',
    },
    accounts,
    records,
  });
