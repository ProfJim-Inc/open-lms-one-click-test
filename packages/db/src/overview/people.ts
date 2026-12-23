import { and, count, eq, lt } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { users } from '../schema.js';
import { personInScope, type UnitScope } from '../unit-scope.js';

export interface PeopleCounts {
  active: number;
  invited: number;
  deactivated: number;
}

/** Each status counted once. Sign-in moves invited to active, so invited is never signed in. */
export async function countPeople(tx: Transaction, scope: UnitScope): Promise<PeopleCounts> {
  const rows = await tx
    .select({ status: users.status, people: count() })
    .from(users)
    .where(and(eq(users.organisationId, scope.organisationId), personInScope(scope, users.id)))
    .groupBy(users.status);
  const of = (status: keyof PeopleCounts) => rows.find((row) => row.status === status)?.people ?? 0;
  return { active: of('active'), invited: of('invited'), deactivated: of('deactivated') };
}

/** People added before `addedBy` who have still not signed in. */
export async function countInvitedSince(
  tx: Transaction,
  scope: UnitScope,
  addedBy: Date,
): Promise<number> {
  const [row] = await tx
    .select({ people: count() })
    .from(users)
    .where(
      and(
        eq(users.organisationId, scope.organisationId),
        eq(users.status, 'invited'),
        lt(users.createdAt, addedBy),
        personInScope(scope, users.id),
      ),
    );
  return row.people;
}
