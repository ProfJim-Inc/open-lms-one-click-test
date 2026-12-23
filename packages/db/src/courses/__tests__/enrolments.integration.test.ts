import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse, seedEnrolment } from '../../__tests__/course-seeds.js';
import { heldAfterFirstCall } from '../../__tests__/held-db.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { enrol, removeEnrolment } from '../enrolments.js';

const { attempts, enrolments, users } = schema;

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

const rowsFor = (userId: string) =>
  t.db.select().from(enrolments).where(eq(enrolments.userId, userId));

async function pair(person: Parameters<typeof seedPerson>[2] = {}, course = {}) {
  return {
    organisationId: org,
    userId: await seedPerson(t.db, org, person),
    courseId: await seedCourse(t.db, org, course),
  };
}

describe('enrolling', () => {
  it('enrols a person into a course', async () => {
    const target = await pair();
    const result = await enrol(t.db, target);
    expect(result).toMatchObject({
      status: 'enrolled',
      enrolment: { userId: target.userId, courseId: target.courseId, removedAt: null },
    });
  });

  it('twice leaves one enrolment and answers the same one', async () => {
    const target = await pair();
    const first = await enrol(t.db, target);
    const second = await enrol(t.db, target);
    expect(first).toMatchObject({ changed: true });
    expect(second).toEqual({ ...first, changed: false });
    expect(await rowsFor(target.userId)).toHaveLength(1);
  });

  it('accepts a person who has not signed in yet', async () => {
    const target = await pair({ status: 'invited' });
    expect((await enrol(t.db, target)).status).toBe('enrolled');
  });

  it.each([
    ['an unpublished course', { published: false }],
    [
      'a course with no content yet',
      { published: false, kind: null, contentUrl: null, completionRule: null },
    ],
  ])('accepts %s, so enrolments can be set up before publishing', async (_, course) => {
    const target = await pair({}, course);
    expect((await enrol(t.db, target)).status).toBe('enrolled');
  });

  it('refuses a deactivated person, and writes nothing', async () => {
    const target = await pair({ status: 'deactivated', deactivatedAt: new Date() });
    expect(await enrol(t.db, target)).toEqual({ status: 'person_deactivated' });
    expect(await rowsFor(target.userId)).toEqual([]);
  });

  it('does not find a person of another organisation, and writes nothing', async () => {
    const target = await pair();
    const userId = await seedPerson(t.db, other);
    expect(await enrol(t.db, { ...target, userId })).toEqual({ status: 'person_not_found' });
    expect(await rowsFor(userId)).toEqual([]);
  });

  it('does not find a course of another organisation, and writes nothing', async () => {
    const target = await pair();
    const courseId = await seedCourse(t.db, other);
    expect(await enrol(t.db, { ...target, courseId })).toEqual({ status: 'course_not_found' });
    expect(await rowsFor(target.userId)).toEqual([]);
  });
});

describe('removing an enrolment', () => {
  it('marks it removed and keeps what the person did', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    const completedAt = new Date('2026-03-04T05:06:07Z');
    await t.db.update(enrolments).set({ completedAt }).where(eq(enrolments.id, enrolment.id));
    await t.db
      .insert(attempts)
      .values({ organisationId: org, enrolmentId: enrolment.id, completedAt });

    const removed = await removeEnrolment(t.db, enrolment);

    expect(removed).toMatchObject({
      status: 'removed',
      enrolment: { removedAt: expect.any(Date) as Date, completedAt },
    });
    const kept = await t.db.select().from(attempts).where(eq(attempts.enrolmentId, enrolment.id));
    expect(kept).toHaveLength(1);
    expect(kept[0].completedAt).toEqual(completedAt);
  });

  it('twice keeps the time of the first removal', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    const first = await removeEnrolment(t.db, enrolment);
    const second = await removeEnrolment(t.db, enrolment);
    expect(first).toMatchObject({ status: 'removed', changed: true });
    expect(second).toEqual({ ...first, changed: false });
  });

  it('does not find an enrolment that never existed', async () => {
    expect(await removeEnrolment(t.db, await pair())).toEqual({ status: 'not_enrolled' });
  });

  it('does not find an enrolment of another organisation, and leaves it', async () => {
    const theirs = await seedEnrolment(t.db, other);
    expect(await removeEnrolment(t.db, { ...theirs, organisationId: org })).toEqual({
      status: 'not_enrolled',
    });
    expect((await rowsFor(theirs.userId))[0].removedAt).toBeNull();
  });
});

describe('enrolling again after a removal', () => {
  it('brings the same enrolment back, with its attempt', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    await t.db.insert(attempts).values({ organisationId: org, enrolmentId: enrolment.id });
    await removeEnrolment(t.db, enrolment);

    const again = await enrol(t.db, enrolment);

    expect(again).toMatchObject({
      status: 'enrolled',
      enrolment: { id: enrolment.id, removedAt: null },
    });
    const kept = await t.db.select().from(attempts).where(eq(attempts.enrolmentId, enrolment.id));
    expect(kept).toHaveLength(1);
  });

  it('is refused for a person who has been deactivated since, and stays removed', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    await removeEnrolment(t.db, enrolment);
    await t.db
      .update(schema.users)
      .set({ status: 'deactivated', deactivatedAt: new Date() })
      .where(eq(schema.users.id, enrolment.userId));

    expect(await enrol(t.db, enrolment)).toEqual({ status: 'person_deactivated' });
    expect((await rowsFor(enrolment.userId))[0].removedAt).not.toBeNull();
  });
});

describe('enrolling, while another change lands at the same moment', () => {
  async function enrolWhile(
    target: Awaited<ReturnType<typeof pair>>,
    rival: () => Promise<unknown>,
  ) {
    const held = heldAfterFirstCall(t.db);
    const enrolling = enrol(held.db, target);
    await Promise.race([held.holding, enrolling]).then(rival);
    held.release();
    return enrolling;
  }

  it('answers the enrolment as this enrol left it, not as a removal right after left it', async () => {
    const target = await pair();
    const result = await enrolWhile(target, () => removeEnrolment(t.db, target));
    expect(result).toMatchObject({ status: 'enrolled', enrolment: { removedAt: null } });
  });

  it('answers the enrolment it wrote when the person is deleted right after', async () => {
    const target = await pair();
    const result = await enrolWhile(target, () =>
      t.db.delete(users).where(eq(users.id, target.userId)),
    );
    expect(result).toMatchObject({
      status: 'enrolled',
      enrolment: { userId: target.userId, courseId: target.courseId },
    });
  });
});
