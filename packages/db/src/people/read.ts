import {
  and,
  asc,
  eq,
  exists,
  ilike,
  inArray,
  isNull,
  notExists,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { unitInScope, type UnitScope } from '../unit-scope.js';
import { type PeopleFilter, type PeoplePage, type PersonRecord, type RoleHeld } from './types.js';

const { orgUnitMembers, personSortName, roleAssignments, users } = schema;

type PersonRow = typeof users.$inferSelect;

export function toRecord(row: PersonRow, roles: RoleHeld[]): PersonRecord {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    hasSignedIn: row.externalId !== null,
    source: row.source,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deactivatedAt: row.deactivatedAt,
    roles,
  };
}

export async function rolesOf(
  db: Database,
  organisationId: string,
  ids: string[],
): Promise<Map<string, RoleHeld[]>> {
  const held = new Map<string, RoleHeld[]>();
  if (ids.length === 0) {
    return held;
  }
  const rows = await db
    .select({
      userId: roleAssignments.userId,
      role: roleAssignments.role,
      source: roleAssignments.source,
    })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.organisationId, organisationId),
        inArray(roleAssignments.userId, ids),
        isNull(roleAssignments.orgUnitId),
      ),
    )
    .orderBy(asc(roleAssignments.role), asc(roleAssignments.source));
  for (const { userId, role, source } of rows) {
    const roles = held.get(userId) ?? [];
    const last = roles.at(-1);
    if (last?.role === role) {
      last.sources.push(source);
    } else {
      roles.push({ role, sources: [source] });
    }
    held.set(userId, roles);
  }
  return held;
}

// Everyone, or only people placed in a unit the scope covers. A person in no unit is in nobody's.
function personInScope(db: Database, scope: UnitScope): SQL | undefined {
  if (scope.units === 'all') {
    return undefined;
  }
  return exists(
    db
      .select({ id: orgUnitMembers.userId })
      .from(orgUnitMembers)
      .where(
        and(eq(orgUnitMembers.userId, users.id), unitInScope(scope, orgUnitMembers.orgUnitId)),
      ),
  );
}

export async function findPerson(
  db: Database,
  scope: UnitScope,
  id: string,
): Promise<PersonRecord | undefined> {
  const [row] = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.id, id),
        eq(users.organisationId, scope.organisationId),
        personInScope(db, scope),
      ),
    );
  if (!row) {
    return undefined;
  }
  const roles = await rolesOf(db, scope.organisationId, [id]);
  return toRecord(row, roles.get(id) ?? []);
}

/** The id their own sign-in carries, or null for someone who has not signed in yet. */
export async function signInIdOf(
  db: Database,
  organisationId: string,
  personId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ signInId: users.externalId })
    .from(users)
    .where(and(eq(users.id, personId), eq(users.organisationId, organisationId)));
  return row?.signInId ?? null;
}

// What a person types is looked for as it is: % and _ are not wildcards.
const literal = (term: string): string => term.replace(/[\\%_]/g, String.raw`\$&`);

function holdsRole(db: Database, organisationId: string, role: string): SQL {
  return exists(
    db
      .select({ id: roleAssignments.id })
      .from(roleAssignments)
      .where(
        and(
          eq(roleAssignments.organisationId, organisationId),
          eq(roleAssignments.userId, users.id),
          eq(roleAssignments.role, role),
          isNull(roleAssignments.orgUnitId),
        ),
      ),
  );
}

// A role over one unit counts: its holder is not only a learner.
function holdsNoRole(db: Database, organisationId: string): SQL {
  return notExists(
    db
      .select({ id: roleAssignments.id })
      .from(roleAssignments)
      .where(
        and(
          eq(roleAssignments.organisationId, organisationId),
          eq(roleAssignments.userId, users.id),
        ),
      ),
  );
}

// The scope always comes from the caller. A position only says where in it to start.
function matching(db: Database, scope: UnitScope, filter: PeopleFilter): SQL[] {
  const { organisationId } = scope;
  const conditions: SQL[] = [eq(users.organisationId, organisationId)];
  const mine = personInScope(db, scope);
  if (mine) {
    conditions.push(mine);
  }
  if (filter.status) {
    conditions.push(eq(users.status, filter.status));
  }
  if (filter.role) {
    conditions.push(holdsRole(db, organisationId, filter.role));
  }
  if (filter.noRole) {
    conditions.push(holdsNoRole(db, organisationId));
  }
  if (filter.search) {
    const pattern = `%${literal(filter.search)}%`;
    conditions.push(sql`(${or(ilike(users.displayName, pattern), ilike(users.email, pattern))})`);
  }
  if (filter.after) {
    const { sortName, id } = filter.after;
    conditions.push(sql`(${personSortName}, ${users.id}) > (${sortName}, ${id}::uuid)`);
  }
  return conditions;
}

// One row more than the page: it says whether another page follows.
export function peoplePageQuery(db: Database, scope: UnitScope, filter: PeopleFilter) {
  return db
    .select({ person: users, sortName: personSortName })
    .from(users)
    .where(and(...matching(db, scope, filter)))
    .orderBy(asc(personSortName), asc(users.id))
    .limit(filter.limit + 1);
}

export async function listPeople(
  db: Database,
  scope: UnitScope,
  filter: PeopleFilter,
): Promise<PeoplePage> {
  const rows = await peoplePageQuery(db, scope, filter);
  const shown = rows.slice(0, filter.limit);
  const roles = await rolesOf(
    db,
    scope.organisationId,
    shown.map((row) => row.person.id),
  );
  const last = shown.at(-1);
  return {
    people: shown.map(({ person }) => toRecord(person, roles.get(person.id) ?? [])),
    next:
      last && rows.length > filter.limit ? { sortName: last.sortName, id: last.person.id } : null,
  };
}
