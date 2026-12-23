import { and, count, eq, inArray, isNull, ne } from 'drizzle-orm';
import { courses, enrolments, orgUnitAncestors, orgUnitMembers, users } from '../schema.js';
import { type Database } from '../sign-in.js';
import { unitInScope, type UnitScope } from '../unit-scope.js';

export interface UnitProgressCounts {
  enrolments: number;
  completed: number;
}

const NOTHING: UnitProgressCounts = { enrolments: 0, completed: 0 };

/** Who is in each unit or below it. Distinct: a person placed twice is one person of the unit. */
const peopleOf = (db: Database, organisationId: string, unitIds: readonly string[]) =>
  db
    .selectDistinct({ unitId: orgUnitAncestors.ancestorId, userId: orgUnitMembers.userId })
    .from(orgUnitAncestors)
    .innerJoin(orgUnitMembers, eq(orgUnitMembers.orgUnitId, orgUnitAncestors.descendantId))
    .where(
      and(
        inArray(orgUnitAncestors.ancestorId, [...unitIds]),
        eq(orgUnitMembers.organisationId, organisationId),
      ),
    )
    .as('people');

/**
 * The enrolments that stand now for the people of each unit and the units below it, and how many
 * are completed: the rule of the overview's completion rate, for each unit. A unit outside the
 * scope counts nobody.
 */
export async function countUnitProgress(
  db: Database,
  scope: UnitScope,
  unitIds: readonly string[],
): Promise<(unitId: string) => UnitProgressCounts> {
  if (unitIds.length === 0) {
    return () => NOTHING;
  }
  const people = peopleOf(db, scope.organisationId, unitIds);
  const rows = await db
    .select({
      unitId: people.unitId,
      enrolments: count(),
      completed: count(enrolments.completedAt),
    })
    .from(people)
    .innerJoin(enrolments, eq(enrolments.userId, people.userId))
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .innerJoin(users, eq(users.id, enrolments.userId))
    .where(
      and(
        eq(enrolments.organisationId, scope.organisationId),
        unitInScope(scope, people.unitId),
        isNull(enrolments.removedAt),
        eq(courses.published, true),
        ne(users.status, 'deactivated'),
      ),
    )
    .groupBy(people.unitId);
  const byUnit = new Map(rows.map(({ unitId, ...counts }) => [unitId, counts]));
  return (unitId) => byUnit.get(unitId) ?? NOTHING;
}
