import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ageAttempt,
  seedEnrolment,
  VIDEO_CONTENT,
  type SeededEnrolment,
} from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { removeEnrolment } from '../enrolments.js';
import { launchCourse } from '../launch.js';
import { confirmCompletion, MAX_CREDIT_SECONDS, reportProgress } from '../progress.js';

const { attempts, courses, enrolments } = schema;

let t: OpenTestDb;
let org: string;
let other: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  other = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

interface Sitting extends SeededEnrolment {
  attemptId: string;
  launchId: string;
}

async function sitting(course = {}, organisationId = org): Promise<Sitting> {
  const enrolment = await seedEnrolment(t.db, organisationId, course);
  const result = await launchCourse(t.db, enrolment);
  if (result.status !== 'launched') {
    throw new Error(`launch was refused: ${result.status}`);
  }
  return { ...enrolment, attemptId: result.attempt.id, launchId: result.launchId };
}

async function relaunch(s: Sitting): Promise<Sitting> {
  const result = await launchCourse(t.db, s);
  if (result.status !== 'launched') {
    throw new Error(`launch was refused: ${result.status}`);
  }
  return { ...s, launchId: result.launchId };
}

const video = (overrides = {}) => sitting({ ...VIDEO_CONTENT, ...overrides });

const report = (s: Sitting, watchedSeconds: number, positionSeconds = watchedSeconds) =>
  reportProgress(t.db, {
    organisationId: s.organisationId,
    userId: s.userId,
    attemptId: s.attemptId,
    launchId: s.launchId,
    watchedSeconds,
    positionSeconds,
  });

/** Reports after `seconds` have gone by since the last activity. */
async function watch(s: Sitting, seconds: number, watchedSeconds: number, position?: number) {
  await ageAttempt(t.db, s.attemptId, seconds);
  const result = await report(s, watchedSeconds, position);
  if (result.status !== 'ok') {
    throw new Error(`report was refused: ${result.status}`);
  }
  return result.attempt;
}

/** Lets `seconds` go by: the stored clock moves back, which is the same as now moving on. */
const pass = (s: Sitting, seconds: number) =>
  t.db
    .update(attempts)
    .set({ lastActivityAt: sql`${attempts.lastActivityAt} - make_interval(secs => ${seconds})` })
    .where(eq(attempts.id, s.attemptId));

/** A report after `seconds` more have gone by, on the clock as it now stands. */
async function after(s: Sitting, seconds: number, watchedSeconds: number) {
  await pass(s, seconds);
  const result = await report(s, watchedSeconds);
  if (result.status !== 'ok') {
    throw new Error(`report was refused: ${result.status}`);
  }
  return result.attempt;
}

const stored = async (attemptId: string) =>
  (await t.db.select().from(attempts).where(eq(attempts.id, attemptId)))[0];

const enrolmentRow = async (id: string) =>
  (await t.db.select().from(enrolments).where(eq(enrolments.id, id)))[0];

describe('a progress report credits', () => {
  it('what the player says it played, when that much time has passed', async () => {
    const s = await video();
    const attempt = await watch(s, 60, 10);
    expect(attempt.timeSpentSeconds).toBe(10);
  });

  it('no more than the time that passed since the last activity', async () => {
    const s = await video();
    const attempt = await watch(s, 20, 500);
    expect(attempt.timeSpentSeconds).toBeGreaterThanOrEqual(20);
    expect(attempt.timeSpentSeconds).toBeLessThan(22);
  });

  it('nothing for time that passed before the launch', async () => {
    const first = await video();
    await ageAttempt(t.db, first.attemptId, 1000);
    const s = await relaunch(first);
    const result = await report(s, 500);
    expect(result).toMatchObject({ status: 'ok' });
    expect((await stored(s.attemptId)).timeSpentSeconds).toBeLessThan(2);
  });

  it('no more than the most one report may carry, however long it has been', async () => {
    const s = await video();
    const attempt = await watch(s, 5000, 5000);
    expect(attempt.timeSpentSeconds).toBe(MAX_CREDIT_SECONDS);
  });

  it('nothing more when the same report arrives twice', async () => {
    const s = await video();
    await watch(s, 30, 30);
    const again = await report(s, 30);
    expect(again).toMatchObject({ status: 'ok', attempt: { timeSpentSeconds: 30 } });
  });

  it('nothing for a report that is behind what is already recorded', async () => {
    const s = await video();
    await watch(s, 60, 60);
    const attempt = await watch(s, 60, 30);
    expect(attempt.timeSpentSeconds).toBe(60);
  });

  it('what was held back, once enough time has passed', async () => {
    const s = await video();
    await watch(s, 20, 80);
    const attempt = await watch(s, 70, 80);
    expect(attempt.timeSpentSeconds).toBe(80);
  });

  it('time across several reports, each against its own stretch of time', async () => {
    const s = await video();
    await watch(s, 30, 30);
    await watch(s, 30, 60);
    const attempt = await watch(s, 30, 90);
    expect(attempt.timeSpentSeconds).toBe(90);
  });
});

describe('a report that adds no time leaves the clock where it was', () => {
  it('so a retried report does not eat the next one: 30 s, the same again at 55 s, 60 s at 60 s', async () => {
    const s = await video({ durationSeconds: 60 });
    await after(s, 30, 30);
    await after(s, 25, 30);
    const last = await after(s, 5, 60);
    expect(last.timeSpentSeconds).toBeCloseTo(60, 0);
    expect(last.completedAt).not.toBeNull();
  });

  it('for a report sent twice at once', async () => {
    const s = await video();
    await after(s, 30, 30);
    await after(s, 0, 30);
    expect((await after(s, 30, 60)).timeSpentSeconds).toBeCloseTo(60, 0);
  });

  it('for a late report that arrives after a newer one', async () => {
    const s = await video();
    await after(s, 30, 30);
    await after(s, 30, 60);
    await after(s, 1, 30);
    expect((await after(s, 29, 90)).timeSpentSeconds).toBeCloseTo(90, 0);
  });

  it('for two reports in the same instant, which together add the time once', async () => {
    const s = await video();
    await pass(s, 30);
    await Promise.all([report(s, 30), report(s, 31)]);
    const attempt = await stored(s.attemptId);
    expect(attempt.timeSpentSeconds).toBeGreaterThanOrEqual(30);
    expect(attempt.timeSpentSeconds).toBeLessThanOrEqual(31);
  });

  it('across a pause: the player stops, keeps reporting the same time, then plays on', async () => {
    const s = await video();
    await after(s, 30, 30);
    await after(s, 300, 30);
    await after(s, 300, 30);
    expect((await after(s, 30, 60)).timeSpentSeconds).toBeCloseTo(60, 0);
  });

  it('but a learner who was away earns no more for the gap than one report may carry', async () => {
    const s = await video({ durationSeconds: 6000 });
    await after(s, 30, 30);
    const back = await after(s, 3600, 3630);
    const again = await after(s, 1, 3630);
    expect(back.timeSpentSeconds).toBeCloseTo(30 + MAX_CREDIT_SECONDS, 0);
    expect(again.timeSpentSeconds).toBeCloseTo(30 + MAX_CREDIT_SECONDS + 1, 0);
  });
});

describe('progress', () => {
  it('is the credited time over the length of the video', async () => {
    const s = await video({ durationSeconds: 600 });
    const attempt = await watch(s, 60, 60);
    expect(attempt.progress).toBeCloseTo(0.1, 10);
  });

  it('never goes down, also when the author makes the video longer', async () => {
    const s = await video({ durationSeconds: 100, completionPercent: 100 });
    await watch(s, 50, 50);
    await t.db.update(courses).set({ durationSeconds: 1000 }).where(eq(courses.id, s.courseId));
    const attempt = await watch(s, 10, 60);
    expect(attempt.progress).toBe(0.5);
  });

  it('stops at 1', async () => {
    const s = await video({ durationSeconds: 10 });
    const attempt = await watch(s, 60, 60);
    expect(attempt.progress).toBe(1);
  });
});

describe('the place a video was left', () => {
  it('is stored and given back at the next launch', async () => {
    const s = await video();
    await watch(s, 30, 30, 123.5);
    const again = await launchCourse(t.db, s);
    expect(again).toMatchObject({ status: 'launched', attempt: { positionSeconds: 123.5 } });
  });

  it('is stored again after a reload, when the player counts on from the credited time', async () => {
    const first = await video();
    await watch(first, 60, 300, 300);
    const s = await relaunch(first);
    const credited = (await stored(s.attemptId)).timeSpentSeconds;
    expect(credited).toBeCloseTo(60, 1);

    const attempt = await watch(s, 10, credited + 10, 42);

    expect(attempt.positionSeconds).toBe(42);
  });

  it('is never past the end of the video', async () => {
    const s = await video({ durationSeconds: 600 });
    const attempt = await watch(s, 30, 30, 9999);
    expect(attempt.positionSeconds).toBe(600);
  });

  it('is not moved back by an older report that arrives late', async () => {
    const s = await video();
    await watch(s, 60, 60, 300);
    const attempt = await watch(s, 5, 30, 20);
    expect(attempt.positionSeconds).toBe(300);
  });

  it('follows the learner back when they rewind', async () => {
    const s = await video();
    await watch(s, 60, 60, 300);
    const attempt = await watch(s, 5, 65, 20);
    expect(attempt.positionSeconds).toBe(20);
  });
});

describe('a video is completed', () => {
  const HUNDRED = { durationSeconds: 100, completionPercent: 80 };

  it('when the watched share reaches the course’s threshold, on attempt and enrolment', async () => {
    const s = await video(HUNDRED);
    const attempt = await watch(s, 80, 80);
    expect(attempt.completedAt).toBeInstanceOf(Date);
    expect((await enrolmentRow(s.id)).completedAt).toEqual(attempt.completedAt);
  });

  it('without moving a completion time the enrolment already had', async () => {
    const s = await video(HUNDRED);
    const earlier = new Date('2026-01-02T03:04:05.000Z');
    await t.db.update(enrolments).set({ completedAt: earlier }).where(eq(enrolments.id, s.id));
    await watch(s, 80, 80);
    expect((await enrolmentRow(s.id)).completedAt).toEqual(earlier);
  });

  it('never with nothing watched, however low the threshold', async () => {
    const s = await video({ durationSeconds: 100, completionPercent: 1 });
    const unwatched = await report(s, 0);
    expect(unwatched).toMatchObject({ status: 'ok', attempt: { completedAt: null } });
    const watched = await watch(s, 1, 1);
    expect(watched.completedAt).toBeInstanceOf(Date);
  });

  it('not before the threshold', async () => {
    const s = await video(HUNDRED);
    const attempt = await watch(s, 78, 78);
    expect(attempt.completedAt).toBeNull();
    expect((await enrolmentRow(s.id)).completedAt).toBeNull();
  });

  // The length is entered in whole seconds, so the real video can end a little short of it.
  it('within a second of the threshold, so a threshold of 100 percent can be reached', async () => {
    const s = await video({ durationSeconds: 100, completionPercent: 100 });
    await watch(s, 60, 60);
    const attempt = await watch(s, 60, 99.2);
    expect(attempt.completedAt).toBeInstanceOf(Date);
  });

  it('never by a single report claiming the whole video at once', async () => {
    const s = await video(HUNDRED);
    const attempt = await watch(s, 5, 100);
    expect(attempt.completedAt).toBeNull();
    expect(attempt.progress).toBeLessThan(0.1);
  });
});

describe('a report for a finished attempt', () => {
  it('changes nothing and answers what is stored', async () => {
    const s = await video({ durationSeconds: 100, completionPercent: 50 });
    const done = await watch(s, 60, 60, 60);
    const before = await stored(s.attemptId);
    await ageAttempt(t.db, s.attemptId, 60);
    const aged = await stored(s.attemptId);

    const result = await report(s, 100, 5);

    expect(result).toMatchObject({
      status: 'ok',
      attempt: { timeSpentSeconds: 60, positionSeconds: 60, completedAt: done.completedAt },
    });
    expect(await stored(s.attemptId)).toEqual({ ...before, lastActivityAt: aged.lastActivityAt });
  });
});

describe('a completion time', () => {
  it('is kept by a later report, also once the video is longer than what was watched', async () => {
    const s = await video({ durationSeconds: 100, completionPercent: 50 });
    const done = await watch(s, 60, 60, 60);
    await t.db.update(courses).set({ durationSeconds: 6000 }).where(eq(courses.id, s.courseId));
    await ageAttempt(t.db, s.attemptId, 60);

    const later = await report(s, 120, 120);

    expect(done.completedAt).not.toBeNull();
    expect(later).toMatchObject({ status: 'ok', attempt: { completedAt: done.completedAt } });
    expect((await stored(s.attemptId)).completedAt).toEqual(done.completedAt);
    expect((await enrolmentRow(s.id)).completedAt).toEqual(done.completedAt);
  });
});

describe('a report from the player of an earlier launch', () => {
  it('is refused and moves nothing back: 500 s, a relaunch, then the old player’s 20 s', async () => {
    const old = await video({ durationSeconds: 6000 });
    await watch(old, 90, 500, 500);
    await relaunch(old);
    const before = await stored(old.attemptId);

    const late = await report(old, 20, 20);

    expect(late).toEqual({ status: 'superseded' });
    expect(await stored(old.attemptId)).toEqual(before);
  });

  it('is refused however much it claims, and credits nothing', async () => {
    const old = await video({ durationSeconds: 6000 });
    await relaunch(old);
    await ageAttempt(t.db, old.attemptId, 60);
    const before = await stored(old.attemptId);

    expect(await report(old, 1000, 1000)).toEqual({ status: 'superseded' });
    expect(await stored(old.attemptId)).toEqual(before);
  });

  it('leaves the new launch’s player to report as usual', async () => {
    const old = await video({ durationSeconds: 6000 });
    await watch(old, 90, 500, 500);
    const now = await relaunch(old);
    await report(old, 20, 20);

    const attempt = await watch(now, 30, 120, 530);

    expect(attempt).toMatchObject({ timeSpentSeconds: 120, positionSeconds: 530 });
  });

  it('is refused for a launch id that was never given', async () => {
    const s = await video();
    await ageAttempt(t.db, s.attemptId, 30);
    const made = { ...s, launchId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a99' };
    expect(await report(made, 30)).toEqual({ status: 'superseded' });
  });
});

describe('each launch', () => {
  it('has an id of its own, and the attempt stays the same', async () => {
    const first = await video();
    const second = await relaunch(first);
    expect(second.launchId).not.toBe(first.launchId);
    expect(second.attemptId).toBe(first.attemptId);
  });
});

describe('a report is refused, and records nothing', () => {
  const untouched = async (s: Sitting) => {
    const row = await stored(s.attemptId);
    expect(row).toMatchObject({ timeSpentSeconds: 0, progress: 0, completedAt: null });
  };

  it('for someone else’s attempt, as if it did not exist', async () => {
    const s = await video();
    await ageAttempt(t.db, s.attemptId, 60);
    const userId = await seedPerson(t.db, org, { status: 'active' });
    expect(await report({ ...s, userId }, 60)).toEqual({ status: 'not_found' });
    await untouched(s);
  });

  it('for an attempt of another organisation, as if it did not exist', async () => {
    const s = await sitting(VIDEO_CONTENT, other);
    await ageAttempt(t.db, s.attemptId, 60);
    expect(await report({ ...s, organisationId: org }, 60)).toEqual({ status: 'not_found' });
    await untouched(s);
  });

  it('once the course is unpublished', async () => {
    const s = await video();
    await ageAttempt(t.db, s.attemptId, 60);
    await t.db.update(courses).set({ published: false }).where(eq(courses.id, s.courseId));
    expect(await report(s, 60)).toEqual({ status: 'not_published' });
    await untouched(s);
  });

  it('once the enrolment is removed', async () => {
    const s = await video();
    await ageAttempt(t.db, s.attemptId, 60);
    await removeEnrolment(t.db, s);
    expect(await report(s, 60)).toEqual({ status: 'not_enrolled' });
    await untouched(s);
  });

  it('for a course that is not a video', async () => {
    const s = await sitting();
    await ageAttempt(t.db, s.attemptId, 60);
    expect(await report(s, 60)).toEqual({ status: 'wrong_rule' });
    await untouched(s);
  });
});

describe('confirming a link', () => {
  const confirm = (s: Sitting) =>
    confirmCompletion(t.db, {
      organisationId: s.organisationId,
      userId: s.userId,
      attemptId: s.attemptId,
    });

  it('completes the attempt and the enrolment', async () => {
    const s = await sitting();
    const result = await confirm(s);
    expect(result).toMatchObject({ status: 'ok', attempt: { progress: 1 } });
    const row = await stored(s.attemptId);
    expect(row.completedAt).toBeInstanceOf(Date);
    expect((await enrolmentRow(s.id)).completedAt).toEqual(row.completedAt);
  });

  it('twice keeps the first completion time', async () => {
    const s = await sitting();
    await confirm(s);
    const first = await stored(s.attemptId);
    const again = await confirm(s);
    expect(again).toMatchObject({ status: 'ok', attempt: { completedAt: first.completedAt } });
    expect((await enrolmentRow(s.id)).completedAt).toEqual(first.completedAt);
  });

  it('is refused for a video, which is not completed', async () => {
    const s = await sitting(VIDEO_CONTENT);
    expect(await confirm(s)).toEqual({ status: 'wrong_rule' });
    expect((await stored(s.attemptId)).completedAt).toBeNull();
  });

  it('is refused for someone else’s attempt, as if it did not exist', async () => {
    const s = await sitting();
    const userId = await seedPerson(t.db, org, { status: 'active' });
    expect(await confirm({ ...s, userId })).toEqual({ status: 'not_found' });
    expect((await stored(s.attemptId)).completedAt).toBeNull();
  });

  it('is refused for an attempt of another organisation, as if it did not exist', async () => {
    const s = await sitting({}, other);
    expect(await confirm({ ...s, organisationId: org })).toEqual({ status: 'not_found' });
    expect((await stored(s.attemptId)).completedAt).toBeNull();
  });

  it('is refused once the course is unpublished', async () => {
    const s = await sitting();
    await t.db.update(courses).set({ published: false }).where(eq(courses.id, s.courseId));
    expect(await confirm(s)).toEqual({ status: 'not_published' });
    expect((await stored(s.attemptId)).completedAt).toBeNull();
  });

  it('is refused once the enrolment is removed', async () => {
    const s = await sitting();
    await removeEnrolment(t.db, s);
    expect(await confirm(s)).toEqual({ status: 'not_enrolled' });
    expect((await stored(s.attemptId)).completedAt).toBeNull();
  });

  it('is refused for a finished attempt too, once unpublished or removed', async () => {
    const unpublished = await sitting();
    await confirm(unpublished);
    await t.db
      .update(courses)
      .set({ published: false })
      .where(eq(courses.id, unpublished.courseId));
    const removed = await sitting();
    await confirm(removed);
    await removeEnrolment(t.db, removed);

    expect(await confirm(unpublished)).toEqual({ status: 'not_published' });
    expect(await confirm(removed)).toEqual({ status: 'not_enrolled' });
  });
});
