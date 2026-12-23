import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { openTestDb, seedOrganisation, seedPerson } from '../../__tests__/test-db.js';
import { attempts, enrolments } from '../../schema.js';
import { listMyCourses, summariseMyCourses } from '../lists.js';
import { readMySummary } from '../my-summary.js';

type TestDatabase = Awaited<ReturnType<typeof openTestDb>>;

const ASOF = new Date('2027-01-15T12:00:00Z');
const at = (text: string) => new Date(`${text}T00:00:00Z`);

let t: TestDatabase;
let organisationId: string;

beforeAll(async () => {
  t = await openTestDb();
  organisationId = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

interface Course {
  title: string;
  published?: boolean;
  completedAt?: Date;
  removedAt?: Date;
  /** Left out: never opened. */
  attempt?: { progress: number; timeSpentSeconds: number; lastActivityAt: Date };
}

async function enrol(userId: string, course: Course): Promise<string> {
  const { title, published = true, attempt, ...dates } = course;
  const courseId = await seedCourse(t.db, organisationId, { title, published });
  const [{ id }] = await t.db
    .insert(enrolments)
    .values({ organisationId, userId, courseId, ...dates })
    .returning();
  if (attempt) {
    await t.db.insert(attempts).values({ organisationId, enrolmentId: id, ...attempt });
  }
  return id;
}

const summaryOf = (userId: string) =>
  readMySummary(t.db, { organisationId, userId, asOf: ASOF, months: 6, recent: 4 });

async function busyPerson(): Promise<string> {
  const me = await seedPerson(t.db, organisationId);
  const seen = (day: string, progress: number) => ({
    progress,
    timeSpentSeconds: 60,
    lastActivityAt: at(day),
  });
  await enrol(me, { title: 'Untouched' });
  await enrol(me, { title: 'Begun', attempt: seen('2027-01-10', 0.4) });
  await enrol(me, {
    title: 'Done',
    completedAt: at('2027-01-01'),
    attempt: seen('2027-01-12', 0.9),
  });
  await enrol(me, { title: 'Retired', published: false, completedAt: at('2026-08-01') });
  await enrol(me, { title: 'Long ago', completedAt: at('2026-07-31') });
  await enrol(me, { title: 'Draft', published: false, attempt: seen('2027-01-14', 0.5) });
  await enrol(me, { title: 'Taken away', removedAt: ASOF, attempt: seen('2027-01-14', 0.5) });
  return me;
}

describe('what a person’s own courses add up to', () => {
  it('counts what their list shows, and only that', async () => {
    const me = await busyPerson();
    await enrol(await seedPerson(t.db, organisationId), {
      title: 'Not mine',
      completedAt: at('2027-01-02'),
      attempt: { progress: 1, timeSpentSeconds: 999, lastActivityAt: at('2027-01-02') },
    });

    const summary = await summaryOf(me);

    expect(summary.courses).toEqual({ total: 5, notStarted: 1, inProgress: 1, completed: 3 });
    expect(summary.courses).toEqual(await summariseMyCourses(t.db, { organisationId, userId: me }));
    const list = await listMyCourses(t.db, { organisationId, userId: me, limit: 50 });
    expect(summary.courses.total).toBe(list.items.length);
    expect(summary.timeSpentSeconds).toBe(120);
  });

  it('puts a completion in its UTC month, over the turn of the year', async () => {
    const { months } = await summaryOf(await busyPerson());
    // The first of August counts; the last of July is a month too far back.
    expect(months).toEqual([
      { month: '2026-08', completed: 1 },
      { month: '2026-09', completed: 0 },
      { month: '2026-10', completed: 0 },
      { month: '2026-11', completed: 0 },
      { month: '2026-12', completed: 0 },
      { month: '2027-01', completed: 1 },
    ]);
  });

  it('lists the courses they were in last, a completed one as wholly done', async () => {
    const { recent } = await summaryOf(await busyPerson());
    expect(recent.map(({ title, state, progress }) => [title, state, progress])).toEqual([
      ['Done', 'completed', 1],
      ['Begun', 'in_progress', 0.4],
      ['Retired', 'completed', 1],
      ['Long ago', 'completed', 1],
    ]);
  });

  it('lists the same four of five courses of the same moment, by id', async () => {
    const me = await seedPerson(t.db, organisationId);
    const attempt = { progress: 0.5, timeSpentSeconds: 1, lastActivityAt: at('2027-01-05') };
    for (const title of ['A', 'B', 'C', 'D', 'E']) {
      await enrol(me, { title, attempt });
    }
    const { items } = await listMyCourses(t.db, { organisationId, userId: me, limit: 50 });
    const firstFour = items
      .map(({ course }) => course.id)
      .sort()
      .slice(0, 4);
    const { recent } = await summaryOf(me);
    expect(recent.map(({ courseId }) => courseId)).toEqual(firstFour);
  });

  it('counts a course opened more than once by its latest attempt', async () => {
    const me = await seedPerson(t.db, organisationId);
    const first = { progress: 0.2, timeSpentSeconds: 30, lastActivityAt: at('2027-01-03') };
    const enrolmentId = await enrol(me, { title: 'Again', attempt: first });
    await t.db.insert(attempts).values({
      organisationId,
      enrolmentId,
      number: 2,
      progress: 0.7,
      timeSpentSeconds: 50,
      lastActivityAt: at('2027-01-04'),
    });
    const summary = await summaryOf(me);
    expect(summary.courses).toMatchObject({ total: 1, inProgress: 1 });
    expect(summary.recent).toMatchObject([{ title: 'Again', progress: 0.7 }]);
    expect(summary.timeSpentSeconds).toBe(50);
  });

  it('is all zeros for someone with no courses', async () => {
    const summary = await summaryOf(await seedPerson(t.db, organisationId));
    expect(summary.courses).toEqual({ total: 0, notStarted: 0, inProgress: 0, completed: 0 });
    expect(summary.timeSpentSeconds).toBe(0);
    expect(summary.months.map((month) => month.completed)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(summary.recent).toEqual([]);
  });
});
