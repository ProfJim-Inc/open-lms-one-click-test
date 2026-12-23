import { and, asc, eq, exists, isNotNull, isNull, ne, notLike, sql } from 'drizzle-orm';
import { SAMPLE_ORGANISATION_ID } from './sample-data/ids.js';
import * as schema from './schema.js';
import { mappingSource } from './sign-in-groups.js';
import { type Database } from './sign-in.js';

const { organisations, roleAssignments, users } = schema;

export interface FirstAdmin {
  email: string;
  organisationName: string;
  role: string;
}

/**
 * `granted`: the person holds the role and can sign in. `ignored`: someone with a direct grant has
 * already signed in. `deactivated` and `ambiguous`: the address belongs to a deactivated person,
 * or to more than one person, so nothing was changed and nobody can get in with it. `sample`: the
 * address belongs to a person in the sample organisation, who is never the install's admin.
 */
export type FirstAdminResult = 'granted' | 'ignored' | 'deactivated' | 'ambiguous' | 'sample';

const BOOTSTRAP_SOURCE = 'bootstrap';
// Any fixed number: it only has to be the same for every server that starts at once.
const BOOTSTRAP_LOCK = 7_410_265_113;

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

interface Holder {
  id: string;
  organisationId: string;
}

async function hasSignedInHolder(tx: Transaction, role: string): Promise<boolean> {
  const holder = tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, roleAssignments.userId),
        isNotNull(users.externalId),
        eq(users.status, 'active'),
      ),
    );
  const [row] = await tx
    .select({ id: roleAssignments.id })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.role, role),
        isNull(roleAssignments.orgUnitId),
        // A person who left the directory may never sign in again to lose a mapped grant.
        notLike(roleAssignments.source, mappingSource('%')),
        // A sample person who signs in is not the install's admin.
        ne(roleAssignments.organisationId, SAMPLE_ORGANISATION_ID),
        exists(holder),
      ),
    )
    .limit(1);
  return row !== undefined;
}

async function firstOrganisation(tx: Transaction, name: string): Promise<string> {
  const [existing] = await tx
    .select({ id: organisations.id })
    .from(organisations)
    // Never the sample organisation, which is dated months back and so would always come first.
    .where(ne(organisations.id, SAMPLE_ORGANISATION_ID))
    .orderBy(asc(organisations.createdAt), asc(organisations.id))
    .limit(1);
  if (existing) {
    return existing.id;
  }
  const [created] = await tx.insert(organisations).values({ name }).returning();
  return created.id;
}

// Looked up across the install, as sign-in does: a second row for the address would link nobody.
async function findHolder(tx: Transaction, email: string): Promise<Holder | FirstAdminResult> {
  const people = await tx
    .select({ id: users.id, organisationId: users.organisationId, status: users.status })
    .from(users)
    .where(eq(users.email, sql`lower(${email})`));
  const usable = people.filter((person) => person.status !== 'deactivated');
  if (usable.length > 1) {
    return 'ambiguous';
  }
  if (usable.length === 0 && people.length > 0) {
    return 'deactivated';
  }
  if (usable[0]?.organisationId === SAMPLE_ORGANISATION_ID) {
    return 'sample';
  }
  return usable[0] ?? 'granted';
}

async function createHolder(tx: Transaction, first: FirstAdmin): Promise<Holder> {
  const organisationId = await firstOrganisation(tx, first.organisationName);
  const [person] = await tx
    .insert(users)
    .values({ organisationId, email: sql`lower(${first.email})`, source: BOOTSTRAP_SOURCE })
    .returning({ id: users.id });
  return { id: person.id, organisationId };
}

async function moveRoleTo(tx: Transaction, holder: Holder, role: string): Promise<void> {
  // An earlier call with a mistyped address: remove the person it made, and any role it gave.
  await tx
    .delete(users)
    .where(
      and(eq(users.source, BOOTSTRAP_SOURCE), isNull(users.externalId), ne(users.id, holder.id)),
    );
  await tx
    .delete(roleAssignments)
    .where(
      and(
        eq(roleAssignments.source, BOOTSTRAP_SOURCE),
        eq(roleAssignments.role, role),
        ne(roleAssignments.userId, holder.id),
      ),
    );
  await tx
    .insert(roleAssignments)
    .values({
      organisationId: holder.organisationId,
      userId: holder.id,
      role,
      source: BOOTSTRAP_SOURCE,
    })
    .onConflictDoNothing();
}

/**
 * Makes sure someone can get in as the first admin. While nobody with a direct grant has signed in
 * and is still active, each call gives the role to `email` and undoes what an earlier call did
 * for another address. So a mistyped address is fixed by starting again, and an install whose
 * admins are all gone can be recovered. Otherwise it does nothing.
 */
export async function bootstrapFirstAdmin(
  db: Database,
  first: FirstAdmin,
): Promise<FirstAdminResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${BOOTSTRAP_LOCK})`);
    if (await hasSignedInHolder(tx, first.role)) {
      return 'ignored';
    }
    const found = await findHolder(tx, first.email);
    if (found === 'ambiguous' || found === 'deactivated' || found === 'sample') {
      return found;
    }
    const holder = typeof found === 'string' ? await createHolder(tx, first) : found;
    await moveRoleTo(tx, holder, first.role);
    return 'granted';
  });
}
