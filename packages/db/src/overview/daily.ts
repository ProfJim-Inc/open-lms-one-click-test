import { and, count, eq, gte, lt, sql } from 'drizzle-orm';
import { type PgColumn } from 'drizzle-orm/pg-core';
import { type Transaction } from '../audit.js';
import { enrolments } from '../schema.js';
import { personInScope, type UnitScope } from '../unit-scope.js';
import { type Period } from './learning.js';

const DAY_SECONDS = 24 * 60 * 60;

export interface Happened {
  enrolled: number;
  completed: number;
}

/**
 * How many enrolments of people in scope have this time in each 24 hours of the period. Days are
 * counted from its start, not by the calendar, so no time zone moves them.
 */
async function eachDay(
  tx: Transaction,
  scope: UnitScope,
  column: PgColumn,
  period: Period & { days: number },
): Promise<number[]> {
  const sinceStart = sql`${column} - ${period.from.toISOString()}::timestamptz`;
  const rows = await tx
    .select({
      day: sql<number>`floor(extract(epoch from (${sinceStart})) / ${sql.raw(String(DAY_SECONDS))})::int`.mapWith(
        Number,
      ),
      enrolments: count(),
    })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.organisationId, scope.organisationId),
        gte(column, period.from),
        lt(column, period.to),
        personInScope(scope, enrolments.userId),
      ),
    )
    // By place: repeated, the start would be a second parameter and so another expression.
    .groupBy(sql`1`);
  const counts = new Array<number>(period.days).fill(0);
  for (const { day, enrolments: happened } of rows) {
    counts[day] = happened;
  }
  return counts;
}

/** What happened on each day of the period, whatever became of the enrolment since. */
export async function countEachDay(
  tx: Transaction,
  scope: UnitScope,
  period: Period & { days: number },
): Promise<Happened[]> {
  const enrolled = await eachDay(tx, scope, enrolments.createdAt, period);
  const completed = await eachDay(tx, scope, enrolments.completedAt, period);
  return enrolled.map((count, day) => ({ enrolled: count, completed: completed[day] }));
}

export const sumOf = (days: readonly Happened[]): Happened => ({
  enrolled: days.reduce((sum, day) => sum + day.enrolled, 0),
  completed: days.reduce((sum, day) => sum + day.completed, 0),
});
