import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { seedLibraryItem } from '../../__tests__/library-seeds.js';
import {
  COACH_ITEM,
  LINK_ITEM,
  ROLEPLAY_ITEM,
  SCORM_ITEM,
  seedItem,
  seedModule,
  storedModules,
  VIDEO_ITEM,
} from '../../__tests__/module-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';

const { libraryItems } = schema;
type NewItem = typeof libraryItems.$inferInsert;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const add = (values: object) => seedLibraryItem(t.db, org, values as Partial<NewItem>);

const moduleOf = async (organisationId: string) => {
  const content = { published: false, kind: null, contentUrl: null, completionRule: null };
  const courseId = await seedCourse(t.db, organisationId, content);
  return seedModule(t.db, { organisationId, courseId });
};

describe('a library item', () => {
  it.each([
    ['a web page', LINK_ITEM],
    ['a video with its length', VIDEO_ITEM],
    ['a video whose length is not known yet', { ...VIDEO_ITEM, durationSeconds: null }],
    ['a coach', COACH_ITEM],
    ['a roleplay', ROLEPLAY_ITEM],
    ['an item with a picture', { thumbnailUrl: 'https://images.example.test/a.webp' }],
  ])('is stored as %s', async (_, values) => {
    expect(await sqlStateOf(add(values))).toBeUndefined();
  });

  it.each([
    ['an empty title', { title: '' }],
    ['a title longer than 200 characters', { title: 'a'.repeat(201) }],
    ['a description longer than 500 characters', { description: 'a'.repeat(501) }],
    ['a kind outside the list', { kind: 'text' }],
    ['a SCORM package', { ...SCORM_ITEM, contentUrl: 'https://example.test/' }],
    ['a javascript address', { contentUrl: 'javascript:alert(1)' }],
    ['a picture that is not an address', { thumbnailUrl: 'data:image/png;base64,AA' }],
    ['a coach with no id at its server', { ...COACH_ITEM, launchTargetId: null }],
    ['a coach at an address with a question', { ...COACH_ITEM, contentUrl: 'https://c.test/?a=1' }],
    ['a web page completed by watching', { completionRule: 'watched_share' }],
    ['a video with no watched share', { ...VIDEO_ITEM, completionPercent: null }],
    ['a length longer than a day', { ...VIDEO_ITEM, durationSeconds: 86_401 }],
  ])('is refused with %s', async (_, values) => {
    expect(await sqlStateOf(add(values))).toBe(SQLSTATE.check);
  });

  it('stays when the person who added it is gone', async () => {
    const addedBy = await seedPerson(t.db, org);
    const id = await add({ addedBy });
    await t.db.delete(schema.users).where(eq(schema.users.id, addedBy));
    const [item] = await t.db.select().from(libraryItems).where(eq(libraryItems.id, id));
    expect(item).toMatchObject({ addedBy: null, title: LINK_ITEM.title });
  });

  it('goes with its organisation, also when a course has it', async () => {
    const other = await seedOrganisation(t.db);
    const libraryItemId = await seedLibraryItem(t.db, other);
    await seedItem(t.db, await moduleOf(other), 0, { libraryItemId });
    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, other));
    const left = await t.db.select().from(libraryItems).where(eq(libraryItems.id, libraryItemId));
    expect(left).toEqual([]);
  });
});

describe('an item of a course that came from the library', () => {
  it('has no such link unless it is given', async () => {
    const module = await moduleOf(org);
    await seedItem(t.db, module);
    const [item] = await storedModules.itemsOf(t.db, module.courseId);
    expect(item.libraryItemId).toBeNull();
  });

  it('cannot point into the library of another organisation', async () => {
    const theirs = await seedLibraryItem(t.db, await seedOrganisation(t.db));
    const added = seedItem(t.db, await moduleOf(org), 0, { libraryItemId: theirs });
    expect(await sqlStateOf(added)).toBe(SQLSTATE.foreignKey);
  });

  // The migration says which column is set to null. Without that the organisation would be too.
  it('stays in its course, with its organisation, when the library item is deleted', async () => {
    const libraryItemId = await add({});
    const module = await moduleOf(org);
    await seedItem(t.db, module, 0, { ...VIDEO_ITEM, libraryItemId });

    await t.db.delete(libraryItems).where(eq(libraryItems.id, libraryItemId));

    const [item] = await storedModules.itemsOf(t.db, module.courseId);
    expect(item).toMatchObject({ ...VIDEO_ITEM, libraryItemId: null, organisationId: org });
  });
});
