import { sql, type SQL } from 'drizzle-orm';
import { type Database } from '../sign-in.js';
import {
  ATTEMPT_COLUMNS,
  changeAttempt,
  RETURNING_ATTEMPT,
  toAttemptState,
  type AttemptRow,
  type AttemptState,
} from './attempt-state.js';
import { holdAttempt } from './items/total.js';
import { rowsOf } from './raw.js';

/** How often a video player is asked to report while it plays. */
export const REPORT_EVERY_SECONDS = 30;
/** The most play time one report can add: a few missed reports are forgiven, a long gap is not. */
export const MAX_CREDIT_SECONDS = 3 * REPORT_EVERY_SECONDS;
// The length is entered in whole seconds, so the real video may end just short of it.
const GRACE_SECONDS = 1;
// The grace is never more than half of what is required, so nothing completes unwatched.
const requiredSeconds = ({ row }: Content): SQL => sql`greatest(
  ${row}.duration_seconds * ${row}.completion_percent / 100.0 - ${GRACE_SECONDS},
  ${row}.duration_seconds * ${row}.completion_percent / 200.0)`;

/** What an attempt is at: the course itself, or one item of it. `row` holds its kind and rule. */
interface Content {
  row: SQL;
  tables: SQL;
  isIt: SQL;
  isThere: SQL;
}

const THE_COURSE: Content = {
  row: sql`c`,
  tables: sql`courses c`,
  isIt: sql`c.id = e.course_id and attempts.item_id is null`,
  isThere: sql`c.published`,
};
const AN_ITEM: Content = {
  row: sql`i`,
  tables: sql`courses c, course_items i`,
  isIt: sql`c.id = e.course_id and i.id = attempts.item_id`,
  isThere: sql`(c.published and i.removed_at is null)`,
};

export interface AttemptOwner {
  organisationId: string;
  userId: string;
  attemptId: string;
}

export interface ProgressReport extends AttemptOwner {
  /** The launch that started this player. A report of an earlier launch changes nothing. */
  launchId: string;
  /** Play time of the whole attempt so far, as the player counts it. */
  watchedSeconds: number;
  positionSeconds: number;
}

/**
 * `wrong_rule`: the course is not completed this way. `changed`: asking again settles it.
 * `superseded`: the course was launched again, so this player's reports no longer count.
 */
export type AttemptRefusal =
  'not_found' | 'not_enrolled' | 'not_published' | 'wrong_rule' | 'changed' | 'superseded';

export type AttemptResult = { status: 'ok'; attempt: AttemptState } | { status: AttemptRefusal };

// The attempt must be the caller's, open, with a standing enrolment in a published course.
const mine = (owner: AttemptOwner, content: Content, rule: SQL): SQL => sql`
  from enrolments e, ${content.tables}
  where attempts.id = ${owner.attemptId} and attempts.organisation_id = ${owner.organisationId}
    and attempts.completed_at is null
    and e.id = attempts.enrolment_id and e.user_id = ${owner.userId} and e.removed_at is null
    and ${content.isIt} and ${content.isThere} and ${rule}`;

interface Standing extends AttemptRow {
  removed: boolean;
  published: boolean;
  fits: boolean;
  current: boolean;
}

/** What makes a report count: the way its content is completed, and the launch it comes from. */
interface Rules {
  fits: (content: Content) => SQL;
  launch: SQL;
}

// Only after a write that touched nothing. A finished attempt answers what is stored.
async function unchangedOrWhy(
  db: Database,
  owner: AttemptOwner,
  content: Content,
  { fits, launch }: Rules,
): Promise<AttemptResult> {
  const [found] = await rowsOf<Standing>(
    db,
    sql`select ${ATTEMPT_COLUMNS}, e.removed_at is not null as "removed",
               ${content.isThere} as "published", coalesce(${fits(content)}, false) as "fits",
               coalesce(${launch}, false) as "current"
        from attempts, enrolments e, ${content.tables}
        where attempts.id = ${owner.attemptId} and e.id = attempts.enrolment_id
          and ${content.isIt} and e.user_id = ${owner.userId}
          and attempts.organisation_id = ${owner.organisationId}`,
  );
  if (!found) {
    return { status: 'not_found' };
  }
  if (found.removed) {
    return { status: 'not_enrolled' };
  }
  if (!found.published) {
    return { status: 'not_published' };
  }
  if (found.completedAt !== null) {
    return { status: 'ok', attempt: toAttemptState(found) };
  }
  if (!found.current) {
    return { status: 'superseded' };
  }
  return { status: found.fits ? 'changed' : 'wrong_rule' };
}

async function isOfAnItem(db: Database, owner: AttemptOwner): Promise<boolean> {
  const rows = await rowsOf(
    db,
    sql`select 1 from attempts join enrolments e on e.id = attempts.enrolment_id
        where attempts.id = ${owner.attemptId} and attempts.item_id is not null
          and attempts.organisation_id = ${owner.organisationId} and e.user_id = ${owner.userId}`,
  );
  return rows.length > 0;
}

/** Writes the caller's attempt, at a course or at an item of one, or says why it cannot. */
async function change(
  db: Database,
  owner: AttemptOwner,
  rules: Rules,
  write: (content: Content) => SQL,
): Promise<AttemptResult> {
  const attemptAt = async (on: Database, content: Content): Promise<AttemptResult> => {
    const attempt = await changeAttempt(on, write(content));
    return attempt ? { status: 'ok', attempt } : unchangedOrWhy(on, owner, content, rules);
  };
  if (!(await isOfAnItem(db, owner))) {
    return attemptAt(db, THE_COURSE);
  }
  return db.transaction(async (tx) => {
    await holdAttempt(tx, sql`${owner.attemptId}::uuid`);
    return attemptAt(tx, AN_ITEM);
  });
}

const isVideo = ({ row }: Content): SQL => sql`${row}.kind = 'video'`;
const isConfirmed = ({ row }: Content): SQL => sql`${row}.completion_rule = 'on_confirm'`;

/** Records how far a video has been played, crediting no more time than has really passed. */
export async function reportProgress(db: Database, report: ProgressReport): Promise<AttemptResult> {
  const claimed = sql`${report.watchedSeconds}::float8`;
  const current = sql`attempts.state->>'launchId' = ${report.launchId}::text`;
  // Written out in each place it is used: every use must read the row this statement locks.
  const credited = sql`(attempts.time_spent_seconds + least(
    greatest(${claimed} - attempts.time_spent_seconds, 0),
    greatest(extract(epoch from now() - attempts.last_activity_at)::float8, 0),
    ${MAX_CREDIT_SECONDS}::float8))`;
  return change(
    db,
    report,
    { fits: isVideo, launch: current },
    (content) => sql`update attempts set
          time_spent_seconds = ${credited},
          progress = greatest(attempts.progress,
            least(1, ${credited} / ${content.row}.duration_seconds)),
          state = case
            when ${claimed} >= coalesce((attempts.state->>'watchedSeconds')::float8, 0)
            then attempts.state || jsonb_build_object(
              'positionSeconds', least(${report.positionSeconds}::float8, ${content.row}.duration_seconds),
              'watchedSeconds', ${claimed})
            else attempts.state end,
          -- The clock is where credit is counted from: a report that adds nothing leaves it.
          last_activity_at = case when ${credited} > attempts.time_spent_seconds
            then greatest(attempts.last_activity_at, now()) else attempts.last_activity_at end,
          completed_at = case when ${credited} >= ${requiredSeconds(content)} then now() end
        ${mine(report, content, sql`${isVideo(content)} and ${current}`)}
        ${RETURNING_ATTEMPT}`,
  );
}

/** The learner says they are done. Only for content whose rule is the learner's confirmation. */
export async function confirmCompletion(db: Database, owner: AttemptOwner): Promise<AttemptResult> {
  return change(
    db,
    owner,
    { fits: isConfirmed, launch: sql`true` },
    (content) => sql`update attempts set
          progress = 1,
          completed_at = now(),
          last_activity_at = greatest(attempts.last_activity_at, now())
        ${mine(owner, content, isConfirmed(content))}
        ${RETURNING_ATTEMPT}`,
  );
}
