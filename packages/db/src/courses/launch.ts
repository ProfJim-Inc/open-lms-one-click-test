import { and, eq, sql, type SQL } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { changeAttempt, RETURNING_ATTEMPT, type AttemptState } from './attempt-state.js';
import { type CourseKindName, type CourseRow } from './authoring.js';
import { type CourseItemRow } from './modules/values.js';
import { rowsOf } from './raw.js';

const { courses } = schema;

export interface LaunchRequest {
  organisationId: string;
  userId: string;
  courseId: string;
  /** The kinds this caller can open. Left out, any kind is launched. */
  kinds?: readonly CourseKindName[];
}

/**
 * `changed`: something moved between the write and the look at why; asking again settles it.
 * `wrong_kind`: the course is not one of the caller's `kinds`, so nothing was started.
 */
export type LaunchRefusal =
  | 'not_found'
  | 'not_enrolled'
  | 'not_published'
  | 'deactivated'
  | 'changed'
  | 'wrong_kind'
  | 'item_not_found';

/**
 * What a launch opens: the course itself, or `item` of a course made of modules. `launchId` names
 * this launch: only its player's reports count from now on.
 */
export interface Launched {
  attempt: AttemptState;
  course: CourseRow;
  item: CourseItemRow | null;
  launchId: string;
}

export type LaunchResult = ({ status: 'launched' } & Launched) | { status: LaunchRefusal };

interface Standing {
  enrolled: boolean;
  published: boolean;
  active: boolean;
}

// Enrolment is looked at before the course's state, so a person who is not enrolled learns
// nothing about a course beyond that it is in their organisation.
export async function whyNotLaunched(db: Database, request: LaunchRequest): Promise<LaunchRefusal> {
  const [standing] = await rowsOf<Standing>(
    db,
    sql`select e.id is not null as "enrolled", c.published as "published",
               coalesce(u.status = 'active', false) as "active"
        from courses c
        left join users u on u.id = ${request.userId} and u.organisation_id = c.organisation_id
        left join enrolments e
          on e.course_id = c.id and e.user_id = u.id and e.removed_at is null
        where c.id = ${request.courseId} and c.organisation_id = ${request.organisationId}`,
  );
  if (!standing) {
    return 'not_found';
  }
  if (!standing.enrolled) {
    return 'not_enrolled';
  }
  if (!standing.published) {
    return 'not_published';
  }
  return standing.active ? 'changed' : 'deactivated';
}

export const fitsKinds = (
  { kind }: { kind: CourseKindName | null },
  kinds: LaunchRequest['kinds'],
): boolean => !kinds || (kind !== null && kinds.includes(kind));

// The kind is said last: someone with no standing learns only what any other launch tells them.
async function whyWrongKind(db: Database, request: LaunchRequest): Promise<LaunchRefusal> {
  const why = await whyNotLaunched(db, request);
  return why === 'changed' ? 'wrong_kind' : why;
}

/** More to write for a launch, in its transaction: all of it lands, or none. */
export type Alongside = (tx: Transaction, launched: Launched) => Promise<void>;

/** Held to the end of a launch: no change of the course lands between the attempt and the answer. */
export async function holdCourse(
  tx: Transaction,
  { organisationId, courseId }: Pick<LaunchRequest, 'organisationId' | 'courseId'>,
): Promise<CourseRow | undefined> {
  const [course] = await tx
    .select()
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.organisationId, organisationId)))
    .for('share');
  return course;
}

// A video may have been shortened since the place was saved.
export const withinLength = (attempt: AttemptState, durationSeconds: number | null) => ({
  ...attempt,
  positionSeconds: Math.min(attempt.positionSeconds, durationSeconds ?? 0),
});

/** Starts the person's attempt at a course or carries on with it, against one state of the course. */
export async function launchCourse(
  db: Database,
  request: LaunchRequest,
  alongside?: Alongside,
): Promise<LaunchResult> {
  const launchId = crypto.randomUUID();
  const launched = await db.transaction(async (tx) => {
    const course = await holdCourse(tx, request);
    // A course made of modules has nothing of its own to open: its items are launched instead.
    if (course && (course.hasModules || !fitsKinds(course, request.kinds))) {
      return 'wrong_kind' as const;
    }
    const attempt = course && (await writeAttempt(tx, request, launchId));
    if (!attempt) {
      return undefined;
    }
    await alongside?.(tx, { attempt, course, item: null, launchId });
    return { attempt, course };
  });
  if (launched === 'wrong_kind') {
    return { status: await whyWrongKind(db, request) };
  }
  if (!launched) {
    return { status: await whyNotLaunched(db, request) };
  }
  const { course } = launched;
  const attempt = withinLength(launched.attempt, course.durationSeconds);
  return { status: 'launched', attempt, course, item: null, launchId };
}

/** Whether the person may start this course now: enrolled, active, and the course published. */
export const mayStart = ({ organisationId, userId, courseId }: LaunchRequest): SQL => sql`
  e.user_id = ${userId} and e.course_id = ${courseId} and e.organisation_id = ${organisationId}
  and e.removed_at is null and c.published and u.status = 'active'`;

/** What a new launch does to an attempt that is there already. */
export const LAUNCHED_AGAIN: SQL = sql`
  last_activity_at = greatest(attempts.last_activity_at, now()),
  -- A new player counts from the credited time, and an older player's reports stop counting.
  -- Another file than the one watched: its place in the old file means nothing here.
  state = case when attempts.state->>'videoId' is distinct from excluded.state->>'videoId'
    then attempts.state - 'watchedSeconds' - 'positionSeconds' - 'videoId'
    else attempts.state - 'watchedSeconds' end || excluded.state,
  progress = greatest(attempts.progress, excluded.progress),
  completed_at = coalesce(attempts.completed_at, excluded.completed_at)`;

function writeAttempt(
  db: Database,
  request: LaunchRequest,
  launchId: string,
): Promise<AttemptState | undefined> {
  const launch = sql`jsonb_strip_nulls(jsonb_build_object('launchId', ${launchId}::text, 'videoId', c.video_id::text))`;
  return changeAttempt(
    db,
    sql`insert into attempts (organisation_id, enrolment_id, number, state, progress, completed_at)
        select e.organisation_id, e.id, 1, ${launch},
               case when c.completion_rule = 'on_open' then 1 else 0 end,
               case when c.completion_rule = 'on_open' then now() end
        from enrolments e
        join courses c on c.id = e.course_id
        join users u on u.id = e.user_id
        where ${mayStart(request)}
        on conflict (enrolment_id, number) do update set ${LAUNCHED_AGAIN}
        ${RETURNING_ATTEMPT}`,
  );
}
