import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders } from './migrations-up-to.js';
import { ancestorFaults, ancestorsOf, unitsInside } from './org-tree.js';
import {
  constraintOf,
  MIGRATIONS_FOLDER,
  openTestDb,
  reasonOf,
  type OpenTestDb,
  type TestDb,
} from './test-db.js';

// Found by its place in the journal, so a new number for this migration needs no change here.
function migrationBefore(name: string): string {
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: { tag: string }[] };
  const at = journal.entries.findIndex((entry) => entry.tag.endsWith(name));
  if (at < 1) {
    throw new Error(`no migration ends in ${name} with one before it`);
  }
  return journal.entries[at - 1].tag;
}

const BEFORE_THE_ANCESTORS_TABLE = migrationBefore('_org_tree');

const TRIGGERS = [
  'org_unit_ancestors_refuse_direct_write',
  'org_units_link_new_units',
  'org_units_lock_tree',
  'org_units_relink_moved_units',
];

interface OldUnit {
  parentId?: string;
  name?: string;
  source?: string;
}

let t: OpenTestDb;
let org: string;
let n = 0;

async function addOrganisation(db: TestDb): Promise<string> {
  const result = await db.execute(
    sql`insert into organisations (name) values ('before') returning id`,
  );
  return (result.rows[0] as { id: string }).id;
}

async function addOldUnit(unit: OldUnit = {}, organisationId = org): Promise<string> {
  n += 1;
  const result = await t.db.execute(
    sql`insert into org_units (organisation_id, parent_id, kind, name, source, source_id)
        values (${organisationId}, ${unit.parentId ?? null}, 'team', ${unit.name ?? `unit ${n}`},
                ${unit.source ?? 'manual'}, ${unit.source ? `id-${n}` : null})
        returning id`,
  );
  return (result.rows[0] as { id: string }).id;
}

async function addOldPerson(): Promise<string> {
  n += 1;
  const result = await t.db.execute(
    sql`insert into users (organisation_id, email) values (${org}, ${`person${n}@example.test`})
        returning id`,
  );
  return (result.rows[0] as { id: string }).id;
}

const setParent = (id: string, parentId: string) =>
  t.db.execute(sql`update org_units set parent_id = ${parentId} where id = ${id}`);

const upgrade = () => migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

const nameOf = async (id: string) => {
  const result = await t.db.execute(sql`select name from org_units where id = ${id}`);
  return (result.rows[0] as { name: string }).name;
};

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(BEFORE_THE_ANCESTORS_TABLE));
  org = await addOrganisation(t.db);
});

afterEach(async () => {
  await t.close();
});

afterAll(removeMigrationFolders);

describe('upgrading a database that already holds a tree', () => {
  it('starts from an install that has every migration before this one, and not this one', async () => {
    const tables = await t.db.execute(
      sql`select to_regclass('org_units') as units, to_regclass('org_unit_ancestors') as ancestors`,
    );

    expect(tables.rows).toEqual([{ units: 'org_units', ancestors: null }]);
  });

  it('adds the tables and the triggers that keep them', async () => {
    await upgrade();

    const tables = await t.db.execute(
      sql`select to_regclass('org_unit_ancestors') as ancestors,
                 to_regclass('org_unit_tree_versions') as versions`,
    );
    const triggers = await t.db.execute(
      sql`select tgname from pg_trigger
          where not tgisinternal and tgrelid in ('org_units'::regclass, 'org_unit_ancestors'::regclass)`,
    );
    expect(tables.rows).toEqual([
      { ancestors: 'org_unit_ancestors', versions: 'org_unit_tree_versions' },
    ]);
    // Later migrations hang triggers of their own on these tables.
    expect(triggers.rows.map((row) => (row as { tgname: string }).tgname)).toEqual(
      expect.arrayContaining(TRIGGERS),
    );
  });

  it('fills the ancestors of every unit, in every organisation', async () => {
    const top = await addOldUnit();
    const middle = await addOldUnit({ parentId: top });
    const bottom = await addOldUnit({ parentId: middle });
    const otherOrg = await addOrganisation(t.db);
    const theirs = await addOldUnit({ parentId: await addOldUnit({}, otherOrg) }, otherOrg);

    await upgrade();

    expect(await ancestorsOf(t.db, bottom)).toEqual([
      { ancestor_id: top, depth: 2 },
      { ancestor_id: middle, depth: 1 },
      { ancestor_id: bottom, depth: 0 },
    ]);
    expect(await ancestorsOf(t.db, theirs)).toHaveLength(2);
    expect(await ancestorFaults(t.db)).toEqual([]);
  });

  it('keeps the table right for changes made after the upgrade', async () => {
    const [from, to] = [await addOldUnit(), await addOldUnit()];
    const moved = await addOldUnit({ parentId: from });
    await upgrade();

    await setParent(moved, to);

    expect(await unitsInside(t.db, to)).toEqual([moved]);
    expect(await ancestorFaults(t.db)).toEqual([]);
  });

  it('lets only the triggers write the table once it is filled', async () => {
    const unit = await addOldUnit();
    await upgrade();

    const refused = await constraintOf(
      t.db.execute(sql`delete from org_unit_ancestors where descendant_id = ${unit}`),
    );

    expect(refused).toBe('org_unit_ancestors_derived');
  });

  it('stops with a written reason when the tree has a loop', async () => {
    const first = await addOldUnit();
    const second = await addOldUnit({ parentId: first });
    await setParent(first, second);

    expect(await reasonOf(upgrade())).toContain('has a loop');
  });

  it('stops with a written reason when a unit sits more than 16 levels deep', async () => {
    let parentId: string | undefined;
    for (let level = 0; level < 17; level += 1) {
      parentId = await addOldUnit({ parentId });
    }

    expect(await reasonOf(upgrade())).toContain('more than 16 levels deep');
  });

  it('accepts a tree exactly 16 levels deep', async () => {
    let parentId: string | undefined;
    for (let level = 0; level < 16; level += 1) {
      parentId = await addOldUnit({ parentId });
    }

    await upgrade();

    expect(await ancestorsOf(t.db, parentId as string)).toHaveLength(16);
  });

  it('stops with a written reason when two units made by hand share a parent and a name', async () => {
    const parentId = await addOldUnit();
    await addOldUnit({ parentId, name: 'Sales' });
    await addOldUnit({ parentId, name: 'sales' });

    expect(await reasonOf(upgrade())).toContain('share a name');
  });

  it('does not stop for two units a sync made with one name', async () => {
    const parentId = await addOldUnit();
    await addOldUnit({ parentId, name: 'Sales', source: 'hr' });
    await addOldUnit({ parentId, name: 'Sales', source: 'hr' });

    await upgrade();

    expect(await ancestorFaults(t.db)).toEqual([]);
  });

  it('stops with a written reason, and changes no name, when a name is too long', async () => {
    const long = await addOldUnit({ name: 'n'.repeat(201), source: 'hr' });

    expect(await reasonOf(upgrade())).toContain('longer than 200 characters');
    expect(await nameOf(long)).toBe('n'.repeat(201));
  });

  it('stops with a written reason when a unit has no name', async () => {
    await addOldUnit({ name: '' });

    expect(await reasonOf(upgrade())).toContain('has no name');
  });

  it('takes a name of exactly 200 characters', async () => {
    const unit = await addOldUnit({ name: 'n'.repeat(200) });

    await upgrade();

    expect(await nameOf(unit)).toBe('n'.repeat(200));
  });

  it('keeps who is in a unit, now one row per source', async () => {
    const unit = await addOldUnit();
    const person = await addOldPerson();
    await t.db.execute(
      sql`insert into org_unit_members (organisation_id, org_unit_id, user_id) values (${org}, ${unit}, ${person})`,
    );

    await upgrade();
    await t.db.execute(
      sql`insert into org_unit_members (organisation_id, org_unit_id, user_id, source)
          values (${org}, ${unit}, ${person}, 'hr')`,
    );

    const rows = await t.db.execute(sql`select source from org_unit_members order by source`);
    expect(rows.rows).toEqual([{ source: 'hr' }, { source: 'manual' }]);
  });

  it('drops an IT admin role stored over a unit, which never gave anything', async () => {
    const unit = await addOldUnit();
    const person = await addOldPerson();
    const give = (role: string, orgUnitId: string | null) =>
      t.db.execute(
        sql`insert into role_assignments (organisation_id, user_id, role, org_unit_id)
            values (${org}, ${person}, ${role}, ${orgUnitId})`,
      );
    await give('it_admin', unit);
    await give('it_admin', null);
    await give('manager', unit);

    await upgrade();

    const rows = await t.db.execute(
      sql`select role, org_unit_id is null as wide from role_assignments order by role`,
    );
    expect(rows.rows).toEqual([
      { role: 'it_admin', wide: true },
      { role: 'manager', wide: false },
    ]);
  });

  it('leaves the database as it was when it stops', async () => {
    const first = await addOldUnit();
    const second = await addOldUnit({ parentId: first });
    await setParent(first, second);

    await reasonOf(upgrade());

    const tables = await t.db.execute(
      sql`select 1 from information_schema.tables where table_name = 'org_unit_ancestors'`,
    );
    expect(tables.rows).toEqual([]);
  });
});
