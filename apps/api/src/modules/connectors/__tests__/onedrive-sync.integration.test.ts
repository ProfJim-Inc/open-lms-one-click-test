import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { oneDriveProvider } from '@open-lms/connectors/providers';
import { startFakeAccounts, type FakeAccounts } from '@open-lms/connectors/testing';
import { readableRecords, schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { secretBox } from '../secret-box.js';
import { syncDue } from '../sync.js';

const NEXT = 'https://graph.microsoft.com/v1.0/me/drive/root/delta?token=more';
const MAX_PAGES = 500;
let t: OpenTestDb;
let microsoft: FakeAccounts;

beforeAll(async () => {
  t = await openTestDb();
  microsoft = await startFakeAccounts('microsoft');
  microsoft.tokens.set('lasting', 'ada');
});
afterAll(async () => {
  await microsoft.close();
  await t.close();
});

const file = (name: string) => ({
  id: name,
  name,
  lastModifiedDateTime: new Date().toISOString(),
  file: {},
});

it('leaves the last complete read alone when a drive is too large to read to the end', async () => {
  const organisationId = await seedOrganisation(t.db);
  const userId = await seedPerson(t.db, organisationId, { status: 'active' });
  const box = secretBox(randomBytes(32));
  const at = { organisationId, provider: 'onedrive' };
  const { clientId, clientSecret } = microsoft.app;
  await t.db
    .insert(schema.connectorApps)
    .values({ ...at, clientId, ...box.seal(clientSecret, { ...at, use: 'app' }) });
  await t.db
    .insert(schema.connectorConnections)
    .values({ ...at, userId, ...box.seal('lasting', { ...at, userId }) });
  const personal = {
    returnUrl: 'https://lms.example.test/connections/return',
    providers: [oneDriveProvider()],
  };
  const sync = async () => {
    await t.db.update(schema.connectorConnections).set({ nextSyncAt: new Date(0) });
    await syncDue(t.db, { box, providers: [], personal }, () => {});
    const [row] = await t.db.select().from(schema.connectorConnections);
    const records = await readableRecords(t.db, { organisationId, userId, limit: 10 });
    return { problem: row.problem, at: row.lastSyncedAt, titles: records.map((r) => r.title) };
  };

  microsoft.data = () => ({ value: [file('Plan')] });
  const complete = await sync();
  expect(complete).toEqual({ problem: null, at: expect.any(Date), titles: ['Plan'] });

  // The page after the last one that is read would say that this file was deleted.
  microsoft.requests = [];
  microsoft.data = () => ({ value: [file('Gone')], '@odata.nextLink': NEXT });
  expect(await sync()).toEqual({ ...complete, problem: 'unavailable' });
  expect(microsoft.requests).toHaveLength(MAX_PAGES);
});
