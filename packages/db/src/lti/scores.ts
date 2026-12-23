import { sql, type SQL } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { type Database } from '../sign-in.js';
import { rowsIn } from './launches.js';

/** The token's tool and organisation: every read and write here is held to them. */
export interface ToolScope {
  toolId: string;
  organisationId: string;
}

export interface LineItemRow {
  id: string;
  courseId: string;
  label: string;
  scoreMaximum: number;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const LINE_ITEM_COLUMNS = sql`li.id::text as "id", li.course_id::text as "courseId",
  c.title as "label", li.score_maximum::float8 as "scoreMaximum"`;

const ownLineItems = (scope: ToolScope, where: SQL) => sql`
  select ${LINE_ITEM_COLUMNS} from lti_line_items li
  join courses c on c.id = li.course_id and c.lti_tool_id = li.tool_id
  where li.tool_id = ${scope.toolId} and li.organisation_id = ${scope.organisationId} and ${where}`;

/** The tool's line items, of one course or all; `resourceLinkId` is the course's id. */
export function listLtiLineItems(
  db: Database,
  scope: ToolScope,
  filter: { resourceLinkId?: string; limit: number },
): Promise<LineItemRow[]> {
  const where = filter.resourceLinkId
    ? sql`li.course_id::text = ${filter.resourceLinkId}`
    : sql`true`;
  return rowsIn<LineItemRow>(
    db,
    sql`${ownLineItems(scope, where)} order by li.created_at, li.id limit ${filter.limit}`,
  );
}

export async function findLtiLineItem(
  db: Database,
  scope: ToolScope,
  lineItemId: string,
): Promise<LineItemRow | undefined> {
  const [row] = await rowsIn<LineItemRow>(db, ownLineItems(scope, sql`li.id = ${lineItemId}`));
  return row;
}

export interface ScoreRecord {
  lineItemId: string;
  /** The person's id for this tool, as the score names them. */
  subject: string;
  scoreGiven: number | null;
  scoreMaximum: number | null;
  comment: string | null;
  /** ISO 8601 as the tool wrote it, compared by Postgres at microsecond precision. */
  timestamp: string;
  activityProgress: string;
  gradingProgress: string;
  completed: boolean;
}

/** `stale`: a score as new or newer is already kept; AGS says to ignore it, not to fail. */
export type ScoreRecordResult =
  'recorded' | 'stale' | 'no_line_item' | 'unknown_person' | 'not_enrolled';

interface Learner {
  userId: string;
  attemptId: string | null;
}

// The course must still launch this tool, and the learner be active with a standing enrolment;
// their current attempt takes the score.
async function learnerOf(
  tx: Transaction,
  scope: ToolScope,
  record: ScoreRecord,
): Promise<Learner | 'no_line_item' | 'unknown_person' | 'not_enrolled'> {
  const subject = UUID.test(record.subject) ? record.subject : null;
  const [row] = await rowsIn<{ found: boolean; userId: string | null; attemptId: string | null }>(
    tx,
    sql`select true as "found", s.user_id::text as "userId",
          (select a.id::text from enrolments e join attempts a on a.enrolment_id = e.id
           join users u on u.id = e.user_id and u.status = 'active'
           where e.course_id = li.course_id and e.user_id = s.user_id and e.removed_at is null
            and a.item_id is null
           order by a.number desc limit 1) as "attemptId"
        from lti_line_items li
        join courses c on c.id = li.course_id and c.lti_tool_id = li.tool_id
        left join lti_subjects s on s.tool_id = li.tool_id and s.subject = ${subject}::uuid
        where li.id = ${record.lineItemId} and li.tool_id = ${scope.toolId}
          and li.organisation_id = ${scope.organisationId}`,
  );
  if (!row) {
    return 'no_line_item';
  }
  if (row.userId === null) {
    return 'unknown_person';
  }
  return row.attemptId === null ? 'not_enrolled' : { userId: row.userId, attemptId: row.attemptId };
}

async function keepIfNewer(
  tx: Transaction,
  scope: ToolScope,
  record: ScoreRecord,
  learner: Learner,
): Promise<boolean> {
  const kept = await rowsIn<{ kept: boolean }>(
    tx,
    sql`insert into lti_results (line_item_id, user_id, organisation_id, attempt_id, score_given,
          score_maximum, comment, activity_progress, grading_progress, scored_at)
        values (${record.lineItemId}, ${learner.userId}, ${scope.organisationId},
          ${learner.attemptId}, ${record.scoreGiven}, ${record.scoreMaximum}, ${record.comment},
          ${record.activityProgress}, ${record.gradingProgress}, ${record.timestamp}::timestamptz)
        on conflict (line_item_id, user_id) do update set
          attempt_id = excluded.attempt_id, score_given = excluded.score_given,
          score_maximum = excluded.score_maximum, comment = excluded.comment,
          activity_progress = excluded.activity_progress,
          grading_progress = excluded.grading_progress, scored_at = excluded.scored_at,
          updated_at = now()
        where excluded.scored_at > lti_results.scored_at
        returning true as "kept"`,
  );
  return kept.length > 0;
}

// Progress only goes up and a completion is set once, as for every other kind of course.
async function moveAttempt(tx: Transaction, attemptId: string, completed: boolean) {
  await tx.execute(sql`with changed as (
      update attempts set
        last_activity_at = greatest(last_activity_at, now()),
        progress = case when ${completed} then 1 else progress end,
        completed_at = case when ${completed} then coalesce(completed_at, now()) else completed_at end
      where id = ${attemptId}
      returning enrolment_id, completed_at)
    update enrolments set completed_at = changed.completed_at
    from changed
    where enrolments.id = changed.enrolment_id
      and enrolments.completed_at is null and changed.completed_at is not null`);
}

/** Keeps the latest score of a person and moves their attempt by it, in one transaction. */
export function recordLtiScore(
  db: Database,
  scope: ToolScope,
  record: ScoreRecord,
): Promise<ScoreRecordResult> {
  return db.transaction(async (tx) => {
    const learner = await learnerOf(tx, scope, record);
    if (typeof learner === 'string') {
      return learner;
    }
    if (!(await keepIfNewer(tx, scope, record, learner))) {
      return 'stale';
    }
    await moveAttempt(tx, learner.attemptId as string, record.completed);
    return 'recorded';
  });
}
