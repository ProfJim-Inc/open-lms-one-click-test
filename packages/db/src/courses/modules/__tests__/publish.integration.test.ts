import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  finishedAt,
  hideItem,
  type InModules,
  seedInModules,
} from '../../../__tests__/course-item-seeds.js';
import { LINK_CONTENT, seedCourse, stored, unnamed } from '../../../__tests__/course-seeds.js';
import {
  COACH_ITEM,
  ROLEPLAY_ITEM,
  seedItem,
  seedModule,
  VIDEO_ITEM,
} from '../../../__tests__/module-seeds.js';
import { newPackage } from '../../../__tests__/scorm-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { setPublished } from '../../authoring.js';
import { launchItem } from '../../items/launch.js';
import { confirmCompletion } from '../../progress.js';
import { addScormPackage } from '../../scorm/index.js';
import { findCourseModules, saveCourseModules } from '../index.js';

const { attempts } = schema;
const EMPTY = { published: false, kind: null, contentUrl: null, completionRule: null };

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

describe('publishing a course made of modules', () => {
  async function draft() {
    const courseId = await seedCourse(t.db, org, EMPTY);
    return { courseId, module: await seedModule(t.db, { organisationId: org, courseId }) };
  }

  it('needs an item, and the length of every video', async () => {
    const { courseId, module } = await draft();
    expect(await setPublished(t.db, unnamed(org), courseId, true)).toEqual({
      status: 'not_launchable',
    });
    await seedItem(t.db, module, 0);
    await seedItem(t.db, module, 1, { ...VIDEO_ITEM, durationSeconds: null });
    expect(await setPublished(t.db, unnamed(org), courseId, true)).toEqual({
      status: 'not_launchable',
    });
  });

  it.each([COACH_ITEM, ROLEPLAY_ITEM])('is refused with a $kind in it, by name', async (closed) => {
    const { courseId, module } = await draft();
    await seedItem(t.db, module, 0);
    const id = await seedItem(t.db, module, 1, { ...closed, title: 'The call' });
    const publish = () => setPublished(t.db, unnamed(org), courseId, true);

    expect(await publish()).toEqual({ status: 'not_openable', item: { id, title: 'The call' } });
    expect((await stored.course(t.db, courseId)).published).toBe(false);

    await hideItem(t.db, id);
    expect(await publish()).toMatchObject({ status: 'updated', course: { published: true } });
  });

  it('goes on and off', async () => {
    const { courseId, module } = await draft();
    await seedItem(t.db, module, 0, VIDEO_ITEM);
    for (const published of [true, true, false]) {
      expect(await setPublished(t.db, unnamed(org), courseId, published)).toMatchObject({
        status: 'updated',
        course: { published },
      });
    }
  });

  it('is not for another organisation', async () => {
    const { courseId, module } = await draft();
    await seedItem(t.db, module, 0);
    const elsewhere = await seedOrganisation(t.db);
    expect(await setPublished(t.db, unnamed(elsewhere), courseId, true)).toEqual({
      status: 'not_found',
    });
  });
});

describe('people in the middle of a course that changes', () => {
  /** Someone who has finished the first of two items. */
  async function halfway() {
    const who = await seedInModules(t.db, org, [{}, {}]);
    const launched = await launchItem(t.db, { ...who, itemId: who.items[0] });
    const attemptId = launched.status === 'launched' ? launched.attempt.id : '';
    await confirmCompletion(t.db, { ...who, attemptId });
    return who;
  }

  async function removeSecond({ courseId, module, items }: InModules) {
    const { revision } = (await findCourseModules(t.db, org, courseId))!;
    const kept = { id: items[0], title: 'Kept', description: null, content: LINK_CONTENT };
    const modules = [{ id: module.id, title: 'Module', items: [kept] }];
    return saveCourseModules(t.db, actor(), { courseId, revision, modules });
  }

  const progressOf = async ({ id }: InModules) =>
    (
      await t.db
        .select()
        .from(attempts)
        .where(and(eq(attempts.enrolmentId, id), isNull(attempts.itemId)))
    )[0].progress;

  it('have finished it when what they had left is taken out', async () => {
    const who = await halfway();
    expect(await finishedAt(t.db, who.id)).toBeNull();
    expect(await removeSecond(who)).toMatchObject({ status: 'saved' });
    expect(await finishedAt(t.db, who.id)).toBeInstanceOf(Date);
  });

  it('have finished it when that was done while the course was off, once it is on', async () => {
    const who = await halfway();
    await setPublished(t.db, unnamed(org), who.courseId, false);
    await removeSecond(who);
    expect(await finishedAt(t.db, who.id)).toBeNull();
    await setPublished(t.db, unnamed(org), who.courseId, true);
    expect(await finishedAt(t.db, who.id)).toBeInstanceOf(Date);
  });

  it('have more left when a package is added, and stay finished when they were', async () => {
    const [who, done] = [await halfway(), await halfway()];
    await removeSecond(done);
    const before = await finishedAt(t.db, done.id);
    for (const { courseId, module } of [who, done]) {
      const target = { moduleId: module.id };
      await addScormPackage(t.db, actor(), newPackage(courseId, { target }));
    }
    expect(await progressOf(who)).toBeCloseTo(1 / 3);
    expect(await finishedAt(t.db, who.id)).toBeNull();
    expect(await finishedAt(t.db, done.id)).toEqual(before);
  });
});
