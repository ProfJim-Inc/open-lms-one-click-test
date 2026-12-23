import { desc, eq, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { packagesOf } from '../played.js';
import { type ScormPackageRow, type ScormVersionName } from './packages.js';

const { scormAttempts, scormLaunches, scormPackages } = schema;

export interface NewScormLaunch {
  organisationId: string;
  courseId: string;
  /** Null for a course without modules. */
  itemId: string | null;
  attemptId: string;
  launchId: string;
  tokenHash: string;
  validForSeconds: number;
  /** Time the attempt had when it was launched. */
  timeSpentSeconds: number;
  /** Whether the content's data still belongs to an open attempt, by its version's rules. */
  carriesOn: (version: ScormVersionName, state: unknown) => boolean;
}

export interface OpenedScormLaunch {
  package: ScormPackageRow;
  expiresAt: Date;
}

interface Kept {
  package: ScormPackageRow;
  state: unknown;
  secondsBefore: number;
}

/** The data an open attempt goes on with, and the package it was made with. */
async function keptData(tx: Transaction, launch: NewScormLaunch): Promise<Kept | undefined> {
  const [previous] = await tx
    .select({ run: scormAttempts, package: scormPackages })
    .from(scormAttempts)
    .innerJoin(scormPackages, eq(scormPackages.id, scormAttempts.packageId))
    .where(eq(scormAttempts.attemptId, launch.attemptId));
  // A session that never ended properly left its last commit behind: nothing of it is lost.
  const state = previous?.run.live ?? previous?.run.base ?? null;
  if (!previous || state === null || !launch.carriesOn(previous.package.scormVersion, state)) {
    return undefined;
  }
  const secondsBefore = previous.run.secondsBefore + previous.run.unreportedSeconds;
  return { package: previous.package, state, secondsBefore };
}

async function newestPackage(
  tx: Transaction,
  { courseId, itemId }: NewScormLaunch,
): Promise<ScormPackageRow> {
  const [newest] = await tx
    .select()
    .from(scormPackages)
    .where(packagesOf(scormPackages, courseId, itemId))
    .orderBy(desc(scormPackages.version))
    .limit(1);
  if (!newest) {
    throw new Error('a SCORM course or item has no package');
  }
  return newest;
}

/**
 * Opens the session of a launch, in the launch's own transaction, which holds the attempt.
 * An attempt with data stays on the package that data belongs to; a new one takes the newest.
 */
export async function openScormLaunch(
  tx: Transaction,
  launch: NewScormLaunch,
): Promise<OpenedScormLaunch> {
  const kept = await keptData(tx, launch);
  const chosen = kept?.package ?? (await newestPackage(tx, launch));
  const session = {
    packageId: chosen.id,
    launchId: launch.launchId,
    openedAt: sql`now()`,
    base: kept?.state ?? null,
    live: null,
    page: 0,
    applied: 0,
    finished: false,
    secondsBefore: kept?.secondsBefore ?? launch.timeSpentSeconds,
    unreportedSeconds: 0,
  };
  const { attemptId, organisationId } = launch;
  await tx
    .insert(scormAttempts)
    .values({ attemptId, organisationId, ...session })
    .onConflictDoUpdate({ target: scormAttempts.attemptId, set: session });
  const [{ expiresAt }] = await tx
    .insert(scormLaunches)
    .values({
      id: launch.launchId,
      attemptId,
      packageId: chosen.id,
      tokenHash: launch.tokenHash,
      expiresAt: sql`now() + make_interval(secs => ${launch.validForSeconds})`,
    })
    .returning({ expiresAt: scormLaunches.expiresAt });
  return { package: chosen, expiresAt };
}
