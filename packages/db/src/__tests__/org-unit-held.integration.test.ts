import { type PGlite } from '@electric-sql/pglite';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedPerson, seedUnit, type OpenTestDb } from './test-db.js';
import { addUnitMember, giveUnitRole, removeUnitMember, removeUnitRole } from './unit-changes.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';

const { orgUnitMembers, roleAssignments } = schema;

const MANAGER = 'manager';

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

async function seed() {
  const organisationId = await seedOrganisation(t.db);
  const unitId = await seedUnit(t.db, organisationId);
  const userId = await seedPerson(t.db, organisationId, { status: 'active' });
  return { organisationId, unitId, userId };
}

type Target = Awaited<ReturnType<typeof seed>>;

const deactivated = (organisationId: string) =>
  seedPerson(t.db, organisationId, { status: 'deactivated', deactivatedAt: new Date() });

const placedBySync = ({ organisationId, unitId, userId }: Target) =>
  t.db.insert(orgUnitMembers).values({ organisationId, orgUnitId: unitId, userId, source: 'hr' });

const givenByGroup = ({ organisationId, unitId, userId }: Target) =>
  t.db
    .insert(roleAssignments)
    .values({ organisationId, orgUnitId: unitId, userId, role: MANAGER, source: 'idp:managers' });

const placesOf = (unitId: string, userId: string) =>
  t.db
    .select()
    .from(orgUnitMembers)
    .where(and(eq(orgUnitMembers.orgUnitId, unitId), eq(orgUnitMembers.userId, userId)));

const rolesOf = (userId: string) =>
  t.db.select().from(roleAssignments).where(eq(roleAssignments.userId, userId));

const sourcesOf = (rows: { source: string }[]) => rows.map((row) => row.source).sort();

describe('placing a person in a unit by hand', () => {
  it('writes a row marked as made by hand', async () => {
    const target = await seed();

    const result = await addUnitMember(t.db, target);

    expect(result).toMatchObject({ created: true, source: 'manual' });
    expect((result as { at: Date }).at).toBeInstanceOf(Date);
    expect(await placesOf(target.unitId, target.userId)).toEqual([
      expect.objectContaining({ organisationId: target.organisationId, source: 'manual' }),
    ]);
  });

  it('changes nothing the second time, and says it was already there', async () => {
    const target = await seed();
    const first = await addUnitMember(t.db, target);

    const second = await addUnitMember(t.db, target);

    expect(second).toEqual({ ...first, created: false });
    expect(await placesOf(target.unitId, target.userId)).toHaveLength(1);
  });

  it('adds its own row beside the one a sync wrote', async () => {
    const target = await seed();
    await placedBySync(target);

    expect(await addUnitMember(t.db, target)).toMatchObject({ created: true });
    expect(sourcesOf(await placesOf(target.unitId, target.userId))).toEqual(['hr', 'manual']);
  });

  it('places an invited person', async () => {
    const target = await seed();
    const userId = await seedPerson(t.db, target.organisationId);

    expect(await addUnitMember(t.db, { ...target, userId })).toMatchObject({ created: true });
  });

  it('refuses a deactivated person', async () => {
    const target = await seed();
    const userId = await deactivated(target.organisationId);

    expect(await addUnitMember(t.db, { ...target, userId })).toEqual({ refused: 'deactivated' });
    expect(await placesOf(target.unitId, userId)).toEqual([]);
  });

  it('does not find a person of another organisation', async () => {
    const target = await seed();
    const theirs = await seed();

    expect(await addUnitMember(t.db, { ...target, userId: theirs.userId })).toEqual({
      refused: 'person_not_found',
    });
    expect(await placesOf(target.unitId, theirs.userId)).toEqual([]);
  });

  // The foreign key would stop the write anyway; this pins what the answer says before it.
  it('does not say that a person of another organisation is deactivated', async () => {
    const target = await seed();
    const userId = await deactivated(await seedOrganisation(t.db));

    expect(await addUnitMember(t.db, { ...target, userId })).toEqual({
      refused: 'person_not_found',
    });
    expect(await giveUnitRole(t.db, { ...target, userId, role: MANAGER })).toEqual({
      refused: 'person_not_found',
    });
  });

  it('does not find a unit of another organisation', async () => {
    const target = await seed();
    const theirs = await seed();

    expect(await addUnitMember(t.db, { ...target, unitId: theirs.unitId })).toEqual({
      refused: 'unit_not_found',
    });
    expect(await placesOf(theirs.unitId, target.userId)).toEqual([]);
  });

  it('does not find an id nobody has', async () => {
    const target = await seed();

    expect(await addUnitMember(t.db, { ...target, userId: crypto.randomUUID() })).toEqual({
      refused: 'person_not_found',
    });
    expect(await addUnitMember(t.db, { ...target, unitId: crypto.randomUUID() })).toEqual({
      refused: 'unit_not_found',
    });
  });
});

describe('removing a person from a unit by hand', () => {
  it('removes the row made by hand', async () => {
    const target = await seed();
    await addUnitMember(t.db, target);

    expect(await removeUnitMember(t.db, target)).toEqual({ remainingSources: [] });
    expect(await placesOf(target.unitId, target.userId)).toEqual([]);
  });

  it('leaves the row a sync wrote, and says the person is still there because of it', async () => {
    const target = await seed();
    await addUnitMember(t.db, target);
    await placedBySync(target);

    expect(await removeUnitMember(t.db, target)).toEqual({ remainingSources: ['hr'] });
    expect(sourcesOf(await placesOf(target.unitId, target.userId))).toEqual(['hr']);
  });

  it('refuses when only a sync put the person there, and removes nothing', async () => {
    const target = await seed();
    await placedBySync(target);

    expect(await removeUnitMember(t.db, target)).toEqual({
      refused: 'held_by_source',
      sources: ['hr'],
    });
    expect(await placesOf(target.unitId, target.userId)).toHaveLength(1);
  });

  it('says so when the person is not in the unit', async () => {
    const target = await seed();

    expect(await removeUnitMember(t.db, target)).toEqual({ refused: 'not_held' });
  });

  it('leaves the person in their other units', async () => {
    const target = await seed();
    const other = await seedUnit(t.db, target.organisationId);
    await addUnitMember(t.db, target);
    await addUnitMember(t.db, { ...target, unitId: other });

    await removeUnitMember(t.db, target);

    expect(await placesOf(other, target.userId)).toHaveLength(1);
  });

  it('removes a deactivated person: only giving is refused', async () => {
    const target = await seed();
    const userId = await deactivated(target.organisationId);
    await t.db
      .insert(orgUnitMembers)
      .values({ organisationId: target.organisationId, orgUnitId: target.unitId, userId });

    expect(await removeUnitMember(t.db, { ...target, userId })).toEqual({ remainingSources: [] });
  });

  it('touches nothing from another organisation', async () => {
    const theirs = await seed();
    await addUnitMember(t.db, theirs);
    const organisationId = await seedOrganisation(t.db);

    expect(await removeUnitMember(t.db, { ...theirs, organisationId })).toEqual({
      refused: 'not_held',
    });
    expect(await placesOf(theirs.unitId, theirs.userId)).toHaveLength(1);
  });
});

describe('giving a role over a unit by hand', () => {
  it('writes a row over the unit marked as given by hand', async () => {
    const target = await seed();

    const result = await giveUnitRole(t.db, { ...target, role: MANAGER });

    expect(result).toMatchObject({ created: true, source: 'manual' });
    expect(await rolesOf(target.userId)).toEqual([
      expect.objectContaining({
        organisationId: target.organisationId,
        orgUnitId: target.unitId,
        role: MANAGER,
        source: 'manual',
      }),
    ]);
  });

  it('changes nothing the second time', async () => {
    const target = await seed();
    const first = await giveUnitRole(t.db, { ...target, role: MANAGER });

    expect(await giveUnitRole(t.db, { ...target, role: MANAGER })).toEqual({
      ...first,
      created: false,
    });
    expect(await rolesOf(target.userId)).toHaveLength(1);
  });

  it('is its own row beside the same role over the whole organisation or another unit', async () => {
    const target = await seed();
    const { organisationId, userId } = target;
    const other = await seedUnit(t.db, organisationId);
    await t.db.insert(roleAssignments).values([
      { organisationId, userId, role: MANAGER },
      { organisationId, userId, role: MANAGER, orgUnitId: other },
    ]);

    expect(await giveUnitRole(t.db, { ...target, role: MANAGER })).toMatchObject({ created: true });
    expect(await rolesOf(userId)).toHaveLength(3);
  });

  it('adds its own row beside the one a sign-in group gave', async () => {
    const target = await seed();
    await givenByGroup(target);

    expect(await giveUnitRole(t.db, { ...target, role: MANAGER })).toMatchObject({ created: true });
    expect(sourcesOf(await rolesOf(target.userId))).toEqual(['idp:managers', 'manual']);
  });

  it('refuses a deactivated person', async () => {
    const target = await seed();
    const userId = await deactivated(target.organisationId);

    expect(await giveUnitRole(t.db, { ...target, userId, role: MANAGER })).toEqual({
      refused: 'deactivated',
    });
    expect(await rolesOf(userId)).toEqual([]);
  });

  it('does not find a person or a unit of another organisation', async () => {
    const target = await seed();
    const theirs = await seed();

    expect(await giveUnitRole(t.db, { ...target, userId: theirs.userId, role: MANAGER })).toEqual({
      refused: 'person_not_found',
    });
    expect(await giveUnitRole(t.db, { ...target, unitId: theirs.unitId, role: MANAGER })).toEqual({
      refused: 'unit_not_found',
    });
    expect(await rolesOf(theirs.userId)).toEqual([]);
    expect(await rolesOf(target.userId)).toEqual([]);
  });
});

describe('removing a role over a unit by hand', () => {
  it('removes the row given by hand', async () => {
    const target = await seed();
    await giveUnitRole(t.db, { ...target, role: MANAGER });

    expect(await removeUnitRole(t.db, { ...target, role: MANAGER })).toEqual({
      remainingSources: [],
    });
    expect(await rolesOf(target.userId)).toEqual([]);
  });

  it('leaves what a sign-in group gave, and says the role is still held because of it', async () => {
    const target = await seed();
    await giveUnitRole(t.db, { ...target, role: MANAGER });
    await givenByGroup(target);

    expect(await removeUnitRole(t.db, { ...target, role: MANAGER })).toEqual({
      remainingSources: ['idp:managers'],
    });
    expect(sourcesOf(await rolesOf(target.userId))).toEqual(['idp:managers']);
  });

  it('refuses when only a sign-in group gave it, and removes nothing', async () => {
    const target = await seed();
    await givenByGroup(target);

    expect(await removeUnitRole(t.db, { ...target, role: MANAGER })).toEqual({
      refused: 'held_by_source',
      sources: ['idp:managers'],
    });
    expect(await rolesOf(target.userId)).toHaveLength(1);
  });

  it('says so when the role is not held over the unit', async () => {
    const target = await seed();

    expect(await removeUnitRole(t.db, { ...target, role: MANAGER })).toEqual({
      refused: 'not_held',
    });
  });

  it('leaves the same role over the whole organisation and over other units', async () => {
    const target = await seed();
    const { organisationId, userId } = target;
    const other = await seedUnit(t.db, organisationId);
    await giveUnitRole(t.db, { ...target, role: MANAGER });
    await giveUnitRole(t.db, { ...target, unitId: other, role: MANAGER });
    await t.db.insert(roleAssignments).values({ organisationId, userId, role: MANAGER });

    await removeUnitRole(t.db, { ...target, role: MANAGER });

    const left = (await rolesOf(userId)).map((row) => row.orgUnitId);
    expect(left).toHaveLength(2);
    expect(left).toEqual(expect.arrayContaining([null, other]));
  });

  it('leaves another role over the same unit', async () => {
    const target = await seed();
    await giveUnitRole(t.db, { ...target, role: MANAGER });
    await giveUnitRole(t.db, { ...target, role: 'author' });

    await removeUnitRole(t.db, { ...target, role: MANAGER });

    expect((await rolesOf(target.userId)).map((row) => row.role)).toEqual(['author']);
  });

  it('touches nothing from another organisation', async () => {
    const theirs = await seed();
    await giveUnitRole(t.db, { ...theirs, role: MANAGER });
    const organisationId = await seedOrganisation(t.db);

    expect(await removeUnitRole(t.db, { ...theirs, organisationId, role: MANAGER })).toEqual({
      refused: 'not_held',
    });
    expect(await rolesOf(theirs.userId)).toHaveLength(1);
  });
});

describe('the check and the write', () => {
  const gives: [string, (db: Database, target: Target) => Promise<unknown>][] = [
    ['placing a person', (db, target) => addUnitMember(db, target)],
    ['giving a role', (db, target) => giveUnitRole(db, { ...target, role: MANAGER })],
  ];

  const watched = () => {
    const statements: string[] = [];
    const db = drizzle((t.db as unknown as { $client: PGlite }).$client, {
      schema,
      logger: { logQuery: (query) => statements.push(query) },
    });
    return { db, statements };
  };

  it.each(gives)(
    '%s locks the person, inside its transaction, before it writes',
    async (_name, give) => {
      const target = await seed();
      const { db, statements } = watched();

      await give(db, target);

      const at = (text: string) => statements.findIndex((statement) => statement.includes(text));
      const started = at('isolation level');
      const locked = statements.findIndex(
        (statement) => statement.includes('from "users"') && statement.includes('for share'),
      );
      expect(started).toBeGreaterThanOrEqual(0);
      expect(locked).toBeGreaterThan(started);
      expect(at('insert into')).toBeGreaterThan(locked);
    },
  );

  it.each(gives)('%s reads at read committed', async (_name, give) => {
    const { db, statements } = watched();

    await give(db, await seed());

    expect(statements.join('\n')).toContain('isolation level read committed');
  });

  it.each(gives)('%s to a deactivated person writes nothing at all', async (_name, give) => {
    const { organisationId, unitId } = await seed();
    const { db, statements } = watched();

    await give(db, { organisationId, unitId, userId: await deactivated(organisationId) });

    expect(statements.filter((statement) => statement.includes('insert into'))).toEqual([]);
  });
});

describe('when someone removes the row between the write that found it and the read', () => {
  // Fires after an insert that changed nothing, once, and removes every row made by hand.
  const removeOnceAfterInsert = async (table: string) => {
    await t.db.execute(sql.raw(`create table test_armed (armed boolean)`));
    await t.db.execute(sql.raw(`insert into test_armed values (true)`));
    await t.db.execute(
      sql.raw(`create function test_remove_once() returns trigger language plpgsql as $$
        begin
          delete from test_armed;
          if found then
            delete from ${table} where source = 'manual';
          end if;
          return null;
        end $$`),
    );
    await t.db.execute(
      sql.raw(`create trigger test_remove_once after insert on ${table}
               for each statement execute function test_remove_once()`),
    );
  };
  const disarm = async (table: string) => {
    await t.db.execute(sql.raw(`drop trigger test_remove_once on ${table}`));
    await t.db.execute(sql.raw(`drop function test_remove_once()`));
    await t.db.execute(sql.raw(`drop table test_armed`));
  };

  it('places the person again instead of failing', async () => {
    const target = await seed();
    await addUnitMember(t.db, target);
    await removeOnceAfterInsert('org_unit_members');

    const result = await addUnitMember(t.db, target).finally(() => disarm('org_unit_members'));

    expect(result).toMatchObject({ created: true, source: 'manual' });
    expect(sourcesOf(await placesOf(target.unitId, target.userId))).toEqual(['manual']);
  });

  it('gives the role again instead of failing', async () => {
    const target = { ...(await seed()), role: MANAGER };
    await giveUnitRole(t.db, target);
    await removeOnceAfterInsert('role_assignments');

    const result = await giveUnitRole(t.db, target).finally(() => disarm('role_assignments'));

    expect(result).toMatchObject({ created: true, source: 'manual' });
    expect(sourcesOf(await rolesOf(target.userId))).toEqual(['manual']);
  });
});

describe('when the unit or the person is deleted between the check and the write', () => {
  const refusedWrite = (code: string, constraint?: string) => () => {
    throw new Error('Failed query: insert', {
      cause: Object.assign(new Error('refused'), { code, constraint }),
    });
  };

  // The two reads find the unit and the person; the write then fails as Postgres would.
  const vanishing = (insert: () => never): Database => {
    const rows = () => Promise.resolve([{ id: 'x', status: 'active' }]);
    const found = { where: () => Object.assign(rows(), { for: rows }) };
    const execute = () => Promise.resolve();
    const tx = { execute, select: () => ({ from: () => found }), insert };
    return {
      transaction: async (run: (inside: unknown) => unknown) => run(tx),
    } as unknown as Database;
  };

  const target = { organisationId: 'o', unitId: 'u', userId: 'p' };

  it.each([
    ['org_unit_members_unit_organisation_fk', 'unit_not_found'],
    ['org_unit_members_user_organisation_fk', 'person_not_found'],
  ])('a place refused by %s answers %s', async (constraint, refused) => {
    const db = vanishing(refusedWrite('23503', constraint));

    expect(await addUnitMember(db, target)).toEqual({ refused });
  });

  it.each([
    ['role_assignments_unit_organisation_fk', 'unit_not_found'],
    ['role_assignments_user_organisation_fk', 'person_not_found'],
  ])('a role refused by %s answers %s', async (constraint, refused) => {
    const db = vanishing(refusedWrite('23503', constraint));

    expect(await giveUnitRole(db, { ...target, role: MANAGER })).toEqual({ refused });
  });

  it('passes on any other failure', async () => {
    const db = vanishing(refusedWrite('23514'));

    await expect(addUnitMember(db, target)).rejects.toThrow('Failed query');
  });
});

describe('while someone else changes the same unit or person', () => {
  const changes: [string, (db: Database, target: Target) => Promise<unknown>][] = [
    ['placing a person', (db, target) => addUnitMember(db, target)],
    ['giving a role', (db, target) => giveUnitRole(db, { ...target, role: MANAGER })],
    ['removing a place', (db, target) => removeUnitMember(db, target)],
    ['removing a role', (db, target) => removeUnitRole(db, { ...target, role: MANAGER })],
  ];
  const failures = [
    ['a serialisation failure', '40001'],
    ['a deadlock', '40P01'],
    ['a lock that was not given in time', '55P03'],
  ] as const;

  it.each(changes.flatMap(([name, change]) => failures.map((f) => [name, ...f, change] as const)))(
    '%s answers "busy" on %s',
    async (_name, _case, code, change) => {
      const db = {
        transaction: () =>
          Promise.reject(
            new Error('Failed query', { cause: Object.assign(new Error('refused'), { code }) }),
          ),
      } as unknown as Database;

      expect(await change(db, await seed())).toEqual({ refused: 'busy' });
    },
  );

  it.each(changes)(
    '%s does not wait for a lock longer than five seconds',
    async (_name, change) => {
      const target = await seed();
      const statements: string[] = [];
      const db = drizzle((t.db as unknown as { $client: PGlite }).$client, {
        schema,
        logger: { logQuery: (query) => statements.push(query) },
      });

      await change(db, target);

      const limited = statements.indexOf("set local lock_timeout = '5s'");
      const touched = statements.findIndex((query) =>
        /for share|insert into|delete from/.test(query),
      );
      expect(limited).toBeGreaterThanOrEqual(0);
      expect(touched).toBeGreaterThan(limited);
    },
  );
});
