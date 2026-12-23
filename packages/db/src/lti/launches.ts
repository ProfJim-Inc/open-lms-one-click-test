import { sql, type SQL } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { type Database } from '../sign-in.js';

/** A launch lives this long: the learner's browser goes through it within seconds. */
export const LAUNCH_LIFETIME_SECONDS = 300;
// Spent and expired launches are kept a day for anyone tracing one, then pruned.
const KEEP_SECONDS = 86_400;

/** Rows of a hand-written statement, in a transaction or not. */
export async function rowsIn<Row>(db: Database | Transaction, query: SQL): Promise<Row[]> {
  const result = (await db.execute(query)) as unknown as { rows: Row[] };
  return result.rows;
}

export interface NewLaunch {
  organisationId: string;
  userId: string;
  courseId: string;
  attemptId: string;
  toolId: string;
  /** SHA-256 of the start secret the learner's browser posts. */
  startHash: string;
}

export interface OpenedLaunch {
  launchId: string;
  subject: string;
  lineItemId: string;
}

async function subjectOf(tx: Transaction, launch: NewLaunch): Promise<string> {
  await tx.execute(sql`insert into lti_subjects (tool_id, user_id, organisation_id)
    values (${launch.toolId}, ${launch.userId}, ${launch.organisationId})
    on conflict (tool_id, user_id) do nothing`);
  const [row] = await rowsIn<{ subject: string }>(
    tx,
    sql`select subject::text as "subject" from lti_subjects
        where tool_id = ${launch.toolId} and user_id = ${launch.userId}`,
  );
  return row.subject;
}

async function lineItemOf(tx: Transaction, launch: NewLaunch): Promise<string> {
  await tx.execute(sql`insert into lti_line_items (organisation_id, tool_id, course_id)
    values (${launch.organisationId}, ${launch.toolId}, ${launch.courseId})
    on conflict (tool_id, course_id) do nothing`);
  const [row] = await rowsIn<{ id: string }>(
    tx,
    sql`select id::text as "id" from lti_line_items
        where tool_id = ${launch.toolId} and course_id = ${launch.courseId}`,
  );
  return row.id;
}

/** Records a launch the course launch allowed, with the tool's id for the person and a line item. */
export function openLtiLaunch(db: Database, launch: NewLaunch): Promise<OpenedLaunch> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`delete from lti_launches where expires_at < now() - make_interval(secs => ${KEEP_SECONDS})`,
    );
    const subject = await subjectOf(tx, launch);
    const lineItemId = await lineItemOf(tx, launch);
    const [row] = await rowsIn<{ id: string }>(
      tx,
      sql`insert into lti_launches
            (organisation_id, tool_id, user_id, course_id, attempt_id, start_hash, expires_at)
          values (${launch.organisationId}, ${launch.toolId}, ${launch.userId}, ${launch.courseId},
            ${launch.attemptId}, ${launch.startHash},
            now() + make_interval(secs => ${LAUNCH_LIFETIME_SECONDS}))
          returning id::text as "id"`,
    );
    return { launchId: row.id, subject, lineItemId };
  });
}

export interface StartedLaunch {
  launchId: string;
  toolId: string;
  organisationId: string;
  subject: string;
  /** The course's address, kept with the launch so that a later edit cannot change this one. */
  targetLinkUri: string | null;
}

/** Spends the start secret once, before the launch expires, and ties the launch to a browser. */
export async function spendLtiStart(
  db: Database,
  launchId: string,
  startHash: string,
  bindHash: string,
): Promise<StartedLaunch | undefined> {
  const [row] = await rowsIn<StartedLaunch>(
    db,
    sql`update lti_launches l set started_at = now(), bind_hash = ${bindHash},
          target_link_uri = c.content_url
        from lti_subjects s, courses c
        where l.id = ${launchId} and l.start_hash = ${startHash}
          and l.started_at is null and l.expires_at > now()
          and s.tool_id = l.tool_id and s.user_id = l.user_id
          and c.id = l.course_id
        returning l.id::text as "launchId", l.tool_id::text as "toolId",
          l.organisation_id::text as "organisationId", s.subject::text as "subject",
          l.target_link_uri as "targetLinkUri"`,
  );
  return row;
}
