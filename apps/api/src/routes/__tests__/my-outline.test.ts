import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AttemptProgress,
  ErrorBody,
  ItemLaunchResponse,
  MyCourse,
  MyOutline,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import {
  finishedAt,
  hideItem,
  type InModules,
  seedCourse,
  seedInModules,
  stored,
  VIDEO_ITEM,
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

const codeOf = (res: { status: number; body: unknown }) => [
  res.status,
  ErrorBody.parse(res.body).error.code,
];

interface Learning {
  learner: Actor;
  course: InModules;
  enrolmentId: string;
}

async function learning(items: Parameters<typeof seedInModules>[2]): Promise<Learning> {
  const course = await seedInModules(w.db, w.org, items);
  const learner = await w.actor();
  return { learner, course, enrolmentId: await enrol(learner, course.courseId) };
}

async function enrol(learner: Actor, courseId: string): Promise<string> {
  const [{ id }] = await w.db
    .insert(schema.enrolments)
    .values({ organisationId: learner.organisationId, userId: learner.id, courseId })
    .returning();
  return id;
}

const outline = ({ learner, course }: Learning, as = learner) =>
  as.call('get', `/me/courses/${course.courseId}/outline`);
const launch = ({ learner, course }: Learning, itemId: string, as = learner) =>
  as.call('post', `/me/courses/${course.courseId}/items/${itemId}/launch`);

describe('GET /me/courses/:courseId/outline', () => {
  it('says what the course is made of, without an address and without starting it', async () => {
    const l = await learning([{ title: 'Read' }, { ...VIDEO_ITEM, title: 'Watch' }]);

    const res = await outline(l);

    expect(res.status).toBe(200);
    expect(MyOutline.parse(res.body)).toMatchObject({
      courseId: l.course.courseId,
      state: 'not_started',
      attempt: null,
      itemCounts: { total: 2, completed: 0 },
      modules: [
        {
          items: [
            { title: 'Read', state: 'not_started', completion: { rule: 'on_confirm' } },
            { title: 'Watch', completion: { rule: 'watched_share', percent: 90 } },
          ],
        },
      ],
    });
    expect(JSON.stringify(res.body)).not.toContain('https://');
    expect(await stored.attemptsOf(w.db, l.enrolmentId)).toEqual([]);
  });

  it("answers 404 for another organisation's course and 403 to someone not enrolled", async () => {
    const l = await learning([{}]);
    const outsider = await w.actor([], w.otherOrg);

    expect(codeOf(await outline(l, outsider))).toEqual([404, 'not_found']);
    expect(codeOf(await outline(l, await w.actor()))).toEqual([403, 'not_enrolled']);
  });
});

describe('POST /me/courses/:courseId/items/:itemId/launch', () => {
  it('opens an item, whose attempt takes the reports; the last one finishes the course', async () => {
    const l = await learning([{ title: 'First' }, { title: 'Second' }]);
    const [first, second] = l.course.items;

    for (const [itemId, title, done] of [
      [first, 'First', false],
      [second, 'Second', true],
    ] as const) {
      const res = await launch(l, itemId);
      expect(res.status).toBe(200);
      const opened = ItemLaunchResponse.parse(res.body);
      expect(opened).toMatchObject({
        item: { id: itemId, title },
        course: { id: l.course.courseId },
        content: { kind: 'link', url: 'https://example.test/guide' },
      });
      const { attemptId } = opened.attempt;
      const confirmed = await l.learner.call('post', `/me/attempts/${attemptId}/complete`);
      expect(AttemptProgress.parse(confirmed.body)).toMatchObject({ attemptId, progress: 1 });
      expect((await finishedAt(w.db, l.enrolmentId)) !== null).toBe(done);
    }

    const course = await l.learner.call('get', `/me/courses/${l.course.courseId}`);
    expect(MyCourse.parse(course.body)).toMatchObject({
      state: 'completed',
      course: { kind: null },
      itemCounts: { total: 2, completed: 2 },
      attempt: { progress: 1 },
    });
  });

  it("answers 404 for another organisation's course, and starts nothing", async () => {
    const l = await learning([{}]);
    const outsider = await w.actor([], w.otherOrg);
    const own = await seedInModules(w.db, w.otherOrg, [{}]);
    await enrol(outsider, own.courseId);
    const [itemId] = l.course.items;

    expect(codeOf(await launch(l, itemId, outsider))).toEqual([404, 'not_found']);
    // Enrolled in a course of their own, with an item of ours.
    const mixed = await outsider.call('post', `/me/courses/${own.courseId}/items/${itemId}/launch`);
    expect(codeOf(mixed)).toEqual([404, 'not_found']);
    expect(await stored.attemptsOf(w.db, l.enrolmentId)).toEqual([]);
  });

  it('answers 404 for an item that is not there or was removed, and 403 to a stranger', async () => {
    const l = await learning([{}, {}]);
    await hideItem(w.db, l.course.items[0]);

    expect(codeOf(await launch(l, MISSING))).toEqual([404, 'not_found']);
    expect(codeOf(await launch(l, l.course.items[0]))).toEqual([404, 'not_found']);
    const stranger = await w.actor();
    expect(codeOf(await launch(l, l.course.items[1], stranger))).toEqual([403, 'not_enrolled']);
  });

  it('takes the course for the item of a course that was never divided', async () => {
    const learner = await w.actor();
    const courseId = await seedCourse(w.db, w.org, { title: 'Fire safety' });
    await enrol(learner, courseId);

    const read = await learner.call('get', `/me/courses/${courseId}/outline`);
    expect(MyOutline.parse(read.body).modules).toMatchObject([
      { id: courseId, title: null, items: [{ id: courseId, title: 'Fire safety' }] },
    ]);
    const res = await learner.call('post', `/me/courses/${courseId}/items/${courseId}/launch`);
    expect(ItemLaunchResponse.parse(res.body).item).toEqual({ id: courseId, title: 'Fire safety' });
  });
});

describe('a course made of modules', () => {
  it('is not launched as a whole', async () => {
    const l = await learning([{}]);
    const res = await l.learner.call('post', `/me/courses/${l.course.courseId}/launch`);
    expect(codeOf(res)).toEqual([409, 'conflict']);
    expect(await stored.attemptsOf(w.db, l.enrolmentId)).toEqual([]);
  });
});
