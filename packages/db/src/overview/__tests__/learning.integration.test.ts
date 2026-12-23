import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deactivate, seedCourse, seedEnrolment } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { enrol, removeEnrolment } from '../../courses/enrolments.js';
import { launchCourse } from '../../courses/launch.js';
import { confirmCompletion } from '../../courses/progress.js';
import * as schema from '../../schema.js';
import { wholeOrganisation } from '../../unit-scope.js';
import { readOverview } from '../read.js';

const { enrolments, learnerActivity } = schema;

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

const DAY = 24 * 60 * 60 * 1000;
// Rows are written before the snapshot is read, so a margin keeps each side of a boundary.
const MARGIN = 60_000;
const ago = (ms: number) => new Date(Date.now() - ms);

const learningOf = async (organisationId: string, days = 30) =>
  (
    await readOverview(t.db, {
      organisationId,
      days,
      learning: wholeOrganisation(organisationId),
    })
  ).learning;

const setEnrolment = (id: string, values: Partial<typeof enrolments.$inferInsert>) =>
  t.db.update(enrolments).set(values).where(eq(enrolments.id, id));

describe('enrolled and completed in the period', () => {
  let org: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    const inside = await seedEnrolment(t.db, org);
    await setEnrolment(inside.id, { createdAt: ago(30 * DAY - MARGIN), completedAt: ago(DAY) });
    const before = await seedEnrolment(t.db, org);
    await setEnrolment(before.id, {
      createdAt: ago(30 * DAY + MARGIN),
      completedAt: ago(40 * DAY),
    });
    // Each happened in the period; what became of them since does not undo that.
    const removed = await seedEnrolment(t.db, org);
    await setEnrolment(removed.id, { completedAt: ago(DAY), removedAt: new Date() });
    const unpublished = await seedEnrolment(t.db, org, { published: false });
    await setEnrolment(unpublished.id, { completedAt: ago(DAY) });
    const left = await seedEnrolment(t.db, org);
    await setEnrolment(left.id, { completedAt: ago(DAY) });
    await deactivate(t.db, left.userId);
    await seedEnrolment(t.db, await seedOrganisation(t.db));
  });

  it('counts what happened in the period, whatever became of it since', async () => {
    const learning = await learningOf(org);
    expect([learning?.enrolled, learning?.completed]).toEqual([4, 4]);
  });

  it('counts over the shorter period when asked', async () => {
    const learning = await learningOf(org, 7);
    expect([learning?.enrolled, learning?.completed]).toEqual([3, 4]);
  });
});

describe('the completion rate', () => {
  let org: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    const done = await seedEnrolment(t.db, org);
    await setEnrolment(done.id, { completedAt: new Date() });
    await seedEnrolment(t.db, org);
    await seedEnrolment(t.db, org);
    // None of these stands now, so none is in the rate, done or not.
    const removed = await seedEnrolment(t.db, org);
    await setEnrolment(removed.id, { completedAt: new Date(), removedAt: new Date() });
    const hidden = await seedEnrolment(t.db, org, { published: false });
    await setEnrolment(hidden.id, { completedAt: new Date() });
    const left = await seedEnrolment(t.db, org);
    await deactivate(t.db, left.userId);
  });

  it('counts only enrolments that stand: not removed, course published, person not deactivated', async () => {
    expect((await learningOf(org))?.completion).toEqual({ enrolments: 3, completed: 1 });
  });

  it('is nothing over nothing in an organisation with no enrolment', async () => {
    const empty = await seedOrganisation(t.db);
    expect((await learningOf(empty))?.completion).toEqual({ enrolments: 0, completed: 0 });
  });

  it('counts an enrolment taken away and given back as the same one, completion kept', async () => {
    const again = await seedOrganisation(t.db);
    const { id, userId, courseId } = await seedEnrolment(t.db, again);
    await setEnrolment(id, { completedAt: new Date(), createdAt: ago(60 * DAY) });
    await removeEnrolment(t.db, { organisationId: again, userId, courseId });
    await enrol(t.db, { organisationId: again, userId, courseId });
    const learning = await learningOf(again);
    expect(learning?.completion).toEqual({ enrolments: 1, completed: 1 });
    // Its first enrolment is what counts in a period: being given back is not a new one.
    expect(learning?.enrolled).toBe(0);
  });
});

describe('learners active in the last 7 and 30 days', () => {
  let org: string;

  const activity = (userId: string) =>
    t.db.select().from(learnerActivity).where(eq(learnerActivity.userId, userId));
  const setActivity = (userId: string, at: Date) =>
    t.db
      .update(learnerActivity)
      .set({ lastActiveAt: at })
      .where(eq(learnerActivity.userId, userId));
  const launch = (organisationId: string, userId: string, courseId: string) =>
    launchCourse(t.db, { organisationId, userId, courseId });

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
  });

  it('notes the first time a person opens a course', async () => {
    const { userId, courseId } = await seedEnrolment(t.db, org);
    expect(await activity(userId)).toEqual([]);
    await launch(org, userId, courseId);
    expect(await activity(userId)).toHaveLength(1);
  });

  it('does not write again within the hour', async () => {
    const { userId, courseId } = await seedEnrolment(t.db, org);
    await launch(org, userId, courseId);
    const recent = ago(59 * 60_000);
    await setActivity(userId, recent);
    await launch(org, userId, courseId);
    expect((await activity(userId))[0].lastActiveAt).toEqual(recent);
  });

  it('moves the time on once the last one is an hour old, on a confirm as on a launch', async () => {
    const { userId, courseId } = await seedEnrolment(t.db, org);
    const { attempt } = (await launch(org, userId, courseId)) as {
      attempt: { id: string };
    };
    await setActivity(userId, ago(61 * 60_000));
    await confirmCompletion(t.db, { organisationId: org, userId, attemptId: attempt.id });
    expect((await activity(userId))[0].lastActiveAt.getTime()).toBeGreaterThan(Date.now() - MARGIN);
  });

  it('counts each person by their last activity, on each side of the boundaries', async () => {
    const counted = await seedOrganisation(t.db);
    const at = async (when: Date) => {
      const userId = await seedPerson(t.db, counted, { status: 'active' });
      await t.db
        .insert(learnerActivity)
        .values({ userId, organisationId: counted, lastActiveAt: when });
      return userId;
    };
    await at(ago(MARGIN));
    await at(ago(7 * DAY - MARGIN));
    await at(ago(7 * DAY + MARGIN));
    await at(ago(30 * DAY - MARGIN));
    await at(ago(30 * DAY + MARGIN));
    // Deactivated since: they still learned in the window.
    await deactivate(t.db, await at(ago(DAY)));
    expect((await learningOf(counted))?.activeLearners).toEqual({ last7Days: 3, last30Days: 5 });
  });

  it('keeps no activity for a person who is deleted', async () => {
    const { userId, courseId } = await seedEnrolment(t.db, org);
    await launch(org, userId, courseId);
    await t.db.execute(sql`delete from users where id = ${userId}`);
    expect(await activity(userId)).toEqual([]);
  });
});

describe('the course figures', () => {
  it('counts published and draft courses of the organisation', async () => {
    const org = await seedOrganisation(t.db);
    await seedCourse(t.db, org);
    await seedCourse(t.db, org, { published: false });
    await seedCourse(t.db, org, { published: false });
    await seedCourse(t.db, await seedOrganisation(t.db));
    const { courses } = await readOverview(t.db, { organisationId: org, days: 30, courses: true });
    expect(courses).toEqual({ published: 1, draft: 2 });
  });
});
