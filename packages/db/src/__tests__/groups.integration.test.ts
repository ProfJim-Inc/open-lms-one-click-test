import { eq } from 'drizzle-orm';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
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

const { groupMembers, groups } = schema;

type NewGroup = typeof groups.$inferInsert;
type NewMember = typeof groupMembers.$inferInsert;

let t: OpenTestDb;
let orgA: string;
let orgB: string;
let counter = 0;

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const addGroup = (organisationId: string, overrides: Partial<NewGroup> = {}) =>
  t.db
    .insert(groups)
    .values({ organisationId, name: `group ${++counter}`, ...overrides })
    .returning();

const seedGroup = async (organisationId: string, overrides: Partial<NewGroup> = {}) =>
  (await addGroup(organisationId, overrides))[0].id;

const addMember = (values: NewMember) => t.db.insert(groupMembers).values(values);

const membersOf = (groupId: string) =>
  t.db.select().from(groupMembers).where(eq(groupMembers.groupId, groupId));

describe('a group', () => {
  it('is made by hand, with no description, unless told otherwise', async () => {
    const [group] = await addGroup(orgA);
    expect(group).toMatchObject({ source: 'manual', sourceId: null, description: null });
  });

  it('cannot share its name with another group of the organisation, whatever the case', async () => {
    await addGroup(orgA, { name: 'First aiders' });
    expect(await sqlStateOf(addGroup(orgA, { name: 'FIRST aiders' }))).toBe(SQLSTATE.unique);
  });

  it('cannot share its name with a group another source made', async () => {
    await addGroup(orgA, { name: 'Sales', source: 'directory', sourceId: 'g-1' });
    expect(await sqlStateOf(addGroup(orgA, { name: 'sales' }))).toBe(SQLSTATE.unique);
  });

  it('can have the name of a group in another organisation', async () => {
    await addGroup(orgA, { name: 'New joiners' });
    expect(await sqlStateOf(addGroup(orgB, { name: 'New joiners' }))).toBeUndefined();
  });

  it.each([
    ['empty', ''],
    ['only white space', '   '],
    ['starting with a space', ' Fire wardens'],
    ['ending with a line break', 'Fire wardens\n'],
    ['longer than 200 characters', 'x'.repeat(201)],
  ])('refuses a name that is %s', async (_, name) => {
    expect(await sqlStateOf(addGroup(orgA, { name }))).toBe(SQLSTATE.check);
  });

  it('takes a name of 200 characters', async () => {
    expect(await sqlStateOf(addGroup(orgA, { name: 'y'.repeat(200) }))).toBeUndefined();
  });

  it('refuses a description longer than 2000 characters', async () => {
    const state = await sqlStateOf(addGroup(orgA, { description: 'd'.repeat(2001) }));
    expect(state).toBe(SQLSTATE.check);
  });
});

describe('a source id', () => {
  const synced = (organisationId: string, source: string, sourceId: string) =>
    addGroup(organisationId, { source, sourceId });

  it('cannot repeat for one source in one organisation', async () => {
    await synced(orgA, 'directory', 'g-2');
    expect(await sqlStateOf(synced(orgA, 'directory', 'g-2'))).toBe(SQLSTATE.unique);
  });

  it('can repeat for another source or another organisation', async () => {
    await synced(orgA, 'directory', 'g-3');
    expect(await sqlStateOf(synced(orgA, 'hr', 'g-3'))).toBeUndefined();
    expect(await sqlStateOf(synced(orgB, 'directory', 'g-3'))).toBeUndefined();
  });
});

describe('members', () => {
  it('are added by hand unless told otherwise', async () => {
    const [groupId, userId] = [await seedGroup(orgA), await seedPerson(t.db, orgA)];
    await addMember({ organisationId: orgA, groupId, userId });
    expect(await membersOf(groupId)).toMatchObject([{ source: 'manual', sourceId: '' }]);
  });

  it('cannot be a person from another organisation', async () => {
    const [groupId, userId] = [await seedGroup(orgA), await seedPerson(t.db, orgB)];
    expect(await sqlStateOf(addMember({ organisationId: orgA, groupId, userId }))).toBe(
      SQLSTATE.foreignKey,
    );
    expect(await sqlStateOf(addMember({ organisationId: orgB, groupId, userId }))).toBe(
      SQLSTATE.foreignKey,
    );
  });

  it('are held once by hand', async () => {
    const [groupId, userId] = [await seedGroup(orgA), await seedPerson(t.db, orgA)];
    await addMember({ organisationId: orgA, groupId, userId });
    expect(await sqlStateOf(addMember({ organisationId: orgA, groupId, userId }))).toBe(
      SQLSTATE.unique,
    );
  });

  it('can be held by hand and by other writers at once, one row each', async () => {
    const [groupId, userId] = [await seedGroup(orgA), await seedPerson(t.db, orgA)];
    const row = { organisationId: orgA, groupId, userId };
    await addMember(row);
    await addMember({ ...row, source: 'rule', sourceId: 'r-1' });
    await addMember({ ...row, source: 'rule', sourceId: 'r-2' });
    expect(await sqlStateOf(addMember({ ...row, source: 'rule', sourceId: 'r-2' }))).toBe(
      SQLSTATE.unique,
    );
    expect(await membersOf(groupId)).toHaveLength(3);
  });

  it('refuses a hand membership that names a source id', async () => {
    const [groupId, userId] = [await seedGroup(orgA), await seedPerson(t.db, orgA)];
    const state = await sqlStateOf(
      addMember({ organisationId: orgA, groupId, userId, sourceId: 'x' }),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it('can be in more than one group', async () => {
    const [first, second] = [await seedGroup(orgA), await seedGroup(orgA)];
    const userId = await seedPerson(t.db, orgA);
    await addMember({ organisationId: orgA, groupId: first, userId });
    const state = await sqlStateOf(addMember({ organisationId: orgA, groupId: second, userId }));
    expect(state).toBeUndefined();
  });

  it('go when their person is deleted', async () => {
    const [groupId, userId] = [await seedGroup(orgA), await seedPerson(t.db, orgA)];
    await addMember({ organisationId: orgA, groupId, userId });
    await t.db.delete(schema.users).where(eq(schema.users.id, userId));
    expect(await membersOf(groupId)).toEqual([]);
  });

  it('go when their group is deleted, whoever wrote them', async () => {
    const [groupId, userId] = [await seedGroup(orgA), await seedPerson(t.db, orgA)];
    await addMember({ organisationId: orgA, groupId, userId });
    await addMember({ organisationId: orgA, groupId, userId, source: 'rule', sourceId: 'r-1' });
    await t.db.delete(groups).where(eq(groups.id, groupId));
    expect(await membersOf(groupId)).toEqual([]);
  });
});

describe('deleting an organisation', () => {
  it('removes its groups and their members', async () => {
    const org = await seedOrganisation(t.db);
    const [groupId, userId] = [await seedGroup(org), await seedPerson(t.db, org)];
    await addMember({ organisationId: org, groupId, userId });

    const state = await sqlStateOf(
      t.db.delete(schema.organisations).where(eq(schema.organisations.id, org)),
    );

    expect(state).toBeUndefined();
    expect(await t.db.select().from(groups).where(eq(groups.organisationId, org))).toEqual([]);
    expect(await membersOf(groupId)).toEqual([]);
  });
});

function foreignKeyShapes(table: PgTable) {
  return getTableConfig(table).foreignKeys.map((fk) => {
    const ref = fk.reference();
    return {
      columns: ref.columns.map((c) => c.name),
      foreignTable: getTableConfig(ref.foreignTable).name,
      foreignColumns: ref.foreignColumns.map((c) => c.name),
      onDelete: fk.onDelete,
    };
  });
}

describe('one organisation per group and member', () => {
  it('makes (id, organisation_id) unique on groups so other tables can reference it', () => {
    const sets = getTableConfig(groups).uniqueConstraints.map((u) => u.columns.map((c) => c.name));
    expect(sets).toContainEqual(['id', 'organisation_id']);
  });

  it.each([
    { columns: ['group_id', 'organisation_id'], foreignTable: 'groups' },
    { columns: ['user_id', 'organisation_id'], foreignTable: 'users' },
  ])('ties each member to $foreignTable in its own organisation', (c) => {
    expect(foreignKeyShapes(groupMembers)).toContainEqual({
      ...c,
      foreignColumns: ['id', 'organisation_id'],
      onDelete: 'cascade',
    });
  });
});
