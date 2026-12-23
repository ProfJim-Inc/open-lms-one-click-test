import { salesforce } from '@corsair-dev/salesforce';
import { z } from 'zod';
import { catalogProvider, type CatalogSource } from './catalog.js';
import { linkAt, parsed } from './recent.js';
import { titleOf } from './title.js';
import { ConnectorError, type PersonalProvider } from './types.js';

const KINDS = { Account: 'account', Opportunity: 'deal' } as const;
// Salesforce keeps what someone viewed for 90 days, and at most 200 of each kind.
const QUERY =
  "SELECT Id, Name, Type FROM RecentlyViewed WHERE Type IN ('Account', 'Opportunity') " +
  'AND LastViewedDate != null ORDER BY LastViewedDate DESC LIMIT 300';

const Answer = z.object({
  records: z.array(
    z.object({
      Id: z.string().regex(/^[a-zA-Z0-9]{15,18}$/),
      Name: z.string().nullable(),
      Type: z.enum(['Account', 'Opportunity']),
    }),
  ),
});

const records: CatalogSource['records'] = async function* (read, { instanceUrl }) {
  // The token is sent to this address, so it must be one of Salesforce's own.
  const home = linkAt(['salesforce.com'], instanceUrl);
  if (!home) {
    throw new ConnectorError('unavailable');
  }
  const answer = parsed(Answer, await read('soqlSosl.query', { q: QUERY }));
  for (const { Id: id, Name, Type } of answer.records) {
    yield { kind: KINDS[Type], id, title: titleOf(Name), url: new URL(`/${id}`, home).href };
  }
};

/** The accounts and opportunities a person viewed lately in Salesforce. */
export const salesforceProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'salesforce',
    name: 'Salesforce',
    package: salesforce({}),
    oauth: {
      // Salesforce has no read-only scope. Only the catalog's read endpoints are ever called.
      scopes: ['api', 'refresh_token'],
      revokeUrl: 'https://login.salesforce.com/services/oauth2/revoke',
    },
    records,
  });
