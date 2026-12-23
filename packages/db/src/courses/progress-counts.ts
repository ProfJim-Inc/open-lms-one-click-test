import { and, count, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { enrolments, users } from '../schema.js';
import { type Database } from '../sign-in.js';
import { personInScope, unitInScope, type UnitScope } from '../unit-scope.js';

export interface CourseProgressCounts {
  learners: number;
  completed: number;
}

const NOBODY: CourseProgressCounts = { learners: 0, completed: 0 };

// One unit narrows a scope and never widens it: a unit that has left the scope has nobody in it.
function countedIn(scope: UnitScope, unitId?: string): SQL | undefined {
  if (unitId === undefined) {
    return personInScope(scope, enrolments.userId);
  }
  const { organisationId } = scope;
  return and(
    personInScope({ organisationId, units: [unitId] }, enrolments.userId),
    unitInScope(scope, sql`${unitId}::uuid`),
  );
}

/**
 * How many people in scope, or in one unit of it, are enrolled in each course now, and how many
 * of them completed it.
 * Removed enrolments and deactivated people are left out, as in the overview's completion rate.
 * That rate also leaves out unpublished courses; here each one shows the people it still has.
 * Every course asked for has an answer, one of another organisation included: nobody.
 */
export async function countCourseProgress(
  db: Database,
  scope: UnitScope,
  courseIds: readonly string[],
  unitId?: string,
): Promise<(courseId: string) => CourseProgressCounts> {
  if (courseIds.length === 0) {
    return () => NOBODY;
  }
  const rows = await db
    .select({
      courseId: enrolments.courseId,
      learners: count(),
      completed: count(enrolments.completedAt),
    })
    .from(enrolments)
    .innerJoin(users, eq(users.id, enrolments.userId))
    .where(
      and(
        eq(enrolments.organisationId, scope.organisationId),
        inArray(enrolments.courseId, [...courseIds]),
        isNull(enrolments.removedAt),
        ne(users.status, 'deactivated'),
        countedIn(scope, unitId),
      ),
    )
    .groupBy(enrolments.courseId);
  const byCourse = new Map(
    rows.map(({ courseId, learners, completed }) => [courseId, { learners, completed }]),
  );
  return (courseId) => byCourse.get(courseId) ?? NOBODY;
}
