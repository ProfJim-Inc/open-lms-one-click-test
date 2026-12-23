import { and, asc, count, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import {
  courses,
  enrolments,
  learnerActivity,
  orgUnitMembers,
  orgUnits,
  users,
} from '../schema.js';
import { type Database } from '../sign-in.js';
import { personInScope, unitInScope, type UnitScope } from '../unit-scope.js';

export interface TeamsOfPerson {
  items: { id: string; name: string }[];
  /** Every unit the person is in, those left out of `items` too. */
  total: number;
}

/** The most units shown for one person of a list. */
export const TEAMS_SHOWN = 3;

// Once for each person and unit, however many sources placed them there, with its place by name.
function rankedTeams(db: Database, scope: UnitScope, userIds: readonly string[]) {
  const placed = db
    .selectDistinct({ userId: orgUnitMembers.userId, unitId: orgUnitMembers.orgUnitId })
    .from(orgUnitMembers)
    .where(
      and(
        eq(orgUnitMembers.organisationId, scope.organisationId),
        inArray(orgUnitMembers.userId, [...userIds]),
        unitInScope(scope, orgUnitMembers.orgUnitId),
      ),
    )
    .as('placed');
  const { userId } = placed;
  const { id, name } = orgUnits;
  return db
    .select({
      userId,
      id,
      name,
      place: sql<number>`row_number() over (partition by ${userId} order by ${name}, ${id})`.as(
        'place',
      ),
      total: sql<number>`count(*) over (partition by ${userId})`.mapWith(Number).as('total'),
    })
    .from(placed)
    .innerJoin(orgUnits, eq(id, placed.unitId))
    .as('ranked');
}

/**
 * The units each of these people is in, by name. Only units the scope covers: a manager is not
 * told where else their people are. No entry for someone in none.
 */
export async function teamsOf(
  db: Database,
  scope: UnitScope,
  userIds: readonly string[],
): Promise<Map<string, TeamsOfPerson>> {
  const teams = new Map<string, TeamsOfPerson>();
  if (userIds.length === 0) {
    return teams;
  }
  const ranked = rankedTeams(db, scope, userIds);
  const rows = await db
    .select()
    .from(ranked)
    .where(lte(ranked.place, TEAMS_SHOWN))
    .orderBy(asc(ranked.userId), asc(ranked.place));
  for (const { userId, id, name, total } of rows) {
    const held = teams.get(userId) ?? { items: [], total };
    held.items.push({ id, name });
    teams.set(userId, held);
  }
  return teams;
}

export interface LearningOfPerson {
  given: number;
  done: number;
  lastActiveAt: Date | null;
}

// Counted as the overview's completion rate is: a removed enrolment and an unpublished course are
// left out.
const standingOf = (db: Database, organisationId: string, userIds: readonly string[]) =>
  db
    .select({
      userId: enrolments.userId,
      given: count().as('given'),
      done: count(enrolments.completedAt).as('done'),
    })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .where(
      and(
        eq(enrolments.organisationId, organisationId),
        inArray(enrolments.userId, [...userIds]),
        isNull(enrolments.removedAt),
        eq(courses.published, true),
      ),
    )
    .groupBy(enrolments.userId)
    .as('standing');

/**
 * How far each of these people is: the courses they have now and those of them they completed, and
 * when they last learned. No entry for someone the scope does not cover.
 */
export async function learningOf(
  db: Database,
  scope: UnitScope,
  userIds: readonly string[],
): Promise<Map<string, LearningOfPerson>> {
  if (userIds.length === 0) {
    return new Map();
  }
  const standing = standingOf(db, scope.organisationId, userIds);
  const rows = await db
    .select({
      userId: users.id,
      given: standing.given,
      done: standing.done,
      lastActiveAt: learnerActivity.lastActiveAt,
    })
    .from(users)
    .leftJoin(standing, eq(standing.userId, users.id))
    .leftJoin(learnerActivity, eq(learnerActivity.userId, users.id))
    .where(
      and(
        eq(users.organisationId, scope.organisationId),
        inArray(users.id, [...userIds]),
        personInScope(scope, users.id),
      ),
    );
  return new Map(
    rows.map(({ userId, given, done, lastActiveAt }) => [
      userId,
      { given: given ?? 0, done: done ?? 0, lastActiveAt },
    ]),
  );
}
