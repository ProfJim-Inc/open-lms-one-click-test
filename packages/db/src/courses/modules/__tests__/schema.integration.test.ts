import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LINK_CONTENT, seedCourse } from '../../../__tests__/course-seeds.js';
import {
  COACH_ITEM,
  LINK_ITEM,
  ROLEPLAY_ITEM,
  SCORM_ITEM,
  seedItem,
  seedModule,
  storedModules,
  VIDEO_ITEM,
  type SeededModule,
} from '../../../__tests__/module-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';

const { courseModules, courses, MAX_COURSE_MODULES, MAX_MODULE_ITEMS } = schema;

type NewItem = typeof schema.courseItems.$inferInsert;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const draft = (organisationId = org) =>
  seedCourse(t.db, organisationId, {
    published: false,
    kind: null,
    contentUrl: null,
    completionRule: null,
  });

async function aModule(organisationId = org): Promise<SeededModule> {
  const courseId = await draft(organisationId);
  return seedModule(t.db, { organisationId, courseId });
}

const addModule = (courseId: string, values: Partial<typeof courseModules.$inferInsert>) =>
  t.db
    .insert(courseModules)
    .values({ organisationId: org, courseId, title: 'M', position: 0, ...values });

describe('a module of a course', () => {
  it('keeps its title, its place and when it was made and changed', async () => {
    const { courseId } = await aModule();
    const [row] = await storedModules.modulesOf(t.db, courseId);
    expect(row).toMatchObject({ title: 'Module 1', position: 0 });
    expect(row.createdAt).toBeInstanceOf(Date);
    expect(row.updatedAt).toBeInstanceOf(Date);
  });

  it.each([
    ['an empty title', { title: '' }],
    ['a title longer than 200 characters', { title: 'a'.repeat(201) }],
    ['a place before the first', { position: -1 }],
    ['a place past the last a course may have', { position: MAX_COURSE_MODULES }],
  ])('is refused with %s', async (_, values) => {
    expect(await sqlStateOf(addModule(await draft(), values))).toBe(SQLSTATE.check);
  });

  it('takes the last place a course may have', async () => {
    const added = addModule(await draft(), { position: MAX_COURSE_MODULES - 1 });
    expect(await sqlStateOf(added)).toBeUndefined();
  });

  it('cannot be in a course of another organisation', async () => {
    const elsewhere = await draft(await seedOrganisation(t.db));
    expect(await sqlStateOf(addModule(elsewhere, {}))).toBe(SQLSTATE.foreignKey);
  });
});

describe('an item of a module', () => {
  it.each([
    ['a web page done by confirming', LINK_ITEM],
    ['a web page done by opening', { ...LINK_ITEM, completionRule: 'on_open' }],
    ['a video with its length', VIDEO_ITEM],
    ['a video whose length is not known yet', { ...VIDEO_ITEM, durationSeconds: null }],
    ['a coach', COACH_ITEM],
    ['a roleplay', ROLEPLAY_ITEM],
    ['a SCORM package', SCORM_ITEM],
    ['a cmi5 package', { ...SCORM_ITEM, kind: 'cmi5' }],
    ['an item with a description', { description: 'What this course covers' }],
    ['the last place a module may have', { position: MAX_MODULE_ITEMS - 1 }],
  ])('is stored as %s', async (_, values) => {
    const added = seedItem(t.db, await aModule(), 0, values as Partial<NewItem>);
    expect(await sqlStateOf(added)).toBeUndefined();
  });

  it.each([
    ['an empty title', { title: '' }],
    ['a title longer than 200 characters', { title: 'a'.repeat(201) }],
    ['a kind outside the list', { kind: 'game' }],
    ['a description longer than 500 characters', { description: 'a'.repeat(501) }],
    ['an assessment, which has no player yet', { kind: 'assessment' }],
    ['a SCORM package at an address', { ...SCORM_ITEM, contentUrl: 'https://example.test/' }],
    ['a web page with no address', { contentUrl: null }],
    ['a coach with no id at its server', { ...COACH_ITEM, launchTargetId: null }],
    ['a coach at an address with a question', { ...COACH_ITEM, contentUrl: 'https://c.test/?a=1' }],
    ['a web page with an id at a server', { launchTargetId: 'agent-42' }],
    ['no module although it is not removed', { moduleId: null }],
    ['a module although it is removed', { removedAt: new Date() }],
    ['a place before the first', { position: -1 }],
    ['a place past the last a module may have', { position: MAX_MODULE_ITEMS }],
    ['a javascript address', { contentUrl: 'javascript:alert(1)' }],
    [
      'an address longer than 2048 characters',
      { contentUrl: `https://e.test/${'a'.repeat(2048)}` },
    ],
    ['a web page completed by watching', { completionRule: 'watched_share' }],
    ['a web page with a length', { durationSeconds: 60 }],
    ['a web page with a watched share', { completionPercent: 90 }],
    ['a video completed by confirming', { ...VIDEO_ITEM, completionRule: 'on_confirm' }],
    ['a video with no watched share', { ...VIDEO_ITEM, completionPercent: null }],
    ['a watched share of zero', { ...VIDEO_ITEM, completionPercent: 0 }],
    ['a watched share above 100', { ...VIDEO_ITEM, completionPercent: 101 }],
    ['a length of zero', { ...VIDEO_ITEM, durationSeconds: 0 }],
    ['a length longer than a day', { ...VIDEO_ITEM, durationSeconds: 86_401 }],
    ['a coach completed by confirming', { ...COACH_ITEM, completionRule: 'on_confirm' }],
    ['a roleplay with a length', { ...ROLEPLAY_ITEM, durationSeconds: 60 }],
    ['a package completed by confirming', { ...SCORM_ITEM, completionRule: 'on_confirm' }],
  ])('is refused with %s', async (_, values) => {
    const added = seedItem(t.db, await aModule(), 0, values as Partial<NewItem>);
    expect(await sqlStateOf(added)).toBe(SQLSTATE.check);
  });

  it.each([['completionRule'], ['title'], ['kind']] as const)(
    'is refused without %s',
    async (column) => {
      const added = seedItem(t.db, await aModule(), 0, { [column]: null } as Partial<NewItem>);
      expect(await sqlStateOf(added)).toBe('23502');
    },
  );

  it('cannot be in a module of another course', async () => {
    const mine = await aModule();
    const other = await aModule();
    const added = seedItem(t.db, { ...mine, courseId: other.courseId });
    expect(await sqlStateOf(added)).toBe(SQLSTATE.foreignKey);
  });
});

describe('deleting', () => {
  async function filled() {
    const module = await aModule();
    await seedItem(t.db, module, 0);
    await seedItem(t.db, module, 1, VIDEO_ITEM);
    return module;
  }

  it('a module removes its items', async () => {
    const { id, courseId } = await filled();
    await t.db.delete(courseModules).where(eq(courseModules.id, id));
    expect(await storedModules.itemsOf(t.db, courseId)).toEqual([]);
  });

  it('a course removes its modules and their items', async () => {
    const { courseId } = await filled();
    await t.db.delete(courses).where(eq(courses.id, courseId));
    expect(await storedModules.modulesOf(t.db, courseId)).toEqual([]);
    expect(await storedModules.itemsOf(t.db, courseId)).toEqual([]);
  });

  it('an organisation removes them with its courses', async () => {
    const other = await seedOrganisation(t.db);
    const module = await aModule(other);
    await seedItem(t.db, module);
    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, other));
    expect(await storedModules.itemsOf(t.db, module.courseId)).toEqual([]);
  });
});

describe('a course made of modules', () => {
  const made = async (values: Partial<typeof courses.$inferInsert>) => {
    const id = await draft();
    return sqlStateOf(t.db.update(courses).set(values).where(eq(courses.id, id)));
  };

  it('is a plain course until it is marked', async () => {
    const [course] = await t.db
      .select()
      .from(courses)
      .where(eq(courses.id, await draft()));
    expect(course.hasModules).toBe(false);
  });

  it('can be published with no content of its own', async () => {
    expect(await made({ hasModules: true, published: true })).toBeUndefined();
  });

  it('holds no content of its own beside its modules', async () => {
    expect(await made({ hasModules: true, ...LINK_CONTENT })).toBe(SQLSTATE.check);
  });

  it('leaves the rule for every other course as it was', async () => {
    expect(await made({ published: true })).toBe(SQLSTATE.check);
  });
});

describe('the reads', () => {
  it.each([
    ['course_modules', 'course_modules_course_position'],
    ['course_items', 'course_items_course_module_position'],
  ])('of %s have an index in the order they are read', async (table, name) => {
    const found = await t.db.execute(
      sql`select indexname from pg_indexes where tablename = ${table} and indexname = ${name}`,
    );
    expect(found.rows).toHaveLength(1);
  });
});
