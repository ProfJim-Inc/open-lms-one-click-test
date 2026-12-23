import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseProgress, ReportCourseList } from '@open-lms/contracts';
import { removeEnrolment, schema } from '@open-lms/db';
import { seedCourse, seedEnrolment, seedOrganisation } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let w: World;
let manager: Actor;

beforeAll(async () => {
  w = await openWorld();
  manager = await w.actor(['manager']);
});

afterAll(async () => {
  await w.close();
});

describe('GET /progress/courses', () => {
  it('lets a manager find the organisation’s courses, and no other organisation’s', async () => {
    const org = await seedOrganisation(w.db);
    const theirManager = await w.actor(['manager'], org);
    await seedCourse(w.db, org, { title: 'Theirs' });
    await seedCourse(w.db, w.org, { title: 'Ours' });

    const res = await theirManager.call('get', '/progress/courses');

    expect(res.status).toBe(200);
    expect(ReportCourseList.parse(res.body).items.map((c) => c.title)).toEqual(['Theirs']);
  });

  it('names each course without what its author edits', async () => {
    const org = await seedOrganisation(w.db);
    const manager = await w.actor(['manager'], org);
    const id = await seedCourse(w.db, org, { title: 'Plain', description: 'For authors' });

    const res = await manager.call('get', '/progress/courses');

    expect(res.body.items).toEqual([
      { id, title: 'Plain', published: true, learners: 0, completed: 0 },
    ]);
  });

  it('gives each course its own learners and completions', async () => {
    const org = await seedOrganisation(w.db);
    const manager = await w.actor(['manager'], org);
    const done = await seedEnrolment(w.db, org, { title: 'Done' });
    await seedEnrolment(w.db, org, { title: 'Open' });
    await w.db
      .update(schema.enrolments)
      .set({ completedAt: new Date() })
      .where(eq(schema.enrolments.id, done.id));

    const res = await manager.call('get', '/progress/courses');

    const counts = ReportCourseList.parse(res.body).items.map((c) => [
      c.title,
      c.learners,
      c.completed,
    ]);
    expect(counts).toHaveLength(2);
    expect(counts).toEqual(
      expect.arrayContaining([
        ['Done', 1, 1],
        ['Open', 1, 0],
      ]),
    );
  });
});

describe('GET /progress/courses/:courseId/learners', () => {
  const path = (courseId: string, query = '') => `/progress/courses/${courseId}/learners${query}`;

  async function courseWithLearners(count: number) {
    const courseId = await seedCourse(w.db, w.org, { completionRule: 'on_open' });
    const learners: Actor[] = [];
    for (let i = 0; i < count; i += 1) {
      const learner = await w.actor();
      await w.db.insert(schema.enrolments).values({
        organisationId: w.org,
        userId: learner.id,
        courseId,
        createdAt: new Date(2026, 0, 1 + i),
      });
      learners.push(learner);
    }
    return { courseId, learners };
  }

  it('lists the course’s learners with their progress, without the email of someone with a name', async () => {
    const { courseId, learners } = await courseWithLearners(2);
    const ids = learners.map((learner) => learner.id);
    await w.db
      .update(schema.users)
      .set({ displayName: 'Ada' })
      .where(inArray(schema.users.id, ids));
    await learners[1].call('post', `/me/courses/${courseId}/launch`);

    const res = await manager.call('get', path(courseId));

    expect(res.status).toBe(200);
    const page = CourseProgress.parse(res.body);
    expect(page.items.map((item) => item.userId)).toEqual(learners.map((l) => l.id));
    expect(page.items[0]).toMatchObject({ attempt: null, completedAt: null, removedAt: null });
    expect(page.items[1].attempt).toMatchObject({ progress: 1 });
    expect(page.items[1].completedAt).not.toBeNull();
    expect(JSON.stringify(res.body)).not.toContain('@');
  });

  it('pages with the cursor it hands out', async () => {
    const { courseId, learners } = await courseWithLearners(3);
    const first = await manager.call('get', path(courseId, '?limit=2'));
    const second = await manager.call(
      'get',
      path(courseId, `?limit=2&cursor=${first.body.nextCursor}`),
    );
    const seen = [...first.body.items, ...second.body.items].map((item) => item.userId);
    expect(seen).toEqual(learners.map((l) => l.id));
    expect(second.body.nextCursor).toBeNull();
  });

  it('answers 404 for a course of another organisation', async () => {
    const theirs = await seedEnrolment(w.db, w.otherOrg);
    expect((await manager.call('get', path(theirs.courseId))).status).toBe(404);
  });

  it('answers 400 for a page size over 100', async () => {
    const courseId = await seedCourse(w.db, w.org);
    expect((await manager.call('get', path(courseId, '?limit=101'))).status).toBe(400);
  });

  it('keeps a learner whose enrolment was removed', async () => {
    const { courseId, learners } = await courseWithLearners(1);
    await removeEnrolment(w.db, { organisationId: w.org, courseId, userId: learners[0].id });
    const res = await manager.call('get', path(courseId));
    expect(res.body.items[0]).toMatchObject({ userId: learners[0].id });
    expect(res.body.items[0].removedAt).not.toBeNull();
  });
});
