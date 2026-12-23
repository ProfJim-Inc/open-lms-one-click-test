import { and, asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { alias, type PgDatabase, type PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema.js';
import { acceptLiveInvite } from './invites/end.js';
import { grantsMatch, syncGroupRoles } from './sign-in-groups.js';

const { roleAssignments, users } = schema;

/** Any Postgres driver Drizzle supports, so the same code runs on the server and in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface SignedInPerson {
  id: string;
  organisationId: string;
  email: string;
  displayName: string | null;
  status: (typeof users.$inferSelect)['status'];
  /** Roles held over the whole organisation. Roles over one unit are not included. */
  roles: string[];
  /** Roles held over one unit and what is below it. Left out when there are none. */
  unitRoles?: UnitRoleRow[];
}

export interface UnitRoleRow {
  role: string;
  orgUnitId: string;
}

interface RoleRow {
  role: string | null;
  orgUnitId: string | null;
}

// Two sources can give the same role over the same unit; it is held once.
function unitRolesIn(rows: RoleRow[]): UnitRoleRow[] {
  const held = new Map<string, UnitRoleRow>();
  for (const { role, orgUnitId } of rows) {
    if (role !== null && orgUnitId !== null) {
      held.set(`${role} ${orgUnitId}`, { role, orgUnitId });
    }
  }
  return [...held.values()];
}

async function signInRows(db: Database, subject: string) {
  return db
    .select({
      id: users.id,
      organisationId: users.organisationId,
      email: users.email,
      displayName: users.displayName,
      status: users.status,
      role: roleAssignments.role,
      orgUnitId: roleAssignments.orgUnitId,
      source: roleAssignments.source,
    })
    .from(users)
    .leftJoin(roleAssignments, eq(roleAssignments.userId, users.id))
    .where(eq(users.externalId, subject))
    .orderBy(asc(roleAssignments.role), asc(roleAssignments.orgUnitId));
}

function personIn(rows: Awaited<ReturnType<typeof signInRows>>): SignedInPerson | undefined {
  if (rows.length === 0) {
    return undefined;
  }
  const { role: _role, orgUnitId: _orgUnitId, source: _source, ...person } = rows[0];
  const wide = rows.flatMap((row) =>
    row.role !== null && row.orgUnitId === null ? [row.role] : [],
  );
  const unitRoles = unitRolesIn(rows);
  return {
    ...person,
    roles: [...new Set(wide)],
    ...(unitRoles.length > 0 ? { unitRoles } : {}),
  };
}

/** The person as stored. It never syncs sign-in groups, which an assistant sign-in relies on. */
export async function findPersonBySubject(
  db: Database,
  subject: string,
): Promise<SignedInPerson | undefined> {
  return personIn(await signInRows(db, subject));
}

/** Use the token on this request. Missing groups also withdraw earlier mapped grants. */
export async function findPersonForSignIn(
  db: Database,
  subject: string,
  groups: string[] = [],
): Promise<SignedInPerson | undefined> {
  const rows = await signInRows(db, subject);
  const person = rows[0];
  if (!person || person.status === 'deactivated' || (await grantsMatch(db, person, groups, rows))) {
    return personIn(rows);
  }
  return db.transaction(async (tx) => {
    // Serialise changes for one person through the final read, even for different tokens.
    const [person] = await tx
      .select({ id: users.id, organisationId: users.organisationId, status: users.status })
      .from(users)
      .where(eq(users.externalId, subject))
      .for('no key update');
    if (!person) {
      return undefined;
    }
    if (person.status !== 'deactivated') {
      await syncGroupRoles(tx, person, groups);
    }
    return findPersonBySubject(tx, subject);
  });
}

export interface FirstSignIn {
  subject: string;
  /** Pass it only when the identity provider says the email is verified. */
  email: string;
  /** Kept only for a person who has no name yet and is not managed over SCIM. */
  name?: string;
}

// The directory decides the name of the people it manages, even when it sent none.
const mayTakeName = and(
  isNull(users.displayName),
  ne(users.source, 'scim'),
  isNull(users.scimUserName),
  isNull(users.scimName),
);

/**
 * Ties a first sign-in to the person added earlier with that email. It links only when exactly
 * one person who never signed in and is not deactivated has the email, so an email added twice
 * links nobody.
 */
async function linkWaitingPerson(db: Database, signIn: FirstSignIn): Promise<string | undefined> {
  const candidate = alias(users, 'candidate');
  const waiting = and(
    eq(candidate.email, sql`lower(${signIn.email})`),
    isNull(candidate.externalId),
    ne(candidate.status, 'deactivated'),
  );
  const matches = db.select({ id: candidate.id }).from(candidate).where(waiting);
  const matchCount = db
    .select({ n: sql`count(*)` })
    .from(candidate)
    .where(waiting);
  const linked = await db
    .update(users)
    .set({
      externalId: signIn.subject,
      status: 'active',
      displayName:
        signIn.name === undefined
          ? undefined
          : sql`case when ${mayTakeName} then ${signIn.name} else ${users.displayName} end`,
    })
    .where(
      and(
        inArray(users.id, matches),
        // Asked again of the row itself: when two requests link at once, or an admin corrects
        // the email meanwhile, this one waits, and Postgres re-checks only these before writing.
        isNull(users.externalId),
        ne(users.status, 'deactivated'),
        eq(users.email, sql`lower(${signIn.email})`),
        sql`(${matchCount}) = 1`,
      ),
    )
    .returning({ id: users.id });
  return linked.length === 1 ? linked[0].id : undefined;
}

export interface FirstSignInLinked {
  linked: boolean;
  /** The invite the person came in on, when they were still waiting on one that opened. */
  accepted?: { inviteId: string; personId: string };
}

/** Links a first sign-in, and marks the person's invite as accepted in the same transaction. */
export async function linkFirstSignIn(
  db: Database,
  signIn: FirstSignIn,
): Promise<FirstSignInLinked> {
  return db.transaction(async (tx) => {
    const personId = await linkWaitingPerson(tx, signIn);
    if (personId === undefined) {
      return { linked: false };
    }
    const inviteId = await acceptLiveInvite(tx, personId);
    return inviteId === undefined
      ? { linked: true }
      : { linked: true, accepted: { inviteId, personId } };
  });
}

export type AcceptedInvite = NonNullable<FirstSignInLinked['accepted']>;

/**
 * Whether the first sign-in was tied to a person. `onAccepted` hears of the invite they came in
 * on, once it is written. See `linkFirstSignIn`.
 */
export async function linkPersonToSubject(
  db: Database,
  signIn: FirstSignIn,
  onAccepted?: (accepted: AcceptedInvite) => void,
): Promise<boolean> {
  const { linked, accepted } = await linkFirstSignIn(db, signIn);
  if (accepted) {
    onAccepted?.(accepted);
  }
  return linked;
}

/** A sync can add a person with their sign-in id already set; this records their first visit. */
export async function markSignedIn(db: Database, id: string): Promise<void> {
  await db
    .update(users)
    .set({ status: 'active' })
    .where(and(eq(users.id, id), eq(users.status, 'invited')));
}
