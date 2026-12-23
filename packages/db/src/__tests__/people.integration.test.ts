import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openTestDb,
  personValues,
  seedOrganisation,
  seedPerson,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from './test-db.js';
import * as schema from '../schema.js';

let t: OpenTestDb;
let orgA: string;
let orgB: string;

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const addPerson = (organisationId: string, overrides: Parameters<typeof personValues>[1]) =>
  t.db.insert(schema.users).values(personValues(organisationId, overrides));

describe('a new person', () => {
  it('starts as invited, added by hand, with no sign-in id', async () => {
    const id = await seedPerson(t.db, orgA);
    const [person] = await t.db.select().from(schema.users).where(eq(schema.users.id, id));
    expect(person).toMatchObject({
      status: 'invited',
      source: 'manual',
      externalId: null,
      sourceId: null,
      displayName: null,
      deactivatedAt: null,
    });
  });
});

describe('email', () => {
  it('must be stored lower-case', async () => {
    const state = await sqlStateOf(addPerson(orgA, { email: 'Mixed.Case@example.test' }));
    expect(state).toBe(SQLSTATE.check);
  });

  it('cannot repeat inside one organisation', async () => {
    await seedPerson(t.db, orgA, { email: 'same@example.test' });
    const state = await sqlStateOf(addPerson(orgA, { email: 'same@example.test' }));
    expect(state).toBe(SQLSTATE.unique);
  });

  it('can repeat across organisations', async () => {
    await seedPerson(t.db, orgA, { email: 'both@example.test' });
    const state = await sqlStateOf(addPerson(orgB, { email: 'both@example.test' }));
    expect(state).toBeUndefined();
  });
});

describe('sign-in id', () => {
  it('can be missing on many people', async () => {
    await seedPerson(t.db, orgA);
    expect(await sqlStateOf(addPerson(orgA, {}))).toBeUndefined();
  });

  it.each([
    ['the same organisation', () => orgA],
    ['another organisation', () => orgB],
  ])('cannot be on two people in %s', async (_, otherOrg) => {
    const externalId = `sub-${crypto.randomUUID()}`;
    await seedPerson(t.db, orgA, { externalId });
    expect(await sqlStateOf(addPerson(otherOrg(), { externalId }))).toBe(SQLSTATE.unique);
  });
});

describe('source id', () => {
  it('cannot repeat for one source in one organisation', async () => {
    await seedPerson(t.db, orgA, { source: 'scim', sourceId: 'emp-1' });
    const state = await sqlStateOf(addPerson(orgA, { source: 'scim', sourceId: 'emp-1' }));
    expect(state).toBe(SQLSTATE.unique);
  });

  it.each([
    ['another source', () => ({ organisationId: orgA, source: 'hr' })],
    ['another organisation', () => ({ organisationId: orgB, source: 'scim' })],
  ])('can repeat for %s', async (_, where) => {
    const sourceId = `emp-${crypto.randomUUID()}`;
    await seedPerson(t.db, orgA, { source: 'scim', sourceId });
    const { organisationId, source } = where();
    const state = await sqlStateOf(addPerson(organisationId, { source, sourceId }));
    expect(state).toBeUndefined();
  });
});

describe('status', () => {
  it('rejects a value outside invited, active and deactivated', async () => {
    const state = await sqlStateOf(addPerson(orgA, { status: 'gone' as never }));
    expect(state).toBe(SQLSTATE.check);
  });

  it('rejects deactivated without the date it happened', async () => {
    const state = await sqlStateOf(addPerson(orgA, { status: 'deactivated' }));
    expect(state).toBe(SQLSTATE.check);
  });

  it('rejects a deactivation date on someone who is not deactivated', async () => {
    const state = await sqlStateOf(
      addPerson(orgA, { status: 'active', deactivatedAt: new Date() }),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it('accepts deactivated with its date', async () => {
    const state = await sqlStateOf(
      addPerson(orgA, { status: 'deactivated', deactivatedAt: new Date() }),
    );
    expect(state).toBeUndefined();
  });
});

describe('indexes for the people list', () => {
  const definitions = async () => {
    const found = await t.db.execute(
      sql`select indexname, indexdef from pg_indexes where tablename = 'users'`,
    );
    return Object.fromEntries(
      (found.rows as { indexname: string; indexdef: string }[]).map((row) => [
        row.indexname,
        row.indexdef,
      ]),
    );
  };

  it('orders by name, or by email for someone without a name, inside one organisation', async () => {
    expect((await definitions()).users_org_sort_name).toContain(
      '(organisation_id, lower(COALESCE(display_name, email)), id)',
    );
  });

  it('orders the same way inside one status', async () => {
    expect((await definitions()).users_org_status_sort_name).toContain(
      '(organisation_id, status, lower(COALESCE(display_name, email)), id)',
    );
  });

  it('finds letters anywhere in a name or an email', async () => {
    expect((await definitions()).users_search).toContain(
      'USING gin (display_name gin_trgm_ops, email gin_trgm_ops)',
    );
  });

  it('replaced the index on the raw display name', async () => {
    expect(await definitions()).not.toHaveProperty('users_org_display_name');
  });
});
