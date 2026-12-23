import { and, asc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { containsPattern, unitVisible } from './org-units-read.js';
import { orgUnitAncestors, orgUnitMembers, roleAssignments, users } from './schema.js';
import { type Database } from './sign-in.js';
import { unitInScope, type UnitScope } from './unit-scope.js';

type Status = (typeof users.$inferSelect)['status'];

/** A place in a list of people: the display name and id of the person a page starts after. */
export interface PersonPosition {
  /** The whole name, or only its beginning when `whole` is given. */
  name: string | null;
  id: string;
  /** SHA-256, in hex, of the whole name when `name` is only its beginning. */
  whole?: string;
}

export interface PeoplePageOptions {
  search?: string;
  after?: PersonPosition;
  limit: number;
}

export interface PersonWith<D> {
  id: string;
  displayName: string | null;
  email: string;
  status: Status;
  held: D[];
}

export interface UnitPeoplePage<D> {
  items: PersonWith<D>[];
  next: PersonPosition | null;
}

/**
 * The name a page goes on after. A beginning stands for the whole name while the person still has
 * it. After a rename it stands for itself: it sorts before the old name, so nobody is skipped,
 * and the people whose names start with it may come again.
 */
function nameAfter(organisationId: string, { name, id, whole }: PersonPosition): SQL | string {
  if (whole === undefined || name === null) {
    return name ?? '';
  }
  return sql`coalesce((select ${users.displayName} from ${users} where ${and(
    eq(users.id, id),
    eq(users.organisationId, organisationId),
    sql`encode(sha256(convert_to(${users.displayName}, 'UTF8')), 'hex') = ${whole}`,
  )}), ${name})`;
}

// People without a display name sort last, so "after" a name also means every person without one.
function afterPerson(organisationId: string, after: PersonPosition): SQL {
  if (after.name === null) {
    return sql`(${users.displayName} is null and ${users.id} > ${after.id})`;
  }
  const name = nameAfter(organisationId, after);
  return sql`((${users.displayName}, ${users.id}) > (${name}, ${after.id}) or ${users.displayName} is null)`;
}

/**
 * A page of people, each once, in display-name order. `holds` is true for the people wanted and
 * `held` lists, per person, the rows that made it true.
 */
async function peoplePage<D>(
  db: Database,
  organisationId: string,
  { holds, held }: { holds: SQL; held: SQL<D[]> },
  { search, after, limit }: PeoplePageOptions,
): Promise<UnitPeoplePage<D>> {
  const pattern = search === undefined ? undefined : containsPattern(search);
  const rows = await db
    .select({
      id: users.id,
      displayName: users.displayName,
      email: users.email,
      status: users.status,
      held,
    })
    .from(users)
    .where(
      and(
        eq(users.organisationId, organisationId),
        holds,
        pattern === undefined
          ? undefined
          : or(ilike(users.displayName, pattern), ilike(users.email, pattern)),
        after && afterPerson(organisationId, after),
      ),
    )
    .orderBy(asc(users.displayName), asc(users.id))
    .limit(limit + 1);
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return { items, next: rows.length > limit ? { name: last.displayName, id: last.id } : null };
}

export interface Membership {
  orgUnitId: string;
  source: string;
  addedAt: string;
}

export interface MemberListOptions extends PeoplePageOptions {
  /** Also the people of every unit below. */
  descendants: boolean;
}

/**
 * The people of a unit, each with their places in it (and below it, when asked). Nothing
 * (`undefined`) when the scope does not cover the unit.
 */
export async function listUnitMembers(
  db: Database,
  scope: UnitScope,
  unitId: string,
  options: MemberListOptions,
): Promise<UnitPeoplePage<Membership> | undefined> {
  if (!(await unitVisible(db, scope, unitId))) {
    return undefined;
  }
  const below = sql`${orgUnitMembers.orgUnitId} in (select ${sql`${orgUnitAncestors.descendantId}`}
    from ${orgUnitAncestors} where ${eq(orgUnitAncestors.ancestorId, unitId)})`;
  // The scope is asked again here, so a unit moved away between the two statements is not served.
  const placed = and(
    eq(orgUnitMembers.userId, users.id),
    eq(orgUnitMembers.organisationId, scope.organisationId),
    options.descendants ? below : eq(orgUnitMembers.orgUnitId, unitId),
    unitInScope(scope, orgUnitMembers.orgUnitId),
  );
  const place = sql`json_build_object('orgUnitId', ${sql`${orgUnitMembers.orgUnitId}`},
    'source', ${sql`${orgUnitMembers.source}`}, 'addedAt', ${sql`${orgUnitMembers.createdAt}`})`;
  const order = sql`${sql`${orgUnitMembers.createdAt}`}, ${sql`${orgUnitMembers.orgUnitId}`}, ${sql`${orgUnitMembers.source}`}`;
  return peoplePage<Membership>(
    db,
    scope.organisationId,
    {
      holds: sql`exists (select 1 from ${orgUnitMembers} where ${placed})`,
      held: sql`(select json_agg(${place} order by ${order}) from ${orgUnitMembers} where ${placed})`,
    },
    options,
  );
}

export interface RoleGrant {
  role: string;
  source: string;
  givenAt: string;
}

/**
 * The people who hold a role over exactly this unit, each with those roles. Nothing
 * (`undefined`) when the scope does not cover the unit.
 */
export async function listUnitRoleHolders(
  db: Database,
  scope: UnitScope,
  unitId: string,
  options: PeoplePageOptions,
): Promise<UnitPeoplePage<RoleGrant> | undefined> {
  if (!(await unitVisible(db, scope, unitId))) {
    return undefined;
  }
  const given = and(
    eq(roleAssignments.userId, users.id),
    eq(roleAssignments.organisationId, scope.organisationId),
    eq(roleAssignments.orgUnitId, unitId),
  );
  const grant = sql`json_build_object('role', ${sql`${roleAssignments.role}`},
    'source', ${sql`${roleAssignments.source}`}, 'givenAt', ${sql`${roleAssignments.createdAt}`})`;
  const order = sql`${sql`${roleAssignments.role}`}, ${sql`${roleAssignments.source}`}`;
  return peoplePage<RoleGrant>(
    db,
    scope.organisationId,
    {
      holds: sql`exists (select 1 from ${roleAssignments} where ${given})`,
      held: sql`(select json_agg(${grant} order by ${order}) from ${roleAssignments} where ${given})`,
    },
    options,
  );
}
