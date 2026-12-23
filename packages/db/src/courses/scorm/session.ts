import { and, eq, gt, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { holdAttempt } from '../items/total.js';
import { itemOfAttempt, playedKind } from '../played.js';
import { type ScormVersionName } from './packages.js';

const {
  attempts,
  courseItems,
  courses,
  enrolments,
  scormAttempts,
  scormLaunches,
  scormPackageFiles,
  scormPackages,
  users,
} = schema;

/** `no_session`: the address is wrong or ran out. The others say why its owner may not go on. */
export type ScormRefusal =
  'no_session' | 'superseded' | 'not_enrolled' | 'not_published' | 'deactivated';

/** One session of SCORM content, as stored. */
export interface ScormSession {
  attemptId: string;
  launchId: string;
  packageId: string;
  scormVersion: ScormVersionName;
  settings: Record<string, unknown>;
  launchHref: string;
  learner: { id: string; name: string };
  /** Whether the attempt was ever completed, in this round or before. */
  completed: boolean;
  /** The result kept so far. */
  kept: Pick<typeof scormAttempts.$inferSelect, 'success' | 'scoreRaw' | 'scoreScaled'>;
  base: unknown;
  live: unknown;
  /** Which opening of the launch's page this is. */
  page: number;
  applied: number;
  finished: boolean;
  secondsBefore: number;
  /** Time of this session, as of its last commit, that its content did not report. */
  unreportedSeconds: number;
  /** Since the session opened, by the database's clock. */
  elapsedSeconds: number;
}

/** What the address of a launch says: its secret, and the package when that has a host of its own. */
export interface ScormAddress {
  tokenHash: string;
  packageId?: string;
}

export type ScormSessionResult =
  { status: 'open'; session: ScormSession } | { status: ScormRefusal };

const columns = {
  attemptId: attempts.id,
  launchId: scormLaunches.id,
  currentLaunchId: scormAttempts.launchId,
  packageId: scormPackages.id,
  scormVersion: scormPackages.scormVersion,
  settings: scormPackages.settings,
  launchHref: scormPackages.launchHref,
  learnerId: users.id,
  displayName: users.displayName,
  completed: sql<boolean>`${attempts.completedAt} is not null`,
  kept: {
    success: scormAttempts.success,
    scoreRaw: scormAttempts.scoreRaw,
    scoreScaled: scormAttempts.scoreScaled,
  },
  base: scormAttempts.base,
  live: scormAttempts.live,
  page: scormAttempts.page,
  applied: scormAttempts.applied,
  finished: scormAttempts.finished,
  secondsBefore: scormAttempts.secondsBefore,
  unreportedSeconds: scormAttempts.unreportedSeconds,
  elapsedSeconds: sql<number>`extract(epoch from now() - ${scormAttempts.openedAt})::float8`,
  removedAt: enrolments.removedAt,
  published: courses.published,
  kind: playedKind,
  personStatus: users.status,
};

const isAt = ({ tokenHash, packageId }: ScormAddress) =>
  and(
    eq(scormLaunches.tokenHash, tokenHash),
    gt(scormLaunches.expiresAt, sql`now()`),
    packageId === undefined ? undefined : eq(scormLaunches.packageId, packageId),
  );

interface Standing {
  currentLaunchId: string;
  launchId: string;
  removedAt: Date | null;
  published: boolean;
  kind: string | null;
  personStatus: string;
}

// Checked again on every request: a launch does not outlive its owner's right to learn.
function refusalOf(row: Standing): ScormRefusal | undefined {
  if (row.personStatus !== 'active') {
    return 'deactivated';
  }
  if (row.removedAt !== null) {
    return 'not_enrolled';
  }
  if (!row.published || row.kind !== 'scorm') {
    return 'not_published';
  }
  return row.currentLaunchId === row.launchId ? undefined : 'superseded';
}

const sessionQuery = (db: Database, address: ScormAddress) =>
  db
    .select(columns)
    .from(scormLaunches)
    .innerJoin(scormAttempts, eq(scormAttempts.attemptId, scormLaunches.attemptId))
    .innerJoin(attempts, eq(attempts.id, scormAttempts.attemptId))
    .innerJoin(scormPackages, eq(scormPackages.id, scormLaunches.packageId))
    .innerJoin(enrolments, eq(enrolments.id, attempts.enrolmentId))
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .leftJoin(courseItems, itemOfAttempt)
    .innerJoin(users, eq(users.id, enrolments.userId))
    .where(isAt(address));

/**
 * Holds the attempt a token is for. Taken before the session is read: a launch or a commit that
 * had it has then ended, and the session is read as that left it.
 */
export const holdLaunched = (tx: Transaction, tokenHash: string): Promise<void> =>
  holdAttempt(tx, sql`(select attempt_id from scorm_launches where token_hash = ${tokenHash})`);

/** The session a launch's address opens. */
export async function findScormSession(
  db: Database,
  address: ScormAddress,
): Promise<ScormSessionResult> {
  const [row] = await sessionQuery(db, address);
  if (!row) {
    return { status: 'no_session' };
  }
  const refusal = refusalOf(row);
  if (refusal) {
    return { status: refusal };
  }
  const {
    learnerId,
    displayName,
    currentLaunchId: _launch,
    removedAt: _removed,
    published: _published,
    kind: _kind,
    personStatus: _status,
    ...rest
  } = row;
  return {
    status: 'open',
    session: {
      ...rest,
      learner: { id: learnerId, name: displayName ?? '' },
      elapsedSeconds: Math.max(0, Number(rest.elapsedSeconds)),
    },
  };
}

export interface ScormFile {
  storageKey: string;
  size: number;
  contentType: string;
}

/** One file of the package a launch plays, for as long as its owner may learn. */
export async function findScormFile(
  db: Database,
  address: ScormAddress,
  pathKey: string,
): Promise<ScormFile | undefined> {
  const [file] = await db
    .select({
      storageKey: sql<string>`${scormPackages.storagePrefix} || ${scormPackageFiles.path}`,
      size: scormPackageFiles.size,
      contentType: scormPackageFiles.contentType,
    })
    .from(scormLaunches)
    .innerJoin(scormPackages, eq(scormPackages.id, scormLaunches.packageId))
    .innerJoin(
      scormPackageFiles,
      and(
        eq(scormPackageFiles.packageId, scormPackages.id),
        eq(scormPackageFiles.pathKey, pathKey),
      ),
    )
    .innerJoin(attempts, eq(attempts.id, scormLaunches.attemptId))
    .innerJoin(enrolments, eq(enrolments.id, attempts.enrolmentId))
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .leftJoin(courseItems, itemOfAttempt)
    .innerJoin(users, eq(users.id, enrolments.userId))
    .where(
      and(
        isAt(address),
        sql`${enrolments.removedAt} is null and ${courses.published} and ${playedKind} = 'scorm'`,
        eq(users.status, 'active'),
      ),
    );
  return file;
}
