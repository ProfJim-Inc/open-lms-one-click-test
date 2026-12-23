import { and, count, eq, gte, isNull, lt, ne, sql } from 'drizzle-orm';
import { type PgColumn } from 'drizzle-orm/pg-core';
import { type Transaction } from '../audit.js';
import { courses, enrolments, learnerActivity, users } from '../schema.js';
import { personInScope, type UnitScope } from '../unit-scope.js';

export interface Period {
  from: Date;
  to: Date;
}

export interface LearningCounts {
  activeLearners: { last7Days: number; last30Days: number };
  enrolled: number;
  completed: number;
  completion: { completed: number; enrolments: number };
}

const within = (column: PgColumn, { from, to }: Period) => and(gte(column, from), lt(column, to));

/**
 * Something that happened in the period, to an enrolment of a person in scope. Counted whatever
 * became of it since: a later removal, unpublishing or deactivation does not rewrite the past.
 */
async function happenedIn(
  tx: Transaction,
  scope: UnitScope,
  column: PgColumn,
  period: Period,
): Promise<number> {
  const [row] = await tx
    .select({ enrolments: count() })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.organisationId, scope.organisationId),
        within(column, period),
        personInScope(scope, enrolments.userId),
      ),
    );
  return row.enrolments;
}

/**
 * Enrolments that stand now, and how many of them are completed. One that stands is not removed,
 * its course is published (a learner cannot open any other) and its person is not deactivated
 * (nobody can learn or be made to).
 */
async function completion(tx: Transaction, scope: UnitScope) {
  const [row] = await tx
    .select({ enrolments: count(), completed: count(enrolments.completedAt) })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .innerJoin(users, eq(users.id, enrolments.userId))
    .where(
      and(
        eq(enrolments.organisationId, scope.organisationId),
        isNull(enrolments.removedAt),
        eq(courses.published, true),
        ne(users.status, 'deactivated'),
        personInScope(scope, enrolments.userId),
      ),
    );
  return row;
}

/** People in scope who learned at or after each start, up to the end of the period. */
async function activeSince(tx: Transaction, scope: UnitScope, week: Period, month: Period) {
  const [row] = await tx
    .select({
      last7Days:
        sql<number>`count(*) filter (where ${gte(learnerActivity.lastActiveAt, week.from)})`.mapWith(
          Number,
        ),
      last30Days: count(),
    })
    .from(learnerActivity)
    .where(
      and(
        eq(learnerActivity.organisationId, scope.organisationId),
        within(learnerActivity.lastActiveAt, month),
        personInScope(scope, learnerActivity.userId),
      ),
    );
  return row;
}

export interface LearningPeriods {
  period: Period;
  week: Period;
  month: Period;
}

export async function countLearning(
  tx: Transaction,
  scope: UnitScope,
  { period, week, month }: LearningPeriods,
): Promise<LearningCounts> {
  return {
    activeLearners: await activeSince(tx, scope, week, month),
    enrolled: await happenedIn(tx, scope, enrolments.createdAt, period),
    completed: await happenedIn(tx, scope, enrolments.completedAt, period),
    completion: await completion(tx, scope),
  };
}
