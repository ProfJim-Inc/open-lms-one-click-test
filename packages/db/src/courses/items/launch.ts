import { and, eq, isNull, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { changeAttempt, RETURNING_ATTEMPT, type AttemptState } from '../attempt-state.js';
import {
  fitsKinds,
  holdCourse,
  launchCourse,
  LAUNCHED_AGAIN,
  mayStart,
  whyNotLaunched,
  withinLength,
  type Alongside,
  type LaunchRefusal,
  type LaunchRequest,
  type LaunchResult,
} from '../launch.js';
import { type CourseItemRow } from '../modules/values.js';
import { rowsOf } from '../raw.js';

const { courseItems, courses } = schema;

export interface ItemLaunchRequest extends LaunchRequest {
  itemId: string;
}

// The course is held for sharing, so an item found here is not taken out before the launch ends.
async function findItem(
  tx: Transaction,
  { courseId, itemId }: ItemLaunchRequest,
): Promise<CourseItemRow | undefined> {
  const [item] = await tx
    .select()
    .from(courseItems)
    .where(
      and(
        eq(courseItems.id, itemId),
        eq(courseItems.courseId, courseId),
        isNull(courseItems.removedAt),
      ),
    );
  return item;
}

/** The course's own row, made or held: before any row of an item, as everywhere. */
async function holdEnrolment(tx: Transaction, request: LaunchRequest): Promise<string | undefined> {
  const [row] = await rowsOf<{ enrolmentId: string }>(
    tx,
    sql`insert into attempts (organisation_id, enrolment_id, number)
        select e.organisation_id, e.id, 1
        from enrolments e
        join courses c on c.id = e.course_id
        join users u on u.id = e.user_id
        where ${mayStart(request)}
        on conflict (enrolment_id, number) do update set
          last_activity_at = greatest(attempts.last_activity_at, now())
        returning enrolment_id::text as "enrolmentId"`,
  );
  return row?.enrolmentId;
}

// Numbers only keep the rows of one enrolment apart. The course's row is held, so none is taken.
function writeAttempt(
  tx: Transaction,
  enrolmentId: string,
  item: CourseItemRow,
  launchId: string,
): Promise<AttemptState | undefined> {
  const launch = sql`jsonb_build_object('launchId', ${launchId}::text)`;
  return changeAttempt(
    tx,
    sql`insert into attempts
          (organisation_id, enrolment_id, item_id, number, state, progress, completed_at)
        select i.organisation_id, ${enrolmentId}::uuid, i.id,
               (select max(a.number) + 1 from attempts a where a.enrolment_id = ${enrolmentId}),
               ${launch},
               case when i.completion_rule = 'on_open' then 1 else 0 end,
               case when i.completion_rule = 'on_open' then now() end
        from course_items i
        where i.id = ${item.id}
        on conflict (enrolment_id, item_id) where item_id is not null
        do update set ${LAUNCHED_AGAIN}
        ${RETURNING_ATTEMPT}`,
  );
}

type Refused = 'item_not_found' | 'wrong_kind';

// The item is said last: someone with no standing learns only what any other launch tells them.
async function whyRefused(
  db: Database,
  request: LaunchRequest,
  refused: Refused | undefined,
): Promise<LaunchRefusal> {
  const why = await whyNotLaunched(db, request);
  return why === 'changed' && refused ? refused : why;
}

// A course that was never divided is read as one item with the course's own id.
async function isTheCourse(db: Database, { itemId, courseId }: ItemLaunchRequest) {
  const rows = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.id, itemId), eq(courses.hasModules, false)));
  return rows.length > 0;
}

/** Starts the person's attempt at one item of a course, or carries on with it. */
export async function launchItem(
  db: Database,
  request: ItemLaunchRequest,
  alongside?: Alongside,
): Promise<LaunchResult> {
  if (await isTheCourse(db, request)) {
    return launchCourse(db, request, alongside);
  }
  const launchId = crypto.randomUUID();
  let refused: Refused | undefined;
  const launched = await db.transaction(async (tx) => {
    const course = await holdCourse(tx, request);
    const item = course && (await findItem(tx, request));
    if (!item) {
      refused = 'item_not_found';
      return undefined;
    }
    if (!fitsKinds(item, request.kinds)) {
      refused = 'wrong_kind';
      return undefined;
    }
    const enrolmentId = await holdEnrolment(tx, request);
    const attempt = enrolmentId && (await writeAttempt(tx, enrolmentId, item, launchId));
    if (!attempt) {
      return undefined;
    }
    await alongside?.(tx, { attempt, course, item, launchId });
    return { attempt, course, item };
  });
  if (!launched) {
    return { status: await whyRefused(db, request, refused) };
  }
  const attempt = withinLength(launched.attempt, launched.item.durationSeconds);
  return { ...launched, status: 'launched', attempt, launchId };
}
