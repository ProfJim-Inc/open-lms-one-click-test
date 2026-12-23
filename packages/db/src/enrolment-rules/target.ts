import { and, eq } from 'drizzle-orm';
import { findCourse } from '../courses/authoring.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { type RuleOfCourse, type RuleTarget } from './types.js';

const { groups, orgUnits } = schema;

async function targetExists(
  db: Database,
  organisationId: string,
  target: RuleTarget,
): Promise<boolean> {
  if (target.kind === 'organisation') {
    return true;
  }
  const [found] =
    target.kind === 'group'
      ? await db
          .select({ id: groups.id })
          .from(groups)
          .where(and(eq(groups.id, target.groupId), eq(groups.organisationId, organisationId)))
      : await db
          .select({ id: orgUnits.id })
          .from(orgUnits)
          .where(
            and(eq(orgUnits.id, target.orgUnitId), eq(orgUnits.organisationId, organisationId)),
          );
  return found !== undefined;
}

export type Missing = 'course_not_found' | 'target_not_found';

/** What the rule names that the organisation does not have, if anything. */
export async function missingOf(db: Database, rule: RuleOfCourse): Promise<Missing | undefined> {
  if (!(await findCourse(db, rule.organisationId, rule.courseId))) {
    return 'course_not_found';
  }
  return (await targetExists(db, rule.organisationId, rule.target))
    ? undefined
    : 'target_not_found';
}
