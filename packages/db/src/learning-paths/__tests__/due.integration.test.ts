import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { joinGroup, leaveGroup, setStatus, withStatus } from '../../__tests__/enrolment-rules.js';
import { seedGroup } from '../../__tests__/groups.js';
import {
  applyAllPaths,
  completeCourse,
  coveredDaysAgo,
  dbNow,
  dropAssignment,
  hoursFrom,
  learnerOf,
  leftHoursAgo,
  letDuePass,
  redate,
  seedAssignment,
  seedPath,
  type DueValues,
} from '../../__tests__/learning-paths.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';

const coverage = schema.learningPathCoverage;

let t: OpenTestDb;
let org: string;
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
  path = await seedPath(t.db, org, [await seedCourse(t.db, org)]);
  someone = await seedPerson(t.db, org, withStatus('active'));
});

const dueOf = async () => (await learnerOf(t.db, path, someone)).dueAt;
const DAY = 24;

describe('a due date', () => {
  it('is none when no assignment has one', async () => {
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone });
    expect(await dueOf()).toBeNull();
  });

  it('fixed is the same instant for everyone, kept in UTC', async () => {
    const at = hoursFrom(await dbNow(t.db), 90 * DAY);
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone }, { dueAt: at });
    expect((await dueOf())?.toISOString()).toBe(at.toISOString());
  });

  it('relative is that many days of 24 hours after the person was given the path', async () => {
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone }, { dueDays: 30 });
    const row = await learnerOf(t.db, path, someone);
    expect(row.dueAt).toEqual(hoursFrom(row.assignedAt, 30 * DAY));
  });

  it('is the earliest of the assignments that cover the person', async () => {
    const group = await seedGroup(t.db, org);
    await joinGroup(t.db, { organisationId: org, userId: someone }, group);
    const soon = hoursFrom(await dbNow(t.db), 5 * DAY);
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone }, { dueDays: 30 });
    const fixed = await seedAssignment(
      t.db,
      org,
      path,
      { kind: 'group', groupId: group },
      { dueAt: soon },
    );
    expect(await dueOf()).toEqual(soon);

    await dropAssignment(t.db, fixed);
    const row = await learnerOf(t.db, path, someone);
    expect(row.dueAt).toEqual(hoursFrom(row.assignedAt, 30 * DAY));
  });

  it('moves for everyone when the assignment is given a new one', async () => {
    const given = await seedAssignment(
      t.db,
      org,
      path,
      { kind: 'person', userId: someone },
      { dueDays: 30 },
    );
    await redate(t.db, given, { dueDays: 7 });
    const row = await learnerOf(t.db, path, someone);
    expect(row.dueAt).toEqual(hoursFrom(row.assignedAt, 7 * DAY));
    await redate(t.db, given, { dueDays: null });
    expect(await dueOf()).toBeNull();
  });

  it('is written only when it changes', async () => {
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone }, { dueDays: 30 });
    expect((await applyAllPaths(t.db, org)).redated).toBe(0);
  });
});

describe('a due date in days', () => {
  let group: string;

  beforeEach(async () => {
    group = await seedGroup(t.db, org);
  });

  const join = () => joinGroup(t.db, { organisationId: org, userId: someone }, group);
  const toGroup = (due: DueValues) =>
    seedAssignment(t.db, org, path, { kind: 'group', groupId: group }, due);
  const daysFromNow = async (days: number) => hoursFrom(await dbNow(t.db), days * DAY);
  // Two statements of a test have two "now"s: a minute is far from any day that is compared here.
  const expectDue = async (at: Date) => {
    const due = await dueOf();
    expect(Math.abs((due?.getTime() ?? 0) - at.getTime())).toBeLessThan(60_000);
  };

  it('counts from joining the group, though the person had the path long before', async () => {
    const everyone = await seedAssignment(t.db, org, path, { kind: 'organisation' });
    await toGroup({ dueDays: 30 });
    await coveredDaysAgo(t.db, everyone, someone, 340);

    await join();

    await expectDue(await daysFromNow(30));
  });

  it('counts from when it was given to a group the person was in already', async () => {
    const everyone = await seedAssignment(t.db, org, path, { kind: 'organisation' });
    await join();
    await coveredDaysAgo(t.db, everyone, someone, 340);

    await toGroup({ dueDays: 30 });

    await expectDue(await daysFromNow(30));
  });

  it('is the earliest of two, each counted from its own start', async () => {
    const own = await seedAssignment(
      t.db,
      org,
      path,
      { kind: 'person', userId: someone },
      { dueDays: 30 },
    );
    await coveredDaysAgo(t.db, own, someone, 20);
    const other = await toGroup({ dueDays: 15 });
    await join();
    await expectDue(await daysFromNow(10));

    await dropAssignment(t.db, own);
    await expectDue(await daysFromNow(15));
    await dropAssignment(t.db, other);
    expect((await learnerOf(t.db, path, someone)).removedAt).not.toBeNull();
  });

  it('keeps its start when the number of days changes', async () => {
    const given = await toGroup({ dueDays: 30 });
    await join();
    await coveredDaysAgo(t.db, given, someone, 5);

    await redate(t.db, given, { dueDays: 7 });
    await expectDue(await daysFromNow(2));
    await redate(t.db, given, { dueDays: 60 });
    await expectDue(await daysFromNow(55));
  });

  it('counts days given later from the start too, and a fixed date gives more time', async () => {
    const given = await toGroup({});
    await join();
    await coveredDaysAgo(t.db, given, someone, 300);

    await redate(t.db, given, { dueDays: 30 });
    await expectDue(await daysFromNow(-270));
    const ahead = await daysFromNow(14);
    await redate(t.db, given, { dueAt: ahead, dueDays: null });
    await expectDue(ahead);
  });

  it.each([
    ['who had finished', true],
    ['who had not', false],
  ])('starts again for a person who comes back, %s', async (_who, finished) => {
    const given = await toGroup({ dueDays: 30 });
    await join();
    if (finished) {
      const [{ courseId }] = await t.db
        .select()
        .from(schema.learningPathCourses)
        .where(eq(schema.learningPathCourses.pathId, path));
      await completeCourse(t.db, someone, courseId);
    }
    await coveredDaysAgo(t.db, given, someone, 200);
    await leaveGroup(t.db, someone, group);
    await leftHoursAgo(t.db, given, someone, 25);

    await join();

    await expectDue(await daysFromNow(30));
  });

  it('does not start again for a person who was gone for less than 24 hours', async () => {
    const given = await toGroup({ dueDays: 30 });
    await join();
    await coveredDaysAgo(t.db, given, someone, 10);
    await leaveGroup(t.db, someone, group);
    await leftHoursAgo(t.db, given, someone, 23);

    await join();

    await expectDue(await daysFromNow(20));
  });

  it('stays on the row of a person who left', async () => {
    await toGroup({ dueDays: 30 });
    await join();
    const before = await dueOf();

    await leaveGroup(t.db, someone, group);

    const left = await learnerOf(t.db, path, someone);
    expect(left.removedAt).not.toBeNull();
    expect(left.dueAt).toEqual(before);
  });

  it('starts when an account is turned on that was off when the path was given', async () => {
    await join();
    await setStatus(t.db, someone, 'deactivated');
    const given = await toGroup({ dueDays: 30 });
    const starts = () => t.db.$count(coverage, eq(coverage.assignmentId, given));
    expect(await starts()).toBe(0);

    await setStatus(t.db, someone, 'active');

    expect(await starts()).toBe(1);
    await expectDue(await daysFromNow(30));
  });

  it('goes on while an account is turned off', async () => {
    const given = await toGroup({ dueDays: 30 });
    await join();
    await coveredDaysAgo(t.db, given, someone, 10);

    await setStatus(t.db, someone, 'deactivated');
    await setStatus(t.db, someone, 'active');
    await applyAllPaths(t.db, org);

    await expectDue(await daysFromNow(20));
  });
});

describe('a fixed due date that has passed', () => {
  let group: string;
  let passed: string;
  const at = new Date('2026-01-31T17:00:00.000Z');

  beforeEach(async () => {
    group = await seedGroup(t.db, org);
    passed = await seedAssignment(t.db, org, path, { kind: 'group', groupId: group });
    await letDuePass(t.db, passed, at);
  });

  const join = () => joinGroup(t.db, { organisationId: org, userId: someone }, group);

  it('is not given to a person who joins after it', async () => {
    await join();

    expect((await learnerOf(t.db, path, someone)).removedAt).toBeNull();
    expect(await dueOf()).toBeNull();
  });

  it('leaves the due date of another assignment of the path standing', async () => {
    const later = hoursFrom(await dbNow(t.db), 5 * DAY);
    await seedAssignment(t.db, org, path, { kind: 'person', userId: someone }, { dueAt: later });

    await join();

    expect(await dueOf()).toEqual(later);
  });

  it('stays with a person who was there before it', async () => {
    await join();
    await letDuePass(t.db, passed, at);

    expect(await dueOf()).toEqual(at);
  });

  it('counts for those who joined after it once it is moved ahead', async () => {
    await join();
    const later = hoursFrom(await dbNow(t.db), 5 * DAY);

    await redate(t.db, passed, { dueAt: later });

    expect(await dueOf()).toEqual(later);
  });
});
