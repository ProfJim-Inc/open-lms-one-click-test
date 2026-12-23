import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Course, CourseList, ErrorBody, MyCourseList } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { COACH_CONTENT, ROLEPLAY_CONTENT, seedCourse, stored } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let w: World;
let author: Actor;

beforeAll(async () => {
  w = await openWorld();
  author = await w.actor(['author']);
});

afterAll(async () => {
  await w.close();
});

const codeOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error.code;

async function enrolled(course: object) {
  const learner = await w.actor();
  const courseId = await seedCourse(w.db, w.org, course);
  const [{ id }] = await w.db
    .insert(schema.enrolments)
    .values({ organisationId: w.org, userId: learner.id, courseId })
    .returning();
  return { learner, courseId, enrolmentId: id };
}

describe('a coach or roleplay course, as its author reads it', () => {
  it.each([
    ['coach', COACH_CONTENT],
    ['roleplay', ROLEPLAY_CONTENT],
  ] as const)('shows a %s with its server address and target id', async (kind, content) => {
    const id = await seedCourse(w.db, w.org, content);

    const res = await author.call('get', `/courses/${id}`);

    expect(res.status).toBe(200);
    expect(Course.parse(res.body).content).toEqual({
      kind,
      url: content.contentUrl,
      targetId: content.launchTargetId,
    });
  });

  it('is found by its kind in the course list', async () => {
    const id = await seedCourse(w.db, w.org, ROLEPLAY_CONTENT);

    const res = await author.call('get', '/courses?kind=roleplay&limit=100');

    expect(CourseList.parse(res.body).items.map((course) => course.id)).toContain(id);
  });

  // Authors get these kinds with their admin screen; until then no request can create one.
  it('cannot be created through the API yet', async () => {
    const content = { kind: 'coach', url: 'https://coach.example.test', targetId: 'coach-7' };

    const res = await author.call('post', '/courses', { title: 'Coach', content });

    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('validation_failed');
  });
});

describe('a coach course, as its learner meets it', () => {
  it('is listed with its kind and that a reported result completes it', async () => {
    const { learner, courseId } = await enrolled(COACH_CONTENT);

    const res = await learner.call('get', '/me/courses');

    expect(res.status).toBe(200);
    expect(MyCourseList.parse(res.body).items[0].course).toMatchObject({
      id: courseId,
      kind: 'coach',
      linkHost: null,
      completion: { rule: 'on_result' },
    });
  });

  it('is not opened by the launch that plays links and videos, and starts no attempt', async () => {
    const { learner, courseId, enrolmentId } = await enrolled(COACH_CONTENT);

    const res = await learner.call('post', `/me/courses/${courseId}/launch`);

    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('conflict');
    expect(await stored.attemptsOf(w.db, enrolmentId)).toEqual([]);
  });
});
