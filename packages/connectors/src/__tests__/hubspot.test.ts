import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hubspotProvider } from '../hubspot.js';
import { ConnectorError, type SourceRecord } from '../index.js';
import { fakeCompany, fakeDeal, startFakeHubSpot, type FakeHubSpot } from '../testing.js';

let fake: FakeHubSpot;
beforeEach(async () => {
  fake = await startFakeHubSpot();
  fake.tokens.set('lasting', 'ada');
  fake.users.set('ada', 101).set('bo', 102).set('cy', 103);
  fake.owners = [
    { id: '1', userId: 102 },
    { id: '2', userId: null },
    { id: '3', userId: 101 },
  ];
  fake.deals = [fakeDeal('11', 'Renewal', '3'), fakeDeal('12', 'Of Bo', '1')];
  fake.companies = [fakeCompany('21', 'Riverside', '3'), fakeCompany('22', 'Nobody has it', null)];
});
afterEach(() => fake.close());

const signal = () => AbortSignal.timeout(20_000);
const open = () => hubspotProvider().open(fake.app, 'lasting');
async function all(): Promise<SourceRecord[]> {
  const found: SourceRecord[] = [];
  for await (const record of open().records(signal())) {
    found.push(record);
  }
  return found;
}
const failure = (action: Promise<unknown>) =>
  action.then(
    () => 'it worked',
    (err: unknown) => (err instanceof ConnectorError ? err.reason : err),
  );

describe('reading my own HubSpot', () => {
  it('gives the deals and companies I own, and nobody else’s', async () => {
    expect(await all()).toEqual([
      {
        kind: 'account',
        id: '21',
        title: 'Riverside',
        url: 'https://app-eu1.hubspot.com/contacts/4242/record/0-2/21',
        allowedPrincipals: [],
      },
      {
        kind: 'deal',
        id: '11',
        title: 'Renewal',
        url: 'https://app-eu1.hubspot.com/contacts/4242/record/0-3/11',
        allowedPrincipals: [],
      },
    ]);
  });

  it('gives nothing to someone who owns no records, and does not search', async () => {
    fake.tokens.set('lasting', 'cy');
    expect(await all()).toEqual([]);
    expect(fake.searches).toEqual([]);
  });

  it('asks for names only, the latest changed first, and sends nothing but searches', async () => {
    await all();
    expect(fake.searches).toEqual(
      ['name', 'dealname'].map((title) => ({
        filterGroups: [
          { filters: [{ propertyName: 'hubspot_owner_id', operator: 'EQ', value: '3' }] },
        ],
        properties: [title],
        sorts: [{ propertyName: 'hs_lastmodifieddate', direction: 'DESCENDING' }],
        limit: 150,
      })),
    );
    const sent = fake.requests.filter((line) => !line.startsWith('GET '));
    expect(sent).toHaveLength(2);
    expect(sent.every((line) => line.endsWith('/search'))).toBe(true);
  });

  it('keeps records without a link when I may not read the account details', async () => {
    const { data } = fake;
    fake.data = (account, url, search) =>
      url.pathname.startsWith('/account-info/') ? {} : data(account, url, search);
    expect((await all())[0]).toMatchObject({ id: '21', url: undefined });
  });
});

describe('signing in to HubSpot', () => {
  it('asks to read only', () => {
    const ask = { clientId: 'c', returnUrl: 'https://l.test/', state: 's', challenge: 'c' };
    const url = new URL(hubspotProvider().signInUrl(ask));
    expect(url.origin + url.pathname).toBe('https://app.hubspot.com/oauth/authorize');
    expect(url.searchParams.get('scope')?.split(' ')).toEqual([
      'crm.objects.companies.read',
      'crm.objects.deals.read',
      'crm.objects.owners.read',
    ]);
  });

  it('checks every read before it counts as connected', async () => {
    await open().check(signal());
    expect(fake.searches).toHaveLength(2);
    for (const [status, reason] of [
      [401, 'key_refused'],
      [403, 'missing_access'],
      [500, 'unavailable'],
    ] as const) {
      fake.fail = { status };
      expect(await failure(open().check(signal()))).toBe(reason);
    }
  });

  it('takes the access back as the company app, and needs the app for it', async () => {
    expect(await failure(hubspotProvider().revoke('lasting', signal()))).toBe('unavailable');
    expect(fake.revokedWith).toBeUndefined();
    await hubspotProvider().revoke('lasting', signal(), fake.app);
    expect(fake.tokens.size).toBe(0);
    expect(fake.revokedWith).toEqual({
      token: 'lasting',
      token_type_hint: 'refresh_token',
      client_id: fake.app.clientId,
      client_secret: fake.app.clientSecret,
    });
  });
});
