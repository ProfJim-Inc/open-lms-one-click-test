import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LearningPath, MyCourseList, PathList } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedCourse, seedOrganisation } from '@open-lms/db/testing';
import { errorOf, pathCalls, toPerson, UNKNOWN } from '../../__tests__/learning-paths.js';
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

const titlesOf = (res: { body: unknown }) =>
  LearningPath.parse(res.body).courses.map((course) => course.title);

describe('building a learning path', () => {
  it('lets an author make one, put courses in order, rename it and read it back', async () => {
    const author = await w.actor(['author']);
    const [safety, privacy] = [await to.course('Safety'), await to.course('Privacy')];
    const made = await author.call('post', '/learning-paths', { title: '  Compliance 2027 ' });
    expect(made.status).toBe(201);
    const { id } = LearningPath.parse(made.body);

    const put = await author.call('put', `/learning-paths/${id}/courses`, {
      courseIds: [privacy, safety],
    });
    const renamed = await author.call('patch', `/learning-paths/${id}`, {
      title: 'Compliance',
      description: 'Once a year',
    });

    expect(put.status).toBe(200);
    expect(titlesOf(put)).toEqual(['Privacy', 'Safety']);
    expect(renamed.status).toBe(200);
    const read = await author.call('get', `/learning-paths/${id}`);
    expect(LearningPath.parse(read.body)).toMatchObject({
      title: 'Compliance',
      description: 'Once a year',
      courseCount: 2,
      courses: [{ id: privacy }, { id: safety }],
    });
  });

  it('lists the paths of the organisation page by page, and finds one by its title', async () => {
    const author = await w.actor(['author'], await seedOrganisation(w.db));
    for (const title of ['beta', 'Alpha', 'Gamma']) {
      await author.call('post', '/learning-paths', { title });
    }
    const first = PathList.parse((await author.call('get', '/learning-paths?limit=2')).body);
    const second = await author.call('get', `/learning-paths?limit=2&cursor=${first.nextCursor}`);
    const found = await author.call('get', '/learning-paths?search=GAM');

    expect(first.items.map((path) => path.title)).toEqual(['Alpha', 'beta']);
    expect(PathList.parse(second.body)).toMatchObject({
      items: [{ title: 'Gamma' }],
      nextCursor: null,
    });
    expect(PathList.parse(found.body).items.map((path) => path.title)).toEqual(['Gamma']);
  });

  it('answers 404 for a path or a course of another organisation, and changes nothing', async () => {
    const other = await w.actor(['admin'], w.otherOrg);
    const mine = await to.course('Mine');
    const theirs = await seedCourse(w.db, w.otherOrg, { title: 'Theirs' });
    const id = await to.path([mine]);

    for (const res of [
      await other.call('get', `/learning-paths/${id}`),
      await other.call('patch', `/learning-paths/${id}`, { title: 'Taken' }),
      await other.call('delete', `/learning-paths/${id}`),
      await other.call('put', `/learning-paths/${id}/courses`, { courseIds: [] }),
      await admin.call('put', `/learning-paths/${id}/courses`, { courseIds: [mine, theirs] }),
      await admin.call('put', `/learning-paths/${id}/courses`, { courseIds: [UNKNOWN] }),
    ]) {
      expect([res.status, errorOf(res).code]).toEqual([404, 'not_found']);
    }
    const read = await admin.call('get', `/learning-paths/${id}`);
    expect(LearningPath.parse(read.body).title).toBe('Compliance 2027');
    expect(titlesOf(read)).toEqual(['Mine']);
  });

  it('refuses the same course twice', async () => {
    const course = await to.course('Once');
    const res = await admin.call('put', `/learning-paths/${await to.path()}/courses`, {
      courseIds: [course, course],
    });
    expect([res.status, errorOf(res).code]).toEqual([400, 'validation_failed']);
  });

  it('deletes a path given to nobody, and keeps one that is given', async () => {
    const [free, given] = [await to.path(), await to.path()];
    await to.give(given, toPerson((await w.actor()).id));

    expect((await admin.call('delete', `/learning-paths/${free}`)).status).toBe(204);
    expect((await admin.call('get', `/learning-paths/${free}`)).status).toBe(404);
    const refused = await admin.call('delete', `/learning-paths/${given}`);
    expect([refused.status, errorOf(refused).code]).toEqual([409, 'conflict']);
    expect((await admin.call('get', `/learning-paths/${given}`)).status).toBe(200);
  });
});

describe('changing the courses of a path people are on', () => {
  it('is refused to an author, who may not enrol people, and nothing changes', async () => {
    const author = await w.actor(['author']);
    const [first, second] = [await to.course('First'), await to.course('Second')];
    const id = await to.path([first]);
    await to.give(id, toPerson((await w.actor()).id));

    const res = await author.call('put', `/learning-paths/${id}/courses`, {
      courseIds: [first, second],
    });

    expect([res.status, errorOf(res).code]).toEqual([403, 'forbidden']);
    expect(titlesOf(await author.call('get', `/learning-paths/${id}`))).toEqual(['First']);
  });

  it('enrols them in a course that comes in, and takes the one that leaves', async () => {
    const learner = await w.actor();
    const [going, coming] = [await to.course('Going'), await to.course('Coming')];
    const id = await to.path([going]);
    await to.give(id, toPerson(learner.id));

    await admin.call('put', `/learning-paths/${id}/courses`, { courseIds: [coming] });

    const mine = await learner.call('get', '/me/courses');
    expect(MyCourseList.parse(mine.body).items.map(({ course }) => course.title)).toEqual([
      'Coming',
    ]);
  });

  it('says a course came with a path when someone tries to take it by hand', async () => {
    const learner = await w.actor();
    const course = await to.course('Held');
    await to.give(await to.path([course]), toPerson(learner.id));

    const res = await admin.call('delete', `/courses/${course}/enrolments/${learner.id}`);

    expect([res.status, errorOf(res).code]).toEqual([409, 'conflict']);
    expect(errorOf(res).message).toMatch(/learning path/i);
  });
});

it('records who changed a path, with no title but the one it was deleted with', async () => {
  const id = await to.path([await to.course('Audited')], 'Secret title');
  await admin.call('patch', `/learning-paths/${id}`, { title: 'Another secret' });
  await admin.call('delete', `/learning-paths/${id}`);

  const { auditEvents } = schema;
  const rows = await w.db.select().from(auditEvents).where(eq(auditEvents.targetId, id));

  expect(rows.map((row) => row.action).sort()).toEqual([
    'learning_path.courses_set',
    'learning_path.created',
    'learning_path.deleted',
    'learning_path.updated',
  ]);
  expect(JSON.stringify(rows)).toContain(admin.id);
  const deletion = rows.find((row) => row.action === 'learning_path.deleted');
  expect(deletion?.details).toEqual({ name: 'Another secret' });
  expect(JSON.stringify(rows.filter((row) => row !== deletion))).not.toMatch(/secret/i);
});
