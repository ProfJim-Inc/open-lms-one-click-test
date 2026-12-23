import { and, eq } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { pathIn } from './paths.js';
import { type AssignmentTargetValues } from './types.js';

const { groups, learningPaths, orgUnits, users } = schema;

/** `person_deactivated`: as with a hand enrolment, a deactivated person is not given anything. */
export type AssignmentMissing = 'path_not_found' | 'target_not_found' | 'person_deactivated';

async function personState(db: Database, organisationId: string, userId: string) {
  const [found] = await db
    .select({ status: users.status })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.organisationId, organisationId)));
  if (!found) {
    return 'target_not_found';
  }
  return found.status === 'deactivated' ? 'person_deactivated' : undefined;
}

async function exists(query: PromiseLike<unknown[]>): Promise<boolean> {
  return (await query).length > 0;
}

async function targetMissing(
  db: Database,
  organisationId: string,
  target: AssignmentTargetValues,
): Promise<AssignmentMissing | undefined> {
  switch (target.kind) {
    case 'person':
      return personState(db, organisationId, target.userId);
    case 'group': {
      const query = db
        .select({ id: groups.id })
        .from(groups)
        .where(and(eq(groups.id, target.groupId), eq(groups.organisationId, organisationId)));
      return (await exists(query)) ? undefined : 'target_not_found';
    }
    case 'unit': {
      const query = db
        .select({ id: orgUnits.id })
        .from(orgUnits)
        .where(and(eq(orgUnits.id, target.orgUnitId), eq(orgUnits.organisationId, organisationId)));
      return (await exists(query)) ? undefined : 'target_not_found';
    }
    default:
      return undefined;
  }
}

/** What the assignment names that the organisation does not have, if anything. */
export async function missingOf(
  db: Database,
  organisationId: string,
  { pathId, target }: { pathId: string; target: AssignmentTargetValues },
): Promise<AssignmentMissing | undefined> {
  const [path] = await db
    .select({ id: learningPaths.id })
    .from(learningPaths)
    .where(pathIn(organisationId, pathId));
  return path ? targetMissing(db, organisationId, target) : 'path_not_found';
}
