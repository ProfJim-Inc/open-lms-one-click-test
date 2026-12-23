import { and, asc, eq, sql } from 'drizzle-orm';
import { orgUnits, roleAssignments, users } from '../schema.js';
import { type Database } from '../sign-in.js';

export interface UnitRoleOfPerson {
  orgUnitId: string;
  unitName: string;
  role: string;
  sources: string[];
}

export interface UnitRolesOfPerson {
  items: UnitRoleOfPerson[];
  /** The person holds more than `items` shows. */
  more: boolean;
}

/** Enough for one person's page; nobody is expected to hold a role over more units than this. */
export const UNIT_ROLES_SHOWN = 100;

/**
 * The roles a person holds over units, by unit name, each once with every source that gave it.
 * Nothing (`undefined`) when the organisation has no such person.
 */
export async function listUnitRolesOf(
  db: Database,
  organisationId: string,
  userId: string,
  limit = UNIT_ROLES_SHOWN,
): Promise<UnitRolesOfPerson | undefined> {
  const [person] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.organisationId, organisationId)));
  if (!person) {
    return undefined;
  }
  const rows = await db
    .select({
      orgUnitId: orgUnits.id,
      unitName: orgUnits.name,
      role: roleAssignments.role,
      sources: sql<
        string[]
      >`json_agg(${roleAssignments.source} order by ${roleAssignments.source})`,
    })
    .from(roleAssignments)
    // A role across the organisation has no unit, so the join leaves it out.
    .innerJoin(orgUnits, eq(orgUnits.id, roleAssignments.orgUnitId))
    .where(
      and(eq(roleAssignments.organisationId, organisationId), eq(roleAssignments.userId, userId)),
    )
    .groupBy(orgUnits.id, orgUnits.name, roleAssignments.role)
    .orderBy(asc(orgUnits.name), asc(orgUnits.id), asc(roleAssignments.role))
    .limit(limit + 1);
  return { items: rows.slice(0, limit), more: rows.length > limit };
}
