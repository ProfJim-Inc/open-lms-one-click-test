import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  finishedAt,
  hideItem,
  saveItems,
  seedInModules,
  type InModules,
} from '../../../__tests__/course-item-seeds.js';
import { ageAttempt, seedEnrolment, stored } from '../../../__tests__/course-seeds.js';
import { joinGroup, seedRule } from '../../../__tests__/enrolment-rules.js';
import { seedGroup } from '../../../__tests__/groups.js';
import { seedItem, VIDEO_ITEM } from '../../../__tests__/module-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { wholeOrganisation } from '../../../unit-scope.js';
import { enrol, removeEnrolment } from '../../enrolments.js';
import { launchCourse } from '../../launch.js';
import { listCourseLearners, listMyCourses } from '../../lists.js';
import { findMyCourse } from '../../my-course.js';
import { confirmCompletion, reportProgress } from '../../progress.js';
import { launchItem } from '../launch.js';
import { findMyOutline } from '../outline.js';

const { attempts, courses, learnerActivity } = schema;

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

const links = (count: number) =>
  seedInModules(
    t.db,
    org,
    Array.from({ length: count }, () => ({})),
  );

async function open(who: InModules, itemId: string) {
  const result = await launchItem(t.db, { ...who, itemId });
  if (result.status !== 'launched') {
    throw new Error(`the launch was refused: ${result.status}`);
  }
  return result;
}

async function finish(who: InModules, itemId: string) {
  const { attempt } = await open(who, itemId);
  const result = await confirmCompletion(t.db, { ...who, attemptId: attempt.id });
  if (result.status !== 'ok') {
    throw new Error(`it was refused: ${result.status}`);
  }
  return result.attempt;
}

const courseRow = async (who: InModules) =>
  (
    await t.db
      .select()
      .from(attempts)
      .where(and(eq(attempts.enrolmentId, who.id), isNull(attempts.itemId)))
  )[0];

describe('opening an item', () => {
  it('starts the item and the course, and finishes neither', async () => {
    const who = await links(2);

    const { attempt, item } = await open(who, who.items[0]);

    expect(item?.id).toBe(who.items[0]);
    expect(attempt).toMatchObject({ progress: 0, completedAt: null });
    expect(await courseRow(who)).toMatchObject({ number: 1, progress: 0, completedAt: null });
    expect(await finishedAt(t.db, who.id)).toBeNull();
  });

  it('again carries on with the same attempt, under a new launch', async () => {
    const who = await links(2);
    const first = await open(who, who.items[0]);
    const second = await open(who, who.items[0]);

    expect(second.attempt.id).toBe(first.attempt.id);
    expect(second.launchId).not.toBe(first.launchId);
    expect(await stored.attemptsOf(t.db, who.id)).toHaveLength(2);
  });

  it('that is done once opened counts at once', async () => {
    const who = await seedInModules(t.db, org, [{ completionRule: 'on_open' }, {}]);
    await open(who, who.items[0]);
    expect(await courseRow(who)).toMatchObject({ progress: 0.5, completedAt: null });

    const only = await seedInModules(t.db, org, [{ completionRule: 'on_open' }]);
    await open(only, only.items[0]);
    expect(await finishedAt(t.db, only.id)).toBeInstanceOf(Date);
  });

  const refusal = async (who: InModules, itemId: string) =>
    (await launchItem(t.db, { ...who, itemId })).status;

  it('is refused for an item of another course, a removed one, and one that is not there', async () => {
    const who = await links(2);
    const elsewhere = await links(1);
    await hideItem(t.db, who.items[1]);

    expect(await refusal(who, elsewhere.items[0])).toBe('item_not_found');
    expect(await refusal(who, who.items[1])).toBe('item_not_found');
    expect(await refusal(who, crypto.randomUUID())).toBe('item_not_found');
    expect(await stored.attemptsOf(t.db, who.id)).toEqual([]);
  });

  it('says nothing about an item to someone with no standing in the course', async () => {
    const who = await links(1);
    const stranger = { ...who, userId: await seedPerson(t.db, org, { status: 'active' }) };
    const outsider = {
      ...who,
      organisationId: other,
      userId: await seedPerson(t.db, other, { status: 'active' }),
    };

    for (const itemId of [who.items[0], crypto.randomUUID()]) {
      expect(await refusal(stranger, itemId)).toBe('not_enrolled');
      expect(await refusal(outsider, itemId)).toBe('not_found');
    }
  });

  it('starts nothing for a kind the caller cannot open', async () => {
    const who = await links(1);
    const result = await launchItem(t.db, { ...who, itemId: who.items[0], kinds: ['video'] });
    expect(result.status).toBe('wrong_kind');
    expect(await stored.attemptsOf(t.db, who.id)).toEqual([]);
  });

  it('writes nothing when what comes with it fails', async () => {
    const who = await links(1);
    const failing = launchItem(t.db, { ...who, itemId: who.items[0] }, () =>
      Promise.reject(new Error('the player is off')),
    );
    await expect(failing).rejects.toThrow('the player is off');
    expect(await stored.attemptsOf(t.db, who.id)).toEqual([]);
  });

  it('of a course that was never divided is a launch of that course', async () => {
    const e = await seedEnrolment(t.db, org);
    const result = await launchItem(t.db, { ...e, itemId: e.courseId });
    expect(result).toMatchObject({ status: 'launched', item: null, course: { id: e.courseId } });
    const rows = await stored.attemptsOf(t.db, e.id);
    expect(rows).toMatchObject([{ number: 1, itemId: null }]);
  });

  it('is the only way in: a course made of modules has nothing of its own to open', async () => {
    const who = await links(1);
    expect((await launchCourse(t.db, who)).status).toBe('wrong_kind');
    expect(await stored.attemptsOf(t.db, who.id)).toEqual([]);
  });
});

describe('a course made of modules', () => {
  it('is as far as its items are together, and is finished with the last one', async () => {
    const who = await links(4);
    const shares: number[] = [];
    for (const itemId of who.items) {
      expect(await finishedAt(t.db, who.id)).toBeNull();
      await finish(who, itemId);
      shares.push((await courseRow(who)).progress);
    }

    const row = await courseRow(who);
    expect(shares).toEqual([0.25, 0.5, 0.75, 1]);
    expect(row.completedAt).toBeInstanceOf(Date);
    expect(await finishedAt(t.db, who.id)).toEqual(row.completedAt);
  });

  it('adds up the time of its items, and a video done at its share counts as done', async () => {
    const who = await seedInModules(t.db, org, [VIDEO_ITEM, VIDEO_ITEM]);
    for (const itemId of who.items) {
      const { attempt, launchId } = await open(who, itemId);
      const report = { ...who, attemptId: attempt.id, launchId, positionSeconds: 5 };
      for (let watchedSeconds = 90; watchedSeconds <= 540; watchedSeconds += 90) {
        await ageAttempt(t.db, attempt.id, 90);
        await reportProgress(t.db, { ...report, watchedSeconds });
      }
      expect(await stored.attempt(t.db, attempt.id)).toMatchObject({
        progress: 0.9,
        timeSpentSeconds: 540,
        completedAt: expect.any(Date) as Date,
      });
    }
    expect(await courseRow(who)).toMatchObject({ progress: 1, timeSpentSeconds: 1080 });
    expect(await finishedAt(t.db, who.id)).toBeInstanceOf(Date);
  });

  it('moves on with half a video', async () => {
    const who = await seedInModules(t.db, org, [VIDEO_ITEM, {}]);
    const { attempt, launchId } = await open(who, who.items[0]);
    await ageAttempt(t.db, attempt.id, 60);
    const report = { ...who, attemptId: attempt.id, launchId, positionSeconds: 60 };
    const result = await reportProgress(t.db, { ...report, watchedSeconds: 60 });

    expect(result).toMatchObject({ status: 'ok', attempt: { progress: 0.1 } });
    expect(await courseRow(who)).toMatchObject({ progress: 0.05, timeSpentSeconds: 60 });
  });

  it('is shown by its own row in the lists, never by the row of an item', async () => {
    const who = await links(2);
    await finish(who, who.items[0]);
    const row = await courseRow(who);

    const mine = await listMyCourses(t.db, { ...who, limit: 10 });
    expect(mine.items).toMatchObject([
      { state: 'in_progress', attempt: { id: row.id }, itemCounts: { total: 2, completed: 1 } },
    ]);
    expect(await findMyCourse(t.db, who)).toEqual({ status: 'found', course: mine.items[0] });
    const scope = wholeOrganisation(org);
    const learners = await listCourseLearners(t.db, { scope, courseId: who.courseId, limit: 10 });
    expect(learners?.items).toMatchObject([{ completedAt: null, attempt: { id: row.id } }]);
  });
});

describe('a report on an item', () => {
  it('of someone else, or of another organisation, finds nothing', async () => {
    const who = await links(1);
    const { attempt } = await open(who, who.items[0]);
    const stranger = await seedPerson(t.db, org, { status: 'active' });

    for (const owner of [
      { ...who, userId: stranger },
      { ...who, organisationId: other },
    ]) {
      const result = await confirmCompletion(t.db, { ...owner, attemptId: attempt.id });
      expect(result.status).toBe('not_found');
    }
    expect(await finishedAt(t.db, who.id)).toBeNull();
  });

  it('is refused once the item is taken out or the course unpublished', async () => {
    const who = await links(2);
    const { attempt } = await open(who, who.items[0]);
    const confirm = () => confirmCompletion(t.db, { ...who, attemptId: attempt.id });
    await hideItem(t.db, who.items[0]);
    expect((await confirm()).status).toBe('not_published');

    const second = await open(who, who.items[1]);
    await t.db.update(courses).set({ published: false }).where(eq(courses.id, who.courseId));
    const result = await confirmCompletion(t.db, { ...who, attemptId: second.attempt.id });
    expect(result.status).toBe('not_published');
  });

  it("is refused for the course's own row, and for an item completed another way", async () => {
    const who = await seedInModules(t.db, org, [VIDEO_ITEM]);
    const { attempt } = await open(who, who.items[0]);
    const row = await courseRow(who);

    const onCourse = await confirmCompletion(t.db, { ...who, attemptId: row.id });
    const onVideo = await confirmCompletion(t.db, { ...who, attemptId: attempt.id });
    expect([onCourse.status, onVideo.status]).toEqual(['wrong_rule', 'wrong_rule']);
    expect(await finishedAt(t.db, who.id)).toBeNull();
  });
});

describe('changing the items', () => {
  it('counts a new one for whoever is on the way, and leaves the finished finished', async () => {
    const who = await links(2);
    await finish(who, who.items[0]);
    await saveItems(t.db, who, (tx) => seedItem(tx, who.module, 2));
    await saveItems(t.db, who, (tx) => seedItem(tx, who.module, 3));
    expect(await courseRow(who)).toMatchObject({ progress: 0.25, completedAt: null });

    const done = await links(1);
    await finish(done, done.items[0]);
    const at = await finishedAt(t.db, done.id);
    let added = '';
    await saveItems(t.db, done, async (tx) => (added = await seedItem(tx, done.module, 1)));
    await open(done, added);
    expect(await finishedAt(t.db, done.id)).toEqual(at);
    expect(await courseRow(done)).toMatchObject({ progress: 1, completedAt: at });
  });

  it('finishes whoever had done all but the one taken out, and nobody else', async () => {
    const who = await links(3);
    await finish(who, who.items[0]);
    await finish(who, who.items[1]);
    const [behind, new_] = await Promise.all(
      [1, 2].map(async () => {
        const userId = await seedPerson(t.db, org, { status: 'active' });
        const result = await enrol(t.db, { ...who, userId });
        const id = result.status === 'enrolled' ? result.enrolment.id : '';
        return { ...who, id, userId };
      }),
    );
    await finish(behind, who.items[0]);
    const before = await courseRow(who);

    await saveItems(t.db, who, (tx) => hideItem(tx, who.items[2]));

    expect(await finishedAt(t.db, who.id)).toBeInstanceOf(Date);
    expect(await finishedAt(t.db, behind.id)).toBeNull();
    expect(await courseRow(behind)).toMatchObject({ progress: 0.5 });
    expect(await stored.attemptsOf(t.db, new_.id)).toEqual([]);
    // Nobody did anything just now, so nobody was active.
    expect((await courseRow(who)).lastActivityAt).toEqual(before.lastActivityAt);
  });

  const comeBack = {
    'by hand': async (who: InModules) => {
      await enrol(t.db, who);
    },
    'by a rule': async (who: InModules) => {
      const groupId = await seedGroup(t.db, org);
      await seedRule(t.db, org, who.courseId, { kind: 'group', groupId });
      await joinGroup(t.db, who, groupId);
    },
  };

  for (const [how, back] of Object.entries(comeBack)) {
    it(`counts for someone who was away and comes back ${how}`, async () => {
      const done = await links(2);
      const behind = await links(3);
      for (const who of [done, behind]) {
        await finish(who, who.items[0]);
        await removeEnrolment(t.db, who);
        await saveItems(t.db, who, (tx) => hideItem(tx, who.items[1]));
        await back(who);
        expect((await stored.enrolment(t.db, who.id)).removedAt).toBeNull();
      }

      expect((await findMyCourse(t.db, done)).status).toBe('found');
      expect(await finishedAt(t.db, done.id)).toBeInstanceOf(Date);
      expect(await finishedAt(t.db, behind.id)).toBeNull();
      expect(await courseRow(behind)).toMatchObject({ progress: 0.5 });
    });
  }

  it('writes down no activity for a person', async () => {
    const who = await links(2);
    await finish(who, who.items[0]);
    await t.db.delete(learnerActivity).where(eq(learnerActivity.userId, who.userId));
    await saveItems(t.db, who, (tx) => hideItem(tx, who.items[1]));

    expect(await finishedAt(t.db, who.id)).toBeInstanceOf(Date);
    const active = await t.db
      .select()
      .from(learnerActivity)
      .where(eq(learnerActivity.userId, who.userId));
    expect(active).toEqual([]);
  });

  it('finishes nobody when nothing is left, and keeps the time of what was taken out', async () => {
    const who = await seedInModules(t.db, org, [VIDEO_ITEM]);
    const { attempt, launchId } = await open(who, who.items[0]);
    await ageAttempt(t.db, attempt.id, 60);
    const report = { ...who, attemptId: attempt.id, launchId, positionSeconds: 60 };
    await reportProgress(t.db, { ...report, watchedSeconds: 60 });
    await saveItems(t.db, who, (tx) => hideItem(tx, who.items[0]));

    expect(await courseRow(who)).toMatchObject({ progress: 0, timeSpentSeconds: 60 });
    expect(await finishedAt(t.db, who.id)).toBeNull();
  });

  it('changes nothing in another course', async () => {
    const who = await links(2);
    const elsewhere = await links(2);
    await finish(who, who.items[0]);
    await finish(elsewhere, elsewhere.items[0]);
    const before = await stored.attemptsOf(t.db, elsewhere.id);

    await saveItems(t.db, who, (tx) => hideItem(tx, who.items[1]));

    expect(await stored.attemptsOf(t.db, elsewhere.id)).toEqual(before);
    expect(await finishedAt(t.db, elsewhere.id)).toBeNull();
  });
});

describe('the outline', () => {
  async function outline(who: Parameters<typeof findMyOutline>[1]) {
    const result = await findMyOutline(t.db, who);
    if (result.status !== 'found') {
      throw new Error(`it was refused: ${result.status}`);
    }
    return result.outline;
  }

  it('lists the items in order with how far each is, and starts nothing', async () => {
    const who = await seedInModules(t.db, org, [{}, VIDEO_ITEM, {}]);
    await finish(who, who.items[2]);
    await hideItem(t.db, who.items[0]);
    const before = await stored.attemptsOf(t.db, who.id);

    const { modules, itemCounts, course } = await outline(who);

    expect(modules).toMatchObject([
      {
        id: who.module.id,

        title: 'Module 1',
        items: [
          { id: who.items[1], state: 'not_started', attempt: null, linkHost: null },
          { id: who.items[2], state: 'completed', linkHost: 'example.test' },
        ],
      },
    ]);
    expect(modules[0].items[0].completion).toEqual({ rule: 'watched_share', percent: 90 });
    expect(itemCounts).toEqual({ total: 2, completed: 1 });
    expect(course.itemCounts).toEqual(itemCounts);
    expect(JSON.stringify(modules)).not.toContain('https://');
    expect(await stored.attemptsOf(t.db, who.id)).toEqual(before);
  });

  it('of a course that was never divided is one item with the id of the course', async () => {
    const e = await seedEnrolment(t.db, org, { title: 'Fire safety' });
    const { modules, itemCounts, course } = await outline(e);
    expect(modules).toMatchObject([
      { id: e.courseId, title: null, items: [{ id: e.courseId, title: 'Fire safety' }] },
    ]);
    expect(itemCounts).toEqual({ total: 1, completed: 0 });
    expect(course).not.toHaveProperty('itemCounts');
  });

  it("is refused as the course is: another organisation's, not enrolled, not published", async () => {
    const who = await links(1);
    const userId = await seedPerson(t.db, org, { status: 'active' });
    const statusOf = async (request: Parameters<typeof findMyOutline>[1]) =>
      (await findMyOutline(t.db, request)).status;

    expect(await statusOf({ ...who, organisationId: other })).toBe('not_found');
    expect(await statusOf({ ...who, userId })).toBe('not_enrolled');
    await t.db.update(courses).set({ published: false }).where(eq(courses.id, who.courseId));
    expect(await statusOf(who)).toBe('not_published');
  });
});
