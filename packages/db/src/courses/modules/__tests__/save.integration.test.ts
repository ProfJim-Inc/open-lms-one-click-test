import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  COACH_CONTENT,
  LINK_CONTENT,
  seedCourse,
  stored,
  VIDEO_CONTENT,
  unnamed,
} from '../../../__tests__/course-seeds.js';
import {
  COACH_ITEM,
  LINK_ITEM,
  SCORM_ITEM,
  seedItem,
  seedModule,
  storedModules,
} from '../../../__tests__/module-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { updateCourse } from '../../authoring.js';
import { findCourseModules, saveCourseModules, type SentModule } from '../index.js';

const { attempts, auditEvents, courseItems, courses, enrolments } = schema;

const EMPTY = { published: false, kind: null, contentUrl: null, completionRule: null };
const page = (title: string, id?: string) => ({
  ...(id ? { id } : {}),
  title,
  description: null,
  content: LINK_CONTENT,
});

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const actor = (organisationId = org) => ({ id: null, organisationId, requestId: 'request-1' });
const save = (courseId: string, revision: number, modules: SentModule[], organisationId = org) =>
  saveCourseModules(t.db, actor(organisationId), { courseId, revision, modules });
const read = async (courseId: string) => (await findCourseModules(t.db, org, courseId))!;
const titlesOf = async (courseId: string) =>
  (await read(courseId)).modules.map(({ title, items }) => [title, items.map((i) => i.title)]);

async function twoModules() {
  const courseId = await seedCourse(t.db, org, EMPTY);
  const course = { organisationId: org, courseId };
  const first = await seedModule(t.db, course, 0, 'Basics');
  const second = await seedModule(t.db, course, 1, 'Practice');
  const a = await seedItem(t.db, first, 0, { title: 'A' });
  const b = await seedItem(t.db, first, 1, { title: 'B' });
  const c = await seedItem(t.db, second, 0, { ...SCORM_ITEM, title: 'C' });
  return { courseId, first: first.id, second: second.id, a, b, c };
}

/** Someone opens an item, which writes the course's attempt and then the item's. */
async function start(courseId: string, itemId: string): Promise<void> {
  const [person] = await t.db
    .insert(schema.users)
    .values({ organisationId: org, email: `${crypto.randomUUID()}@example.test` })
    .returning();
  const [enrolment] = await t.db
    .insert(enrolments)
    .values({ organisationId: org, userId: person.id, courseId })
    .returning();
  const mine = { organisationId: org, enrolmentId: enrolment.id };
  await t.db.insert(attempts).values([mine, { ...mine, itemId, number: 2 }]);
}

const recorded = (courseId: string) =>
  t.db
    .select({ details: auditEvents.details, requestId: auditEvents.requestId })
    .from(auditEvents)
    .where(
      and(eq(auditEvents.targetId, courseId), eq(auditEvents.action, 'course.modules_changed')),
    );

describe('saving the modules of a course', () => {
  it('makes an empty course one of modules, in the order they were sent', async () => {
    const courseId = await seedCourse(t.db, org, EMPTY);
    const result = await save(courseId, 0, [
      { title: 'One', items: [page('A'), page('B')] },
      { title: 'Two', items: [] },
    ]);

    expect(result).toMatchObject({ status: 'saved', course: { revision: 1, canChange: true } });
    expect(await titlesOf(courseId)).toEqual([
      ['One', ['A', 'B']],
      ['Two', []],
    ]);
    expect((await stored.course(t.db, courseId)).hasModules).toBe(true);
  });

  it('keeps ids and content while things move, change and go', async () => {
    const { courseId, first, second, a, c } = await twoModules();
    const result = await save(courseId, 0, [
      { id: second, title: 'Practice', items: [{ id: c, title: 'C2', description: 'New' }] },
      { id: first, title: 'Basics', items: [page('D'), { id: a, title: 'A', description: null }] },
    ]);

    expect(result).toMatchObject({
      status: 'saved',
      counts: {
        modulesAdded: 0,
        modulesChanged: 2,
        modulesRemoved: 0,
        itemsAdded: 1,
        itemsChanged: 2,
        itemsRemoved: 1,
      },
    });
    const { modules } = await read(courseId);
    expect(modules.map((module) => module.id)).toEqual([second, first]);
    expect(modules[0].items).toMatchObject([
      { id: c, title: 'C2', description: 'New', kind: 'scorm', contentUrl: null },
    ]);
    expect(modules[1].items).toMatchObject([
      { title: 'D' },
      { id: a, title: 'A', contentUrl: LINK_ITEM.contentUrl },
    ]);
  });

  it('keeps an item whose own module goes, once it is in another', async () => {
    const { courseId, first, b } = await twoModules();
    await save(courseId, 0, [
      { title: 'New', items: [{ id: b, title: 'B', description: null }] },
      { id: first, title: 'Basics', items: [] },
    ]);
    expect(await titlesOf(courseId)).toEqual([
      ['New', ['B']],
      ['Basics', []],
    ]);
  });

  it('writes nothing and keeps the revision when the list is the same', async () => {
    const { courseId, first, second, a, b, c } = await twoModules();
    const same = (id: string, title: string) => ({ id, title, description: null });
    const before = await stored.course(t.db, courseId);

    const result = await save(courseId, 0, [
      { id: first, title: 'Basics', items: [same(a, 'A'), same(b, 'B')] },
      { id: second, title: 'Practice', items: [same(c, 'C')] },
    ]);

    expect(result).toMatchObject({ status: 'saved', counts: null, course: { revision: 0 } });
    expect(await stored.course(t.db, courseId)).toEqual(before);
    expect(await recorded(courseId)).toEqual([]);
  });

  it('records who changed how much, and no titles', async () => {
    const { courseId, first } = await twoModules();
    await save(courseId, 0, [{ id: first, title: 'Secret plan', items: [] }]);
    expect(await recorded(courseId)).toEqual([
      {
        requestId: 'request-1',
        details: {
          modulesAdded: '0',
          modulesChanged: '1',
          modulesRemoved: '1',
          itemsAdded: '0',
          itemsChanged: '0',
          itemsRemoved: '3',
        },
      },
    ]);
  });
});

describe('an item people have started', () => {
  it('leaves the course when it is removed, and what they did stays', async () => {
    const { courseId, first, a, b } = await twoModules();
    await start(courseId, a);

    await save(courseId, 0, [{ id: first, title: 'Basics', items: [] }]);

    expect(await titlesOf(courseId)).toEqual([['Basics', []]]);
    const left = await storedModules.itemsOf(t.db, courseId);
    expect(left).toMatchObject([{ id: a, moduleId: null, removedAt: expect.any(Date) }]);
    expect(left.map(({ id }) => id)).not.toContain(b);
    expect(await t.db.select().from(attempts).where(eq(attempts.itemId, a))).toHaveLength(1);
    expect(await save(courseId, 1, [{ title: 'Again', items: [page('A', a)] }])).toEqual({
      status: 'unknown',
    });
  });

  it('goes with its module, and is hidden then too', async () => {
    const { courseId, a } = await twoModules();
    await start(courseId, a);
    expect(await save(courseId, 0, [])).toMatchObject({ status: 'saved' });
    expect(await storedModules.itemsOf(t.db, courseId)).toMatchObject([{ id: a, moduleId: null }]);
  });

  it('keeps its kind, but may get another address', async () => {
    const { courseId, first, a } = await twoModules();
    await start(courseId, a);
    const sent = (content: SentModule['items'][number]['content']) => [
      { id: first, title: 'Basics', items: [{ id: a, title: 'A', description: null, content }] },
    ];

    expect(await save(courseId, 0, sent(VIDEO_CONTENT))).toEqual({ status: 'kind_in_use' });
    const contentUrl = 'https://example.test/other';
    expect(await save(courseId, 0, sent({ ...LINK_CONTENT, contentUrl }))).toMatchObject({
      status: 'saved',
    });
    expect((await read(courseId)).modules[0].items).toMatchObject([{ contentUrl, started: true }]);
  });

  it('is the only one whose kind is fixed', async () => {
    const { courseId, first, a, b } = await twoModules();
    await start(courseId, a);
    const items = [{ id: b, title: 'B', description: null, content: VIDEO_CONTENT }];
    const saved = await save(courseId, 0, [{ id: first, title: 'Basics', items }]);
    expect(saved).toMatchObject({ status: 'saved' });
  });
});

describe('a save that is refused', () => {
  it.each([
    ['an older revision', 0, 'modules_changed'],
    ['a revision there never was', 5, 'modules_changed'],
  ])('for %s leaves everything as it was', async (_, revision, status) => {
    const { courseId } = await twoModules();
    await t.db.update(courses).set({ modulesRevision: 3 }).where(eq(courses.id, courseId));
    expect(await save(courseId, revision, [])).toEqual({ status });
    expect(await titlesOf(courseId)).toHaveLength(2);
  });

  it('for a module or an item of another course', async () => {
    const mine = await twoModules();
    const other = await twoModules();
    const kept = { id: other.a, title: 'A', description: null };
    for (const modules of [
      [{ id: other.first, title: 'Taken', items: [] }],
      [{ title: 'Mine', items: [kept] }],
      [{ title: 'Mine', items: [{ ...kept, content: LINK_CONTENT }] }],
    ]) {
      expect(await save(mine.courseId, 0, modules)).toEqual({ status: 'unknown' });
    }
    expect(await titlesOf(other.courseId)).toHaveLength(2);
  });

  it('for a course of another organisation', async () => {
    const { courseId } = await twoModules();
    const elsewhere = await seedOrganisation(t.db);
    expect(await save(courseId, 0, [], elsewhere)).toEqual({ status: 'not_found' });
    expect(await findCourseModules(t.db, elsewhere, courseId)).toBeUndefined();
  });

  it('for a published course that would have nothing to open', async () => {
    const { courseId, first } = await twoModules();
    await t.db.update(courses).set({ published: true }).where(eq(courses.id, courseId));
    const unmeasured = { ...VIDEO_CONTENT, durationSeconds: null };
    const film = { title: 'Film', description: null, content: unmeasured };

    expect(await save(courseId, 0, [])).toEqual({ status: 'not_launchable' });
    expect(await save(courseId, 0, [{ title: 'M', items: [page('A'), film] }])).toEqual({
      status: 'not_launchable',
    });
    expect(await save(courseId, 0, [{ id: first, title: 'M', items: [page('A')] }])).toMatchObject({
      status: 'saved',
    });
  });
});

describe('a course made of modules', () => {
  it('has no content of its own to change', async () => {
    const { courseId } = await twoModules();
    const changed = await updateCourse(t.db, unnamed(org), courseId, { content: LINK_CONTENT });
    expect(changed).toEqual({ status: 'has_modules' });
    expect(await updateCourse(t.db, unnamed(org), courseId, { title: 'Renamed' })).toMatchObject({
      status: 'updated',
    });
  });

  it('keeps what a coach is known by at its own server', async () => {
    const { courseId, first } = await twoModules();
    const module = { id: first, organisationId: org, courseId };
    const id = await seedItem(t.db, module, 2, COACH_ITEM);
    await save(courseId, 0, [{ title: 'M', items: [{ id, title: 'Coach', description: null }] }]);
    const [row] = await t.db.select().from(courseItems).where(eq(courseItems.id, id));
    expect(row).toMatchObject({ kind: 'coach', launchTargetId: COACH_ITEM.launchTargetId });
  });
});

describe('an item that learners cannot open yet', () => {
  const coach = { title: 'Coach', description: null, content: COACH_CONTENT };

  it('is not added, also while the course is unpublished', async () => {
    const { courseId, first, a, b } = await twoModules();
    const kept = [a, b].map((id) => ({ id, title: 'Kept', description: null }));
    const modules = [{ id: first, title: 'Basics', items: [...kept, coach] }];

    expect(await save(courseId, 0, modules)).toMatchObject({
      status: 'not_openable',
      item: { title: 'Coach' },
    });
    expect(await titlesOf(courseId)).toEqual([
      ['Basics', ['A', 'B']],
      ['Practice', ['C']],
    ]);
  });

  it('that is there already does not stop its author from changing the rest', async () => {
    const courseId = await seedCourse(t.db, org, EMPTY);
    const module = await seedModule(t.db, { organisationId: org, courseId }, 0, 'Basics');
    const id = await seedItem(t.db, module, 0, COACH_ITEM);
    const items = [{ id, title: 'Renamed', description: null }];
    const saved = await save(courseId, 0, [{ id: module.id, title: 'Basics', items }]);
    expect(saved).toMatchObject({ status: 'saved', counts: { itemsChanged: 1 } });
  });
});
