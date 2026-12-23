import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse, unnamed } from '../../__tests__/course-seeds.js';
import { joinUnit, setStatus, withStatus } from '../../__tests__/enrolment-rules.js';
import {
  completeCourse,
  dbNow,
  hoursFrom,
  letDuePass,
  seedAssignment,
  seedPath,
  setCourses,
  type AssignmentValues,
} from '../../__tests__/learning-paths.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { enrol, listMyCourses, setPublished } from '../../courses/index.js';
import { findMyPath, listMyPaths } from '../mine.js';
import { listPathLearners, listReportedPaths, pathCounts } from '../report.js';

let t: OpenTestDb;
let org: string;
let first: string;
let second: string;
let path: string;
let someone: string;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  first = await seedCourse(t.db, org, { title: 'Fire safety' });
  second = await seedCourse(t.db, org, { title: 'Data protection' });
  path = await seedPath(t.db, org, [first, second]);
  someone = await seedPerson(t.db, org, withStatus('active'));
});

const me = () => ({ organisationId: org, userId: someone });
const mine = async () => findMyPath(t.db, me(), path);
const everyone = () => ({ organisationId: org, units: 'all' as const });
const anHourAgo = async () => hoursFrom(await dbNow(t.db), -1);
const giveLate = async (pathId: string, target: AssignmentValues, at?: Date): Promise<string> => {
  const given = await seedAssignment(t.db, org, pathId, target);
  await letDuePass(t.db, given, at ?? (await anHourAgo()));
  return given;
};

describe('how far a learner is', () => {
  it('starts at nothing done, with the first course next', async () => {
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    expect(await mine()).toMatchObject({
      completedCourses: 0,
      totalCourses: 2,
      completedAt: null,
      overdue: false,
      nextCourse: { id: first, title: 'Fire safety' },
    });
  });

  it('suggests the courses in order, but any of them may be done first', async () => {
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    await completeCourse(t.db, someone, second);
    expect(await mine()).toMatchObject({ completedCourses: 1, nextCourse: { id: first } });
  });

  it('is complete when every published course is, at the latest of their completions', async () => {
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    await completeCourse(t.db, someone, first, 5);
    await completeCourse(t.db, someone, second, 2);
    const path_ = await mine();
    expect(path_).toMatchObject({ completedCourses: 2, nextCourse: null });
    const latest = hoursFrom(await dbNow(t.db), -2).getTime();
    expect(Math.abs(new Date(path_?.completedAt ?? 0).getTime() - latest)).toBeLessThan(1000);
  });

  it('counts a course completed before the path was given', async () => {
    await enrol(t.db, { organisationId: org, userId: someone, courseId: first });
    await completeCourse(t.db, someone, first, 48);
    await setCourses(t.db, org, path, [first]);
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    expect((await mine())?.completedAt).not.toBeNull();
  });

  it('does not count an unpublished course, which the learner cannot open', async () => {
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    await completeCourse(t.db, someone, first);
    await setPublished(t.db, unnamed(org), second, false);
    const detail = await mine();
    expect(detail).toMatchObject({ completedCourses: 1, totalCourses: 1 });
    expect(detail?.courses.map((course) => course.id)).toEqual([first]);
  });

  it('is open again when a course is added mid-way, and done when the missing one leaves', async () => {
    const third = await seedCourse(t.db, org);
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    await completeCourse(t.db, someone, first);
    await completeCourse(t.db, someone, second);
    await setCourses(t.db, org, path, [first, second, third]);
    expect(await mine()).toMatchObject({ completedAt: null, nextCourse: { id: third } });
    await setCourses(t.db, org, path, [first, second]);
    expect((await mine())?.completedAt).not.toBeNull();
  });
});

describe('overdue', () => {
  it('is past the due date with something left to do', async () => {
    await giveLate(path, { kind: 'person', userId: someone });
    expect((await mine())?.overdue).toBe(true);
  });

  it('is not before the due date, nor once complete', async () => {
    const soon = { dueAt: hoursFrom(await dbNow(t.db), 1) };
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone }, soon);
    expect((await mine())?.overdue).toBe(false);

    const late = await seedPath(t.db, org, [first]);
    await giveLate(late, { kind: 'person', userId: someone });
    await completeCourse(t.db, someone, first);
    expect((await findMyPath(t.db, me(), late))?.overdue).toBe(false);
  });
});

describe('a path without a published course', () => {
  const listed = async () => (await listMyPaths(t.db, me(), { limit: 10 })).items;
  const unpublish = async () => {
    await setPublished(t.db, unnamed(org), first, false);
    await setPublished(t.db, unnamed(org), second, false);
  };

  it('is hidden from its learners until one of its courses is published', async () => {
    await giveLate(path, { kind: 'person', userId: someone });
    await unpublish();
    expect([await listed(), await mine()]).toEqual([[], undefined]);

    await setPublished(t.db, unnamed(org), second, true);
    expect(await listed()).toMatchObject([{ id: path, totalCourses: 1, overdue: true }]);
    expect((await mine())?.courses.map((course) => course.id)).toEqual([second]);
  });

  it('is hidden as well when it has no course at all', async () => {
    const empty = await seedPath(t.db, org, []);
    await giveLate(empty, { kind: 'person', userId: someone });
    expect([await listed(), await findMyPath(t.db, me(), empty)]).toEqual([[], undefined]);
  });

  it('takes no room on a page of the paths that show', async () => {
    const hidden = await seedPath(t.db, org, []);
    await giveLate(hidden, { kind: 'person', userId: someone });
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    const page = await listMyPaths(t.db, me(), { limit: 1 });
    expect([page.items.map((item) => item.id), page.next]).toEqual([[path], null]);
  });

  it('counts nobody as late or done, and keeps what they completed', async () => {
    await giveLate(path, { kind: 'person', userId: someone });
    await completeCourse(t.db, someone, first);
    await completeCourse(t.db, someone, second);
    await unpublish();

    expect(await pathCounts(t.db, everyone(), path)).toMatchObject({
      learners: 1,
      completed: 0,
      overdue: 0,
    });
    const people = { pathId: path, limit: 10 };
    const all = await listPathLearners(t.db, everyone(), { ...people, status: 'all' });
    expect(all?.items).toMatchObject([{ userId: someone, completedAt: null, overdue: false }]);
    const late = await listPathLearners(t.db, everyone(), { ...people, status: 'overdue' });
    expect(late?.items).toEqual([]);
    const courses = await listMyCourses(t.db, { ...me(), limit: 10 });
    expect(courses.items.map((item) => item.course.id).sort()).toEqual([first, second].sort());

    await setPublished(t.db, unnamed(org), first, true);
    expect(await pathCounts(t.db, everyone(), path)).toMatchObject({ completed: 1, overdue: 0 });
    expect((await mine())?.completedAt).not.toBeNull();
  });
});

describe('my paths', () => {
  it('come soonest due first, those without a due date last, a page at a time', async () => {
    const later = await seedPath(t.db, org, [first], 'Later');
    const never = await seedPath(t.db, org, [first], 'Never');
    const now = await dbNow(t.db);
    await seedAssignment(t.db, org, never, { kind: 'person', userId: someone });
    await seedAssignment(
      t.db,
      org,
      later,
      { kind: 'person', userId: someone },
      {
        dueAt: hoursFrom(now, 48),
      },
    );
    await seedAssignment(
      t.db,
      org,
      path,
      { kind: 'person', userId: someone },
      {
        dueAt: hoursFrom(now, 24),
      },
    );

    const one = await listMyPaths(t.db, me(), { limit: 2 });
    expect(one.items.map((item) => item.id)).toEqual([path, later]);
    const two = await listMyPaths(t.db, me(), { limit: 2, after: one.next ?? undefined });
    expect(two.items.map((item) => item.id)).toEqual([never]);
    expect(two.next).toBeNull();
  });

  it('leave out a path I lost', async () => {
    const given = await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    await t.db.execute(`delete from learning_path_assignments where id = '${given}'`);
    expect(await mine()).toBeUndefined();
    expect((await listMyPaths(t.db, me(), { limit: 10 })).items).toEqual([]);
  });
});

describe('who is late', () => {
  let sales: string;
  let late: string;
  let done: string;

  beforeEach(async () => {
    sales = await seedUnit(t.db, org, { name: 'Sales' });
    late = await seedPerson(t.db, org, withStatus('active'));
    done = await seedPerson(t.db, org, withStatus('active'));
    await joinUnit(t.db, { organisationId: org, userId: late }, sales);
    await giveLate(path, { kind: 'organisation' });
    await completeCourse(t.db, done, first);
    await completeCourse(t.db, done, second);
  });

  it('counts the people on the path, done and late', async () => {
    expect(await pathCounts(t.db, everyone(), path)).toMatchObject({
      learners: 3,
      completed: 1,
      overdue: 2,
    });
  });

  it('lists only the late ones when asked', async () => {
    const page = await listPathLearners(t.db, everyone(), {
      pathId: path,
      status: 'overdue',
      limit: 10,
    });
    expect(page?.items.map((item) => item.userId).sort()).toEqual([late, someone].sort());
  });

  it('shows a manager only the people of their units', async () => {
    const scope = { organisationId: org, units: [sales] };
    expect(await pathCounts(t.db, scope, path)).toMatchObject({ learners: 1, overdue: 1 });
    const page = await listPathLearners(t.db, scope, { pathId: path, status: 'all', limit: 10 });
    expect(page?.items.map((item) => item.userId)).toEqual([late]);
  });

  it('counts and lists once a person placed in two units of the manager', async () => {
    const north = await seedUnit(t.db, org, { name: 'North', parentId: sales });
    await joinUnit(t.db, { organisationId: org, userId: late }, north);
    const scope = { organisationId: org, units: [sales, north] };
    expect(await pathCounts(t.db, scope, path)).toMatchObject({ learners: 1, overdue: 1 });
    const page = await listPathLearners(t.db, scope, { pathId: path, status: 'all', limit: 10 });
    expect(page?.items.map((item) => item.userId)).toEqual([late]);
  });

  it('leaves out deactivated people', async () => {
    await setStatus(t.db, late, 'deactivated');
    expect(await pathCounts(t.db, everyone(), path)).toMatchObject({ learners: 2, overdue: 1 });
  });

  it('leaves out people the path was taken from', async () => {
    const other = await seedPath(t.db, org, [first], 'Sales only');
    const given = await giveLate(other, { kind: 'person', userId: late });
    const scope = { organisationId: org, units: [sales] };
    expect(await pathCounts(t.db, scope, other)).toMatchObject({ learners: 1, overdue: 1 });

    await t.db.execute(`delete from learning_path_assignments where id = '${given}'`);

    expect(await pathCounts(t.db, everyone(), other)).toMatchObject({ learners: 0, overdue: 0 });
    const page = await listPathLearners(t.db, everyone(), {
      pathId: other,
      status: 'overdue',
      limit: 10,
    });
    expect(page?.items).toEqual([]);
    expect(await pathCounts(t.db, scope, other)).toBeUndefined();
  });

  it('pages through everyone, those without a due date last, each once', async () => {
    const mixed = await seedPath(t.db, org, [first], 'Mixed');
    const give = (userId: string) => seedAssignment(t.db, org, mixed, { kind: 'person', userId });
    const fourth = await seedPerson(t.db, org, withStatus('active'));
    const sameMoment = await anHourAgo();
    await giveLate(mixed, { kind: 'person', userId: late }, sameMoment);
    await giveLate(mixed, { kind: 'person', userId: done }, sameMoment);
    await give(someone);
    await give(fourth);

    for (const limit of [1, 2, 3, 4]) {
      const seen: string[] = [];
      let after: { due: string; id: string } | undefined;
      do {
        const page = await listPathLearners(t.db, everyone(), {
          pathId: mixed,
          status: 'all',
          after,
          limit,
        });
        seen.push(...(page?.items ?? []).map((item) => item.userId));
        after = page?.next ?? undefined;
      } while (after);
      expect(seen).toEqual([...[late, done].sort(), ...[someone, fourth].sort()]);
    }
  });

  it('names a manager only the paths someone of their units is on', async () => {
    const other = await seedPath(t.db, org, [first], 'Board only');
    await seedAssignment(t.db, org, other, { kind: 'person', userId: someone });
    const scope = { organisationId: org, units: [sales] };
    const pathsFor = async (seen: Parameters<typeof listReportedPaths>[1]) =>
      (await listReportedPaths(t.db, seen, { limit: 10 })).items.map((item) => item.id);
    expect(await pathsFor(scope)).toEqual([path]);
    expect(await pathsFor(everyone())).toEqual([other, path]);
    expect(await pathCounts(t.db, scope, other)).toBeUndefined();
  });

  it('knows no path of another organisation', async () => {
    const other = await seedOrganisation(t.db);
    const scope = { organisationId: other, units: 'all' as const };
    expect(await pathCounts(t.db, scope, path)).toBeUndefined();
    expect(
      await listPathLearners(t.db, scope, { pathId: path, status: 'all', limit: 5 }),
    ).toBeUndefined();
  });
});
