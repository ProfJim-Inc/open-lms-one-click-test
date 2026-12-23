import { and, asc, eq, ilike, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { alias, type PgColumn } from 'drizzle-orm/pg-core';
import {
  orgUnitAncestors,
  orgUnitMembers,
  orgUnits,
  orgUnitSortKeyOf,
  orgUnitSortName,
} from './schema.js';
import { type Database } from './sign-in.js';
import { unitInScope, type UnitScope } from './unit-scope.js';

export interface UnitStep {
  id: string;
  name: string;
}

export interface UnitRow {
  id: string;
  parentId: string | null;
  kind: 'division' | 'team';
  name: string;
  source: string;
  /** Units above it that the scope covers, from the top down. */
  path: UnitStep[];
  childCount: number;
  memberCount: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Where a page of units starts: the name and id of the last unit of the page before. */
export interface UnitCursor {
  name: string;
  id: string;
}

export interface UnitListOptions {
  /** Without `search`: list the units directly under it. With `search`: look only inside it. */
  parentId?: string;
  search?: string;
  after?: UnitCursor;
  limit: number;
}

export interface UnitPage {
  items: UnitRow[];
  next: UnitCursor | null;
}

const above = alias(orgUnits, 'above');
const link = alias(orgUnitAncestors, 'link');
const child = alias(orgUnits, 'child');

// Drizzle writes a column that sits directly in a selected `sql` without its table, which in a
// sub-select would name the wrong table. Wrapped once more, it keeps its table.
const col = (column: PgColumn): SQL => sql`${column}`;

function pathOf(scope: UnitScope): SQL<UnitStep[]> {
  const step = sql`json_build_object('id', ${col(above.id)}, 'name', ${col(above.name)})`;
  const visibleAbove = and(
    eq(link.descendantId, orgUnits.id),
    sql`${link.depth} > 0`,
    unitInScope(scope, above.id),
  );
  return sql<UnitStep[]>`coalesce((
    select json_agg(${step} order by ${col(link.depth)} desc)
    from ${orgUnitAncestors} ${link} join ${orgUnits} ${above} on ${eq(above.id, link.ancestorId)}
    where ${visibleAbove}), '[]'::json)`;
}

function unitColumns(scope: UnitScope) {
  return {
    id: orgUnits.id,
    parentId: orgUnits.parentId,
    kind: orgUnits.kind,
    name: orgUnits.name,
    source: orgUnits.source,
    path: pathOf(scope),
    childCount: sql<number>`(select count(*)::int from ${orgUnits} ${child}
      where ${eq(child.parentId, orgUnits.id)})`,
    // A person placed by hand and by a sync has two rows and is one member.
    memberCount: sql<number>`(select count(distinct ${col(orgUnitMembers.userId)})::int
      from ${orgUnitMembers} where ${eq(orgUnitMembers.orgUnitId, orgUnits.id)})`,
    createdAt: orgUnits.createdAt,
    updatedAt: orgUnits.updatedAt,
  };
}

/** The organisation and scope filter every read of units starts from. */
function visible(scope: UnitScope): SQL | undefined {
  return and(eq(orgUnits.organisationId, scope.organisationId), unitInScope(scope, orgUnits.id));
}

/** One unit, or nothing when it does not exist, is in another organisation, or is out of scope. */
export async function findUnit(
  db: Database,
  scope: UnitScope,
  id: string,
): Promise<UnitRow | undefined> {
  const [row] = await db
    .select(unitColumns(scope))
    .from(orgUnits)
    .where(and(visible(scope), eq(orgUnits.id, id)));
  return row;
}

/** Whether the scope covers the unit: it exists, in this organisation, inside what is held. */
export async function unitVisible(db: Database, scope: UnitScope, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: orgUnits.id })
    .from(orgUnits)
    .where(and(visible(scope), eq(orgUnits.id, id)));
  return row !== undefined;
}

// The top of what a scope covers: the units it names, less any that sit inside another of them.
function topOf(scope: UnitScope): SQL | undefined {
  if (scope.units === 'all') {
    return isNull(orgUnits.parentId);
  }
  const held = [...scope.units];
  if (held.length === 0) {
    return sql`false`;
  }
  return and(
    inArray(orgUnits.id, held),
    sql`not exists (select 1 from ${orgUnitAncestors} where ${and(
      eq(orgUnitAncestors.descendantId, orgUnits.id),
      sql`${orgUnitAncestors.depth} > 0`,
      inArray(orgUnitAncestors.ancestorId, held),
    )})`,
  );
}

const inside = (parentId: string): SQL =>
  sql`exists (select 1 from ${orgUnitAncestors} where ${and(
    eq(orgUnitAncestors.ancestorId, parentId),
    eq(orgUnitAncestors.descendantId, orgUnits.id),
    sql`${orgUnitAncestors.depth} > 0`,
  )})`;

/** `%`, `_` and `\` in what was typed are matched as themselves. */
export const containsPattern = (text: string): string => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

function placed({ parentId, search }: UnitListOptions, scope: UnitScope): SQL | undefined {
  if (search === undefined) {
    return parentId === undefined ? topOf(scope) : eq(orgUnits.parentId, parentId);
  }
  return and(
    ilike(orgUnits.name, containsPattern(search)),
    parentId === undefined ? undefined : inside(parentId),
  );
}

// The cursor's name is ordered by the same rule as the column, or a page would start elsewhere.
const startsAfter = ({ name, id }: UnitCursor): SQL =>
  sql`(${orgUnitSortName}, ${orgUnits.id}) > (${orgUnitSortKeyOf(sql`${name}`)}, ${id})`;

/**
 * A page of units in name order. Nothing (`undefined`) when `parentId` is given and the scope
 * does not cover that unit.
 */
export async function listUnits(
  db: Database,
  scope: UnitScope,
  options: UnitListOptions,
): Promise<UnitPage | undefined> {
  const { parentId, after, limit } = options;
  if (parentId !== undefined && !(await unitVisible(db, scope, parentId))) {
    return undefined;
  }
  const rows = await db
    .select(unitColumns(scope))
    .from(orgUnits)
    .where(and(visible(scope), placed(options, scope), after && startsAfter(after)))
    .orderBy(asc(orgUnitSortName), asc(orgUnits.id))
    .limit(limit + 1);
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return { items, next: rows.length > limit ? { name: last.name, id: last.id } : null };
}
