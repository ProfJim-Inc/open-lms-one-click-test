import { and, eq, gt, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { type ContentResult, saveContentResult } from '../content-result.js';
import { holdAttempt } from '../items/total.js';
import { itemOfAttempt, playedKind } from '../played.js';
import { type ScormAddress } from '../scorm/session.js';
import { addXapiStatements, type NewXapiStatement } from './statements.js';

const {
  attempts,
  cmi5Launches,
  cmi5PackageFiles,
  cmi5Packages,
  cmi5Registrations,
  courseItems,
  courses,
  enrolments,
  users,
} = schema;

/** Why a launch's owner may not go on, though the launch itself is a real one. */
export type Cmi5Refusal = 'deactivated' | 'not_enrolled' | 'not_published';

/** One launch and what it belongs to, as stored. */
export interface Cmi5LaunchSession {
  launchId: string;
  organisationId: string;
  userId: string;
  attemptId: string;
  registrationId: string;
  /** The course structure, the registration and the grant, in the standards library's terms. */
  structure: unknown;
  record: unknown;
  grant: unknown;
  refusal: Cmi5Refusal | undefined;
}

interface Standing {
  personStatus: string;
  removedAt: Date | null;
  published: boolean;
  kind: string | null;
}

// Checked again on every request: a launch does not outlive its owner's right to learn.
function refusalOf(row: Standing): Cmi5Refusal | undefined {
  if (row.personStatus !== 'active') {
    return 'deactivated';
  }
  if (row.removedAt !== null) {
    return 'not_enrolled';
  }
  return row.published && row.kind === 'cmi5' ? undefined : 'not_published';
}

/** The launch a grant belongs to, or undefined when there is none. */
export async function findCmi5Session(
  db: Database,
  grantId: string,
): Promise<Cmi5LaunchSession | undefined> {
  const [row] = await db
    .select({
      launchId: cmi5Launches.id,
      organisationId: cmi5Registrations.organisationId,
      userId: enrolments.userId,
      attemptId: cmi5Registrations.attemptId,
      registrationId: cmi5Registrations.id,
      structure: cmi5Packages.structure,
      record: cmi5Registrations.record,
      grant: cmi5Launches.grant,
      personStatus: users.status,
      removedAt: enrolments.removedAt,
      published: courses.published,
      kind: playedKind,
    })
    .from(cmi5Launches)
    .innerJoin(cmi5Registrations, eq(cmi5Registrations.id, cmi5Launches.registrationId))
    .innerJoin(cmi5Packages, eq(cmi5Packages.id, cmi5Registrations.packageId))
    .innerJoin(attempts, eq(attempts.id, cmi5Registrations.attemptId))
    .innerJoin(enrolments, eq(enrolments.id, attempts.enrolmentId))
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .leftJoin(courseItems, itemOfAttempt)
    .innerJoin(users, eq(users.id, enrolments.userId))
    .where(eq(cmi5Launches.grantId, grantId));
  if (!row) {
    return undefined;
  }
  const { personStatus, removedAt, published, kind, ...session } = row;
  return { ...session, refusal: refusalOf({ personStatus, removedAt, published, kind }) };
}

/** What a request changes. Whatever is left out stays as it is. */
export interface Cmi5Changes {
  record?: unknown;
  grant?: unknown;
  statements?: readonly NewXapiStatement[];
  result?: ContentResult;
}

export type Cmi5Decision<T> = (
  session: Cmi5LaunchSession | undefined,
  tx: Transaction,
) => Promise<{ answer: T; changes?: Cmi5Changes }>;

// Taken before the session is read, and first by a launch too: whoever had the attempt has then
// ended, and the session is read as that left it.
const holdLaunched = (tx: Transaction, grantId: string): Promise<void> =>
  holdAttempt(
    tx,
    sql`(select r.attempt_id from cmi5_registrations r
      join cmi5_launches l on l.registration_id = r.id
      where l.grant_id = ${grantId})`,
  );

async function save(tx: Transaction, session: Cmi5LaunchSession, changes: Cmi5Changes) {
  const { record, grant, statements = [], result } = changes;
  if (record !== undefined) {
    await tx
      .update(cmi5Registrations)
      .set({ record })
      .where(eq(cmi5Registrations.id, session.registrationId));
  }
  if (grant !== undefined) {
    await tx.update(cmi5Launches).set({ grant }).where(eq(cmi5Launches.id, session.launchId));
  }
  await addXapiStatements(tx, session, statements);
  if (result) {
    await saveContentResult(tx, session.attemptId, result);
  }
}

/**
 * Runs one request of a launch's content with its attempt held, so requests of one attempt follow
 * one another: `decide` sees what the one before left, and all it changes lands, or none.
 */
export async function changeCmi5Session<T>(
  db: Database,
  grantId: string,
  decide: Cmi5Decision<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await holdLaunched(tx, grantId);
    const session = await findCmi5Session(tx, grantId);
    const { answer, changes } = await decide(session, tx);
    if (session && changes) {
      await save(tx, session, changes);
    }
    return answer;
  });
}

/**
 * One file of the package a launch plays, for as long as its owner may learn. With a host name for
 * each package it is found on its own only: elsewhere it would run among another's stored data.
 */
export async function findCmi5File(
  db: Database,
  { tokenHash, packageId }: ScormAddress,
  pathKey: string,
): Promise<{ storageKey: string; size: number; contentType: string } | undefined> {
  const [file] = await db
    .select({
      storageKey: sql<string>`${cmi5Packages.storagePrefix} || ${cmi5PackageFiles.path}`,
      size: cmi5PackageFiles.size,
      contentType: cmi5PackageFiles.contentType,
    })
    .from(cmi5Launches)
    .innerJoin(cmi5Registrations, eq(cmi5Registrations.id, cmi5Launches.registrationId))
    .innerJoin(cmi5Packages, eq(cmi5Packages.id, cmi5Registrations.packageId))
    .innerJoin(
      cmi5PackageFiles,
      and(eq(cmi5PackageFiles.packageId, cmi5Packages.id), eq(cmi5PackageFiles.pathKey, pathKey)),
    )
    .innerJoin(attempts, eq(attempts.id, cmi5Registrations.attemptId))
    .innerJoin(enrolments, eq(enrolments.id, attempts.enrolmentId))
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .leftJoin(courseItems, itemOfAttempt)
    .innerJoin(users, eq(users.id, enrolments.userId))
    .where(
      and(
        eq(cmi5Launches.tokenHash, tokenHash),
        gt(cmi5Launches.expiresAt, sql`now()`),
        packageId === undefined ? undefined : eq(cmi5Packages.id, packageId),
        sql`${enrolments.removedAt} is null and ${courses.published} and ${playedKind} = 'cmi5'`,
        eq(users.status, 'active'),
      ),
    );
  return file;
}
