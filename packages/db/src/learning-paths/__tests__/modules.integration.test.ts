import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  finishedAt,
  hideItem,
  saveItems,
  seedInModules,
  type InModules,
} from '../../__tests__/course-item-seeds.js';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { withStatus } from '../../__tests__/enrolment-rules.js';
import {
  completeCourse,
  dbNow,
  hoursFrom,
  letDuePass,
  seedAssignment,
  seedPath,
} from '../../__tests__/learning-paths.js';
import { seedItem } from '../../__tests__/module-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { confirmCompletion, launchItem } from '../../courses/index.js';
import { findMyPath } from '../mine.js';
import { listPathLearners, pathCounts } from '../report.js';

let t: OpenTestDb;
let org: string;
let course: InModules;
let after: string;
let path: string;
let someone: string;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

/** A late path of a course with two items and then a course of one link. */
beforeEach(async () => {
  org = await seedOrganisation(t.db);
  course = await seedInModules(t.db, org, [{}, {}]);
  after = await seedCourse(t.db, org, { title: 'Data protection' });
  path = await seedPath(t.db, org, [course.courseId, after]);
  someone = await seedPerson(t.db, org, withStatus('active'));
  const given = await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
  await letDuePass(t.db, given, hoursFrom(await dbNow(t.db), -1));
});

const me = () => ({ organisationId: org, userId: someone });
const mine = async () => findMyPath(t.db, me(), path);
const everyone = () => ({ organisationId: org, units: 'all' as const });
const lateOnes = async () => {
  const page = await listPathLearners(t.db, everyone(), {
    pathId: path,
    status: 'overdue',
    limit: 10,
  });
  return page?.items.map((row) => row.userId);
};

async function finishItem(itemId: string): Promise<void> {
  const who = { ...me(), courseId: course.courseId };
  const opened = await launchItem(t.db, { ...who, itemId });
  if (opened.status !== 'launched') {
    throw new Error(`the launch was refused: ${opened.status}`);
  }
  await confirmCompletion(t.db, { ...who, attemptId: opened.attempt.id });
}

async function addItem(): Promise<string> {
  let added = '';
  await saveItems(t.db, course, async (tx) => {
    added = await seedItem(tx, course.module, 2);
  });
  return added;
}

describe('a course made of modules in a learning path', () => {
  it('opens for someone who has it only through the path, and counts after its last item', async () => {
    await finishItem(course.items[0]);
    expect(await mine()).toMatchObject({
      completedCourses: 0,
      totalCourses: 2,
      nextCourse: { id: course.courseId },
    });

    await finishItem(course.items[1]);
    expect(await mine()).toMatchObject({
      completedCourses: 1,
      nextCourse: { id: after },
      courses: [{ id: course.courseId, completedAt: expect.any(String) }, { completedAt: null }],
    });
  });

  it('is late until its last item is done', async () => {
    await completeCourse(t.db, someone, after);
    await finishItem(course.items[0]);
    expect(await mine()).toMatchObject({ overdue: true, completedAt: null });
    expect(await lateOnes()).toEqual([someone]);

    await finishItem(course.items[1]);
    expect(await mine()).toMatchObject({ overdue: false, completedAt: expect.any(String) });
    expect(await lateOnes()).toEqual([]);
    expect(await pathCounts(t.db, everyone(), path)).toMatchObject({ completed: 1, overdue: 0 });
  });

  it('stays done for whoever finished it, at the same time, when it gets another item', async () => {
    await completeCourse(t.db, someone, after);
    await finishItem(course.items[0]);
    await finishItem(course.items[1]);
    const before = await mine();

    const added = await addItem();
    expect(await mine()).toEqual(before);
    expect(await lateOnes()).toEqual([]);

    await finishItem(added);
    expect(await mine()).toEqual(before);
  });

  it('asks the new item too of someone still on the way', async () => {
    await completeCourse(t.db, someone, after);
    await finishItem(course.items[0]);
    const added = await addItem();
    await finishItem(course.items[1]);
    expect(await mine()).toMatchObject({ completedCourses: 1, overdue: true });

    await finishItem(added);
    expect(await mine()).toMatchObject({ completedCourses: 2, overdue: false });
  });

  it('is done, and the path with it, when the only item left is taken out', async () => {
    await completeCourse(t.db, someone, after);
    await finishItem(course.items[0]);
    await saveItems(t.db, course, (tx) => hideItem(tx, course.items[1]));
    expect(await mine()).toMatchObject({ overdue: false, completedAt: expect.any(String) });
    // The course's first learner is not on the path, and has done nothing.
    expect(await finishedAt(t.db, course.id)).toBeNull();
  });
});
