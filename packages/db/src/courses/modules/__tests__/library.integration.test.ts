import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LINK_CONTENT, seedCourse } from '../../../__tests__/course-seeds.js';
import { seedLibraryItem } from '../../../__tests__/library-seeds.js';
import { COACH_ITEM, ROLEPLAY_ITEM, VIDEO_ITEM } from '../../../__tests__/module-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../../__tests__/test-db.js';
import { setLibraryItemArchived, updateLibraryItem } from '../../../library/index.js';
import { findLibraryItem } from '../../../library/read.js';
import * as schema from '../../../schema.js';
import { addScormPackage } from '../../scorm/index.js';
import { newPackage } from '../../../__tests__/scorm-seeds.js';
import { findCourseModules, saveCourseModules, type SentModule } from '../index.js';

const { courseItems } = schema;
const EMPTY = { published: false, kind: null, contentUrl: null, completionRule: null };
const OTHER_LINK = { ...LINK_CONTENT, contentUrl: 'https://example.test/other' };

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const actor = () => ({ id: null, organisationId: org, requestId: null });
const save = (courseId: string, items: SentModule['items'], revision = 0) =>
  saveCourseModules(t.db, actor(), { courseId, revision, modules: [{ title: 'One', items }] });
const itemsOf = (courseId: string) =>
  t.db.select().from(courseItems).where(eq(courseItems.courseId, courseId));
const used = async (id: string) => (await findLibraryItem(t.db, org, id))?.usedInCourses;

/** A course with one item, copied from the library. */
async function withCopy(values: Parameters<typeof seedLibraryItem>[2] = {}) {
  const libraryItemId = await seedLibraryItem(t.db, org, values);
  const courseId = await seedCourse(t.db, org, EMPTY);
  expect(await save(courseId, [{ libraryItemId }])).toMatchObject({ status: 'saved' });
  const [item] = await itemsOf(courseId);
  return { libraryItemId, courseId, item };
}

describe('a new item from the library', () => {
  it.each([
    ['link', { ...LINK_CONTENT, completionRule: 'on_open' }],
    ['video', { ...VIDEO_ITEM, completionPercent: 70 }],
  ] as const)('is a copy of the %s there, and knows where it came from', async (_, content) => {
    const { libraryItemId, item } = await withCopy({
      ...content,
      title: 'Welcome',
      description: 'Start here',
    });
    expect(item).toMatchObject({ ...content, title: 'Welcome', description: 'Start here' });
    expect(item.libraryItemId).toBe(libraryItemId);
    expect(item.id).not.toBe(libraryItemId);
    expect(await used(libraryItemId)).toBe(1);
  });

  it('is called what the author calls it, and can go without a description', async () => {
    const libraryItemId = await seedLibraryItem(t.db, org, { title: 'Theirs', description: 'x' });
    const courseId = await seedCourse(t.db, org, EMPTY);
    await save(courseId, [{ libraryItemId, title: 'Mine', description: null }, { libraryItemId }]);
    const titles = (await itemsOf(courseId)).map(({ title, description }) => [title, description]);
    expect(titles.sort()).toEqual([
      ['Mine', null],
      ['Theirs', 'x'],
    ]);
  });

  it('stays as it is when the library changes, and when the course is saved again', async () => {
    const { libraryItemId, courseId, item } = await withCopy();
    await updateLibraryItem(t.db, actor(), libraryItemId, {
      title: 'Newer',
      content: { ...OTHER_LINK, contentUrl: OTHER_LINK.contentUrl },
    });
    expect(await itemsOf(courseId)).toEqual([item]);

    await setLibraryItemArchived(t.db, actor(), libraryItemId, true);
    await save(courseId, [{ id: item.id, title: 'Renamed', description: null }], 1);
    const { contentUrl } = item;
    expect(await itemsOf(courseId)).toMatchObject([
      { title: 'Renamed', contentUrl, libraryItemId },
    ]);
  });

  it('is no longer the one from the library once it plays something else', async () => {
    const byHand = await withCopy(LINK_CONTENT);
    const kept = { id: byHand.item.id, title: 'Kept', description: null };
    await save(byHand.courseId, [{ ...kept, content: LINK_CONTENT }], 1);
    expect(await used(byHand.libraryItemId)).toBe(1);
    await save(byHand.courseId, [{ ...kept, content: OTHER_LINK }], 2);
    expect(await itemsOf(byHand.courseId)).toMatchObject([{ libraryItemId: null }]);

    const uploaded = await withCopy();
    const target = { itemId: uploaded.item.id };
    await addScormPackage(t.db, actor(), { ...newPackage(uploaded.courseId), target });
    expect(await itemsOf(uploaded.courseId)).toMatchObject([
      { kind: 'scorm', libraryItemId: null },
    ]);
  });
});

describe('what the library does not offer', () => {
  const elsewhere = async () => seedLibraryItem(t.db, await seedOrganisation(t.db));
  const putAway = async () => {
    const id = await seedLibraryItem(t.db, org);
    await setLibraryItemArchived(t.db, actor(), id, true);
    return id;
  };

  it.each([
    ['an item of another organisation', elsewhere],
    ['one that was put away', putAway],
    ['one that is not there', async () => randomUUID()],
  ])('refuses %s, says which it is, and saves nothing', async (_, given) => {
    const courseId = await seedCourse(t.db, org, EMPTY);
    const offered = { libraryItemId: await seedLibraryItem(t.db, org) };
    const result = await saveCourseModules(t.db, actor(), {
      courseId,
      revision: 0,
      modules: [
        { title: 'One', items: [offered] },
        { title: 'Two', items: [offered, { libraryItemId: await given() }] },
      ],
    });
    expect(result).toEqual({ status: 'not_offered', at: { module: 1, item: 1 } });
    expect(await findCourseModules(t.db, org, courseId)).toMatchObject({
      revision: 0,
      modules: [],
    });
  });

  it.each([
    ['coach', COACH_ITEM],
    ['roleplay', ROLEPLAY_ITEM],
  ])('refuses a %s, which learners cannot open as an item yet', async (_, content) => {
    const libraryItemId = await seedLibraryItem(t.db, org, { ...content, title: 'The call' });
    const courseId = await seedCourse(t.db, org, EMPTY);
    expect(await save(courseId, [{ libraryItemId }])).toMatchObject({
      status: 'not_openable',
      item: { title: 'The call' },
    });
    expect(await itemsOf(courseId)).toEqual([]);
  });

  it('says first that someone else changed the course', async () => {
    const { courseId } = await withCopy();
    expect(await save(courseId, [{ libraryItemId: randomUUID() }], 0)).toEqual({
      status: 'modules_changed',
    });
  });
});
