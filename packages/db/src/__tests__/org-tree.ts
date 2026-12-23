import { sql } from 'drizzle-orm';
import { type TestDb } from './test-db.js';

export interface AncestorRow {
  ancestor_id: string;
  depth: number;
}

/** The units above a unit, nearest last, as the ancestors table has them. */
export async function ancestorsOf(db: TestDb, id: string): Promise<AncestorRow[]> {
  const result = await db.execute(
    sql`select ancestor_id, depth from org_unit_ancestors where descendant_id = ${id} order by depth desc`,
  );
  return result.rows as unknown as AncestorRow[];
}

export async function unitsInside(db: TestDb, id: string): Promise<string[]> {
  const result = await db.execute(
    sql`select descendant_id from org_unit_ancestors where ancestor_id = ${id} and depth > 0`,
  );
  return (result.rows as { descendant_id: string }[]).map((row) => row.descendant_id).sort();
}

/**
 * Rows by which the ancestors table differs from the one worked out afresh from `parent_id`.
 * Empty when the table is right for every unit in the database.
 */
export async function ancestorFaults(db: TestDb): Promise<unknown[]> {
  const result = await db.execute(sql`
    with recursive walk as (
      select organisation_id, id as ancestor_id, id as descendant_id, 0 as depth from org_units
      union all
      select w.organisation_id, w.ancestor_id, c.id, w.depth + 1
      from walk w join org_units c on c.parent_id = w.descendant_id
      where w.depth < 40
    )
    (select 'missing' as fault, * from walk
     except select 'missing', organisation_id, ancestor_id, descendant_id, depth from org_unit_ancestors)
    union all
    (select 'extra', organisation_id, ancestor_id, descendant_id, depth from org_unit_ancestors
     except select 'extra', * from walk)`);
  return result.rows;
}

export async function treeVersion(db: TestDb, organisationId: string): Promise<number> {
  const result = await db.execute(
    sql`select version from org_unit_tree_versions where organisation_id = ${organisationId}`,
  );
  return Number((result.rows[0] as { version: string } | undefined)?.version ?? 0);
}
