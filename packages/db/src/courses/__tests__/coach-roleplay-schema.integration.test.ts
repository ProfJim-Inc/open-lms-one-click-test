import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  COACH_CONTENT,
  LINK_CONTENT,
  ROLEPLAY_CONTENT,
  VIDEO_CONTENT,
} from '../../__tests__/course-seeds.js';
import {
  constraintOf,
  openTestDb,
  seedOrganisation,
  sqlStateOf,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';

const { courses } = schema;

type NewCourse = typeof courses.$inferInsert;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const addCourse = (values: object) =>
  t.db
    .insert(courses)
    .values({ organisationId: org, title: 'A course', ...values } as NewCourse)
    .returning();

describe('a coach or roleplay course', () => {
  it.each([
    ['a coach', COACH_CONTENT],
    ['a roleplay', ROLEPLAY_CONTENT],
    ['a coach behind a path on its host', { ...COACH_CONTENT, contentUrl: 'https://e.test/coach' }],
    ['a published coach', { ...COACH_CONTENT, published: true }],
  ])('accepts %s, with its address and the id its server knows it by', async (_, values) => {
    const [course] = await addCourse(values);
    expect(course).toMatchObject(values);
  });

  it.each([
    ['no target id', { ...COACH_CONTENT, launchTargetId: null }, 'courses_launch_target_fits_kind'],
    ['no address', { ...ROLEPLAY_CONTENT, contentUrl: null }, 'courses_rule_fits_kind'],
    [
      'a completion rule of another kind',
      { ...COACH_CONTENT, completionRule: 'on_confirm' },
      'courses_rule_fits_kind',
    ],
    ['a duration', { ...COACH_CONTENT, durationSeconds: 60 }, 'courses_rule_fits_kind'],
    ['a watched share', { ...ROLEPLAY_CONTENT, completionPercent: 90 }, 'courses_rule_fits_kind'],
    [
      'an address with a query, which the launch address adds itself',
      { ...COACH_CONTENT, contentUrl: 'https://coach.example.test/?embed=false' },
      'courses_rule_fits_kind',
    ],
    [
      'an address with a fragment',
      { ...COACH_CONTENT, contentUrl: 'https://coach.example.test/#x' },
      'courses_rule_fits_kind',
    ],
    ['an empty target id', { ...COACH_CONTENT, launchTargetId: '' }, 'courses_launch_target_plain'],
    [
      'a target id that would change the path',
      { ...COACH_CONTENT, launchTargetId: '../admin' },
      'courses_launch_target_plain',
    ],
    [
      'a target id that would add a query',
      { ...ROLEPLAY_CONTENT, launchTargetId: 'agent?x=1' },
      'courses_launch_target_plain',
    ],
    [
      'a target id longer than 128 characters',
      { ...COACH_CONTENT, launchTargetId: 'a'.repeat(129) },
      'courses_launch_target_plain',
    ],
  ])('is rejected with %s', async (_, values, constraint) => {
    expect(await constraintOf(addCourse(values))).toBe(constraint);
  });
});

describe('the kinds from before', () => {
  it.each([
    ['a link', LINK_CONTENT],
    ['a video', VIDEO_CONTENT],
    ['a course with no content yet', {}],
  ])('%s is still accepted, with no target id', async (_, values) => {
    const [course] = await addCourse(values);
    expect(course.launchTargetId).toBeNull();
  });

  it.each([
    ['a link', LINK_CONTENT],
    ['a video', VIDEO_CONTENT],
    ['a course with no content yet', {}],
  ])('%s cannot carry a target id', async (_, values) => {
    const refused = addCourse({ ...values, launchTargetId: 'coach-profile-7' });
    expect(await constraintOf(refused)).toBe('courses_launch_target_fits_kind');
  });

  it.each([
    ['a link completed by a result', { ...LINK_CONTENT, completionRule: 'on_result' }],
    ['a video completed by a result', { ...VIDEO_CONTENT, completionRule: 'on_result' }],
  ])('%s is still rejected', async (_, values) => {
    expect(await sqlStateOf(addCourse(values))).toBe('23514');
  });
});
