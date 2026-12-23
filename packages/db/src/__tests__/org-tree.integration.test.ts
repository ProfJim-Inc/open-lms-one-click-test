import { randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ancestorFaults, ancestorsOf, treeVersion, unitsInside } from './org-tree.js';
import {
  constraintOf,
  openTestDb,
  seedOrganisation,
  seedUnit,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from './test-db.js';
import * as schema from '../schema.js';
import { MAX_ORG_UNIT_LEVELS } from '../schema.js';

const { orgUnits } = schema;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

// Whatever a test did, the table must match the tree that `parent_id` describes.
afterEach(async () => {
  expect(await ancestorFaults(t.db)).toEqual([]);
});

const unit = (parentId?: string, organisationId = org) =>
  seedUnit(t.db, organisationId, { parentId });

const move = (id: string, parentId: string | null) =>
  t.db.update(orgUnits).set({ parentId }).where(eq(orgUnits.id, id));

const parentOf = async (id: string) => {
  const [row] = await t.db.select().from(orgUnits).where(eq(orgUnits.id, id));
  return row.parentId;
};

/** A chain of units, each under the one before; returns them from the top down. */
async function chain(length: number, under?: string): Promise<string[]> {
  const ids: string[] = [];
  let parent = under;
  for (let i = 0; i < length; i += 1) {
    parent = await unit(parent);
    ids.push(parent);
  }
  return ids;
}

describe('the ancestors of a unit, written straight to the table', () => {
  it('are only the unit itself when it is at the top', async () => {
    const top = await unit();
    expect(await ancestorsOf(t.db, top)).toEqual([{ ancestor_id: top, depth: 0 }]);
  });

  it('are every unit above it with its distance', async () => {
    const [division, department, team] = await chain(3);
    expect(await ancestorsOf(t.db, team)).toEqual([
      { ancestor_id: division, depth: 2 },
      { ancestor_id: department, depth: 1 },
      { ancestor_id: team, depth: 0 },
    ]);
  });

  it('list every unit inside a unit', async () => {
    const [division, department, team] = await chain(3);
    const other = await unit(division);
    expect(await unitsInside(t.db, division)).toEqual([department, team, other].sort());
  });

  it('are right when one statement inserts a child before its parent', async () => {
    const [top, middle, bottom] = [randomUUID(), randomUUID(), randomUUID()];
    const row = (id: string, parentId: string | null) => ({
      id,
      parentId,
      organisationId: org,
      kind: 'team' as const,
      name: `unit ${id}`,
    });

    await t.db.insert(orgUnits).values([row(bottom, middle), row(top, null), row(middle, top)]);

    expect(await ancestorsOf(t.db, bottom)).toEqual([
      { ancestor_id: top, depth: 2 },
      { ancestor_id: middle, depth: 1 },
      { ancestor_id: bottom, depth: 0 },
    ]);
  });

  it('refuse units that one statement inserts as each other parent', async () => {
    const [first, second] = [randomUUID(), randomUUID()];
    const row = (id: string, parentId: string) => ({
      id,
      parentId,
      organisationId: org,
      kind: 'team' as const,
      name: `unit ${id}`,
    });

    const refused = await constraintOf(
      t.db.insert(orgUnits).values([row(first, second), row(second, first)]),
    );

    expect(refused).toBe('org_units_no_loop');
  });

  it('follow a sync that upserts a unit under another parent', async () => {
    const [oldParent, newParent] = [await unit(), await unit()];
    const values = { organisationId: org, kind: 'team' as const, name: 'synced', source: 'hr' };
    await t.db.insert(orgUnits).values({ ...values, sourceId: 'u-1', parentId: oldParent });

    await t.db
      .insert(orgUnits)
      .values({ ...values, sourceId: 'u-1', parentId: newParent })
      .onConflictDoUpdate({
        target: [orgUnits.organisationId, orgUnits.source, orgUnits.sourceId],
        set: { parentId: newParent },
      });

    expect(await unitsInside(t.db, oldParent)).toEqual([]);
    expect(await unitsInside(t.db, newParent)).toHaveLength(1);
  });

  it.each([
    ['listed first', true],
    ['listed last', false],
  ])(
    'follow a sync that adds a parent, %s, and moves a unit under it in one statement',
    async (_order, parentFirst) => {
      const oldParent = await unit();
      const synced = { organisationId: org, kind: 'team' as const, name: 'synced', source: 'hr' };
      const [moved] = await t.db
        .insert(orgUnits)
        .values({ ...synced, sourceId: `moved ${_order}`, parentId: oldParent })
        .returning();
      const below = await unit(moved.id);
      const newParent = randomUUID();
      const rows = [
        { ...synced, id: newParent, sourceId: `parent ${_order}`, parentId: null },
        { ...synced, sourceId: `moved ${_order}`, parentId: newParent },
      ];

      await t.db
        .insert(orgUnits)
        .values(parentFirst ? rows : [...rows].reverse())
        .onConflictDoUpdate({
          target: [orgUnits.organisationId, orgUnits.source, orgUnits.sourceId],
          set: { parentId: sql`excluded.parent_id` },
        });

      expect(await unitsInside(t.db, newParent)).toEqual([moved.id, below].sort());
      expect(await unitsInside(t.db, oldParent)).toEqual([]);
    },
  );

  it('never cross into another organisation', async () => {
    const otherOrg = await seedOrganisation(t.db);
    const theirs = await unit(undefined, otherOrg);
    const state = await sqlStateOf(
      t.db
        .insert(orgUnits)
        .values({ organisationId: org, kind: 'team', name: 'x', parentId: theirs }),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });
});

describe('moving a unit', () => {
  it('takes everything inside it along', async () => {
    const [from, moved, child, grandchild] = await chain(4);
    const to = await unit();

    await move(moved, to);

    expect(await unitsInside(t.db, to)).toEqual([moved, child, grandchild].sort());
    expect(await unitsInside(t.db, from)).toEqual([]);
    expect(await ancestorsOf(t.db, grandchild)).toEqual([
      { ancestor_id: to, depth: 3 },
      { ancestor_id: moved, depth: 2 },
      { ancestor_id: child, depth: 1 },
      { ancestor_id: grandchild, depth: 0 },
    ]);
  });

  it('to the top leaves nothing above it', async () => {
    const [, moved, child] = await chain(3);

    await move(moved, null);

    expect(await ancestorsOf(t.db, child)).toEqual([
      { ancestor_id: moved, depth: 1 },
      { ancestor_id: child, depth: 0 },
    ]);
  });

  it('from the top puts it under the new parent', async () => {
    const [moved, parent] = [await unit(), await unit()];
    await move(moved, parent);
    expect(await unitsInside(t.db, parent)).toEqual([moved]);
  });

  it('under its own child is refused', async () => {
    const [parent, child] = await chain(2);
    expect(await constraintOf(move(parent, child))).toBe('org_units_no_loop');
  });

  it('under a unit deeper inside it is refused', async () => {
    const [top, , , deep] = await chain(4);
    expect(await sqlStateOf(move(top, deep))).toBe(SQLSTATE.check);
  });

  it('leaves the tree as it was when it is refused', async () => {
    const [top, middle, bottom] = await chain(3);

    await constraintOf(move(top, bottom));

    expect(await parentOf(top)).toBeNull();
    expect(await unitsInside(t.db, top)).toEqual([middle, bottom].sort());
  });

  it('is refused when one statement puts two units under each other', async () => {
    const [first, second] = [await unit(), await unit()];

    const refused = await constraintOf(
      t.db.execute(sql`
        update org_units
        set parent_id = case when id = ${first} then ${second}::uuid else ${first}::uuid end
        where id in (${first}, ${second})`),
    );

    expect(refused).toBe('org_units_no_loop');
    expect([await parentOf(first), await parentOf(second)]).toEqual([null, null]);
  });

  it('is judged by the tree one statement leaves, not by the steps on the way', async () => {
    const [top, under] = await chain(2);

    await t.db.execute(sql`
      update org_units
      set parent_id = case when id = ${top} then ${under}::uuid else null end
      where id in (${top}, ${under})`);

    expect(await ancestorsOf(t.db, top)).toEqual([
      { ancestor_id: under, depth: 1 },
      { ancestor_id: top, depth: 0 },
    ]);
  });

  it('of several hundred units is still right', async () => {
    const [from, to] = [await unit(), await unit()];
    const top = await unit(from);
    const branches = await Promise.all(Array.from({ length: 12 }, () => unit(top)));
    const leaves = branches.flatMap((parentId) =>
      Array.from({ length: 25 }, (_, n) => ({
        organisationId: org,
        kind: 'team' as const,
        name: `leaf ${n}`,
        source: 'hr',
        parentId,
      })),
    );
    await t.db.insert(orgUnits).values(leaves);

    await move(top, to);

    expect(await unitsInside(t.db, to)).toHaveLength(1 + 12 + 300);
    expect(await unitsInside(t.db, from)).toEqual([]);
  });
});

describe('the lock on the tree', () => {
  type Tx = Parameters<Parameters<typeof t.db.transaction>[0]>[0];

  const held = async (tx: Tx): Promise<number> => {
    const result = await tx.execute(
      sql`select count(*)::int as n from pg_locks
          where locktype = 'advisory' and pid = pg_backend_pid() and granted`,
    );
    return (result.rows[0] as { n: number }).n;
  };

  const writes: [string, (tx: Tx, id: string) => Promise<unknown>][] = [
    [
      'an insert',
      (tx) => tx.insert(orgUnits).values({ organisationId: org, kind: 'team', name: randomUUID() }),
    ],
    [
      'an update',
      (tx, id) => tx.update(orgUnits).set({ name: 'Renamed' }).where(eq(orgUnits.id, id)),
    ],
    ['a delete', (tx, id) => tx.delete(orgUnits).where(eq(orgUnits.id, id))],
    [
      'a statement that touches no row',
      (tx) => tx.delete(orgUnits).where(eq(orgUnits.id, randomUUID())),
    ],
  ];

  it.each(writes)('is taken by %s, until the transaction ends', async (_name, write) => {
    const id = await unit();

    const [before, after] = await t.db.transaction(async (tx) => {
      const none = await held(tx);
      await write(tx, id);
      return [none, await held(tx)];
    });

    expect([before, after]).toEqual([0, 1]);
    expect(await t.db.transaction(held)).toBe(0);
  });
});

describe('the tree version of an organisation', () => {
  it('goes up by one with a move', async () => {
    const [moved, parent] = [await unit(), await unit()];
    const before = await treeVersion(t.db, org);

    await move(moved, parent);

    expect(await treeVersion(t.db, org)).toBe(before + 1);
  });

  it('goes up once for a statement that adds many units', async () => {
    const parentId = await unit();
    const before = await treeVersion(t.db, org);
    const rows = Array.from({ length: 20 }, (_, n) => ({
      organisationId: org,
      kind: 'team' as const,
      name: `batch ${n}`,
      parentId,
    }));

    await t.db.insert(orgUnits).values(rows);

    expect(await treeVersion(t.db, org)).toBe(before + 1);
  });

  it('goes up when a unit is added under a parent', async () => {
    const parent = await unit();
    const before = await treeVersion(t.db, org);

    await unit(parent);

    expect(await treeVersion(t.db, org)).toBe(before + 1);
  });

  it('stays when a unit is only renamed', async () => {
    const renamed = await unit(await unit());
    const before = await treeVersion(t.db, org);

    await t.db.update(orgUnits).set({ name: 'renamed' }).where(eq(orgUnits.id, renamed));

    expect(await treeVersion(t.db, org)).toBe(before);
  });

  it('is kept per organisation', async () => {
    const otherOrg = await seedOrganisation(t.db);
    const before = await treeVersion(t.db, org);

    await unit(await unit(undefined, otherOrg), otherOrg);

    expect(await treeVersion(t.db, org)).toBe(before);
    expect(await treeVersion(t.db, otherOrg)).toBe(2);
  });
});

describe('how deep the tree goes', () => {
  it(`allows ${MAX_ORG_UNIT_LEVELS} levels`, async () => {
    const levels = await chain(MAX_ORG_UNIT_LEVELS);
    expect(await ancestorsOf(t.db, levels[levels.length - 1])).toHaveLength(MAX_ORG_UNIT_LEVELS);
  });

  it('refuses a unit one level deeper', async () => {
    const levels = await chain(MAX_ORG_UNIT_LEVELS);
    const deepest = levels[levels.length - 1];

    const refused = await constraintOf(
      t.db
        .insert(orgUnits)
        .values({ organisationId: org, kind: 'team', name: 'x', parentId: deepest }),
    );

    expect(refused).toBe('org_unit_ancestors_max_depth');
  });

  it('refuses a move that would push the bottom of the moved units too deep', async () => {
    const levels = await chain(MAX_ORG_UNIT_LEVELS - 1);
    const [moved] = await chain(2);

    const refused = await constraintOf(move(moved, levels[levels.length - 1]));

    expect(refused).toBe('org_unit_ancestors_max_depth');
    expect(await parentOf(moved)).toBeNull();
  });
});

describe('deleting', () => {
  const rowsAbout = async (ids: string[]) => {
    const result = await t.db.execute(
      sql`select 1 from org_unit_ancestors
          where ancestor_id in ${ids} or descendant_id in ${ids}`,
    );
    return result.rows.length;
  };

  it('a unit removes it from the ancestors table', async () => {
    const [parent, child] = await chain(2);

    await t.db.delete(orgUnits).where(eq(orgUnits.id, child));

    expect(await rowsAbout([child])).toBe(0);
    expect(await unitsInside(t.db, parent)).toEqual([]);
  });

  it('a unit with everything inside it, in one statement, removes all of them', async () => {
    const [keep, top, middle, bottom] = await chain(4);

    await t.db.delete(orgUnits).where(inArray(orgUnits.id, [top, middle, bottom]));

    expect(await rowsAbout([top, middle, bottom])).toBe(0);
    expect(await unitsInside(t.db, keep)).toEqual([]);
  });

  it('400 units in one statement leaves nothing of them and no fault', async () => {
    const [keep, top] = await chain(2);
    const rows = Array.from({ length: 400 }, (_unused, n) => ({
      organisationId: org,
      kind: 'team' as const,
      name: `Unit ${n}`,
      parentId: top,
    }));
    const below = await t.db.insert(orgUnits).values(rows).returning({ id: orgUnits.id });
    const ids = [top, ...below.map((row) => row.id)];

    await t.db.delete(orgUnits).where(inArray(orgUnits.id, ids));

    expect(await rowsAbout(ids)).toBe(0);
    expect(await unitsInside(t.db, keep)).toEqual([]);
    expect(await ancestorFaults(t.db)).toEqual([]);
  });

  it('an organisation removes its tree and its version', async () => {
    const gone = await seedOrganisation(t.db);
    const ids = [await unit(undefined, gone)];
    ids.push(await unit(ids[0], gone));

    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, gone));

    expect(await rowsAbout(ids)).toBe(0);
    expect(await treeVersion(t.db, gone)).toBe(0);
  });
});

describe('the ancestors table', () => {
  it.each([
    [
      'an insert',
      (id: string) => sql`insert into org_unit_ancestors values (${org}, ${id}, ${id}, 0)`,
    ],
    [
      'an update',
      (id: string) => sql`update org_unit_ancestors set depth = 1 where descendant_id = ${id}`,
    ],
    ['a delete', (id: string) => sql`delete from org_unit_ancestors where descendant_id = ${id}`],
  ])('refuses %s made by hand', async (_what, statement) => {
    const id = await unit();
    expect(await constraintOf(t.db.execute(statement(id)))).toBe('org_unit_ancestors_derived');
  });

  it('is put right by the rebuild after units were written with triggers off', async () => {
    const parent = await unit();
    await t.db.execute(sql`alter table org_units disable trigger user`);
    const unseen = await unit(parent);
    await t.db.execute(sql`alter table org_units enable trigger user`);
    expect(await ancestorsOf(t.db, unseen)).toEqual([]);

    await t.db.execute(sql`select org_unit_ancestors_rebuild()`);

    expect(await ancestorsOf(t.db, unseen)).toHaveLength(2);
  });

  it('still refuses a write by hand after a rebuild in the same transaction', async () => {
    const id = await unit();

    const refused = await constraintOf(
      t.db.transaction(async (tx) => {
        await tx.execute(sql`select org_unit_ancestors_rebuild()`);
        await tx.execute(sql`delete from org_unit_ancestors where descendant_id = ${id}`);
      }),
    );

    expect(refused).toBe('org_unit_ancestors_derived');
  });

  it('refuses moving a unit to another organisation', async () => {
    const otherOrg = await seedOrganisation(t.db);
    const id = await unit();
    const state = await sqlStateOf(
      t.db.update(orgUnits).set({ organisationId: otherOrg }).where(eq(orgUnits.id, id)),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });

  it('refuses giving a unit another id', async () => {
    const id = await unit();
    const state = await sqlStateOf(
      t.db.update(orgUnits).set({ id: randomUUID() }).where(eq(orgUnits.id, id)),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });
});

describe('names', () => {
  const named = (name: string, extra: Partial<typeof orgUnits.$inferInsert> = {}) =>
    t.db.insert(orgUnits).values({ organisationId: org, kind: 'team', name, ...extra });

  it('cannot repeat under one parent for units made by hand, whatever the case', async () => {
    const parentId = await unit();
    await named('Sales', { parentId });
    expect(await constraintOf(named('SALES', { parentId }))).toBe('org_units_manual_sibling_name');
  });

  it('cannot repeat at the top for units made by hand', async () => {
    await named('Head office');
    expect(await constraintOf(named('head office'))).toBe('org_units_manual_top_name');
  });

  it('can repeat under another parent and in another organisation', async () => {
    const [first, second] = [await unit(), await unit()];
    const otherOrg = await seedOrganisation(t.db);
    await named('Support', { parentId: first });
    await named('Top support');

    expect(await sqlStateOf(named('Support', { parentId: second }))).toBeUndefined();
    expect(await sqlStateOf(named('Top support', { organisationId: otherOrg }))).toBeUndefined();
  });

  it('can repeat when a sync made the units', async () => {
    const parentId = await unit();
    await named('Finance', { parentId });
    await named('Finance', { parentId, source: 'hr', sourceId: 'f-1' });
    expect(
      await sqlStateOf(named('Finance', { parentId, source: 'hr', sourceId: 'f-2' })),
    ).toBeUndefined();
  });

  it.each([
    ['empty', ''],
    ['longer than 200 characters', 'n'.repeat(201)],
  ])('cannot be %s', async (_what, name) => {
    expect(await constraintOf(named(name))).toBe('org_units_name_length');
  });

  it('can be 200 characters', async () => {
    expect(await sqlStateOf(named('n'.repeat(200)))).toBeUndefined();
  });
});
