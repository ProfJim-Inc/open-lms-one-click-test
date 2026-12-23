import { googledrive } from '@corsair-dev/googledrive';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogProvider, type CatalogSource } from '../catalog.js';
import { ConnectorError, type PersonalProvider, type SourceRecord } from '../index.js';
import { oneDriveProvider, salesforceProvider } from '../providers.js';
import { startFakeAccounts, type FakeAccounts, type FakeProvider } from '../testing.js';

let fake: FakeAccounts;
afterEach(() => fake.close());

async function start(provider: FakeProvider) {
  fake = await startFakeAccounts(provider);
  fake.tokens.set('lasting', 'ada');
}
const signal = () => AbortSignal.timeout(20_000);
async function all(provider: PersonalProvider, stop = signal()): Promise<SourceRecord[]> {
  const found: SourceRecord[] = [];
  for await (const record of provider.open(fake.app, 'lasting').records(stop)) {
    found.push(record);
  }
  return found;
}
const failure = (action: Promise<unknown>) =>
  action.then(
    () => 'it worked',
    (err: unknown) => (err instanceof ConnectorError ? err.reason : err),
  );
const queryOf = (request = '') =>
  new URL(request.replace('GET ', ''), 'http://x.test').searchParams;
const scopeOf = (provider: PersonalProvider) =>
  new URL(
    provider.signInUrl({ clientId: 'c', returnUrl: 'https://l.test/', state: 's', challenge: 'c' }),
  ).searchParams.get('scope');
async function finish(provider: PersonalProvider, scope: string) {
  const ask = { clientId: 'c', returnUrl: 'https://l.test/', state: 's' };
  // The S256 challenge of the verifier `verifier`.
  const challenge = 'iMnq5o6zALKXGivsnlom_0F5_WYda32GHkxlV7mq7hQ';
  const { code } = fake.approve(provider.signInUrl({ ...ask, challenge }), 'ada', scope);
  const back = { code, verifier: 'verifier', returnUrl: ask.returnUrl };
  return provider.finish(fake.app, back, signal());
}

describe('reading through the catalog', () => {
  const source = (records: CatalogSource['records']) =>
    catalogProvider({
      id: 'any',
      name: 'Any',
      package: googledrive({}),
      oauth: { scopes: ['read'] },
      records,
    });
  beforeEach(() => start('google'));

  it('refuses an endpoint that is not a read, before anything is sent', async () => {
    for (const path of ['files.delete', 'files.share', 'files.createFromText', 'made.up']) {
      const writes = source(async function* (read) {
        await read(path, { fileId: 'f1' });
        yield* [];
      });
      await expect(all(writes)).rejects.toThrow(`${path} is not a read endpoint`);
    }
    expect(fake.requests).toEqual([]);
  });

  it('keeps what the provider answered out of the error and the console', async () => {
    const written = ['log', 'warn', 'error', 'info'] as const;
    const spies = written.map((name) => vi.spyOn(console, name));
    const list = source(async function* (read) {
      await read('files.list', {});
      yield* [];
    });
    await all(list);
    fake.fail = { status: 400, body: { error: { message: 'Secret plan' } } };
    const err = await all(list).catch((reason: unknown) => reason);
    expect(err).toMatchObject({
      reason: 'unavailable',
      message: 'the connector failed: unavailable',
    });
    expect((err as Error).cause).toBeUndefined();
    spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('stops waiting when it is told to', async () => {
    const stop = new AbortController();
    const list = source(async function* (read) {
      await read('files.list', {});
      yield* [];
    });
    fake.data = () => {
      stop.abort();
      return { files: [] };
    };
    expect(await failure(all(list, stop.signal))).toBe('unavailable');
    expect(fake.requests).toHaveLength(1);
    expect(await failure(all(list, stop.signal))).toBe('unavailable');
    expect(fake.requests).toHaveLength(1);
  });

  it('asks again after a server error in a sync, but not while someone waits', async () => {
    const list = source(async function* (read) {
      await read('files.list', {});
      yield* [];
    });
    // The first request of the sync and the one of the check.
    Object.defineProperty(fake, 'fail', {
      get: () => ([1, 3].includes(fake.requests.length) ? { status: 503 } : undefined),
    });
    expect(await all(list)).toEqual([]);
    expect(fake.requests).toHaveLength(2);
    expect(await failure(list.open(fake.app, 'lasting').check(signal()))).toBe('unavailable');
    expect(fake.requests).toHaveLength(3);
  });

  it('hands over a new lasting token, and only when there is one', async () => {
    const renewed = vi.fn(async () => {});
    const list = source(async function* () {});
    await list.open(fake.app, 'lasting', renewed).check(signal());
    expect(renewed).not.toHaveBeenCalled();
    fake.renews = true;
    await list.open(fake.app, 'lasting', renewed).check(signal());
    expect(renewed).toHaveBeenCalledExactlyOnceWith([...fake.tokens.keys()][0]);
  });
});

describe('reading OneDrive', () => {
  const now = new Date().toISOString();
  const file = (id: string, more = {}) => ({
    id,
    name: `File ${id}`,
    webUrl: `https://acme-my.sharepoint.com/${id}`,
    lastModifiedDateTime: now,
    file: {},
    ...more,
  });
  const NEXT = 'https://graph.microsoft.com/v1.0/me/drive/root/delta';
  beforeEach(() => start('microsoft'));

  it('asks to read files and nothing more', () => {
    expect(scopeOf(oneDriveProvider())).toBe('offline_access Files.Read');
  });

  it('keeps the files that changed lately, latest first, over every page', async () => {
    const pages: Record<string, object> = {
      '': {
        value: [
          { id: 'root', name: 'root', folder: {}, lastModifiedDateTime: now },
          file('A!1', { lastModifiedDateTime: new Date(Date.parse(now) - 1000).toISOString() }),
          file('old', { lastModifiedDateTime: '2020-01-01T00:00:00Z' }),
          file('gone'),
        ],
        '@odata.nextLink': `${NEXT}?token=two`,
      },
      two: { value: [file('B')], '@odata.nextLink': `${NEXT}(token='thr%3Dee')` },
      'thr=ee': { value: [], '@odata.nextLink': `${NEXT}(token=4four)` },
      '4four': {
        value: [file('gone', { deleted: {} }), file('C', { webUrl: 'https://evil.test/' })],
        '@odata.deltaLink': `${NEXT}?token=later`,
      },
    };
    fake.data = (_, url) => pages[url.searchParams.get('token') ?? ''];
    expect(await all(oneDriveProvider())).toEqual([
      expect.objectContaining({ id: 'B', url: 'https://acme-my.sharepoint.com/B' }),
      expect.objectContaining({ id: 'C', url: undefined }),
      { kind: 'doc', id: 'A!1', title: 'File A!1', url: expect.any(String), allowedPrincipals: [] },
    ]);
    expect(queryOf(fake.requests[0]).get('$select')).toBe(
      'id,name,webUrl,lastModifiedDateTime,file,deleted',
    );
  });

  it('keeps 300 files at most', async () => {
    fake.data = () => ({ value: Array.from({ length: 400 }, (_, i) => file(`f${i}`)) });
    expect(await all(oneDriveProvider())).toHaveLength(300);
  });

  it('looks at the first page only while someone is signing in', async () => {
    const open = oneDriveProvider().open(fake.app, 'lasting');
    fake.data = () => ({ value: [], '@odata.nextLink': `${NEXT}?token=more` });
    await open.check(signal());
    expect(fake.requests).toHaveLength(1);
    fake.data = () => ({ unexpected: true });
    expect(await failure(open.check(signal()))).toBe('unavailable');
    fake.fail = { status: 403 };
    expect(await failure(open.check(signal()))).toBe('missing_access');
  });

  it('fails when it cannot find the next page, rather than show half', async () => {
    fake.data = () => ({ value: [file('A')], '@odata.nextLink': 'https://graph.microsoft.com/' });
    expect(await failure(all(oneDriveProvider()))).toBe('unavailable');
  });

  it('fails after 500 pages, because a later one can delete what an earlier one had', async () => {
    fake.data = () => ({
      value: fake.requests.length > 500 ? [file('A', { deleted: {} })] : [file('A')],
      '@odata.nextLink': fake.requests.length > 500 ? undefined : `${NEXT}?token=more`,
    });
    expect(await failure(all(oneDriveProvider()))).toBe('unavailable');
    expect(fake.requests).toHaveLength(500);
  }, 30_000);

  it('takes the scope as Microsoft writes it, and notices when it is missing', async () => {
    const provider = oneDriveProvider();
    expect(await finish(provider, 'https://graph.microsoft.com/files.read')).toMatch(/^lasting-/);
    expect(await failure(finish(provider, 'User.Read'))).toBe('missing_access');
  });

  it('says so when it cannot take the access back at Microsoft', async () => {
    expect(await failure(oneDriveProvider().revoke('lasting', signal()))).toBe('unavailable');
  });
});

describe('reading Salesforce', () => {
  const row = (Id: string, Type: string, Name: string | null = 'Acme') => ({ Id, Type, Name });
  beforeEach(async () => {
    await start('salesforce');
    fake.extra = { instance_url: 'https://acme.my.salesforce.com' };
    fake.data = () => ({
      records: [row('001000000000001', 'Account'), row('006000000000001', 'Opportunity', null)],
    });
  });

  it('reads the accounts and opportunities viewed lately, with their links', async () => {
    expect(await all(salesforceProvider())).toEqual([
      {
        kind: 'account',
        id: '001000000000001',
        title: 'Acme',
        url: 'https://acme.my.salesforce.com/001000000000001',
        allowedPrincipals: [],
      },
      expect.objectContaining({ kind: 'deal', title: 'Untitled' }),
    ]);
    expect(fake.requests).toHaveLength(1);
    expect(queryOf(fake.requests[0]).get('q')).toMatch(
      /^SELECT Id, Name, Type FROM RecentlyViewed/,
    );
  });

  it('never sends the token to an address that is not one of Salesforce', async () => {
    for (const instance_url of [
      'https://acme.example.test',
      'https://salesforce.com.example.test',
      'http://acme.my.salesforce.com',
      undefined,
    ]) {
      fake.extra = { instance_url };
      expect(await failure(all(salesforceProvider()))).toBe('unavailable');
    }
    expect(fake.requests).toEqual([]);
  });

  it('tells a used up daily limit from access that is missing', async () => {
    fake.fail = { status: 403, body: [{ errorCode: 'REQUEST_LIMIT_EXCEEDED', message: 'x' }] };
    expect(await failure(all(salesforceProvider()))).toBe('unavailable');
    fake.fail = { status: 403, body: [{ errorCode: 'API_DISABLED_FOR_ORG', message: 'x' }] };
    expect(await failure(all(salesforceProvider()))).toBe('missing_access');
    fake.fail = { status: 401 };
    expect(await failure(all(salesforceProvider()))).toBe('key_refused');
  });

  it('takes the access back, whether or not the answer has a body', async () => {
    for (const body of [undefined, { success: true }]) {
      fake.tokens.set('lasting', 'ada');
      fake.revoked = body;
      await salesforceProvider().revoke('lasting', signal(), fake.app);
      expect(fake.tokens.size).toBe(0);
      // The secret is for providers that ask for it.
      expect(fake.revokedWith).toEqual({ token: 'lasting' });
    }
    expect(await failure(salesforceProvider().revoke('lasting', signal()))).toBe('unavailable');
  });
});
