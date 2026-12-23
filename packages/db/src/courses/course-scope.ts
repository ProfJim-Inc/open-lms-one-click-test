import { and, eq, sql, type SQL } from 'drizzle-orm';
import { type PgColumn } from 'drizzle-orm/pg-core';
import { enrolments } from '../schema.js';
import { personInScope, type UnitScope } from '../unit-scope.js';

/**
 * True for a course the scope covers: any course, or for someone who reads only some units, one
 * that a person in them is or was enrolled in. The title of any other course is not theirs to see.
 */
export function courseInScope(scope: UnitScope, courseId: PgColumn): SQL | undefined {
  if (scope.units === 'all') {
    return undefined;
  }
  return sql`exists (select 1 from ${enrolments} where ${and(
    eq(enrolments.courseId, courseId),
    eq(enrolments.organisationId, scope.organisationId),
    personInScope(scope, enrolments.userId),
  )})`;
}
