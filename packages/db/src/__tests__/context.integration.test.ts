import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from './test-db.js';
import * as schema from '../schema.js';

type NewPolicy = typeof schema.contextPolicies.$inferInsert;
type NewConsent = typeof schema.consents.$inferInsert;
type Field = NewPolicy['allowedFields'][number];
type Source = NewConsent['source'];

const ALL_FIELDS: Field[] = ['role', 'team', 'skills', 'accounts', 'deals', 'docs', 'tickets'];
const ALL_SOURCES: Source[] = ['hr', 'crm', 'docs', 'tickets'];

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

const addPolicy = (values: NewPolicy) => t.db.insert(schema.contextPolicies).values(values);
const addConsent = (values: NewConsent) => t.db.insert(schema.consents).values(values);
const policy = (allowedFields: Field[], organisationId = orgA): NewPolicy => ({
  organisationId,
  itemId: randomUUID(),
  allowedFields,
});

const policiesOf = (organisationId: string) =>
  t.db
    .select()
    .from(schema.contextPolicies)
    .where(eq(schema.contextPolicies.organisationId, organisationId));

const consentsOf = (userId: string) =>
  t.db.select().from(schema.consents).where(eq(schema.consents.userId, userId));

describe('a context policy', () => {
  it.each([
    ['every known field', ALL_FIELDS],
    ['one field', ['skills'] as Field[]],
    ['no field at all', [] as Field[]],
  ])('accepts %s', async (_, fields) => {
    expect(await sqlStateOf(addPolicy(policy(fields)))).toBeUndefined();
  });

  it.each([
    ['an unknown field', ['role', 'salary']],
    ['a field listed twice', ['skills', 'deals', 'skills']],
  ])('rejects %s', async (_, fields) => {
    const state = await sqlStateOf(addPolicy(policy(fields as Field[])));
    expect(state).toBe(SQLSTATE.check);
  });

  it('rejects an empty entry in the list', async () => {
    const state = await sqlStateOf(
      t.db.execute(sql`insert into context_policies (organisation_id, item_id, allowed_fields)
                       values (${orgA}, ${randomUUID()}, array['role', null])`),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it('is one per organisation and item', async () => {
    const values = policy(['role']);
    await addPolicy(values);
    const state = await sqlStateOf(addPolicy({ ...values, allowedFields: ['team'] }));
    expect(state).toBe(SQLSTATE.unique);
  });

  it('rejects an organisation that does not exist', async () => {
    const state = await sqlStateOf(addPolicy(policy(['role'], randomUUID())));
    expect(state).toBe(SQLSTATE.foreignKey);
  });

  it('keeps the fields in the order the admin saved them', async () => {
    const org = await seedOrganisation(t.db);
    await addPolicy(policy(['deals', 'role', 'skills'], org));
    const [saved] = await policiesOf(org);
    expect(saved.allowedFields).toEqual(['deals', 'role', 'skills']);
  });
});

describe('a consent', () => {
  it.each(ALL_SOURCES.flatMap((source) => [true, false].map((granted) => ({ source, granted }))))(
    'accepts $source with granted $granted',
    async ({ source, granted }) => {
      const userId = await seedPerson(t.db, orgA);
      const state = await sqlStateOf(addConsent({ organisationId: orgA, userId, source, granted }));
      expect(state).toBeUndefined();
    },
  );

  it('rejects an unknown source', async () => {
    const userId = await seedPerson(t.db, orgA);
    const source = 'payroll' as Source;
    const state = await sqlStateOf(
      addConsent({ organisationId: orgA, userId, source, granted: true }),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it('is one per learner and source', async () => {
    const userId = await seedPerson(t.db, orgA);
    await addConsent({ organisationId: orgA, userId, source: 'crm', granted: true });
    const state = await sqlStateOf(
      addConsent({ organisationId: orgA, userId, source: 'crm', granted: false }),
    );
    expect(state).toBe(SQLSTATE.unique);
  });

  it('lets one learner answer for each source separately', async () => {
    const userId = await seedPerson(t.db, orgA);
    for (const source of ALL_SOURCES) {
      await addConsent({ organisationId: orgA, userId, source, granted: source === 'crm' });
    }
    const granted = await t.db
      .select({ source: schema.consents.source })
      .from(schema.consents)
      .where(and(eq(schema.consents.userId, userId), eq(schema.consents.granted, true)));
    expect(granted).toEqual([{ source: 'crm' }]);
  });

  it('rejects a learner from another organisation', async () => {
    const userId = await seedPerson(t.db, orgB);
    const state = await sqlStateOf(
      addConsent({ organisationId: orgA, userId, source: 'docs', granted: true }),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });
});

describe('deleting', () => {
  it('a learner removes their consents', async () => {
    const userId = await seedPerson(t.db, orgA);
    await addConsent({ organisationId: orgA, userId, source: 'hr', granted: true });
    await t.db.delete(schema.users).where(eq(schema.users.id, userId));
    expect(await consentsOf(userId)).toEqual([]);
  });

  it('an organisation removes its policies and every consent', async () => {
    const org = await seedOrganisation(t.db);
    const userId = await seedPerson(t.db, org);
    await addPolicy(policy(['role', 'deals'], org));
    await addConsent({ organisationId: org, userId, source: 'crm', granted: true });

    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, org));

    expect([await policiesOf(org), await consentsOf(userId)]).toEqual([[], []]);
  });
});
