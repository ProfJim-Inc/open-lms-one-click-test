import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse, seedEnrolment, VIDEO_CONTENT } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { wholeOrganisation } from '../../unit-scope.js';
import { type EnrolmentKey } from '../enrolment-page.js';
import { removeEnrolment } from '../enrolments.js';
import { launchCourse } from '../launch.js';
import { listCourseLearners, listMyCourses } from '../lists.js';

const { courses, enrolments } = schema;

let t: OpenTestDb;
let org: string;
let other: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  other = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

async function enrolInto(userId: string, course = {}, enrolledAt?: string) {
  const courseId = await seedCourse(t.db, org, course);
  const [{ id }] = await t.db
    .insert(enrolments)
    .values({
      organisationId: org,
      userId,
      courseId,
      ...(enrolledAt ? { createdAt: new Date(enrolledAt) } : {}),
    })
    .returning();
  return { id, organisationId: org, userId, courseId };
}

const mine = (userId: string, more: { after?: EnrolmentKey; limit?: number } = {}) =>
  listMyCourses(t.db, { organisationId: org, userId, limit: 10, ...more });

describe('my courses', () => {
  it('lists my enrolments newest first, each with its course and no attempt yet', async () => {
    const me = await seedPerson(t.db, org, { status: 'active' });
    const older = await enrolInto(me, { title: 'Older' }, '2026-01-01T00:00:00Z');
    const newer = await enrolInto(me, { title: 'Newer', ...VIDEO_CONTENT }, '2026-02-01T00:00:00Z');

    const page = await mine(me);

    expect(page.items.map((item) => item.enrolmentId)).toEqual([newer.id, older.id]);
    expect(page.items[0]).toMatchObject({
      course: { id: newer.courseId, title: 'Newer', kind: 'video', durationSeconds: 600 },
      available: true,
      attempt: null,
      completedAt: null,
    });
    expect(page.next).toBeNull();
  });

  it('shows how far I am once I have launched', async () => {
    const me = await seedPerson(t.db, org, { status: 'active' });
    const enrolment = await enrolInto(me, { completionRule: 'on_open' });
    const launch = await launchCourse(t.db, enrolment);

    const [item] = (await mine(me)).items;

    expect(launch.status).toBe('launched');
    expect(item.attempt).toMatchObject({ progress: 1 });
    expect(item.completedAt).toEqual(item.attempt?.completedAt);
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it('leaves out other people’s enrolments', async () => {
    const me = await seedPerson(t.db, org, { status: 'active' });
    await seedEnrolment(t.db, org);
    expect((await mine(me)).items).toEqual([]);
  });

  it('leaves out an enrolment that was removed', async () => {
    const me = await seedPerson(t.db, org, { status: 'active' });
    await removeEnrolment(t.db, await enrolInto(me));
    expect((await mine(me)).items).toEqual([]);
  });

  it('leaves out a course that is not published and that I have not completed', async () => {
    const me = await seedPerson(t.db, org, { status: 'active' });
    await enrolInto(me, { published: false });
    expect((await mine(me)).items).toEqual([]);
  });

  it('keeps a course I completed after it is unpublished, marked as not available', async () => {
    const me = await seedPerson(t.db, org, { status: 'active' });
    const enrolment = await enrolInto(me, { completionRule: 'on_open' });
    await launchCourse(t.db, enrolment);
    await t.db.update(courses).set({ published: false }).where(eq(courses.id, enrolment.courseId));

    const [item] = (await mine(me)).items;

    expect(item).toMatchObject({ enrolmentId: enrolment.id, available: false });
  });

  it('answers nothing when asked with another organisation', async () => {
    const theirs = await seedEnrolment(t.db, other);
    const page = await listMyCourses(t.db, {
      organisationId: org,
      userId: theirs.userId,
      limit: 10,
    });
    expect(page.items).toEqual([]);
  });

  it('pages through every enrolment once, also when several were made at the same instant', async () => {
    const me = await seedPerson(t.db, org, { status: 'active' });
    const sameInstant = '2026-03-01T10:00:00.123456Z';
    const made = [];
    for (let i = 0; i < 5; i += 1) {
      made.push(await enrolInto(me, {}, i < 3 ? sameInstant : undefined));
    }
    // Stored to the microsecond, which a JavaScript date cannot carry.
    await t.db.execute(
      `update enrolments set created_at = '${sameInstant}' where id in ('${made[0].id}', '${made[1].id}', '${made[2].id}')`,
    );

    const seen: string[] = [];
    let after: EnrolmentKey | null = null;
    do {
      const page = await mine(me, { limit: 2, after: after ?? undefined });
      seen.push(...page.items.map((item) => item.enrolmentId));
      after = page.next;
    } while (after);

    expect([...seen].sort()).toEqual(made.map((e) => e.id).sort());
  });
});

describe('a course’s learners', () => {
  const learners = (courseId: string, more: { after?: EnrolmentKey; limit?: number } = {}) =>
    listCourseLearners(t.db, { scope: wholeOrganisation(org), courseId, limit: 10, ...more });

  async function courseWith(count: number) {
    const courseId = await seedCourse(t.db, org, { completionRule: 'on_open' });
    const people = [];
    for (let i = 0; i < count; i += 1) {
      const userId = await seedPerson(t.db, org, { status: 'active', displayName: `Person ${i}` });
      const [{ id }] = await t.db
        .insert(enrolments)
        .values({ organisationId: org, userId, courseId, createdAt: new Date(2026, 0, 1 + i) })
        .returning();
      people.push({ id, organisationId: org, userId, courseId });
    }
    return { courseId, people };
  }

  it('lists everyone enrolled, oldest enrolment first, with name and progress', async () => {
    const { courseId, people } = await courseWith(3);
    await launchCourse(t.db, people[1]);

    const page = await learners(courseId);

    expect(page?.items.map((item) => item.userId)).toEqual(people.map((p) => p.userId));
    expect(page?.items[0]).toMatchObject({
      displayName: 'Person 0',
      attempt: null,
      completedAt: null,
    });
    expect(page?.items[1].attempt).toMatchObject({ progress: 1 });
    expect(page?.items[1].completedAt).toBeInstanceOf(Date);
  });

  it('keeps a removed enrolment in the list, with when it was removed and what was completed', async () => {
    const { courseId, people } = await courseWith(1);
    await launchCourse(t.db, people[0]);
    await removeEnrolment(t.db, people[0]);

    const page = await learners(courseId);

    expect(page?.items[0].removedAt).toBeInstanceOf(Date);
    expect(page?.items[0].completedAt).toBeInstanceOf(Date);
  });

  it('leaves out people enrolled in other courses', async () => {
    const { courseId } = await courseWith(1);
    await seedEnrolment(t.db, org);
    expect((await learners(courseId))?.items).toHaveLength(1);
  });

  it('pages through everyone once', async () => {
    const { courseId, people } = await courseWith(5);
    const seen: string[] = [];
    let after: EnrolmentKey | null = null;
    do {
      const page = await learners(courseId, { limit: 2, after: after ?? undefined });
      seen.push(...(page?.items.map((item) => item.userId) ?? []));
      after = page?.next ?? null;
    } while (after);
    expect(seen).toEqual(people.map((p) => p.userId));
  });

  it('does not find a course of another organisation', async () => {
    const theirs = await seedEnrolment(t.db, other);
    expect(await learners(theirs.courseId)).toBeUndefined();
  });
});
