import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SAMPLE_ORGANISATION_ID, schema, type Database } from '@open-lms/db';
import { openTestDb, type OpenTestDb } from '@open-lms/db/testing';
import { ensureFirstAdmin } from '../first-admin.js';
import { type LogEntry } from '../http/request-context.js';

describe('ensureFirstAdmin', () => {
  let t: OpenTestDb;
  let logged: LogEntry[];
  const log = (entry: LogEntry) => {
    logged.push(entry);
  };
  const people = () => t.db.select().from(schema.users);

  beforeEach(async () => {
    t = await openTestDb();
    logged = [];
  });

  afterEach(async () => {
    await t.close();
  });

  it.each([{}, { BOOTSTRAP_ADMIN_EMAIL: '' }, { BOOTSTRAP_ADMIN_EMAIL: '   ' }])(
    'does nothing when the setting is %j',
    async (env) => {
      await ensureFirstAdmin(t.db, env, log);
      expect(await people()).toEqual([]);
      expect(logged).toEqual([]);
    },
  );

  it('invites the person named in the setting as IT admin', async () => {
    await ensureFirstAdmin(t.db, { BOOTSTRAP_ADMIN_EMAIL: ' Owner@Example.test ' }, log);

    expect(await people()).toMatchObject([{ email: 'owner@example.test', status: 'invited' }]);
    expect(await t.db.select().from(schema.roleAssignments)).toMatchObject([{ role: 'it_admin' }]);
  });

  it('stops the start with a reason when the setting is not an email address', async () => {
    const failure = await ensureFirstAdmin(t.db, { BOOTSTRAP_ADMIN_EMAIL: 'own er' }, log).catch(
      (err: Error) => err,
    );
    expect((failure as Error).message).toBe('BOOTSTRAP_ADMIN_EMAIL is not an email address');
    expect(await people()).toEqual([]);
  });

  it('says what it did without writing the address to the log', async () => {
    await ensureFirstAdmin(t.db, { BOOTSTRAP_ADMIN_EMAIL: 'owner@example.test' }, log);
    expect(logged).toEqual([{ level: 'info', msg: expect.stringContaining('can sign in') }]);
    expect(JSON.stringify(logged)).not.toContain('owner@example.test');
  });

  it('logs an error when the person named cannot get in', async () => {
    const [org] = await t.db.insert(schema.organisations).values({ name: 'Acme' }).returning();
    await t.db.insert(schema.users).values({
      organisationId: org.id,
      email: 'owner@example.test',
      status: 'deactivated',
      deactivatedAt: new Date(),
    });

    await ensureFirstAdmin(t.db, { BOOTSTRAP_ADMIN_EMAIL: 'owner@example.test' }, log);

    expect(logged).toEqual([{ level: 'error', msg: expect.stringContaining('deactivated') }]);
  });

  it('logs an error, and gives no role, when the person named is in the sample organisation', async () => {
    await t.db
      .insert(schema.organisations)
      .values({ id: SAMPLE_ORGANISATION_ID, name: 'Sample organisation' });
    await t.db
      .insert(schema.users)
      .values({ organisationId: SAMPLE_ORGANISATION_ID, email: 'ada.alder@example.test' });

    await ensureFirstAdmin(t.db, { BOOTSTRAP_ADMIN_EMAIL: 'ada.alder@example.test' }, log);

    expect(logged).toEqual([{ level: 'error', msg: expect.stringContaining('sample') }]);
    expect(await t.db.select().from(schema.roleAssignments)).toEqual([]);
  });

  it('keeps the address out of the error when the database fails', async () => {
    const failedQuery = Object.assign(
      new Error('Failed query: select ... where email = $1\nparams: owner@example.test'),
      { query: 'select ...', params: ['owner@example.test'] },
      { cause: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) },
    );
    const broken = { transaction: () => Promise.reject(failedQuery) } as unknown as Database;

    const failure = await ensureFirstAdmin(
      broken,
      { BOOTSTRAP_ADMIN_EMAIL: 'owner@example.test' },
      log,
    ).catch((err: Error) => err);

    expect((failure as Error).message).toBe(
      'Could not set up the first admin: database query failed <- ECONNREFUSED',
    );
    expect(String((failure as Error).stack)).not.toContain('owner@example.test');
  });
});
