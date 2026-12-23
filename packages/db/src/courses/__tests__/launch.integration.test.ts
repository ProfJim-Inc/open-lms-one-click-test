import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ageAttempt,
  seedCourse,
  seedEnrolment,
  VIDEO_CONTENT,
  type SeededEnrolment,
  unnamed,
} from '../../__tests__/course-seeds.js';
import { heldAfterFirstCall } from '../../__tests__/held-db.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { updateCourse } from '../authoring.js';
import { removeEnrolment } from '../enrolments.js';
import { launchCourse } from '../launch.js';
import { reportProgress } from '../progress.js';

const { attempts, courses, enrolments, users } = schema;
const ON_OPEN = { completionRule: 'on_open' } as const;
const LINK_URL = 'https://example.test/page';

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

const launch = (e: Pick<SeededEnrolment, 'organisationId' | 'userId' | 'courseId'>) =>
  launchCourse(t.db, { organisationId: e.organisationId, userId: e.userId, courseId: e.courseId });

async function launched(e: SeededEnrolment) {
  const result = await launch(e);
  if (result.status !== 'launched') {
    throw new Error(`launch was refused: ${result.status}`);
  }
  return result;
}

const attemptsOf = (enrolmentId: string) =>
  t.db.select().from(attempts).where(eq(attempts.enrolmentId, enrolmentId));

const enrolmentRow = async (id: string) =>
  (await t.db.select().from(enrolments).where(eq(enrolments.id, id)))[0];

describe('launching a course', () => {
  it('starts an attempt with nothing done and says what to open', async () => {
    const enrolment = await seedEnrolment(t.db, org, VIDEO_CONTENT);
    const result = await launched(enrolment);
    expect(result.attempt).toMatchObject({
      progress: 0,
      timeSpentSeconds: 0,
      positionSeconds: 0,
      completedAt: null,
    });
    expect(result.course).toMatchObject({ id: enrolment.courseId, ...VIDEO_CONTENT });
    expect(await attemptsOf(enrolment.id)).toHaveLength(1);
  });

  it('again carries on with the same attempt', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    const first = await launched(enrolment);
    const second = await launched(enrolment);
    expect(second.attempt.id).toBe(first.attempt.id);
    expect(await attemptsOf(enrolment.id)).toHaveLength(1);
  });

  it('twice at the same moment makes one attempt', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    const [first, second] = await Promise.all([launched(enrolment), launched(enrolment)]);
    expect(second.attempt.id).toBe(first.attempt.id);
    expect(await attemptsOf(enrolment.id)).toHaveLength(1);
  });

  it('restarts the clock, so time away is not time spent', async () => {
    const enrolment = await seedEnrolment(t.db, org, VIDEO_CONTENT);
    const { attempt } = await launched(enrolment);
    await ageAttempt(t.db, attempt.id, 1000);
    const again = await launched(enrolment);
    expect(Date.now() - again.attempt.lastActivityAt.getTime()).toBeLessThan(60_000);
    expect(again.attempt.timeSpentSeconds).toBe(0);
  });
});

describe('a link that is complete when opened', () => {
  it('is completed by launching it, on the attempt and on the enrolment', async () => {
    const enrolment = await seedEnrolment(t.db, org, ON_OPEN);
    const { attempt } = await launched(enrolment);
    expect(attempt.progress).toBe(1);
    expect(attempt.completedAt).toBeInstanceOf(Date);
    expect((await enrolmentRow(enrolment.id)).completedAt).toEqual(attempt.completedAt);
  });

  it('keeps its first completion time when launched again', async () => {
    const enrolment = await seedEnrolment(t.db, org, ON_OPEN);
    const first = await launched(enrolment);
    const before = await enrolmentRow(enrolment.id);
    await ageAttempt(t.db, first.attempt.id, 1000);
    const second = await launched(enrolment);
    expect(second.attempt.completedAt).toEqual(first.attempt.completedAt);
    expect((await enrolmentRow(enrolment.id)).completedAt).toEqual(before.completedAt);
  });

  it('stays completed after the author changes the rule to confirming', async () => {
    const enrolment = await seedEnrolment(t.db, org, ON_OPEN);
    const first = await launched(enrolment);
    await t.db
      .update(courses)
      .set({ completionRule: 'on_confirm' })
      .where(eq(courses.id, enrolment.courseId));
    const second = await launched(enrolment);
    expect(second.attempt).toMatchObject({ progress: 1, completedAt: first.attempt.completedAt });
  });

  it('completes an attempt that was started under the confirming rule', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    await launched(enrolment);
    await t.db.update(courses).set(ON_OPEN).where(eq(courses.id, enrolment.courseId));
    const second = await launched(enrolment);
    expect(second.attempt.completedAt).toBeInstanceOf(Date);
    expect((await enrolmentRow(enrolment.id)).completedAt).toEqual(second.attempt.completedAt);
  });
});

describe('a link that needs confirming, or a video', () => {
  it.each([
    ['a link', {}],
    ['a video', VIDEO_CONTENT],
  ])('is not completed by launching %s', async (_, content) => {
    const enrolment = await seedEnrolment(t.db, org, content);
    const { attempt } = await launched(enrolment);
    expect(attempt.completedAt).toBeNull();
    expect((await enrolmentRow(enrolment.id)).completedAt).toBeNull();
  });
});

describe('launching is refused, and no attempt is written', () => {
  it('for a person who is not enrolled', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    const userId = await seedPerson(t.db, org, { status: 'active' });
    expect(await launch({ ...enrolment, userId })).toEqual({ status: 'not_enrolled' });
    expect(await attemptsOf(enrolment.id)).toEqual([]);
  });

  it('for a person whose enrolment was removed', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    await removeEnrolment(t.db, enrolment);
    expect(await launch(enrolment)).toEqual({ status: 'not_enrolled' });
    expect(await attemptsOf(enrolment.id)).toEqual([]);
  });

  it('for a course that is not published', async () => {
    const enrolment = await seedEnrolment(t.db, org, { published: false });
    expect(await launch(enrolment)).toEqual({ status: 'not_published' });
    expect(await attemptsOf(enrolment.id)).toEqual([]);
  });

  it('for a person who is not enrolled in an unpublished course, without saying it exists unpublished', async () => {
    const courseId = await seedCourse(t.db, org, { published: false });
    const userId = await seedPerson(t.db, org, { status: 'active' });
    expect(await launch({ organisationId: org, userId, courseId })).toEqual({
      status: 'not_enrolled',
    });
  });

  it('for a deactivated person', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    await t.db
      .update(users)
      .set({ status: 'deactivated', deactivatedAt: new Date() })
      .where(eq(users.id, enrolment.userId));
    expect(await launch(enrolment)).toEqual({ status: 'deactivated' });
    expect(await attemptsOf(enrolment.id)).toEqual([]);
  });

  it('for a course of another organisation, as if it did not exist', async () => {
    const theirs = await seedEnrolment(t.db, other);
    const userId = await seedPerson(t.db, org, { status: 'active' });
    const result = await launch({ organisationId: org, userId, courseId: theirs.courseId });
    expect(result).toEqual({ status: 'not_found' });
  });

  it('for an enrolment of another organisation reached with the wrong organisation', async () => {
    const theirs = await seedEnrolment(t.db, other);
    expect(await launch({ ...theirs, organisationId: org })).toEqual({ status: 'not_found' });
    expect(await attemptsOf(theirs.id)).toEqual([]);
  });
});

describe('a launch and a change of the course at the same moment', () => {
  it('answer the course the attempt was written against, never one changed in between', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    const held = heldAfterFirstCall(t.db);

    const launching = launchCourse(held.db, enrolment);
    const changing = Promise.race([held.holding, launching]).then(() =>
      updateCourse(t.db, unnamed(org), enrolment.courseId, {
        content: { kind: 'link', contentUrl: LINK_URL, completionRule: 'on_open' },
      }),
    );
    await changing;
    held.release();
    const result = await launching;

    if (result.status !== 'launched') {
      throw new Error(`launch was refused: ${result.status}`);
    }
    const opened = result.course.completionRule === 'on_open';
    expect(result.attempt.completedAt !== null).toBe(opened);
  });
});

describe('the place a launch resumes from', () => {
  it('is never past the end of the video, also after the author shortens it', async () => {
    const enrolment = await seedEnrolment(t.db, org, { ...VIDEO_CONTENT, durationSeconds: 600 });
    const first = await launched(enrolment);
    await ageAttempt(t.db, first.attempt.id, 60);
    await reportProgress(t.db, {
      ...enrolment,
      attemptId: first.attempt.id,
      launchId: first.launchId,
      watchedSeconds: 60,
      positionSeconds: 500,
    });
    await updateCourse(t.db, unnamed(org), enrolment.courseId, {
      content: {
        kind: 'video',
        contentUrl: VIDEO_CONTENT.contentUrl,
        completionRule: 'watched_share',
        completionPercent: 90,
        durationSeconds: 120,
      },
    });

    const again = await launched(enrolment);

    expect(again.attempt.positionSeconds).toBe(120);
  });
});
