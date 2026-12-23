import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  LINK_CONTENT,
  seedCourse,
  seedEnrolment,
  VIDEO_CONTENT,
  unnamed,
} from '../../__tests__/course-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { createCourse, findCourse, setPublished, updateCourse } from '../authoring.js';
import { listCourseCategories } from '../categories.js';
import { listCourses } from '../course-list.js';
import { deleteCourse } from '../delete.js';
import { removeEnrolment } from '../enrolments.js';

const { attempts, courses } = schema;
const MISSING = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a99';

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

const titlesOf = (rows: { title: string }[]) => rows.map((row) => row.title);

describe('the category of a course', () => {
  const file = (organisationId: string, title: string, category: string | null) =>
    createCourse(t.db, unnamed(organisationId), {
      title,
      description: null,
      category,
      content: null,
    });

  it('groups whatever the letter case, in order, with the first courses of each', async () => {
    const mine = await seedOrganisation(t.db);
    await file(other, 'Not ours', 'Sales');
    for (const title of ['C', 'a', 'B']) {
      await file(mine, title, title === 'a' ? 'sales' : 'Sales');
    }
    await file(mine, 'Plain', null);
    await file(mine, 'Rules', 'Compliance');
    const found = await listCourseCategories(t.db, mine, 2);
    expect(found.map(({ category }) => category?.toLowerCase())).toEqual([
      'compliance',
      'sales',
      undefined,
    ]);
    expect(found.map(({ count }) => count)).toEqual([1, 3, 1]);
    expect(titlesOf(found[1].courses)).toEqual(['a', 'B']);
  });

  it('narrows the list to one, or to the courses without', async () => {
    const mine = await seedOrganisation(t.db);
    const one = await file(mine, 'One', 'Sales');
    await file(mine, 'Two', null);
    const listed = async (category: string) =>
      titlesOf((await listCourses(t.db, { organisationId: mine, category, limit: 9 })).items);
    expect(await listed('SALES')).toEqual(['One']);
    expect(await listed('')).toEqual(['Two']);
    await updateCourse(t.db, unnamed(mine), one.id, { category: null });
    expect(await listed('')).toEqual(['One', 'Two']);
  });
});

describe('creating a course', () => {
  it('stores a title alone as an unpublished course with no content', async () => {
    const course = await createCourse(t.db, unnamed(org), {
      title: 'Draft',
      description: null,
      content: null,
    });
    expect(course).toMatchObject({ title: 'Draft', published: false, kind: null });
  });

  it('stores the content it is given', async () => {
    const course = await createCourse(t.db, unnamed(org), {
      title: 'Video',
      description: 'About',
      content: VIDEO_CONTENT,
    });
    expect(course).toMatchObject({ ...VIDEO_CONTENT, description: 'About', published: false });
  });
});

describe('reading a course', () => {
  it('finds one in the organisation', async () => {
    const id = await seedCourse(t.db, org);
    expect((await findCourse(t.db, org, id))?.id).toBe(id);
  });

  it('does not find one that belongs to another organisation', async () => {
    const id = await seedCourse(t.db, other);
    expect(await findCourse(t.db, org, id)).toBeUndefined();
  });
});

describe('listing courses', () => {
  let listOrg: string;

  beforeAll(async () => {
    listOrg = await seedOrganisation(t.db);
    await seedCourse(t.db, listOrg, { title: 'banana' });
    await seedCourse(t.db, listOrg, { title: 'Apple', published: false });
    await seedCourse(t.db, listOrg, { title: 'cherry 100%', ...VIDEO_CONTENT });
    await seedCourse(t.db, listOrg, { title: 'apple' });
    await seedCourse(t.db, other, { title: 'avocado' });
  });

  const list = (filter: Partial<Parameters<typeof listCourses>[1]> = {}) =>
    listCourses(t.db, { organisationId: listOrg, limit: 10, ...filter });

  it('orders by title without regard to case, and never crosses organisations', async () => {
    const page = await list();
    expect(titlesOf(page.items).map((title) => title.toLowerCase())).toEqual([
      'apple',
      'apple',
      'banana',
      'cherry 100%',
    ]);
    expect(page.next).toBeNull();
  });

  it('pages through every course once, also across equal titles', async () => {
    const seen: string[] = [];
    let after: Awaited<ReturnType<typeof list>>['next'] = null;
    do {
      const page = await list({ limit: 1, after: after ?? undefined });
      seen.push(...page.items.map((course) => course.id));
      after = page.next;
    } while (after);
    expect(seen).toHaveLength(4);
    expect(new Set(seen).size).toBe(4);
  });

  it('searches in the title, in any case', async () => {
    expect(titlesOf((await list({ search: 'APP' })).items)).toHaveLength(2);
  });

  it.each(['%', '_', '\\'])('treats %s in a search as that character', async (search) => {
    const expected = search === '%' ? ['cherry 100%'] : [];
    expect(titlesOf((await list({ search })).items)).toEqual(expected);
  });

  it('filters by published', async () => {
    expect(titlesOf((await list({ published: false })).items)).toEqual(['Apple']);
  });

  it('filters by kind', async () => {
    expect(titlesOf((await list({ kind: 'video' })).items)).toEqual(['cherry 100%']);
  });
});

describe('changing a course', () => {
  it('changes only what it is given', async () => {
    const id = await seedCourse(t.db, org, { title: 'Before', description: 'Kept' });
    const result = await updateCourse(t.db, unnamed(org), id, { title: 'After' });
    expect(result).toMatchObject({
      status: 'updated',
      course: { title: 'After', description: 'Kept', ...LINK_CONTENT },
    });
  });

  it('replaces the content as a whole', async () => {
    const id = await seedCourse(t.db, org, { published: false });
    const result = await updateCourse(t.db, unnamed(org), id, { content: VIDEO_CONTENT });
    expect(result).toMatchObject({ status: 'updated', course: VIDEO_CONTENT });
  });

  it('does not find a course of another organisation, and leaves it as it was', async () => {
    const id = await seedCourse(t.db, other, { title: 'Theirs' });
    expect(await updateCourse(t.db, unnamed(org), id, { title: 'Mine' })).toEqual({
      status: 'not_found',
    });
    expect((await findCourse(t.db, other, id))?.title).toBe('Theirs');
  });

  it('refuses another kind once someone has started the course', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    await t.db.insert(attempts).values({ organisationId: org, enrolmentId: enrolment.id });
    const result = await updateCourse(t.db, unnamed(org), enrolment.courseId, {
      content: VIDEO_CONTENT,
    });
    expect(result).toEqual({ status: 'kind_in_use' });
  });

  it('allows another kind while nobody has started it', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    const result = await updateCourse(t.db, unnamed(org), enrolment.courseId, {
      content: VIDEO_CONTENT,
    });
    expect(result.status).toBe('updated');
  });

  it('allows other content of the same kind after someone has started it', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    await t.db.insert(attempts).values({ organisationId: org, enrolmentId: enrolment.id });
    const content = { ...LINK_CONTENT, contentUrl: 'https://example.test/new' };
    const result = await updateCourse(t.db, unnamed(org), enrolment.courseId, { content });
    expect(result).toMatchObject({ status: 'updated', course: content });
  });

  it('refuses to leave a published video without its duration', async () => {
    const id = await seedCourse(t.db, org, VIDEO_CONTENT);
    const content = { ...VIDEO_CONTENT, durationSeconds: null };
    expect(await updateCourse(t.db, unnamed(org), id, { content })).toEqual({
      status: 'not_launchable',
    });
  });
});

describe('publishing', () => {
  it('publishes a course that has content', async () => {
    const id = await seedCourse(t.db, org, { published: false });
    expect(await setPublished(t.db, unnamed(org), id, true)).toMatchObject({
      status: 'updated',
      course: { published: true },
    });
  });

  it.each([
    ['a course with no content', { kind: null, contentUrl: null, completionRule: null }],
    ['a video with no duration', { ...VIDEO_CONTENT, durationSeconds: null }],
  ])('refuses %s', async (_, content) => {
    const id = await seedCourse(t.db, org, { ...content, published: false });
    expect(await setPublished(t.db, unnamed(org), id, true)).toEqual({ status: 'not_launchable' });
    expect((await findCourse(t.db, org, id))?.published).toBe(false);
  });

  it('unpublishes', async () => {
    const id = await seedCourse(t.db, org);
    expect(await setPublished(t.db, unnamed(org), id, false)).toMatchObject({
      status: 'updated',
      course: { published: false },
    });
  });

  it('does not find a course of another organisation', async () => {
    const id = await seedCourse(t.db, other, { published: false });
    expect(await setPublished(t.db, unnamed(org), id, true)).toEqual({ status: 'not_found' });
    expect((await findCourse(t.db, other, id))?.published).toBe(false);
  });

  it('does not find a course that does not exist', async () => {
    expect(await setPublished(t.db, unnamed(org), MISSING, true)).toEqual({ status: 'not_found' });
  });
});

describe('deleting a course', () => {
  const exists = async (id: string) =>
    (await t.db.select().from(courses).where(eq(courses.id, id))).length === 1;

  it('removes a course nobody is enrolled in', async () => {
    const id = await seedCourse(t.db, org);
    expect(await deleteCourse(t.db, unnamed(org), id)).toBe('deleted');
    expect(await exists(id)).toBe(false);
  });

  it('refuses while anyone is enrolled, and keeps the course', async () => {
    const { courseId } = await seedEnrolment(t.db, org);
    expect(await deleteCourse(t.db, unnamed(org), courseId)).toBe('has_enrolments');
    expect(await exists(courseId)).toBe(true);
  });

  it('refuses when the only enrolment was removed, so its history stays', async () => {
    const enrolment = await seedEnrolment(t.db, org);
    await removeEnrolment(t.db, enrolment);
    expect(await deleteCourse(t.db, unnamed(org), enrolment.courseId)).toBe('has_enrolments');
    expect(await exists(enrolment.courseId)).toBe(true);
  });

  it('does not find a course of another organisation, and keeps it', async () => {
    const id = await seedCourse(t.db, other);
    expect(await deleteCourse(t.db, unnamed(org), id)).toBe('not_found');
    expect(await exists(id)).toBe(true);
  });
});
