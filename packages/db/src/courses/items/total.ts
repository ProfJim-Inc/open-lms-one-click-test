import { sql, type SQL } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import { type Database } from '../../sign-in.js';

/**
 * Copies a first completion of the course's own row to the enrolment. An item's row never does:
 * `enrolments.completed_at` is the one thing that says a course is finished.
 */
export const FIRST_COMPLETION: SQL = sql`first_completion as (
  update enrolments set completed_at = changed.completed_at
  from changed
  where enrolments.id = changed.enrolment_id and changed.item_id is null
    and enrolments.completed_at is null and changed.completed_at is not null
  returning enrolments.id
)`;

/**
 * Locks an attempt, and before it the course's own row when it is an item's. Everything that
 * changes an item takes both in this order, so two items finished at once follow one another.
 */
export async function holdAttempt(tx: Transaction, attemptId: SQL): Promise<void> {
  await tx.execute(sql`select 1 from attempts
    where enrolment_id = (select a.enrolment_id from attempts a where a.id = ${attemptId})
      and (id = ${attemptId} or item_id is null)
    order by number
    for no key update`);
}

// Written from what the items hold now, so the same call repairs a row that fell behind. A course
// once finished stays finished, and the time of an item taken out was still spent.
async function addUp(db: Database, courseId: SQL, people: SQL): Promise<void> {
  await db.execute(sql`
    with items as (
      select count(*) as "count" from course_items
      where course_id = ${courseId} and removed_at is null
    ),
    done as (
      select e.id as enrolment_id,
        coalesce(sum(case when a.completed_at is not null then 1 else a.progress end)
          filter (where i.removed_at is null), 0) as shares,
        count(a.completed_at) filter (where i.removed_at is null) as finished,
        sum(a.time_spent_seconds) as seconds,
        max(a.last_activity_at) as last_activity_at
      from enrolments e
      join attempts a on a.enrolment_id = e.id
      join course_items i on i.id = a.item_id
      where e.course_id = ${courseId} and ${people}
      group by e.id
    ),
    total as (
      select d.enrolment_id, d.seconds, d.last_activity_at,
        case when items."count" = 0 then 0 else least(1, d.shares / items."count") end as progress,
        items."count" > 0 and d.finished = items."count" as is_finished
      from done d, items
    ),
    changed as (
      update attempts set
        progress = case when attempts.completed_at is null then t.progress
          else greatest(attempts.progress, t.progress) end,
        time_spent_seconds = greatest(attempts.time_spent_seconds, t.seconds),
        last_activity_at = greatest(attempts.last_activity_at, t.last_activity_at),
        completed_at = coalesce(attempts.completed_at, case when t.is_finished then now() end)
      from total t
      where attempts.enrolment_id = t.enrolment_id and attempts.item_id is null
      returning attempts.enrolment_id, attempts.item_id, attempts.completed_at
    ),
    ${FIRST_COMPLETION}
    select 1`);
}

/** The course's own row, from its items. The caller holds that row, so it sees every other item. */
export const addUpEnrolment = (tx: Database, enrolmentId: string): Promise<void> =>
  addUp(
    tx,
    sql`(select course_id from enrolments where id = ${enrolmentId})`,
    sql`e.id = ${enrolmentId}`,
  );

/**
 * After its items changed: works out again how far everyone is who has not finished the course, and
 * finishes whoever has done all that is left. That includes people whose enrolment was taken away:
 * nothing is worked out when they come back. The caller holds the enrolment rules lock and then
 * the course, in that order: a rule being applied takes the first and writes the same enrolments.
 */
export async function settleCourse(tx: Transaction, courseId: string): Promise<void> {
  // Held before they are read: an item finished at this moment has then landed, or waits for this.
  await tx.execute(sql`select count(*) from (
    select 1 from attempts a join enrolments e on e.id = a.enrolment_id
    where e.course_id = ${courseId} and a.item_id is null and e.completed_at is null
    order by a.id
    for no key update of a) held`);
  await addUp(tx, sql`${courseId}::uuid`, sql`e.completed_at is null`);
}
