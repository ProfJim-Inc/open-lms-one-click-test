import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { launchItem } from '../courses/items/launch.js';
import { type Alongside, launchCourse, type LaunchRequest } from '../courses/launch.js';
import {
  addScormPackage,
  commitScorm,
  type NewScormPackage,
  openScormLaunch,
  type ScormCommit,
  type ScormResult,
} from '../courses/scorm/index.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { type SeededEnrolment } from './course-seeds.js';

export const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');

export const newPackage = (
  courseId: string,
  changes: Partial<NewScormPackage> = {},
): NewScormPackage => ({
  id: randomUUID(),
  courseId,
  scormVersion: '1.2',
  title: 'Fire safety',
  launchHref: 'index.html',
  settings: { scormVersion: '1.2' },
  warnings: [],
  totalBytes: 10,
  storagePrefix: `scorm/${courseId}/`,
  files: [{ path: 'Index.html', pathKey: 'index.html', size: 10, contentType: 'text/html' }],
  ...changes,
});

/** Turns a course into a SCORM course with one more package. */
export async function seedScormPackage(
  db: Database,
  organisationId: string,
  courseId: string,
  changes: Partial<NewScormPackage> = {},
) {
  const actor = { organisationId, id: null, requestId: null };
  const result = await addScormPackage(db, actor, newPackage(courseId, changes));
  if (result.status !== 'added') {
    throw new Error(`the package was refused: ${result.status}`);
  }
  return result.package;
}

/** Launches an item of a course, or the course itself. */
export const launchAt = (
  db: Database,
  { itemId, ...request }: LaunchRequest & { itemId: string | null },
  alongside: Alongside,
) =>
  itemId === null
    ? launchCourse(db, request, alongside)
    : launchItem(db, { ...request, itemId }, alongside);

/** Launches a SCORM course or item; `carriesOn` stands in for the library's rule. */
export async function launchScorm(
  db: Database,
  { organisationId, userId, courseId }: SeededEnrolment,
  { carriesOn = () => true, validForSeconds = 60 as number, itemId = null as string | null } = {},
) {
  const tokenHash = hashOf(randomUUID());
  let packageId = '';
  const result = await launchAt(
    db,
    { organisationId, userId, courseId, itemId },
    async (tx, { attempt, launchId }) => {
      const opened = await openScormLaunch(tx, {
        organisationId,
        courseId,
        itemId,
        attemptId: attempt.id,
        launchId,
        tokenHash,
        validForSeconds,
        timeSpentSeconds: attempt.timeSpentSeconds,
        carriesOn,
      });
      packageId = opened.package.id;
    },
  );
  if (result.status !== 'launched') {
    throw new Error(`the launch was refused: ${result.status}`);
  }
  return { tokenHash, packageId, attemptId: result.attempt.id };
}

export const NOTHING_DONE: ScormResult = {
  completed: false,
  success: 'unknown',
  scoreRaw: null,
  scoreScaled: null,
  settled: false,
  progress: null,
  totalTimeSeconds: 0,
  unreportedSeconds: 0,
};

/** Commits `count` calls; the state is how many calls it has seen, so a double one shows. */
export function commitCounting(
  db: Database,
  tokenHash: string,
  { page = 0, from = 0, count = 1, finish = false }: Partial<ScormCommit> = {},
  result: Partial<ScormResult> = {},
) {
  return commitScorm(db, {
    tokenHash,
    page,
    from,
    count,
    finish,
    run: (session, skip) => {
      const before = (session.live ?? session.base ?? { calls: 0 }) as { calls: number };
      return {
        status: 'ran',
        state: { calls: before.calls + count - skip },
        base: session.base,
        result: { ...NOTHING_DONE, ...result },
      };
    },
  });
}

/** Moves an attempt's start into the past, as if that long had gone by. */
export async function startedAgo(db: Database, attemptId: string, seconds: number): Promise<void> {
  const { attempts } = schema;
  await db
    .update(attempts)
    .set({ startedAt: sql`now() - make_interval(secs => ${seconds})` })
    .where(sql`${attempts.id} = ${attemptId}`);
}
