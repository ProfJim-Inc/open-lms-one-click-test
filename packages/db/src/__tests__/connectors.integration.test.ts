import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  sqlStateOf,
  SQLSTATE,
  type OpenTestDb,
} from './test-db.js';
import {
  claimDueConnection,
  failSync,
  listConnections,
  readableRecords,
  requestSync,
  saveSync,
  type DueConnection,
} from '../connectors/index.js';
import { connectorConnections, connectorRecords } from '../schema.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
});
afterAll(() => t.close());
beforeEach(async () => {
  await t.db.delete(connectorConnections);
  org = await seedOrganisation(t.db);
  await seedPerson(t.db, org, { email: 'a@example.test', status: 'active' });
});

const connect = async (organisationId = org) => {
  await t.db
    .insert(connectorConnections)
    .values({ organisationId, provider: 'hubspot', sealedKey: 'sealed', sealedWith: 'k1' });
};
const claim = async () => (await claimDueConnection(t.db)) as DueConnection;
const deal = (externalId: string, ...emails: string[]) => ({
  kind: 'deal' as const,
  externalId,
  title: `Deal ${externalId}`,
  url: null,
  allowedPrincipals: emails.map((email) => `email:${email}`),
});
const read = (userId: string, organisationId = org) =>
  readableRecords(t.db, { organisationId, userId, limit: 10 });
const update = (set: Partial<typeof connectorConnections.$inferInsert>) =>
  t.db.update(connectorConnections).set(set).where(eq(connectorConnections.organisationId, org));
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);

describe('one sync at a time', () => {
  it('hands a due connection to one server, and to another only once the lease is over', async () => {
    await connect();
    expect(await claim()).toMatchObject({ organisationId: org, provider: 'hubspot' });
    expect(await claimDueConnection(t.db)).toBeUndefined();
    await update({ nextSyncAt: hoursAgo(1) });
    expect(await claim()).toMatchObject({ organisationId: org });
  });

  it('does not let a sync that was overtaken save or report a failure', async () => {
    await connect();
    const slow = await claim();
    await update({ nextSyncAt: hoursAgo(1) });
    const next = await claim();
    expect(await saveSync(t.db, slow, [deal('old', 'a@example.test')])).toBe(false);
    await failSync(t.db, slow, 'key_refused', false);
    expect(await saveSync(t.db, next, [deal('new', 'a@example.test')])).toBe(true);
    const rows = await t.db.select().from(connectorRecords);
    expect(rows.map((row) => row.externalId)).toEqual(['new']);
    expect(await listConnections(t.db, { organisationId: org })).toMatchObject([
      { problem: null, records: 1 },
    ]);
  });

  it('makes an idle connection due, and leaves a running sync alone', async () => {
    await connect();
    const running = await claim();
    expect(await requestSync(t.db, { organisationId: org }, 'hubspot')).toBe(true);
    expect(await claimDueConnection(t.db)).toBeUndefined();
    await saveSync(t.db, running, []);
    expect(await claimDueConnection(t.db)).toBeUndefined();
    await requestSync(t.db, { organisationId: org }, 'hubspot');
    expect(await claim()).toMatchObject({ organisationId: org });
    expect(await requestSync(t.db, { organisationId: org }, 'other')).toBe(false);
  });
});

describe('what a sync leaves behind', () => {
  it('replaces the records with a complete read, and keeps them when a read fails', async () => {
    await connect();
    await saveSync(t.db, await claim(), [deal('1', 'a@example.test'), deal('2', 'a@example.test')]);
    await update({ nextSyncAt: hoursAgo(1) });
    await failSync(t.db, await claim(), 'unavailable', true);
    expect(await listConnections(t.db, { organisationId: org })).toMatchObject([
      { problem: 'unavailable', records: 2 },
    ]);
    await update({ nextSyncAt: hoursAgo(1) });
    await saveSync(t.db, await claim(), [deal('2', 'a@example.test'), deal('2', 'a@example.test')]);
    expect(await listConnections(t.db, { organisationId: org })).toMatchObject([
      { problem: null, records: 1 },
    ]);
  });

  it('is not picked up again by itself when an admin has to act', async () => {
    await connect();
    await failSync(t.db, await claim(), 'key_refused', false);
    const [row] = await t.db.select().from(connectorConnections);
    expect(row).toMatchObject({ nextSyncAt: null, syncClaim: null });
    expect(await claimDueConnection(t.db)).toBeUndefined();
  });

  it('saves more records than fit in one statement', async () => {
    await connect();
    const many = Array.from({ length: 2500 }, (_, i) => deal(String(i), 'a@example.test'));
    await saveSync(t.db, await claim(), many);
    expect(await listConnections(t.db, { organisationId: org })).toMatchObject([{ records: 2500 }]);
  });
});

describe('who may read a record', () => {
  it('is only the people named on it, in the same organisation', async () => {
    const ada = await seedPerson(t.db, org, { email: 'ada@example.test', status: 'active' });
    const bo = await seedPerson(t.db, org, { email: 'bo@example.test', status: 'active' });
    await connect();
    await saveSync(t.db, await claim(), [deal('1', 'ada@example.test')]);
    const elsewhere = await seedOrganisation(t.db);
    const twin = await seedPerson(t.db, elsewhere, { email: 'ada2@example.test' });

    expect(await read(ada)).toEqual([
      { provider: 'hubspot', kind: 'deal', id: '1', title: 'Deal 1', url: null },
    ]);
    expect(await read(bo)).toEqual([]);
    expect(await read(twin, elsewhere)).toEqual([]);
    expect(await read(ada, elsewhere)).toEqual([]);
  });

  it('never crosses to another organisation, even for a principal that matches', async () => {
    const elsewhere = await seedOrganisation(t.db);
    const cy = await seedPerson(t.db, elsewhere, { email: 'cy@example.test', status: 'active' });
    // Someone here has that email too, so the record is kept.
    await seedPerson(t.db, org, { email: 'cy@example.test', status: 'active' });
    await connect();
    await saveSync(t.db, await claim(), [deal('1', 'cy@example.test')]);
    expect(await read(cy, elsewhere)).toEqual([]);
  });

  it('is nobody once the person is deactivated, the read is old, or the key is refused', async () => {
    const di = await seedPerson(t.db, org, { email: 'di@example.test', status: 'active' });
    await connect();
    await saveSync(t.db, await claim(), [deal('1', 'di@example.test')]);
    await update({ problem: 'unavailable' });
    expect(await read(di)).toHaveLength(1);
    await update({ problem: 'key_refused' });
    expect(await read(di)).toEqual([]);
    await update({ problem: null, lastSyncedAt: hoursAgo(25) });
    expect(await read(di)).toEqual([]);
    await update({ lastSyncedAt: new Date() });
    await t.db.execute(
      sql`update users set status = 'deactivated', deactivated_at = now() where id = ${di}`,
    );
    expect(await read(di)).toEqual([]);
  });
});

describe('the tables', () => {
  it('refuse a record with no readers, and one tied to another organisation', async () => {
    await connect();
    const [{ id: connectionId }] = await t.db.select().from(connectorConnections);
    const row = { ...deal('1', 'a@example.test'), connectionId, organisationId: org };
    const noReaders = t.db.insert(connectorRecords).values({ ...row, allowedPrincipals: [] });
    expect(await sqlStateOf(noReaders)).toBe(SQLSTATE.check);
    const organisationId = await seedOrganisation(t.db);
    const wrongOrg = t.db.insert(connectorRecords).values({ ...row, organisationId });
    expect(await sqlStateOf(wrongOrg)).toBe(SQLSTATE.foreignKey);
  });

  it('hold one connection per provider and organisation', async () => {
    await connect();
    expect(await sqlStateOf(connect())).toBe(SQLSTATE.unique);
  });
});
