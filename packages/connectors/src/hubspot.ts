import { z } from 'zod';
import {
  accessWith,
  finishSignIn,
  postForm,
  revokeToken,
  signInUrl,
  type OAuthSettings,
} from './oauth.js';
import { readJson } from './read-json.js';
import { MAX_RECENT, parsed } from './recent.js';
import { titleOf } from './title.js';
import {
  ConnectorError,
  type PersonalProvider,
  type ProviderApp,
  type RecordKind,
  type SourceRecord,
} from './types.js';

const API = 'https://api.hubapi.com';
const SIGN_IN = 'https://api.hubspot.com/oauth/2026-09/token';
const VERSION = '2026-09';
// A provider that keeps handing out next pages would otherwise be read forever.
const MAX_OWNER_PAGES = 200;

const SETTINGS: OAuthSettings = {
  authorizeUrl: 'https://app.hubspot.com/oauth/authorize',
  tokenUrl: SIGN_IN,
  revokeUrl: `${API}/oauth/${VERSION}/token/revoke`,
  revokeAsApp: true,
  scopes: ['crm.objects.companies.read', 'crm.objects.deals.read', 'crm.objects.owners.read'],
};

// `typeId` is HubSpot's own number for the kind of record, used in its links.
const OBJECTS: { kind: RecordKind; name: string; title: string; typeId: string }[] = [
  { kind: 'account', name: 'companies', title: 'name', typeId: '0-2' },
  { kind: 'deal', name: 'deals', title: 'dealname', typeId: '0-3' },
];
type CrmObject = (typeof OBJECTS)[number];

const Person = z.object({ user_id: z.number().int() });
const Owners = z.object({
  results: z.array(z.object({ id: z.string(), userId: z.number().nullish() })),
  paging: z.object({ next: z.object({ after: z.string().min(1) }).optional() }).optional(),
});
const Found = z.object({
  results: z.array(
    z.object({
      id: z.string().regex(/^\d{1,30}$/),
      properties: z.record(z.string(), z.string().nullable()),
    }),
  ),
});
const Account = z.object({
  portalId: z.number().int().positive(),
  uiDomain: z.string().regex(/^app(-[a-z0-9]+)?\.hubspot\.com$/),
});

type Ask = (path: string, search?: object) => Promise<unknown>;

/** Who signed in. HubSpot says so only to the app that the token was given to. */
async function userIdOf(
  { clientId, clientSecret }: ProviderApp,
  token: string,
  signal: AbortSignal,
): Promise<number> {
  const form = {
    client_id: clientId,
    client_secret: clientSecret,
    token,
    token_type_hint: 'access_token',
  };
  const { ok, json } = await postForm(`${SIGN_IN}/introspect`, form, signal);
  if (!ok) {
    throw new ConnectorError('unavailable');
  }
  return parsed(Person, json).user_id;
}

/** The person as an owner of records, or undefined when they cannot own any. */
async function ownerIdOf(ask: Ask, userId: number): Promise<string | undefined> {
  let after = '';
  for (let page = 0; page < MAX_OWNER_PAGES; page += 1) {
    const query = new URLSearchParams({ limit: '100', ...(after && { after }) });
    const { results, paging } = parsed(Owners, await ask(`/crm/owners/${VERSION}?${query}`));
    const own = results.find((owner) => owner.userId === userId);
    after = paging?.next?.after ?? '';
    if (own || !after) {
      return own?.id;
    }
  }
  throw new ConnectorError('unavailable');
}

/** Where a record opens in HubSpot, or undefined when the person may not read that. */
async function linkBase(ask: Ask): Promise<string | undefined> {
  try {
    const details = Account.safeParse(await ask(`/account-info/${VERSION}/details`));
    return details.success
      ? `https://${details.data.uiDomain}/contacts/${details.data.portalId}/record`
      : undefined;
  } catch (err) {
    if (err instanceof ConnectorError && err.reason === 'missing_access') {
      return undefined;
    }
    throw err;
  }
}

// The company's app may let a token read everyone's records, so only their own are asked for.
const ownedBy = (ownerId: string, { title }: CrmObject) => ({
  filterGroups: [
    { filters: [{ propertyName: 'hubspot_owner_id', operator: 'EQ', value: ownerId }] },
  ],
  properties: [title],
  sorts: [{ propertyName: 'hs_lastmodifieddate', direction: 'DESCENDING' }],
  limit: MAX_RECENT / OBJECTS.length,
});

async function* ownRecords(ask: Ask, userId: number): AsyncIterable<SourceRecord> {
  const ownerId = await ownerIdOf(ask, userId);
  if (!ownerId) {
    return;
  }
  const base = await linkBase(ask);
  for (const object of OBJECTS) {
    const path = `/crm/objects/${VERSION}/${object.name}/search`;
    const { results } = parsed(Found, await ask(path, ownedBy(ownerId, object)));
    for (const { id, properties } of results) {
      const title = titleOf(properties[object.title]);
      const url = base && `${base}/${object.typeId}/${id}`;
      yield { kind: object.kind, id, title, url, allowedPrincipals: [] };
    }
  }
}

/** The deals and companies a person owns in HubSpot, latest changed first. */
export function hubspotProvider(): PersonalProvider {
  return {
    id: 'hubspot',
    name: 'HubSpot',
    signInUrl: (ask) => signInUrl(SETTINGS, ask),
    finish: (app, answer, signal) => finishSignIn(SETTINGS, app, answer, signal),
    open: (app, token, renewed) => {
      const records = async function* (signal: AbortSignal, attempts?: number) {
        const { token: key } = await accessWith(SETTINGS, app, token, { signal, renewed });
        const ask: Ask = (path, search) =>
          readJson(new URL(path, API), { key, signal, attempts, search });
        yield* ownRecords(ask, await userIdOf(app, key, signal));
      };
      return {
        records,
        check: async (signal) => {
          // Someone is waiting for this one, so nothing is asked twice.
          for await (const _ of records(signal, 1)) {
            // Reading to the end is the check.
          }
        },
      };
    },
    revoke: (token, signal, app) => revokeToken(SETTINGS, token, signal, app),
  };
}
