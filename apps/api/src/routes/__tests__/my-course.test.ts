import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, LaunchResponse, MyCourse, MyCourseList } from '@open-lms/contracts';
import { removeEnrolment, schema, setPublished } from '@open-lms/db';
import {
  ageAttempt,
  deactivate,
  seedCourse,
  stored,
  VIDEO_CONTENT,
  unnamed,
} from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const MISSING = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a99';

let w: World;

beforeAll(async () => {
  w = await openWorld();
});

afterAll(async () => {
  await w.close();
});

const codeOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error.code;

interface Enrolled {
  learner: Actor;
  courseId: string;
  enrolmentId: string;
}

async function enrolled(course = {}, organisationId = w.org): Promise<Enrolled> {
  const learner = await w.actor([], organisationId);
  const courseId = await seedCourse(w.db, organisationId, course);
  const [{ id }] = await w.db
    .insert(schema.enrolments)
    .values({ organisationId, userId: learner.id, courseId })
    .returning();
  return { learner, courseId, enrolmentId: id };
}

const read = (e: Enrolled, as: Actor = e.learner) => as.call('get', `/me/courses/${e.courseId}`);

async function launch(e: Enrolled): Promise<string> {
  return (await launchWithId(e)).attempt.attemptId;
}

async function launchWithId(e: Enrolled) {
  const res = await e.learner.call('post', `/me/courses/${e.courseId}/launch`);
  return LaunchResponse.parse(res.body);
}

describe('GET /me/courses/:courseId', () => {
  it('shows a link before I open it: its site, how it completes, and not its address', async () => {
    const e = await enrolled({ title: 'Handbook', contentUrl: 'https://docs.example.test/a/b' });

    const res = await read(e);

    expect(res.status).toBe(200);
    expect(MyCourse.parse(res.body)).toMatchObject({
      enrolmentId: e.enrolmentId,
      state: 'not_started',
      available: true,
      completedAt: null,
      attempt: null,
      course: {
        id: e.courseId,
        title: 'Handbook',
        kind: 'link',
        linkHost: 'docs.example.test',
        completion: { rule: 'on_confirm' },
      },
    });
    expect(JSON.stringify(res.body)).not.toContain('a/b');
  });

  it('shows a video by its length and the share to watch, and not its address', async () => {
    const e = await enrolled(VIDEO_CONTENT);

    const res = await read(e);

    expect(MyCourse.parse(res.body).course).toMatchObject({
      kind: 'video',
      durationSeconds: 600,
      linkHost: null,
      completion: { rule: 'watched_share', percent: 90 },
    });
    expect(JSON.stringify(res.body)).not.toContain('video.mp4');
  });

  it('is the same row as in my list', async () => {
    const e = await enrolled(VIDEO_CONTENT);
    await launch(e);

    const one = await read(e);
    const list = await e.learner.call('get', '/me/courses');

    expect(MyCourseList.parse(list.body).items).toEqual([MyCourse.parse(one.body)]);
  });

  it('says in progress with how far, then completed with when', async () => {
    const e = await enrolled({ ...VIDEO_CONTENT, durationSeconds: 100 });
    const { attempt, launchId } = await launchWithId(e);
    const attemptId = attempt.attemptId;
    const report = async (watchedSeconds: number) => {
      await ageAttempt(w.db, attemptId, 50);
      const body = { launchId, watchedSeconds, positionSeconds: watchedSeconds };
      await e.learner.call('post', `/me/attempts/${attemptId}/progress`, body);
    };

    await report(50);
    const during = MyCourse.parse((await read(e)).body);
    await report(100);
    const after = MyCourse.parse((await read(e)).body);

    expect(during).toMatchObject({ state: 'in_progress', completedAt: null });
    expect(during.attempt?.progress).toBe(0.5);
    expect(after.state).toBe('completed');
    expect(after.completedAt).toEqual(after.attempt?.completedAt);
    expect(after.completedAt).not.toBeNull();
  });

  it('does not complete a link that completes on open: launching it does', async () => {
    const e = await enrolled({ completionRule: 'on_open' });

    const before = MyCourse.parse((await read(e)).body);
    const attemptsAfterRead = await stored.attemptsOf(w.db, e.enrolmentId);
    await launch(e);
    const after = MyCourse.parse((await read(e)).body);

    expect(before).toMatchObject({ state: 'not_started', completedAt: null, attempt: null });
    expect(before.course.completion).toEqual({ rule: 'on_open' });
    expect(attemptsAfterRead).toEqual([]);
    expect(after.state).toBe('completed');
    expect(after.completedAt).not.toBeNull();
  });

  it('changes no row, however often it is called', async () => {
    const started = await enrolled(VIDEO_CONTENT);
    await launch(started);
    const untouched = await enrolled({ completionRule: 'on_open' });
    const before = await stored.everything(w.db);

    for (let i = 0; i < 3; i += 1) {
      expect((await read(started)).status).toBe(200);
      expect((await read(untouched)).status).toBe(200);
    }

    expect(await stored.everything(w.db)).toEqual(before);
  });

  it('still shows a course I completed after it is unpublished, as my list does', async () => {
    const e = await enrolled();
    const attemptId = await launch(e);
    await e.learner.call('post', `/me/attempts/${attemptId}/complete`);
    await setPublished(w.db, unnamed(w.org), e.courseId, false);

    const one = await read(e);
    const list = await e.learner.call('get', '/me/courses');
    const relaunch = await e.learner.call('post', `/me/courses/${e.courseId}/launch`);

    expect(one.status).toBe(200);
    expect(MyCourse.parse(one.body)).toMatchObject({ state: 'completed', available: false });
    expect(list.body.items).toEqual([one.body]);
    expect(codeOf(relaunch)).toBe('course_not_published');
  });
});

describe('a course from before courses had content, that I completed', () => {
  it('is read and listed alike, as completed and not openable', async () => {
    const e = await enrolled({
      kind: null,
      contentUrl: null,
      completionRule: null,
      published: false,
    });
    await w.db
      .update(schema.enrolments)
      .set({ completedAt: new Date('2025-01-02T03:04:05Z') })
      .where(eq(schema.enrolments.id, e.enrolmentId));

    const one = await read(e);
    const list = await e.learner.call('get', '/me/courses');
    const opened = await e.learner.call('post', `/me/courses/${e.courseId}/launch`);

    expect(one.status).toBe(200);
    expect(MyCourse.parse(one.body)).toMatchObject({
      state: 'completed',
      available: false,
      completedAt: '2025-01-02T03:04:05.000Z',
      course: { kind: null, completion: null, linkHost: null },
    });
    expect(MyCourseList.parse(list.body).items).toEqual([one.body]);
    expect(codeOf(opened)).toBe('course_not_published');
  });
});

describe('GET /me/courses/:courseId is refused', () => {
  it('with 403 when I am not enrolled in a course of my organisation', async () => {
    const courseId = await seedCourse(w.db, w.org);
    const res = await (await w.actor()).call('get', `/me/courses/${courseId}`);
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('not_enrolled');
  });

  it('with 403 for another learner’s enrolment, showing nothing of theirs', async () => {
    const theirs = await enrolled();
    await launch(theirs);
    const res = await read(theirs, await w.actor());
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('not_enrolled');
    expect(JSON.stringify(res.body)).not.toContain(theirs.enrolmentId);
  });

  it('with 403 once my enrolment is removed', async () => {
    const e = await enrolled();
    await removeEnrolment(w.db, {
      organisationId: w.org,
      userId: e.learner.id,
      courseId: e.courseId,
    });
    const res = await read(e);
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('not_enrolled');
  });

  it('with 409 once the course is unpublished and I had not completed it', async () => {
    const e = await enrolled();
    await launch(e);
    await setPublished(w.db, unnamed(w.org), e.courseId, false);
    const res = await read(e);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('course_not_published');
  });

  it('with 404 for a course that does not exist or was deleted', async () => {
    const res = await (await w.actor()).call('get', `/me/courses/${MISSING}`);
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('not_found');
  });

  it('with 404 for a course of another organisation, enrolled there or not', async () => {
    const theirs = await enrolled({}, w.otherOrg);
    const res = await read(theirs, await w.actor());
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('not_found');
  });

  it('with 403 for a deactivated person', async () => {
    const e = await enrolled();
    await deactivate(w.db, e.learner.id);
    const res = await read(e);
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('deactivated');
  });

  it('with 400 for an id that is not one', async () => {
    const res = await (await w.actor()).call('get', '/me/courses/not-an-id');
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('validation_failed');
  });
});
