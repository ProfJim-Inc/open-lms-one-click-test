import { type PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse } from './course-seeds.js';
import { dropRule, seedRule } from './enrolment-rules.js';
import { dropAssignment, seedAssignment, seedPath } from './learning-paths.js';
import { ancestorFaults, ancestorsOf } from './org-tree.js';
import { openTestDb, seedOrganisation, seedPerson, seedUnit, type OpenTestDb } from './test-db.js';
import { createUnit, deleteUnit, updateUnit } from './unit-changes.js';
import { changeTree } from '../org-tree-change.js';
import * as schema from '../schema.js';
import { MAX_ORG_UNIT_LEVELS } from '../schema.js';
import { type Database } from '../sign-in.js';

const { enrolmentRules, learningPathAssignments, orgUnits, orgUnitMembers, roleAssignments } =
  schema;

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

const team = (organisationId: string, name: string, parentId?: string) =>
  seedUnit(t.db, organisationId, { name, parentId });

const division = (organisationId: string, name: string, parentId?: string) =>
  seedUnit(t.db, organisationId, { name, parentId, kind: 'division' });

const synced = (organisationId: string, name: string, parentId?: string) =>
  seedUnit(t.db, organisationId, { name, parentId, source: 'hr', sourceId: name });

const create = (organisationId: string, name: string, parentId: string | null = null) =>
  createUnit(t.db, organisationId, { name, kind: 'team', parentId });

async function stored(id: string) {
  const [row] = await t.db.select().from(orgUnits).where(eq(orgUnits.id, id));
  return row;
}

async function chain(organisationId: string, length: number): Promise<string[]> {
  const ids: string[] = [];
  for (let level = 0; level < length; level += 1) {
    ids.push(await seedUnit(t.db, organisationId, { parentId: ids[level - 1] }));
  }
  return ids;
}

describe('creating a unit', () => {
  it('puts it at the top, made by hand, and returns it as a read would', async () => {
    const org = await seedOrganisation(t.db);

    const result = await create(org, 'Sales');

    expect(result).toMatchObject({
      unit: {
        name: 'Sales',
        kind: 'team',
        parentId: null,
        source: 'manual',
        path: [],
        childCount: 0,
        memberCount: 0,
      },
    });
  });

  it('puts it under a parent and links it to every unit above', async () => {
    const org = await seedOrganisation(t.db);
    const head = await team(org, 'Head office');
    const sales = await team(org, 'Sales', head);

    const result = await create(org, 'Sales North', sales);

    expect(result).toMatchObject({
      unit: {
        parentId: sales,
        path: [
          { id: head, name: 'Head office' },
          { id: sales, name: 'Sales' },
        ],
      },
    });
    const { id } = (result as { unit: { id: string } }).unit;
    expect((await ancestorsOf(t.db, id)).map((row) => row.ancestor_id)).toEqual([head, sales, id]);
  });

  it('refuses a parent that does not exist', async () => {
    const org = await seedOrganisation(t.db);

    expect(await create(org, 'Sales', crypto.randomUUID())).toEqual({
      refused: 'parent_not_found',
    });
  });

  it('refuses a parent in another organisation, and writes nothing', async () => {
    const org = await seedOrganisation(t.db);
    const theirs = await team(await seedOrganisation(t.db), 'Theirs');

    expect(await create(org, 'Sales', theirs)).toEqual({ refused: 'parent_not_found' });
    expect(await t.db.select().from(orgUnits).where(eq(orgUnits.organisationId, org))).toHaveLength(
      0,
    );
  });

  // The foreign key would stop the write anyway; this pins what the answer says before it.
  it('does not say what kind a unit of another organisation is', async () => {
    const org = await seedOrganisation(t.db);
    const theirs = await team(await seedOrganisation(t.db), 'Their team');
    const ours = await division(org, 'Ours');

    expect(
      await createUnit(t.db, org, { name: 'EMEA', kind: 'division', parentId: theirs }),
    ).toEqual({ refused: 'parent_not_found' });
    expect(await updateUnit(t.db, org, ours, { parentId: theirs })).toEqual({
      refused: 'parent_not_found',
    });
  });

  it('refuses a division under a team', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await team(org, 'Sales');

    const result = await createUnit(t.db, org, {
      name: 'EMEA',
      kind: 'division',
      parentId: parent,
    });

    expect(result).toEqual({ refused: 'division_under_team' });
  });

  it.each([
    ['a team under a team', 'team', 'team'],
    ['a team under a division', 'team', 'division'],
    ['a division under a division', 'division', 'division'],
  ] as const)('allows %s', async (_case, kind, parentKind) => {
    const org = await seedOrganisation(t.db);
    const parent = await seedUnit(t.db, org, { kind: parentKind });

    expect(await createUnit(t.db, org, { name: 'Inside', kind, parentId: parent })).toHaveProperty(
      'unit',
    );
  });

  it('allows a unit made by hand under a unit a sync keeps', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await synced(org, 'From HR');

    expect(await create(org, 'Ours', parent)).toHaveProperty('unit.source', 'manual');
  });

  it(`refuses a unit below the ${MAX_ORG_UNIT_LEVELS}th level`, async () => {
    const org = await seedOrganisation(t.db);
    const levels = await chain(org, MAX_ORG_UNIT_LEVELS);

    expect(await create(org, 'Too deep', levels[levels.length - 1])).toEqual({
      refused: 'too_deep',
    });
    expect(await create(org, 'Deep enough', levels[levels.length - 2])).toHaveProperty('unit');
  });
});

describe('the name of a unit made by hand', () => {
  it('is refused when a unit under the same parent has it, whatever the case', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await team(org, 'Head office');
    await team(org, 'Sales', parent);

    expect(await create(org, 'SALES', parent)).toEqual({ refused: 'name_taken' });
  });

  it('is refused at the top when another top unit has it', async () => {
    const org = await seedOrganisation(t.db);
    await team(org, 'Sales');

    expect(await create(org, 'sales')).toEqual({ refused: 'name_taken' });
  });

  it('is refused when the unit that has it came from a sync', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await team(org, 'Head office');
    await synced(org, 'Sales', parent);

    expect(await create(org, 'Sales', parent)).toEqual({ refused: 'name_taken' });
  });

  it('may repeat under another parent', async () => {
    const org = await seedOrganisation(t.db);
    const north = await team(org, 'North');
    const south = await team(org, 'South');
    await team(org, 'Sales', north);

    expect(await create(org, 'Sales', south)).toHaveProperty('unit');
  });

  it('may repeat in another organisation', async () => {
    await team(await seedOrganisation(t.db), 'Sales');

    expect(await create(await seedOrganisation(t.db), 'Sales')).toHaveProperty('unit');
  });

  it('is refused on a rename to the name of a unit beside it', async () => {
    const org = await seedOrganisation(t.db);
    await team(org, 'Sales');
    const support = await team(org, 'Support');

    expect(await updateUnit(t.db, org, support, { name: 'sales' })).toEqual({
      refused: 'name_taken',
    });
  });

  it('is refused on a move to a parent that already holds the name', async () => {
    const org = await seedOrganisation(t.db);
    const north = await team(org, 'North');
    const south = await team(org, 'South');
    await team(org, 'Sales', north);
    const moved = await team(org, 'Sales', south);

    expect(await updateUnit(t.db, org, moved, { parentId: north })).toEqual({
      refused: 'name_taken',
    });
  });

  it('can change only its case', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'sales');

    expect(await updateUnit(t.db, org, unit, { name: 'Sales' })).toHaveProperty(
      'unit.name',
      'Sales',
    );
  });

  // What the index does when two people create the same name at once: the check passes for both.
  it('is refused by the database when the check missed it', async () => {
    const org = await seedOrganisation(t.db);
    await team(org, 'Sales');

    const result = await changeTree(t.db, async (tx) => {
      await tx.insert(orgUnits).values({ organisationId: org, kind: 'team', name: 'SALES' });
      return { unit: undefined };
    });

    expect(result).toEqual({ refused: 'name_taken' });
  });
});

describe('changing a unit', () => {
  it('renames it and says when', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const longAgo = new Date('2020-01-01T00:00:00Z');
    await t.db.update(orgUnits).set({ updatedAt: longAgo }).where(eq(orgUnits.id, unit));

    const result = await updateUnit(t.db, org, unit, { name: 'Revenue' });

    expect(result).toHaveProperty('unit.name', 'Revenue');
    expect((await stored(unit)).updatedAt.getTime()).toBeGreaterThan(longAgo.getTime());
  });

  it('changes its kind', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');

    expect(await updateUnit(t.db, org, unit, { kind: 'division' })).toHaveProperty(
      'unit.kind',
      'division',
    );
  });

  it('moves it, with everything under it, and the path follows', async () => {
    const org = await seedOrganisation(t.db);
    const north = await team(org, 'North');
    const south = await team(org, 'South');
    const sales = await team(org, 'Sales', north);
    const leeds = await team(org, 'Leeds', sales);

    const result = await updateUnit(t.db, org, sales, { parentId: south });

    expect(result).toMatchObject({ unit: { parentId: south, path: [{ id: south }] } });
    expect((await ancestorsOf(t.db, leeds)).map((row) => row.ancestor_id)).toEqual([
      south,
      sales,
      leeds,
    ]);
    expect(await ancestorFaults(t.db)).toEqual([]);
  });

  it('moves it to the top', async () => {
    const org = await seedOrganisation(t.db);
    const north = await team(org, 'North');
    const sales = await team(org, 'Sales', north);

    expect(await updateUnit(t.db, org, sales, { parentId: null })).toMatchObject({
      unit: { parentId: null, path: [] },
    });
  });

  it('renames, changes kind and moves in one go', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await division(org, 'Group');
    const unit = await team(org, 'Sales');

    const result = await updateUnit(t.db, org, unit, {
      name: 'Revenue',
      kind: 'division',
      parentId: parent,
    });

    expect(result).toMatchObject({ unit: { name: 'Revenue', kind: 'division', parentId: parent } });
  });

  it('writes nothing when nothing changes', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const before = await stored(unit);

    const result = await updateUnit(t.db, org, unit, { name: 'Sales', kind: 'team' });

    expect(result).toHaveProperty('unit.id', unit);
    expect((await stored(unit)).updatedAt).toEqual(before.updatedAt);
  });

  it('is not found for an id no unit has', async () => {
    const org = await seedOrganisation(t.db);

    expect(await updateUnit(t.db, org, crypto.randomUUID(), { name: 'Sales' })).toEqual({
      refused: 'not_found',
    });
  });

  it('is not found for a unit of another organisation, which stays as it was', async () => {
    const org = await seedOrganisation(t.db);
    const theirs = await team(await seedOrganisation(t.db), 'Theirs');

    expect(await updateUnit(t.db, org, theirs, { name: 'Ours now' })).toEqual({
      refused: 'not_found',
    });
    expect((await stored(theirs)).name).toBe('Theirs');
  });

  it('refuses a new parent in another organisation', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const theirs = await team(await seedOrganisation(t.db), 'Theirs');

    expect(await updateUnit(t.db, org, unit, { parentId: theirs })).toEqual({
      refused: 'parent_not_found',
    });
    expect((await stored(unit)).parentId).toBeNull();
  });

  it('refuses to move a unit under itself', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');

    expect(await updateUnit(t.db, org, unit, { parentId: unit })).toEqual({
      refused: 'inside_itself',
    });
  });

  it('refuses to move a unit under a unit below it', async () => {
    const org = await seedOrganisation(t.db);
    const [top, , bottom] = await chain(org, 3);

    expect(await updateUnit(t.db, org, top, { parentId: bottom })).toEqual({
      refused: 'inside_itself',
    });
    expect((await stored(top)).parentId).toBeNull();
    expect(await ancestorFaults(t.db)).toEqual([]);
  });

  it('refuses a move that would push the units under it too deep', async () => {
    const org = await seedOrganisation(t.db);
    const levels = await chain(org, MAX_ORG_UNIT_LEVELS - 1);
    const [moved] = await chain(org, 2);

    expect(await updateUnit(t.db, org, moved, { parentId: levels[levels.length - 1] })).toEqual({
      refused: 'too_deep',
    });
    expect((await stored(moved)).parentId).toBeNull();
  });

  it('refuses to move a division under a team', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await team(org, 'Sales');
    const unit = await division(org, 'EMEA');

    expect(await updateUnit(t.db, org, unit, { parentId: parent })).toEqual({
      refused: 'division_under_team',
    });
  });

  it('refuses to make a division of a unit that sits under a team', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await team(org, 'Sales');
    const unit = await team(org, 'North', parent);

    expect(await updateUnit(t.db, org, unit, { kind: 'division' })).toEqual({
      refused: 'division_under_team',
    });
  });

  it('refuses to make a team of a unit that holds a division', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await division(org, 'Group');
    await division(org, 'EMEA', unit);

    expect(await updateUnit(t.db, org, unit, { kind: 'team' })).toEqual({
      refused: 'holds_division',
    });
  });

  it('renames a division a sync left under a team: only what changes is checked', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await synced(org, 'HR team');
    const unit = await division(org, 'EMEA', parent);

    expect(await updateUnit(t.db, org, unit, { name: 'Europe' })).toHaveProperty(
      'unit.name',
      'Europe',
    );
  });
});

describe('moving many units at once', () => {
  async function statementsToMove(below: number): Promise<number> {
    const org = await seedOrganisation(t.db);
    const from = await team(org, 'From');
    const to = await team(org, 'To');
    const moved = await team(org, 'Moved', from);
    const middle = await team(org, 'Middle', moved);
    if (below > 0) {
      const rows = Array.from({ length: below }, (_unused, n) => ({
        organisationId: org,
        kind: 'team' as const,
        name: `Unit ${n}`,
        parentId: middle,
      }));
      await t.db.insert(orgUnits).values(rows);
    }
    const statements: string[] = [];
    const logged = drizzle((t.db as unknown as { $client: PGlite }).$client, {
      schema,
      logger: { logQuery: (query) => statements.push(query) },
    });

    expect(await updateUnit(logged, org, moved, { parentId: to })).toHaveProperty('unit');
    expect(await ancestorFaults(t.db)).toEqual([]);
    return statements.length;
  }

  it('takes as many statements for 400 units below as for none', async () => {
    const small = await statementsToMove(0);

    expect(await statementsToMove(400)).toBe(small);
    expect(small).toBeLessThan(12);
  });
});

describe('a unit a sync keeps', () => {
  it.each([
    ['renamed', { name: 'Ours now' }],
    ['given another kind', { kind: 'division' }],
    ['moved', { parentId: null }],
  ] as const)('cannot be %s by hand', async (_case, patch) => {
    const org = await seedOrganisation(t.db);
    const parent = await team(org, 'Head office');
    const unit = await synced(org, 'From HR', parent);

    expect(await updateUnit(t.db, org, unit, patch)).toEqual({ refused: 'synced', source: 'hr' });
    expect(await stored(unit)).toMatchObject({ name: 'From HR', kind: 'team', parentId: parent });
  });

  it('cannot be deleted by hand', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await synced(org, 'From HR');

    expect(await deleteUnit(t.db, org, unit)).toEqual({ refused: 'synced', source: 'hr' });
    expect(await stored(unit)).toBeDefined();
  });

  it('can have a unit made by hand moved under it', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await synced(org, 'From HR');
    const unit = await team(org, 'Ours');

    expect(await updateUnit(t.db, org, unit, { parentId: parent })).toHaveProperty(
      'unit.parentId',
      parent,
    );
  });
});

describe('deleting a unit', () => {
  it('removes a unit nothing hangs on, and its ancestor rows', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await team(org, 'Head office');
    const unit = await team(org, 'Sales', parent);

    expect(await deleteUnit(t.db, org, unit)).toEqual({ deleted: true });
    expect(await stored(unit)).toBeUndefined();
    expect(await ancestorsOf(t.db, unit)).toEqual([]);
    expect(await ancestorFaults(t.db)).toEqual([]);
  });

  it('is refused while units sit under it, and says how many', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const north = await team(org, 'North', unit);
    await team(org, 'Leeds', north);
    await team(org, 'South', unit);

    expect(await deleteUnit(t.db, org, unit)).toEqual({
      refused: 'in_use',
      inUse: { children: 2, members: 0, roles: 0, mappings: 0, rules: 0, paths: 0 },
    });
    expect(await stored(unit)).toBeDefined();
  });

  it('is refused while people are in it, each counted once', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const person = await seedPerson(t.db, org);
    const other = await seedPerson(t.db, org);
    await t.db.insert(orgUnitMembers).values([
      { organisationId: org, orgUnitId: unit, userId: person },
      { organisationId: org, orgUnitId: unit, userId: person, source: 'hr' },
      { organisationId: org, orgUnitId: unit, userId: other },
    ]);

    expect(await deleteUnit(t.db, org, unit)).toEqual({
      refused: 'in_use',
      inUse: { children: 0, members: 2, roles: 0, mappings: 0, rules: 0, paths: 0 },
    });
    expect(
      await t.db.select().from(orgUnitMembers).where(eq(orgUnitMembers.orgUnitId, unit)),
    ).toHaveLength(3);
  });

  it('is refused while a role is held over it', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const person = await seedPerson(t.db, org);
    await t.db
      .insert(roleAssignments)
      .values({ organisationId: org, orgUnitId: unit, userId: person, role: 'manager' });

    expect(await deleteUnit(t.db, org, unit)).toEqual({
      refused: 'in_use',
      inUse: { children: 0, members: 0, roles: 1, mappings: 0, rules: 0, paths: 0 },
    });
    expect(
      await t.db.select().from(roleAssignments).where(eq(roleAssignments.orgUnitId, unit)),
    ).toHaveLength(1);
  });

  it('does not count what hangs on other units', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const other = await team(org, 'Support');
    await team(org, 'Tier one', other);
    const person = await seedPerson(t.db, org);
    await t.db
      .insert(orgUnitMembers)
      .values({ organisationId: org, orgUnitId: other, userId: person });
    await t.db
      .insert(roleAssignments)
      .values({ organisationId: org, orgUnitId: other, userId: person, role: 'manager' });
    await t.db
      .insert(roleAssignments)
      .values({ organisationId: org, userId: person, role: 'author' });

    expect(await deleteUnit(t.db, org, unit)).toEqual({ deleted: true });
  });

  it('is not found for an id no unit has', async () => {
    const org = await seedOrganisation(t.db);

    expect(await deleteUnit(t.db, org, crypto.randomUUID())).toEqual({ refused: 'not_found' });
  });

  it.each([
    ['its own people', false],
    ['the units below it too', true],
  ])('is refused while an enrolment rule is set on it, for %s', async (_who, below) => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const target = { kind: 'unit', orgUnitId: unit, includeDescendants: below } as const;
    const rule = await seedRule(t.db, org, await seedCourse(t.db, org), target);

    expect(await deleteUnit(t.db, org, unit)).toEqual({
      refused: 'in_use',
      inUse: { children: 0, members: 0, roles: 0, mappings: 0, rules: 1, paths: 0 },
    });
    expect(await stored(unit)).toBeDefined();
    expect(await t.db.$count(enrolmentRules, eq(enrolmentRules.id, rule))).toBe(1);

    await dropRule(t.db, rule);
    expect(await deleteUnit(t.db, org, unit)).toEqual({ deleted: true });
  });

  it('is refused while a learning path is given to it, and the assignment stays', async () => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const path = await seedPath(t.db, org);
    const own = await seedAssignment(t.db, org, path, { kind: 'unit', orgUnitId: unit });
    const below = { kind: 'unit', orgUnitId: unit, includeDescendants: true } as const;
    const wider = await seedAssignment(t.db, org, path, below);
    const expectRefused = async (assignments: number) => {
      expect(await deleteUnit(t.db, org, unit)).toEqual({
        refused: 'in_use',
        inUse: { children: 0, members: 0, roles: 0, mappings: 0, rules: 0, paths: 1 },
      });
      expect(await stored(unit)).toBeDefined();
      expect(await t.db.$count(learningPathAssignments)).toBe(assignments);
    };

    await expectRefused(2);
    await dropAssignment(t.db, own);
    await expectRefused(1);
    await dropAssignment(t.db, wider);
    expect(await deleteUnit(t.db, org, unit)).toEqual({ deleted: true });
  });

  it('is not held up by a rule on the unit above that covers it', async () => {
    const org = await seedOrganisation(t.db);
    const above = await team(org, 'Sales');
    const unit = await team(org, 'Leeds', above);
    const target = { kind: 'unit', orgUnitId: above, includeDescendants: true } as const;
    await seedRule(t.db, org, await seedCourse(t.db, org), target);

    expect(await deleteUnit(t.db, org, unit)).toEqual({ deleted: true });
  });

  it('is not found for a unit of another organisation, which stays', async () => {
    const org = await seedOrganisation(t.db);
    const theirs = await team(await seedOrganisation(t.db), 'Theirs');

    expect(await deleteUnit(t.db, org, theirs)).toEqual({ refused: 'not_found' });
    expect(await stored(theirs)).toBeDefined();
  });
});

describe('a change to the tree while someone else changes it', () => {
  const failing = (code: string, constraint?: string): Database =>
    ({
      transaction: () =>
        Promise.reject(
          new Error('Failed query: update org_units', {
            cause: Object.assign(new Error('refused'), { code, constraint }),
          }),
        ),
    }) as unknown as Database;

  it.each([
    ['a serialisation failure', '40001'],
    ['a deadlock', '40P01'],
    ['a lock that was not given in time', '55P03'],
  ])('answers "busy" on %s', async (_case, code) => {
    expect(await deleteUnit(failing(code), crypto.randomUUID(), crypto.randomUUID())).toEqual({
      refused: 'busy',
    });
  });

  it.each([
    ['org_units_no_loop', 'inside_itself'],
    ['org_units_not_own_parent', 'inside_itself'],
    ['org_unit_ancestors_max_depth', 'too_deep'],
    ['org_units_manual_top_name', 'name_taken'],
    ['org_units_manual_sibling_name', 'name_taken'],
    ['org_units_parent_organisation_fk', 'parent_not_found'],
  ])('answers what %s means', async (constraint, refused) => {
    const db = failing(constraint.endsWith('_fk') ? '23503' : '23514', constraint);

    expect(await deleteUnit(db, crypto.randomUUID(), crypto.randomUUID())).toEqual({ refused });
  });

  it('passes on a failure it does not know', async () => {
    const db = failing('23514', 'org_units_kind_known');

    await expect(deleteUnit(db, crypto.randomUUID(), crypto.randomUUID())).rejects.toThrow(
      'Failed query',
    );
  });

  const changes: [string, (db: Database, org: string, unit: string) => Promise<unknown>][] = [
    ['creating', (db, org) => createUnit(db, org, { name: 'New', kind: 'team', parentId: null })],
    ['changing', (db, org, unit) => updateUnit(db, org, unit, { name: 'Renamed' })],
    ['deleting', (db, org, unit) => deleteUnit(db, org, unit)],
  ];

  it.each(changes)(
    '%s a unit takes the tree lock before it reads, as every other writer does',
    async (_name, change) => {
      const org = await seedOrganisation(t.db);
      const unit = await team(org, 'Sales');
      const statements: string[] = [];
      const logged = drizzle((t.db as unknown as { $client: PGlite }).$client, {
        schema,
        logger: { logQuery: (query) => statements.push(query) },
      });

      await change(logged, org, unit);

      const lock = statements.findIndex((text) => text.includes('org_unit_tree_lock'));
      const firstRead = statements.findIndex((text) => text.includes('from "org_units"'));
      expect(lock).toBeGreaterThanOrEqual(0);
      expect(firstRead).toBeGreaterThan(lock);
    },
  );

  it.each(changes)('%s a unit reads at read committed', async (_name, change) => {
    const org = await seedOrganisation(t.db);
    const unit = await team(org, 'Sales');
    const statements: string[] = [];
    const logged = drizzle((t.db as unknown as { $client: PGlite }).$client, {
      schema,
      logger: { logQuery: (query) => statements.push(query) },
    });

    await change(logged, org, unit);

    expect(statements.join('\n')).toContain('isolation level read committed');
  });
});
