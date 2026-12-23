import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { seedLibraryItem } from '../../__tests__/library-seeds.js';
import {
  COACH_ITEM,
  LINK_ITEM,
  seedItem,
  seedModule,
  storedModules,
  VIDEO_ITEM,
} from '../../__tests__/module-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { type AuditActor } from '../../audit.js';
import * as schema from '../../schema.js';
import {
  addLibraryItem,
  listLibraryItems,
  setLibraryItemArchived,
  updateLibraryItem,
  type LibraryFilter,
  type NewLibraryItem,
} from '../index.js';

let t: OpenTestDb;
let org: string;
let actor: AuditActor & { id: string };

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  actor = { organisationId: org, requestId: 'req-1', id: await seedPerson(t.db, org) };
});

const GUIDE: NewLibraryItem = {
  title: 'The guide',
  description: null,
  content: {
    kind: 'link',
    contentUrl: 'https://example.test/guide',
    completionRule: 'on_confirm',
  },
  thumbnailUrl: null,
};

const list = (filter: Partial<LibraryFilter> = {}) =>
  listLibraryItems(t.db, { organisationId: org, archived: false, limit: 25, ...filter });
const titles = async (filter: Partial<LibraryFilter> = {}) =>
  (await list(filter)).items.map((item) => item.title);

const records = async () => {
  const { auditEvents } = schema;
  const rows = await t.db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.organisationId, org))
    .orderBy(asc(auditEvents.createdAt));
  return rows.map(({ action, targetId, details }) => ({ action, targetId, details }));
};

const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 10, minute));

async function courseWith(libraryItemId: string, times = 1, removed = false) {
  const content = { published: false, kind: null, contentUrl: null, completionRule: null };
  const courseId = await seedCourse(t.db, org, content);
  const module = await seedModule(t.db, { organisationId: org, courseId });
  for (let place = 0; place < times; place += 1) {
    const gone = removed ? { moduleId: null, removedAt: new Date() } : {};
    await seedItem(t.db, module, place, { libraryItemId, ...gone });
  }
  return courseId;
}

describe('adding', () => {
  it('stores the item with who added it, and records that', async () => {
    const item = await addLibraryItem(t.db, actor, GUIDE);

    expect(item).toMatchObject({
      organisationId: org,
      addedBy: actor.id,
      title: 'The guide',
      kind: 'link',
      archivedAt: null,
      usedInCourses: 0,
    });
    expect(await records()).toEqual([
      { action: 'library_item.created', targetId: item.id, details: {} },
    ]);
  });
});

describe('the list', () => {
  it('is newest first, and pages to the end with the total on each page', async () => {
    for (const minute of [1, 3, 2]) {
      await seedLibraryItem(t.db, org, { title: `At ${minute}`, createdAt: at(minute) });
    }
    const first = await list({ limit: 2 });
    const second = await list({ limit: 2, after: first.next ?? undefined });

    expect(first.items.map((item) => item.title)).toEqual(['At 3', 'At 2']);
    expect(second.items.map((item) => item.title)).toEqual(['At 1']);
    expect([first.total, second.total, second.next]).toEqual([3, 3, null]);
  });

  it('misses and repeats nothing among items added at the same moment', async () => {
    for (let n = 0; n < 5; n += 1) {
      await seedLibraryItem(t.db, org, { title: `Same ${n}`, createdAt: at(1) });
    }
    const seen: string[] = [];
    let after: LibraryFilter['after'];
    do {
      const page = await list({ limit: 2, after });
      seen.push(...page.items.map((item) => item.title));
      after = page.next ?? undefined;
    } while (after);
    expect(seen.sort()).toEqual(['Same 0', 'Same 1', 'Same 2', 'Same 3', 'Same 4']);
  });

  it('is searched by title without regard to case, and signs mean themselves', async () => {
    await seedLibraryItem(t.db, org, { title: 'Pricing at 50% off' });
    await seedLibraryItem(t.db, org, { title: 'Pricing basics' });

    expect((await titles({ search: 'PRICING' })).length).toBe(2);
    expect(await titles({ search: '50%' })).toEqual(['Pricing at 50% off']);
    expect(await titles({ search: '%' })).toEqual(['Pricing at 50% off']);
  });

  it('is filtered by kind, and counts what fits', async () => {
    await seedLibraryItem(t.db, org, LINK_ITEM);
    await seedLibraryItem(t.db, org, COACH_ITEM);
    const coaches = await list({ kinds: ['coach'] });
    expect(coaches.items.map((item) => item.title)).toEqual([COACH_ITEM.title]);
    expect(coaches.total).toBe(1);
  });

  it('never holds what another organisation has', async () => {
    await seedLibraryItem(t.db, await seedOrganisation(t.db));
    expect(await list()).toEqual({ items: [], next: null, total: 0 });
  });

  it('says in how many courses each item is, once for each course', async () => {
    const used = await seedLibraryItem(t.db, org, { title: 'Used' });
    await seedLibraryItem(t.db, org, { title: 'Unused' });
    await courseWith(used, 2);
    await courseWith(used);
    await courseWith(used, 1, true);

    const counts = (await list()).items.map((item) => [item.title, item.usedInCourses]);
    expect(Object.fromEntries(counts)).toEqual({ Used: 2, Unused: 0 });
  });
});

describe('changing', () => {
  it('changes only what is given, and records the names of what changed', async () => {
    const { id } = await addLibraryItem(t.db, actor, GUIDE);
    const changed = await updateLibraryItem(t.db, actor, id, {
      title: 'The new guide',
      description: null,
    });

    expect(changed).toMatchObject({ title: 'The new guide', contentUrl: GUIDE.content.contentUrl });
    expect((await records()).at(-1)).toEqual({
      action: 'library_item.updated',
      targetId: id,
      details: { changed: ['title'] },
    });
  });

  it('replaces the content as a whole, so nothing of the old kind stays', async () => {
    const id = await seedLibraryItem(t.db, org, VIDEO_ITEM);
    const changed = await updateLibraryItem(t.db, actor, id, { content: GUIDE.content });
    expect(changed).toMatchObject({ kind: 'link', durationSeconds: null, completionPercent: null });
    expect((await records()).at(-1)?.details).toEqual({ changed: ['content'] });
  });

  it('records nothing when everything is as it was', async () => {
    const { id, updatedAt } = await addLibraryItem(t.db, actor, GUIDE);
    const again = await updateLibraryItem(t.db, actor, id, GUIDE);
    expect(again?.updatedAt).toEqual(updatedAt);
    expect(await records()).toHaveLength(1);
  });

  it('leaves the copy in a course as it was', async () => {
    const id = await seedLibraryItem(t.db, org, LINK_ITEM);
    const courseId = await courseWith(id);

    await updateLibraryItem(t.db, actor, id, { title: 'Other', content: GUIDE.content });
    await setLibraryItemArchived(t.db, actor, id, true);

    const [item] = await storedModules.itemsOf(t.db, courseId);
    expect(item).toMatchObject({ ...LINK_ITEM, libraryItemId: id });
  });

  it('does not reach an item of another organisation', async () => {
    const theirs = await seedLibraryItem(t.db, await seedOrganisation(t.db));
    expect(await updateLibraryItem(t.db, actor, theirs, { title: 'Mine' })).toBeUndefined();
    expect(await setLibraryItemArchived(t.db, actor, theirs, true)).toBeUndefined();
    expect(await records()).toEqual([]);
  });
});

describe('archiving', () => {
  it('takes the item off the list and restoring puts it back, each recorded once', async () => {
    const id = await seedLibraryItem(t.db, org, { title: 'Old' });

    const first = await setLibraryItemArchived(t.db, actor, id, true);
    const again = await setLibraryItemArchived(t.db, actor, id, true);
    expect(first?.archivedAt).toBeInstanceOf(Date);
    expect(again?.archivedAt).toEqual(first?.archivedAt);
    expect(await titles()).toEqual([]);
    expect(await titles({ archived: true })).toEqual(['Old']);

    const back = await setLibraryItemArchived(t.db, actor, id, false);
    await setLibraryItemArchived(t.db, actor, id, false);
    expect(back?.archivedAt).toBeNull();
    expect(await titles()).toEqual(['Old']);
    expect((await records()).map((record) => record.action)).toEqual([
      'library_item.archived',
      'library_item.restored',
    ]);
  });
});
