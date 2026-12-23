import { sql, type SQL } from 'drizzle-orm';
import { type Database } from '../sign-in.js';
import { addUpEnrolment, FIRST_COMPLETION } from './items/total.js';
import { rowsOf, timeText } from './raw.js';

/** How far one attempt is. `positionSeconds` is where a video was left; 0 for other kinds. */
export interface AttemptState {
  id: string;
  progress: number;
  timeSpentSeconds: number;
  positionSeconds: number;
  startedAt: Date;
  lastActivityAt: Date;
  completedAt: Date | null;
}

export interface AttemptRow {
  id: string;
  progress: number;
  timeSpentSeconds: number;
  positionSeconds: number;
  startedAt: string;
  lastActivityAt: string;
  completedAt: string | null;
}

/** What a statement on `attempts` returns for the caller, cast so every driver reads it alike. */
export const ATTEMPT_COLUMNS: SQL = sql`
  attempts.id::text as "id",
  attempts.progress::float8 as "progress",
  attempts.time_spent_seconds::float8 as "timeSpentSeconds",
  coalesce((attempts.state->>'positionSeconds')::float8, 0) as "positionSeconds",
  ${timeText(sql`attempts.started_at`)} as "startedAt",
  ${timeText(sql`attempts.last_activity_at`)} as "lastActivityAt",
  ${timeText(sql`attempts.completed_at`)} as "completedAt"`;

export function toAttemptState(row: AttemptRow): AttemptState {
  return {
    id: row.id,
    progress: Number(row.progress),
    timeSpentSeconds: Number(row.timeSpentSeconds),
    positionSeconds: Number(row.positionSeconds),
    startedAt: new Date(row.startedAt),
    lastActivityAt: new Date(row.lastActivityAt),
    completedAt: row.completedAt === null ? null : new Date(row.completedAt),
  };
}

/** How stale a person's last activity may get before a new one is written down. */
export const ACTIVITY_EVERY = sql`interval '1 hour'`;

// A person's first activity adds their row; later ones move it on at most once an hour. The
// update finds nothing to change most of the time, and then it takes no lock, where an upsert
// would lock the row on every progress report.
const NOTE_ACTIVITY = sql`
  learner_of_change as (
    select e.user_id, e.organisation_id from changed join enrolments e on e.id = changed.enrolment_id
  ),
  first_activity as (
    insert into learner_activity (user_id, organisation_id, last_active_at)
    select user_id, organisation_id, now() from learner_of_change
    on conflict (user_id) do nothing
    returning user_id
  ),
  later_activity as (
    update learner_activity set last_active_at = now()
    from learner_of_change l
    where learner_activity.user_id = l.user_id
      and learner_activity.last_active_at < now() - ${ACTIVITY_EVERY}
    returning learner_activity.user_id
  )`;

interface ChangedRow extends AttemptRow {
  enrolmentId: string;
  ofItem: boolean;
}

/**
 * Changes one attempt, copies a first completion to the enrolment and notes that the person was
 * active, in one statement. An item's attempt then moves the course's own row on: the caller has
 * both held with `holdAttempt`, in the transaction it passes.
 */
export async function changeAttempt(db: Database, change: SQL): Promise<AttemptState | undefined> {
  const [row] = await rowsOf<ChangedRow>(
    db,
    sql`with changed as (${change}),
        ${FIRST_COMPLETION},
        ${NOTE_ACTIVITY}
        select "id", "progress", "timeSpentSeconds", "positionSeconds",
               "startedAt", "lastActivityAt", "completedAt",
               enrolment_id::text as "enrolmentId", item_id is not null as "ofItem"
        from changed`,
  );
  if (row?.ofItem) {
    await addUpEnrolment(db, row.enrolmentId);
  }
  return row && toAttemptState(row);
}

export const RETURNING_ATTEMPT: SQL = sql`returning ${ATTEMPT_COLUMNS},
  attempts.enrolment_id, attempts.item_id, attempts.completed_at`;
