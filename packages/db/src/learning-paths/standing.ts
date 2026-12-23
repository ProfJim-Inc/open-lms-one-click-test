import { sql, type SQL } from 'drizzle-orm';
import { timeText } from '../courses/raw.js';
import { unitInScope, type UnitScope } from '../unit-scope.js';

/**
 * How far the person of learner row `l` is: the published courses now in the path, and how many
 * of them they completed, at any time. One primary-key probe per course into "enrolments".
 */
export const PROGRESS = sql`cross join lateral (
  select count(*)::int as total, count(e.completed_at)::int as done,
         max(e.completed_at) as last_done
  from learning_path_courses pc
  join courses c on c.id = pc.course_id and c.published
  left join enrolments e on e.user_id = l.user_id and e.course_id = pc.course_id
  where pc.path_id = l.path_id
) s`;

/** At least one published course. A learner does not see a path without one. */
export const HAS_COURSES = sql`s.total > 0`;

/** Every published course completed, and there is one. */
export const COMPLETE = sql`(${HAS_COURSES} and s.done = s.total)`;

/** Past the due date by the database's clock, with something left to do. */
export const OVERDUE = sql`(l.due_at is not null and l.due_at < now() and s.done < s.total)`;

/** A learner row that counts: not removed, and its person can still learn. */
export const STANDING = sql`l.removed_at is null and u.status <> 'deactivated'`;

export const STANDING_COLUMNS = sql`
  ${timeText(sql`l.assigned_at`)} as "assignedAt",
  case when l.due_at is null then null else ${timeText(sql`l.due_at`)} end as "dueAt",
  ${OVERDUE} as "overdue",
  s.done as "completedCourses", s.total as "totalCourses",
  case when ${COMPLETE} then ${timeText(sql`s.last_done`)} end as "completedAt"`;

export interface StandingRow {
  assignedAt: string;
  dueAt: string | null;
  overdue: boolean;
  completedCourses: number;
  totalCourses: number;
  completedAt: string | null;
}

/**
 * The people of `l` the caller may see: everyone, or those placed in a unit of the scope or below.
 * Written as a test of existence, so a person in two such units counts once.
 */
export function personInScope(scope: UnitScope): SQL {
  if (scope.units === 'all') {
    return sql`true`;
  }
  return sql`exists (select 1 from org_unit_members m
    where m.user_id = l.user_id and ${unitInScope(scope, sql`m.org_unit_id`)})`;
}
