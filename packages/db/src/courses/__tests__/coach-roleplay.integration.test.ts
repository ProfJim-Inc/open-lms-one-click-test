import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  COACH_CONTENT,
  LINK_CONTENT,
  ROLEPLAY_CONTENT,
  seedCourse,
  seedEnrolment,
  stored,
  type SeededEnrolment,
  unnamed,
} from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { createCourse, setPublished, updateCourse, type CourseKindName } from '../authoring.js';
import { launchCourse } from '../launch.js';
import { findMyCourse } from '../my-course.js';
import { confirmCompletion } from '../progress.js';

const CONTEXT_KINDS: readonly CourseKindName[] = ['coach', 'roleplay'];
const PLAYED_KINDS: readonly CourseKindName[] = ['link', 'video'];
const COACH_VALUES = {
  kind: 'coach',
  contentUrl: COACH_CONTENT.contentUrl,
  completionRule: 'on_result',
  launchTargetId: COACH_CONTENT.launchTargetId,
} as const;
const LINK_VALUES = {
  kind: 'link',
  contentUrl: LINK_CONTENT.contentUrl,
  completionRule: 'on_confirm',
} as const;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const launch = (e: SeededEnrolment, kinds?: readonly CourseKindName[]) =>
  launchCourse(t.db, { organisationId: org, userId: e.userId, courseId: e.courseId, kinds });

describe('authoring a coach or roleplay course', () => {
  it('stores the server address and the id that server knows it by', async () => {
    const course = await createCourse(t.db, unnamed(org), {
      title: 'Negotiation coach',
      description: null,
      content: COACH_VALUES,
    });
    expect(course).toMatchObject({ ...COACH_CONTENT, published: false });
  });

  it('drops the target id when the course becomes a link', async () => {
    const id = await seedCourse(t.db, org, { ...COACH_CONTENT, published: false });

    const result = await updateCourse(t.db, unnamed(org), id, { content: LINK_VALUES });

    expect(result).toMatchObject({ status: 'updated', course: { launchTargetId: null } });
  });

  it('gives a link its target id when it becomes a coach', async () => {
    const id = await seedCourse(t.db, org, { published: false });

    const result = await updateCourse(t.db, unnamed(org), id, { content: COACH_VALUES });

    expect(result).toMatchObject({ status: 'updated', course: COACH_CONTENT });
  });

  it.each([
    ['a coach', COACH_CONTENT],
    ['a roleplay', ROLEPLAY_CONTENT],
  ])('can publish %s', async (_, content) => {
    const id = await seedCourse(t.db, org, { ...content, published: false });

    const result = await setPublished(t.db, unnamed(org), id, true);

    expect(result).toMatchObject({ status: 'updated', course: { published: true } });
  });
});

describe('a coach course in its learner’s list', () => {
  it('says its kind and that only a reported result completes it', async () => {
    const enrolment = await seedEnrolment(t.db, org, COACH_CONTENT);

    const result = await findMyCourse(t.db, enrolment);

    expect(result).toMatchObject({
      status: 'found',
      course: { course: { kind: 'coach', linkHost: null, completion: { rule: 'on_result' } } },
    });
  });
});

describe('launching only the kinds the caller can open', () => {
  it.each([
    ['a coach', COACH_CONTENT],
    ['a roleplay', ROLEPLAY_CONTENT],
  ])('starts an attempt at %s with nothing done', async (_, content) => {
    const enrolment = await seedEnrolment(t.db, org, content);

    const result = await launch(enrolment, CONTEXT_KINDS);

    expect(result).toMatchObject({
      status: 'launched',
      attempt: { progress: 0, completedAt: null },
      course: content,
    });
  });

  it('refuses a link as the wrong kind, and neither starts nor completes it', async () => {
    const enrolment = await seedEnrolment(t.db, org, { completionRule: 'on_open' });

    const result = await launch(enrolment, CONTEXT_KINDS);

    expect(result).toEqual({ status: 'wrong_kind' });
    expect(await stored.attemptsOf(t.db, enrolment.id)).toEqual([]);
    expect((await stored.enrolment(t.db, enrolment.id)).completedAt).toBeNull();
  });

  it('refuses a coach as the wrong kind for a caller that plays links and videos', async () => {
    const enrolment = await seedEnrolment(t.db, org, COACH_CONTENT);

    expect(await launch(enrolment, PLAYED_KINDS)).toEqual({ status: 'wrong_kind' });
    expect(await stored.attemptsOf(t.db, enrolment.id)).toEqual([]);
  });

  // The kind is part of the course's state, which a person who is not enrolled does not learn.
  it('tells a person who is not enrolled only that, whatever the kind', async () => {
    const courseId = await seedCourse(t.db, org);
    const userId = await seedPerson(t.db, org, { status: 'active' });
    const stranger = { id: '', organisationId: org, userId, courseId };

    expect(await launch(stranger, CONTEXT_KINDS)).toEqual({ status: 'not_enrolled' });
  });

  it('says a course of another kind is not published before it says the kind is wrong', async () => {
    const enrolment = await seedEnrolment(t.db, org, { published: false });

    expect(await launch(enrolment, CONTEXT_KINDS)).toEqual({ status: 'not_published' });
  });

  it('launches any kind when the caller names none, as before', async () => {
    const enrolment = await seedEnrolment(t.db, org);

    expect(await launch(enrolment)).toMatchObject({ status: 'launched' });
  });
});

describe('an attempt at a coach course', () => {
  it('cannot be completed by its learner saying so', async () => {
    const enrolment = await seedEnrolment(t.db, org, COACH_CONTENT);
    const launched = await launch(enrolment, CONTEXT_KINDS);
    if (launched.status !== 'launched') {
      throw new Error(`launch was refused: ${launched.status}`);
    }

    const result = await confirmCompletion(t.db, {
      organisationId: org,
      userId: enrolment.userId,
      attemptId: launched.attempt.id,
    });

    expect(result).toEqual({ status: 'wrong_rule' });
  });
});
