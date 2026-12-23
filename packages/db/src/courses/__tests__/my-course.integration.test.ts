import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ageAttempt,
  seedCourse,
  seedEnrolment,
  stored,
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
import { listMyCourses } from '../lists.js';
import { findMyCourse } from '../my-course.js';
import { confirmCompletion, reportProgress } from '../progress.js';

const { courses, enrolments } = schema;

// A course from before courses had content: none, and so never published.
const NO_CONTENT = { kind: null, contentUrl: null, completionRule: null, published: false };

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

const read = (e: SeededEnrolment) => findMyCourse(t.db, e);

async function found(e: SeededEnrolment) {
  const result = await read(e);
  if (result.status !== 'found') {
    throw new Error(`the read was refused: ${result.status}`);
  }
  return result.course;
}

async function launched(e: SeededEnrolment): Promise<string> {
  return (await launchedWithId(e)).attemptId;
}

async function launchedWithId(e: SeededEnrolment) {
  const result = await launchCourse(t.db, e);
  if (result.status !== 'launched') {
    throw new Error(`launch was refused: ${result.status}`);
  }
  return { attemptId: result.attempt.id, launchId: result.launchId };
}

const unpublish = (courseId: string) =>
  t.db.update(courses).set({ published: false }).where(eq(courses.id, courseId));

describe('one of my courses, read without launching it', () => {
  it('is the row my list shows', async () => {
    const e = await seedEnrolment(t.db, org, { title: 'Read me', description: 'About it' });
    const list = await listMyCourses(t.db, { ...e, limit: 10 });

    expect(await found(e)).toEqual(list.items[0]);
    expect(list.items).toHaveLength(1);
  });

  it('names a link by its host, says how it completes, and never gives the address', async () => {
    const e = await seedEnrolment(t.db, org, { contentUrl: 'https://docs.example.test/a/b?c=d' });

    const course = await found(e);

    expect(course.course).toMatchObject({
      kind: 'link',
      linkHost: 'docs.example.test',
      completion: { rule: 'on_confirm' },
      durationSeconds: null,
    });
    expect(JSON.stringify(course)).not.toContain('a/b');
  });

  it('explains a video by its length and the share to watch, without its address', async () => {
    const e = await seedEnrolment(t.db, org, { ...VIDEO_CONTENT, completionPercent: 75 });

    const course = await found(e);

    expect(course.course).toMatchObject({
      kind: 'video',
      linkHost: null,
      completion: { rule: 'watched_share', percent: 75 },
      durationSeconds: 600,
    });
    expect(JSON.stringify(course)).not.toContain('video.mp4');
  });

  it('says not started, then in progress with how far, then completed with when', async () => {
    const e = await seedEnrolment(t.db, org, { ...VIDEO_CONTENT, durationSeconds: 100 });
    const before = await found(e);
    const { attemptId, launchId } = await launchedWithId(e);
    await ageAttempt(t.db, attemptId, 50);
    await reportProgress(t.db, {
      ...e,
      attemptId,
      launchId,
      watchedSeconds: 50,
      positionSeconds: 50,
    });
    const during = await found(e);
    await ageAttempt(t.db, attemptId, 50);
    await reportProgress(t.db, {
      ...e,
      attemptId,
      launchId,
      watchedSeconds: 100,
      positionSeconds: 100,
    });
    const after = await found(e);

    expect(before).toMatchObject({ state: 'not_started', attempt: null, completedAt: null });
    expect(during).toMatchObject({ state: 'in_progress', attempt: { progress: 0.5 } });
    expect(during.completedAt).toBeNull();
    expect(after.state).toBe('completed');
    expect(after.completedAt).toBeInstanceOf(Date);
    expect(after.attempt?.completedAt).toEqual(after.completedAt);
  });

  it('does not complete a link that completes on open: only launching does', async () => {
    const e = await seedEnrolment(t.db, org, { completionRule: 'on_open' });

    const readOnly = await found(e);
    const attemptsAfterRead = await stored.attemptsOf(t.db, e.id);
    await launched(e);
    const afterLaunch = await found(e);

    expect(readOnly).toMatchObject({ state: 'not_started', attempt: null, completedAt: null });
    expect(readOnly.course.completion).toEqual({ rule: 'on_open' });
    expect(attemptsAfterRead).toEqual([]);
    expect(afterLaunch.state).toBe('completed');
    expect(afterLaunch.completedAt).toBeInstanceOf(Date);
  });

  it('changes no row, however often it is read', async () => {
    const started = await seedEnrolment(t.db, org, VIDEO_CONTENT);
    await launched(started);
    const untouched = await seedEnrolment(t.db, org, { completionRule: 'on_open' });
    const before = await stored.everything(t.db);

    for (let i = 0; i < 5; i += 1) {
      await read(started);
      await read(untouched);
    }

    expect(await stored.everything(t.db)).toEqual(before);
  });
});

describe('reading one of my courses is refused', () => {
  it('when I am not enrolled, though the course is in my organisation', async () => {
    const courseId = await seedCourse(t.db, org);
    const userId = await seedPerson(t.db, org, { status: 'active' });
    expect(await findMyCourse(t.db, { organisationId: org, userId, courseId })).toEqual({
      status: 'not_enrolled',
    });
  });

  it('for someone else’s enrolment, with nothing of theirs in the answer', async () => {
    const theirs = await seedEnrolment(t.db, org);
    await launched(theirs);
    const userId = await seedPerson(t.db, org, { status: 'active' });
    expect(await read({ ...theirs, userId })).toEqual({ status: 'not_enrolled' });
  });

  it('once my enrolment is removed', async () => {
    const e = await seedEnrolment(t.db, org);
    await removeEnrolment(t.db, e);
    expect(await read(e)).toEqual({ status: 'not_enrolled' });
  });

  it('once the course is unpublished, when I had not completed it', async () => {
    const e = await seedEnrolment(t.db, org);
    await launched(e);
    await unpublish(e.courseId);
    expect(await read(e)).toEqual({ status: 'not_published' });
    expect((await listMyCourses(t.db, { ...e, limit: 10 })).items).toEqual([]);
  });

  it('for a course of another organisation, as if it did not exist', async () => {
    const theirs = await seedEnrolment(t.db, other);
    const userId = await seedPerson(t.db, org, { status: 'active' });
    expect(await read({ ...theirs, organisationId: org, userId })).toEqual({ status: 'not_found' });
    expect(await read({ ...theirs, organisationId: org })).toEqual({ status: 'not_found' });
  });

  it('for a course that does not exist', async () => {
    const e = await seedEnrolment(t.db, org);
    const courseId = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a99';
    expect(await read({ ...e, courseId })).toEqual({ status: 'not_found' });
  });
});

describe('a course I completed that was later unpublished', () => {
  it('is still read, as my list still shows it, but cannot be launched', async () => {
    const e = await seedEnrolment(t.db, org);
    const attemptId = await launched(e);
    await confirmCompletion(t.db, { ...e, attemptId });
    await unpublish(e.courseId);

    const course = await found(e);
    const list = await listMyCourses(t.db, { ...e, limit: 10 });

    expect(course).toMatchObject({ state: 'completed', available: false });
    expect(list.items).toEqual([course]);
    expect(await launchCourse(t.db, e)).toEqual({ status: 'not_published' });
  });
});

describe('a course from before courses had content', () => {
  it('that I completed is shown in my list and read alike, as completed and not openable', async () => {
    const e = await seedEnrolment(t.db, org, NO_CONTENT);
    await t.db
      .update(enrolments)
      .set({ completedAt: new Date('2025-01-02T03:04:05Z') })
      .where(eq(enrolments.id, e.id));

    const course = await found(e);
    const list = await listMyCourses(t.db, { ...e, limit: 10 });

    expect(course).toMatchObject({
      state: 'completed',
      available: false,
      completedAt: new Date('2025-01-02T03:04:05Z'),
      course: { kind: null, completion: null, linkHost: null, durationSeconds: null },
    });
    expect(list.items).toEqual([course]);
    expect(await launchCourse(t.db, e)).toEqual({ status: 'not_published' });
  });

  it('that I did not complete is neither listed nor read', async () => {
    const e = await seedEnrolment(t.db, org, NO_CONTENT);
    expect(await read(e)).toEqual({ status: 'not_published' });
    expect((await listMyCourses(t.db, { ...e, limit: 10 })).items).toEqual([]);
  });
});
