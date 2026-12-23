import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Enrolment, ErrorBody } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedCourse, seedEnrolment, seedPerson, stored } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let w: World;
let admin: Actor;

beforeAll(async () => {
  w = await openWorld();
  admin = await w.actor(['admin']);
});

afterAll(async () => {
  await w.close();
});

const codeOf = (res: { body: unknown }) => ErrorBody.parse(res.body).error.code;
const path = (courseId: string, userId: string) => `/courses/${courseId}/enrolments/${userId}`;

describe('PUT /courses/:courseId/enrolments/:userId', () => {
  it('enrols the person, and doing it again answers the same enrolment', async () => {
    const courseId = await seedCourse(w.db, w.org);
    const userId = await seedPerson(w.db, w.org);

    const first = await admin.call('put', path(courseId, userId));
    const second = await admin.call('put', path(courseId, userId));

    expect(first.status).toBe(200);
    expect(Enrolment.parse(first.body)).toMatchObject({
      courseId,
      userId,
      completedAt: null,
      removedAt: null,
    });
    expect(second.body).toEqual(first.body);
    expect(await stored.enrolmentsOf(w.db, userId)).toHaveLength(1);
  });

  it('enrols a person and a course whose ids are not a numbered uuid version', async () => {
    const courseId = await seedCourse(w.db, w.org, { id: '00000000-0000-0000-0000-0000000000c1' });
    const userId = await seedPerson(w.db, w.org, { id: '00000000-0000-0000-0000-0000000000a1' });

    const res = await admin.call('put', path(courseId, userId));

    expect(res.status).toBe(200);
    expect(Enrolment.parse(res.body)).toMatchObject({ courseId, userId });
  });

  it('enrols into a course that is not published yet', async () => {
    const courseId = await seedCourse(w.db, w.org, { published: false });
    const userId = await seedPerson(w.db, w.org);
    expect((await admin.call('put', path(courseId, userId))).status).toBe(200);
  });

  it('refuses a deactivated person, and writes nothing', async () => {
    const courseId = await seedCourse(w.db, w.org);
    const userId = await seedPerson(w.db, w.org, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    const res = await admin.call('put', path(courseId, userId));
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('conflict');
    expect(await stored.enrolmentsOf(w.db, userId)).toEqual([]);
  });

  it('answers 404 for a course of another organisation, and writes nothing', async () => {
    const courseId = await seedCourse(w.db, w.otherOrg);
    const userId = await seedPerson(w.db, w.org);
    const res = await admin.call('put', path(courseId, userId));
    expect(res.status).toBe(404);
    expect(await stored.enrolmentsOf(w.db, userId)).toEqual([]);
  });

  it('answers 404 for a person of another organisation, and writes nothing', async () => {
    const courseId = await seedCourse(w.db, w.org);
    const userId = await seedPerson(w.db, w.otherOrg);
    const res = await admin.call('put', path(courseId, userId));
    expect(res.status).toBe(404);
    expect(await stored.enrolmentsOf(w.db, userId)).toEqual([]);
  });
});

describe('DELETE /courses/:courseId/enrolments/:userId', () => {
  it('removes the enrolment and keeps the completion that was earned', async () => {
    const enrolment = await seedEnrolment(w.db, w.org, { completionRule: 'on_open' });
    const completedAt = new Date('2026-05-06T07:08:09.000Z');
    await w.db
      .insert(schema.attempts)
      .values({ organisationId: w.org, enrolmentId: enrolment.id, progress: 1, completedAt });

    const res = await admin.call('delete', path(enrolment.courseId, enrolment.userId));

    expect(res.status).toBe(200);
    expect(Enrolment.parse(res.body).removedAt).not.toBeNull();
    const [attempt] = await stored.attemptsOf(w.db, enrolment.id);
    expect(attempt.completedAt).toEqual(completedAt);
  });

  it('then enrolling again brings the same enrolment back', async () => {
    const enrolment = await seedEnrolment(w.db, w.org);
    await admin.call('delete', path(enrolment.courseId, enrolment.userId));
    const res = await admin.call('put', path(enrolment.courseId, enrolment.userId));
    expect(res.body).toMatchObject({ id: enrolment.id, removedAt: null });
  });

  it('answers 404 when the person was never enrolled', async () => {
    const courseId = await seedCourse(w.db, w.org);
    const userId = await seedPerson(w.db, w.org);
    expect((await admin.call('delete', path(courseId, userId))).status).toBe(404);
  });

  it('answers 404 for an enrolment of another organisation, and leaves it', async () => {
    const theirs = await seedEnrolment(w.db, w.otherOrg);
    const res = await admin.call('delete', path(theirs.courseId, theirs.userId));
    expect(res.status).toBe(404);
    expect((await stored.enrolment(w.db, theirs.id)).removedAt).toBeNull();
  });
});
