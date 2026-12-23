import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseProgress, ErrorBody, PersonCourseList, ReportCourseList } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import {
  commitCounting,
  launchScorm,
  seedCourse,
  seedPerson,
  seedScormPackage,
} from '@open-lms/db/testing';
import {
  openWorld,
  place,
  seedTree,
  type Caller,
  type Tree,
  type World,
} from '../../__tests__/org-tree-world.js';

let w: World;
let tree: Tree;
/** Holds manager over Sales, which has Sales North, Leeds and Sales South below it. */
let manager: Caller;
/** Holds manager over the whole organisation. */
let overall: Caller;
const people: Record<string, string> = {};
const courses: Record<string, string> = {};

async function person(displayName: string, ...unitIds: string[]): Promise<void> {
  people[displayName] = await seedPerson(w.db, tree.org, { displayName, status: 'active' });
  for (const unitId of unitIds) {
    await place(w.db, tree.org, unitId, people[displayName]);
  }
}

const SCORM = { kind: 'scorm', contentUrl: null, completionRule: 'content_reports' } as const;
const DONE = new Date('2026-05-01T10:00:00Z');
type Enrolled = { done?: boolean; removed?: boolean };

async function enrol(name: string, course: string, { done, removed }: Enrolled = {}) {
  await w.db.insert(schema.enrolments).values({
    organisationId: tree.org,
    userId: people[name],
    courseId: courses[course],
    completedAt: done ? DONE : null,
    removedAt: removed ? DONE : null,
  });
}

beforeAll(async () => {
  w = await openWorld();
  tree = await seedTree(w.db);
  manager = await w.signedIn(tree.org);
  await w.giveOver(tree.org, manager.id, tree.sales);
  overall = await w.signedIn(tree.org, 'manager');
  await person('Ada', tree.sales);
  await person('Bo', tree.leeds, tree.south);
  await person('Cy', tree.north);
  await person('Eve', tree.support);
  await person('Flo');
  for (const title of ['Everyone', 'Ours', 'Once ours', 'Theirs', 'Nobody']) {
    courses[title] = await seedCourse(w.db, tree.org, { title });
  }
  courses.Draft = await seedCourse(w.db, tree.org, { title: 'Draft', published: false });
  await enrol('Ada', 'Everyone', { done: true });
  await enrol('Bo', 'Everyone');
  await enrol('Eve', 'Everyone', { done: true });
  await enrol('Flo', 'Everyone', { done: true });
  await enrol('Bo', 'Ours');
  await enrol('Cy', 'Once ours', { removed: true });
  await enrol('Eve', 'Theirs');
  await enrol('Eve', 'Draft');
});

afterAll(async () => {
  await w.close();
});

const get = (path: string, query: Record<string, string> = {}, caller = manager) =>
  w.as(caller).get(path).query(query);

async function countsFor(caller: Caller, query: Record<string, string> = {}) {
  const res = await get('/progress/courses', query, caller);
  expect(res.status).toBe(200);
  const { items } = ReportCourseList.parse(res.body);
  return items.map(({ title, learners, completed }) => [title, learners, completed]);
}

describe('GET /progress/courses for a manager over a unit', () => {
  it('lists the courses their people have, and counts only their people', async () => {
    expect(await countsFor(manager)).toEqual([
      ['Everyone', 2, 1],
      ['Once ours', 0, 0],
      ['Ours', 1, 0],
    ]);
  });

  it('counts everyone for a manager over the whole organisation, as before', async () => {
    expect(await countsFor(overall)).toEqual([
      ['Draft', 1, 0],
      ['Everyone', 4, 3],
      ['Nobody', 0, 0],
      ['Once ours', 0, 0],
      ['Ours', 1, 0],
      ['Theirs', 1, 0],
    ]);
  });

  it('counts only one of their teams when it is asked for, and knows no team of others', async () => {
    expect(await countsFor(manager, { unit: tree.south })).toEqual([
      ['Everyone', 1, 0],
      ['Once ours', 0, 0],
      ['Ours', 1, 0],
    ]);
    expect((await get('/progress/courses', { unit: tree.support })).status).toBe(404);
  });

  it('finds no other course by a search or a filter', async () => {
    expect(await countsFor(manager, { search: 'theirs' })).toEqual([]);
    expect(await countsFor(manager, { published: 'false' })).toEqual([]);
  });

  it('walks only those courses page by page, and says when there are no more', async () => {
    const first = await get('/progress/courses', { limit: '2' });
    const cursor = first.body.nextCursor as string;
    const second = await get('/progress/courses', { limit: '2', cursor });
    const titles = [...first.body.items, ...second.body.items].map(({ title }) => title as string);
    expect(titles).toEqual(['Everyone', 'Once ours', 'Ours']);
    expect(second.body.nextCursor).toBeNull();
  });

  it('gives an empty list to a manager over a unit nobody is in', async () => {
    const other = await seedTree(w.db);
    const lonely = await w.signedIn(other.org);
    await w.giveOver(other.org, lonely.id, other.leeds);
    await seedCourse(w.db, other.org, { title: 'Not theirs' });
    expect(await countsFor(lonely)).toEqual([]);
  });
});

describe('GET /progress/courses/:courseId/learners for a manager over a unit', () => {
  const learners = (course: string, query: Record<string, string> = {}, caller = manager) =>
    get(`/progress/courses/${courses[course]}/learners`, query, caller);
  const namesOf = (body: unknown) =>
    CourseProgress.parse(body).items.map((item) => item.displayName);

  it('names their people once, and nobody else', async () => {
    expect(namesOf((await learners('Everyone')).body).sort()).toEqual(['Ada', 'Bo']);
    expect(namesOf((await learners('Everyone', {}, overall)).body)).toHaveLength(4);
  });

  it('does not show that there are more people through the paging', async () => {
    const first = await learners('Everyone', { limit: '1' });
    const cursor = first.body.nextCursor as string;
    const second = await learners('Everyone', { limit: '1', cursor });
    expect([...namesOf(first.body), ...namesOf(second.body)].sort()).toEqual(['Ada', 'Bo']);
    expect(second.body.nextCursor).toBeNull();
  });

  it.each(['Theirs', 'Nobody', 'Draft'])(
    'answers for the course %s, which nobody in the unit has, as for one that is not there',
    async (course) => {
      const res = await learners(course);
      const unknown = await get(`/progress/courses/${people.Ada}/learners`);
      expect([res.status, unknown.status]).toEqual([404, 404]);
      expect(ErrorBody.parse(res.body).error.message).toBe(
        ErrorBody.parse(unknown.body).error.message,
      );
      expect((await learners(course, {}, overall)).status).toBe(200);
    },
  );
});

describe('GET /progress/people/:id/courses', () => {
  const coursesOf = (name: string, query: Record<string, string> = {}, caller = manager) =>
    get(`/progress/people/${people[name]}/courses`, query, caller);
  const titlesOf = (body: unknown) =>
    PersonCourseList.parse(body).items.map((item) => item.course.title);

  it('says how far one of their people is, in every course', async () => {
    const res = await coursesOf('Ada');
    expect(res.status).toBe(200);
    expect(PersonCourseList.parse(res.body).items).toEqual([
      expect.objectContaining({
        course: { id: courses.Everyone, title: 'Everyone', published: true },
        completedAt: DONE.toISOString(),
        removedAt: null,
        attempt: null,
      }),
    ]);
  });

  it('pages through them, newest first', async () => {
    const first = await coursesOf('Bo', { limit: '1' });
    const cursor = first.body.nextCursor as string;
    const second = await coursesOf('Bo', { limit: '1', cursor });
    expect([...titlesOf(first.body), ...titlesOf(second.body)]).toEqual(['Ours', 'Everyone']);
    expect(second.body.nextCursor).toBeNull();
  });

  it('keeps a course that was taken away, with when', async () => {
    const [item] = PersonCourseList.parse((await coursesOf('Cy')).body).items;
    expect(item).toMatchObject({ removedAt: DONE.toISOString() });
  });

  it.each(['Eve', 'Flo'])('answers 404 for %s, who is in no unit of theirs', async (name) => {
    expect((await coursesOf(name)).status).toBe(404);
    expect((await coursesOf(name, {}, overall)).status).toBe(200);
  });

  it('answers 404 for a person of another organisation', async () => {
    const other = await seedTree(w.db);
    const stranger = await seedPerson(w.db, other.org, { status: 'active' });
    expect((await get(`/progress/people/${stranger}/courses`, {}, overall)).status).toBe(404);
  });

  it('is closed to a creator and to a person with no role', async () => {
    for (const roles of [['author'], []]) {
      const caller = await w.signedIn(tree.org, ...roles);
      expect((await coursesOf('Ada', {}, caller)).status).toBe(403);
    }
  });
});

describe('a person who changes teams', () => {
  it('is gone from the first manager’s progress at once, and in the other’s', async () => {
    const support = await w.signedIn(tree.org);
    await w.giveOver(tree.org, support.id, tree.support);
    await person('Gil', tree.leeds);
    await enrol('Gil', 'Nobody');
    expect((await countsFor(manager)).map(([title]) => title)).toContain('Nobody');

    await w.db
      .update(schema.orgUnitMembers)
      .set({ orgUnitId: tree.support })
      .where(eq(schema.orgUnitMembers.userId, people.Gil));

    expect((await countsFor(manager)).map(([title]) => title)).not.toContain('Nobody');
    expect((await get(`/progress/people/${people.Gil}/courses`)).status).toBe(404);
    expect(await countsFor(support, { search: 'nobody' })).toEqual([['Nobody', 1, 0]]);
  });
});

describe('the scores of a course', () => {
  it('are those of their people, and of nobody else', async () => {
    courses.Scored = await seedCourse(w.db, tree.org, { title: 'Scored', ...SCORM });
    await seedScormPackage(w.db, tree.org, courses.Scored);
    for (const [name, unitId, scoreScaled] of [
      ['Hal', tree.leeds, 0.9],
      ['Ida', tree.support, 0.4],
    ] as const) {
      await person(name, unitId);
      await enrol(name, 'Scored');
      const who = { id: '', organisationId: tree.org, userId: people[name] };
      const played = await launchScorm(w.db, { ...who, courseId: courses.Scored });
      await commitCounting(w.db, played.tokenHash, {}, { scoreScaled });
    }
    const scoresFor = async (caller: Caller) => {
      const res = await get(`/progress/courses/${courses.Scored}/learners`, {}, caller);
      return CourseProgress.parse(res.body).items.map(({ scores }) => scores[0].scaled);
    };
    expect(await scoresFor(manager)).toEqual([0.9]);
    expect(await scoresFor(overall)).toEqual([0.9, 0.4]);
  });
});
