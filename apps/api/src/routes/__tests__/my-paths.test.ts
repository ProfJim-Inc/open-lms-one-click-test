import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Course,
  CourseModules,
  ItemLaunchResponse,
  MyPathDetail,
  MyPaths,
} from '@open-lms/contracts';
import { errorOf, PAST, pathCalls, toPerson, UNKNOWN } from '../../__tests__/learning-paths.js';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let w: World;
let admin: Actor;
let to: ReturnType<typeof pathCalls>;

beforeAll(async () => {
  w = await openWorld();
  admin = await w.actor(['admin']);
  to = pathCalls(w, admin);
});

afterAll(async () => {
  await w.close();
});

describe('GET /me/learning-paths', () => {
  it('shows my paths, the soonest due first, with the next course and what is late', async () => {
    const learner = await w.actor();
    const [done, next] = [await to.course('Done'), await to.course('Next')];
    const late = await to.path([done, next], 'Late');
    const open = await to.path([next], 'Open');
    await to.give(open, toPerson(learner.id));
    await to.letDuePass(await to.give(late, toPerson(learner.id)));
    await to.complete(learner.id, done);

    const res = await learner.call('get', '/me/learning-paths');

    expect(res.status).toBe(200);
    expect(MyPaths.parse(res.body).items).toMatchObject([
      {
        id: late,
        dueAt: PAST.toISOString(),
        overdue: true,
        completedCourses: 1,
        totalCourses: 2,
        nextCourse: { id: next, title: 'Next' },
        completedAt: null,
      },
      { id: open, dueAt: null, overdue: false, completedCourses: 0 },
    ]);
  });

  it('pages through paths with and without a due date, each once', async () => {
    const learner = await w.actor();
    const course = await to.course('Safety');
    const ids: string[] = [];
    for (const due of [{ kind: 'relative', days: 5 }, { kind: 'none' }, { kind: 'none' }]) {
      const path = await to.path([course]);
      await to.give(path, toPerson(learner.id), due);
      ids.push(path);
    }
    const seen: string[] = [];
    let rest: string | null = '';
    while (rest !== null) {
      const res = await learner.call('get', `/me/learning-paths?limit=1${rest}`);
      const page = MyPaths.parse(res.body);
      seen.push(...page.items.map((path) => path.id));
      rest = page.nextCursor === null ? null : `&cursor=${page.nextCursor}`;
    }
    expect(seen[0]).toBe(ids[0]);
    expect([...seen].sort()).toEqual([...ids].sort());
  });

  it.each(['now()', '-infinity', '2026-13-40T00:00:00.000000Z'])(
    'refuses a cursor made up with the due date %s',
    async (due) => {
      const forged = Buffer.from(JSON.stringify({ due, id: UNKNOWN })).toString('base64url');
      const res = await (await w.actor()).call('get', `/me/learning-paths?cursor=${forged}`);
      expect([res.status, errorOf(res).code]).toEqual([400, 'validation_failed']);
    },
  );
});

describe('GET /me/learning-paths/:pathId', () => {
  it('lists the published courses in order, with when I completed each', async () => {
    const learner = await w.actor();
    const [first, second] = [await to.course('First'), await to.course('Second')];
    const draft = await to.course('Draft', false);
    const path = await to.path([second, draft, first]);
    await to.give(path, toPerson(learner.id));
    await to.complete(learner.id, first);

    const res = await learner.call('get', `/me/learning-paths/${path}`);

    expect(MyPathDetail.parse(res.body)).toMatchObject({
      totalCourses: 2,
      nextCourse: { id: second },
      courses: [
        { id: second, completedAt: null },
        { id: first, completedAt: PAST.toISOString() },
      ],
    });
  });

  it('answers 404 for a path with only drafts, which the list leaves out too', async () => {
    const learner = await w.actor();
    const path = await to.path([await to.course('Draft', false)]);
    await to.give(path, toPerson(learner.id));

    const one = await learner.call('get', `/me/learning-paths/${path}`);
    const all = await learner.call('get', '/me/learning-paths');

    expect([one.status, errorOf(one).code]).toEqual([404, 'not_found']);
    expect(MyPaths.parse(all.body).items).toEqual([]);
  });

  it('answers 404 for a path that is not mine, even to an admin', async () => {
    const path = await to.path([await to.course('Safety')]);
    await to.give(path, toPerson((await w.actor()).id));
    const res = await admin.call('get', `/me/learning-paths/${path}`);
    expect([res.status, errorOf(res).code]).toEqual([404, 'not_found']);
  });
});

describe('a path with a course made of modules', () => {
  const LINK = { kind: 'link', url: 'https://example.test/page', completionRule: 'on_confirm' };
  const page = (title: string) => ({ title, content: LINK });

  it('counts the course after its last item, and not again when it gets one more', async () => {
    const author = await w.actor(['author']);
    const learner = await w.actor();
    const course = Course.parse(
      (await author.call('post', '/courses', { title: 'Safety' })).body,
    ).id;
    const save = async (revision: number, modules: object[]) =>
      CourseModules.parse(
        (await author.call('put', `/courses/${course}/modules`, { revision, modules })).body,
      );
    const saved = await save(0, [
      { title: 'Start', items: [page('Read')] },
      { title: 'More', items: [page('Think')] },
    ]);
    await author.call('post', `/courses/${course}/publish`);
    const path = await to.path([course]);
    await to.letDuePass(await to.give(path, toPerson(learner.id)));
    const mine = async () =>
      MyPathDetail.parse((await learner.call('get', `/me/learning-paths/${path}`)).body);
    const finish = async (itemId: string) => {
      const opened = await learner.call('post', `/me/courses/${course}/items/${itemId}/launch`);
      const { attempt } = ItemLaunchResponse.parse(opened.body);
      const done = await learner.call('post', `/me/attempts/${attempt.attemptId}/complete`);
      expect([opened.status, done.status]).toEqual([200, 200]);
    };
    const [first, last] = saved.modules.map((module) => module.items[0].id);

    await finish(first);
    expect(await mine()).toMatchObject({ completedCourses: 0, overdue: true });
    await finish(last);
    const done = await mine();
    expect(done).toMatchObject({ completedCourses: 1, overdue: false, nextCourse: null });

    const kept = saved.modules.map(({ id, title, items }) => ({
      id,
      title,
      items: items.map((item) => ({ id: item.id, title: item.title })),
    }));
    const more = await save(saved.revision, [...kept, { title: 'New', items: [page('Added')] }]);
    expect(more.modules).toHaveLength(3);
    expect(await mine()).toEqual(done);
  });
});
