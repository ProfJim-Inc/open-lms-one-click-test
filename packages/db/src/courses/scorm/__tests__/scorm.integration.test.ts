import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  deactivate,
  seedCourse,
  seedEnrolment,
  stored,
  unnamed,
} from '../../../__tests__/course-seeds.js';
import {
  commitCounting,
  launchScorm,
  newPackage,
  NOTHING_DONE,
  seedScormPackage,
  startedAgo,
} from '../../../__tests__/scorm-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { setPublished } from '../../authoring.js';
import { removeEnrolment } from '../../enrolments.js';
import { launchCourse } from '../../launch.js';
import { commitScorm, type ScormResult } from '../commit.js';
import { addScormPackage } from '../packages.js';
import { openScormPage } from '../page.js';
import { findScormFile, findScormSession } from '../session.js';

const { auditEvents, scormAttempts, scormLaunches, scormPackageFiles } = schema;
const UNSET = { kind: null, contentUrl: null, completionRule: null, published: false };

let t: OpenTestDb;
let org: string;
beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});
afterAll(() => t.close());

/** Someone enrolled in a published SCORM course. */
async function enrolled() {
  const enrolment = await seedEnrolment(t.db, org, UNSET);
  const first = await seedScormPackage(t.db, org, enrolment.courseId);
  await setPublished(t.db, unnamed(org), enrolment.courseId, true);
  return { ...enrolment, first };
}

const runOf = async (attemptId: string) =>
  (await t.db.select().from(scormAttempts).where(eq(scormAttempts.attemptId, attemptId)))[0];

describe('adding a package', () => {
  it('makes the course a SCORM course, counts versions, and is on record', async () => {
    const courseId = await seedCourse(t.db, org, UNSET);
    expect((await seedScormPackage(t.db, org, courseId)).version).toBe(1);
    const second = await seedScormPackage(t.db, org, courseId);
    expect(second.version).toBe(2);
    expect(await stored.course(t.db, courseId)).toMatchObject({
      kind: 'scorm',
      contentUrl: null,
      completionRule: 'content_reports',
    });
    const events = await t.db.select().from(auditEvents).where(eq(auditEvents.targetId, courseId));
    expect(events.map((e) => [e.action, e.details])).toContainEqual([
      'course.scorm_package_added',
      { version: '2', scormVersion: '1.2' },
    ]);
  });

  it('stores every file of a large package', async () => {
    const courseId = await seedCourse(t.db, org, UNSET);
    const files = Array.from({ length: 2001 }, (_, n) => ({
      path: `f${n}`,
      pathKey: `f${n}`,
      size: 1,
      contentType: 'text/plain',
    }));
    const { id } = await seedScormPackage(t.db, org, courseId, { files });
    expect(await t.db.$count(scormPackageFiles, eq(scormPackageFiles.packageId, id))).toBe(2001);
  });

  it('changes nothing in another organisation, or on a course started as another kind', async () => {
    const other = await seedOrganisation(t.db);
    const started = await seedEnrolment(t.db, org);
    await launchCourse(t.db, started);
    const add = (organisationId: string) =>
      addScormPackage(
        t.db,
        { organisationId, id: null, requestId: null },
        newPackage(started.courseId),
      );
    expect(await add(other)).toEqual({ status: 'not_found' });
    expect(await add(org)).toEqual({ status: 'kind_in_use' });
  });
});

describe('opening a launch', () => {
  it('keeps data on the package it was made with, and gives a new attempt the newest', async () => {
    const e = await enrolled();
    const one = await launchScorm(t.db, e);
    await commitCounting(t.db, one.tokenHash, {}, { totalTimeSeconds: 0 });
    const newest = await seedScormPackage(t.db, org, e.courseId);

    const two = await launchScorm(t.db, e);
    expect(two.packageId).toBe(e.first.id);
    expect(await runOf(one.attemptId)).toMatchObject({
      base: { calls: 1 },
      live: null,
      applied: 0,
    });

    const three = await launchScorm(t.db, e, { carriesOn: () => false });
    expect(three.packageId).toBe(newest.id);
    expect(await runOf(one.attemptId)).toMatchObject({ base: null });
  });

  it('adds the time of a new round to the time before it', async () => {
    const e = await enrolled();
    const one = await launchScorm(t.db, e);
    await startedAgo(t.db, one.attemptId, 1000);
    await commitCounting(t.db, one.tokenHash, { finish: true }, { totalTimeSeconds: 100 });
    const two = await launchScorm(t.db, e, { carriesOn: () => false });
    await commitCounting(t.db, two.tokenHash, {}, { totalTimeSeconds: 40 });
    expect((await stored.attempt(t.db, one.attemptId)).timeSpentSeconds).toBeCloseTo(140, 0);
  });

  it('starts no attempt when opening it fails', async () => {
    const e = await enrolled();
    const failing = launchCourse(t.db, e, () => Promise.reject(new Error('no content origin')));
    await expect(failing).rejects.toThrow('no content origin');
    expect(await stored.attemptsOf(t.db, e.id)).toEqual([]);
  });
});

describe('a session', () => {
  it('is found only with its own package, when the address names one', async () => {
    const e = await enrolled();
    const { tokenHash, packageId } = await launchScorm(t.db, e);
    const other = (await seedScormPackage(t.db, org, e.courseId)).id;
    const find = async (id: string) => [
      (await findScormSession(t.db, { tokenHash, packageId: id })).status,
      (await findScormFile(t.db, { tokenHash, packageId: id }, 'index.html'))?.size,
      (await openScormPage(t.db, { tokenHash, packageId: id })).status,
    ];
    expect(await find(other)).toEqual(['no_session', undefined, 'no_session']);
    expect(await find(packageId)).toEqual(['open', 10, 'open']);
  });

  it('keeps time its content never reported, over pages and launches', async () => {
    const e = await enrolled();
    const one = await launchScorm(t.db, e);
    await startedAgo(t.db, one.attemptId, 5000);
    await commitCounting(t.db, one.tokenHash, {}, { unreportedSeconds: 600 });
    await openScormPage(t.db, one);
    await commitCounting(t.db, one.tokenHash, { page: 1 }, { unreportedSeconds: 30 });
    const two = await launchScorm(t.db, e);
    await commitCounting(t.db, two.tokenHash, {}, { unreportedSeconds: 5 });
    expect((await stored.attempt(t.db, one.attemptId)).timeSpentSeconds).toBeCloseTo(635, 0);
  });

  it('is open to the token of the newest launch only, until that runs out', async () => {
    const e = await enrolled();
    const old = await launchScorm(t.db, e);
    const current = await launchScorm(t.db, e);
    const statusOf = async (tokenHash: string) =>
      (await findScormSession(t.db, { tokenHash })).status;
    expect(await statusOf(old.tokenHash)).toBe('superseded');
    expect(await statusOf(current.tokenHash)).toBe('open');
    expect(await statusOf('0'.repeat(64))).toBe('no_session');
    await t.db.update(scormLaunches).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await statusOf(current.tokenHash)).toBe('no_session');
    expect(await findScormFile(t.db, current, 'index.html')).toBeUndefined();
  });

  it.each([
    [
      'not_published',
      (e: { courseId: string }) => setPublished(t.db, unnamed(org), e.courseId, false),
    ],
    [
      'not_enrolled',
      (e: { courseId: string; userId: string }) =>
        removeEnrolment(t.db, { organisationId: org, courseId: e.courseId, userId: e.userId }),
    ],
    ['deactivated', (e: { userId: string }) => deactivate(t.db, e.userId)],
  ] as const)('ends when the learner may not go on: %s', async (status, change) => {
    const e = await enrolled();
    const { tokenHash } = await launchScorm(t.db, e);
    expect(await findScormFile(t.db, { tokenHash }, 'index.html')).toMatchObject({
      storageKey: `scorm/${e.courseId}/Index.html`,
      size: 10,
    });
    await change(e);
    expect(await findScormSession(t.db, { tokenHash })).toEqual({ status });
    expect(await commitCounting(t.db, tokenHash)).toEqual({ status });
    expect(await findScormFile(t.db, { tokenHash }, 'index.html')).toBeUndefined();
  });
});

describe('a page of a launch', () => {
  it('starts from what the page before it saved, and stops that page', async () => {
    const { tokenHash, attemptId } = await launchScorm(t.db, await enrolled());
    await openScormPage(t.db, { tokenHash });
    await commitCounting(t.db, tokenHash, { page: 1, count: 3 });
    const again = await openScormPage(t.db, { tokenHash });
    expect(again).toMatchObject({
      session: { page: 2, base: { calls: 3 }, live: null, applied: 0, elapsedSeconds: 0 },
    });
    expect(await commitCounting(t.db, tokenHash, { page: 1, from: 3 })).toEqual({
      status: 'superseded',
    });
    await commitCounting(t.db, tokenHash, { page: 2 });
    expect(await runOf(attemptId)).toMatchObject({ applied: 1, live: { calls: 4 } });
  });

  it('keeps what a page was given when that page saved nothing', async () => {
    const e = await enrolled();
    const one = await launchScorm(t.db, e);
    await commitCounting(t.db, one.tokenHash);
    const two = await launchScorm(t.db, e);
    await openScormPage(t.db, two);
    await openScormPage(t.db, two);
    expect(await runOf(one.attemptId)).toMatchObject({ page: 2, base: { calls: 1 } });
  });

  it('does not start a finished session again', async () => {
    const { tokenHash } = await launchScorm(t.db, await enrolled());
    await commitCounting(t.db, tokenHash, { finish: true });
    expect(await openScormPage(t.db, { tokenHash })).toMatchObject({ session: { finished: true } });
    expect(await commitCounting(t.db, tokenHash, { from: 1 })).toEqual({ status: 'ended' });
  });
});

describe('a commit', () => {
  const opened = async () => launchScorm(t.db, await enrolled());

  it('adds only the calls that are new, however it overlaps the one before', async () => {
    const { tokenHash, attemptId } = await opened();
    await commitCounting(t.db, tokenHash, { from: 0, count: 3 });
    await commitCounting(t.db, tokenHash, { from: 0, count: 3 });
    await commitCounting(t.db, tokenHash, { from: 1, count: 4 });
    expect(await runOf(attemptId)).toMatchObject({ applied: 5, live: { calls: 5 } });
    expect(await commitCounting(t.db, tokenHash, { from: 6 })).toEqual({ status: 'gap' });
  });

  it('keeps any text the content sets, also what jsonb cannot hold', async () => {
    const { tokenHash, attemptId } = await opened();
    const state = { suspendData: 'a\u0000b\ud800c' };
    const run = () => ({ status: 'ran', state, base: null, result: NOTHING_DONE }) as const;
    const sent = { tokenHash, page: 0, from: 0, count: 1, finish: false, run };
    expect(await commitScorm(t.db, sent)).toMatchObject({ status: 'stored' });
    expect((await runOf(attemptId)).live).toEqual(state);
  });

  it('finishes once: the same again is answered, and nothing new is taken', async () => {
    const { tokenHash, attemptId } = await opened();
    await commitCounting(t.db, tokenHash, { count: 2, finish: true });
    expect(await commitCounting(t.db, tokenHash, { count: 2, finish: true })).toMatchObject({
      status: 'stored',
      finished: true,
    });
    expect(await commitCounting(t.db, tokenHash, { from: 2 })).toEqual({ status: 'ended' });
    expect(await runOf(attemptId)).toMatchObject({ applied: 2, live: { calls: 2 } });
  });

  it('finishes a session whose calls all came before', async () => {
    const { tokenHash } = await opened();
    await commitCounting(t.db, tokenHash, { count: 2 });
    const end = await commitCounting(t.db, tokenHash, { from: 2, count: 0, finish: true });
    expect(end).toMatchObject({ status: 'stored', finished: true });
  });

  it('never takes back progress, time, completion, or a score that a new round lacks', async () => {
    const { tokenHash, attemptId } = await opened();
    await startedAgo(t.db, attemptId, 1000);
    const passed = { completed: true, success: 'passed', scoreRaw: 90, scoreScaled: 0.9 } as const;
    await commitCounting(t.db, tokenHash, {}, { ...passed, totalTimeSeconds: 300 });
    const before = await stored.attempt(t.db, attemptId);
    expect(before).toMatchObject({ progress: 1, timeSpentSeconds: 300 });
    await commitCounting(t.db, tokenHash, { from: 1 }, { progress: 0.2, totalTimeSeconds: 10 });
    const after = await stored.attempt(t.db, attemptId);
    expect(after).toMatchObject({ progress: 1, timeSpentSeconds: 300 });
    expect(after.completedAt).toEqual(before.completedAt);
    expect(await runOf(attemptId)).toMatchObject({ success: 'passed', scoreRaw: 90 });
  });

  it('never keeps a score with the verdict of another round', async () => {
    const { tokenHash, attemptId } = await opened();
    const says = (from: number, result: Partial<ScormResult>) =>
      commitCounting(t.db, tokenHash, { from }, result);
    await says(0, { success: 'passed', scoreRaw: 90, scoreScaled: 0.9 });
    await says(1, { scoreRaw: 25, scoreScaled: 0.25 });
    expect(await runOf(attemptId)).toMatchObject({ success: 'unknown', scoreRaw: 25 });
    await says(2, { success: 'failed' });
    const last = { success: 'failed', scoreRaw: null, scoreScaled: null };
    expect(await runOf(attemptId)).toMatchObject(last);
  });

  it('keeps the result of a completed attempt until a new round has its own', async () => {
    const { tokenHash, attemptId } = await opened();
    const says = async (from: number, result: Partial<ScormResult>) => {
      await commitCounting(t.db, tokenHash, { from }, result);
      const { success, scoreRaw, scoreScaled } = await runOf(attemptId);
      return { success, scoreRaw, scoreScaled };
    };
    const passed = { success: 'passed', scoreRaw: 90, scoreScaled: 0.9 } as const;
    const halfWay = { scoreRaw: 25, scoreScaled: 0.25 };
    const own = { completed: true, settled: true };
    expect(await says(0, { ...passed, ...own })).toEqual(passed);
    expect(await says(1, halfWay)).toEqual(passed);
    // The same score again, without a verdict, is the round that had one.
    expect(await says(2, { ...passed, success: 'unknown', ...own })).toEqual(passed);
    expect(await says(3, own)).toEqual(passed);
    expect(await says(4, { ...halfWay, ...own })).toEqual({ ...halfWay, success: 'unknown' });
  });

  it('counts no more time than has passed since the attempt began', async () => {
    const { tokenHash, attemptId } = await opened();
    await startedAgo(t.db, attemptId, 60);
    await commitCounting(t.db, tokenHash, {}, { totalTimeSeconds: 36_000 });
    const { timeSpentSeconds } = await stored.attempt(t.db, attemptId);
    expect(timeSpentSeconds).toBeGreaterThanOrEqual(60);
    expect(timeSpentSeconds).toBeLessThan(120);
  });
});
