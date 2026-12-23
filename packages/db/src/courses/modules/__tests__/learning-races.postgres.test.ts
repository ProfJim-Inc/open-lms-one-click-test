import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { finishedAt, type InModules, seedInModules } from '../../../__tests__/course-item-seeds.js';
import { LINK_CONTENT } from '../../../__tests__/course-seeds.js';
import { SCORM_ITEM } from '../../../__tests__/module-seeds.js';
import { openRealPostgres, type RealPostgres } from '../../../__tests__/real-postgres.js';
import { commitCounting, launchScorm, newPackage } from '../../../__tests__/scorm-seeds.js';
import { seedOrganisation, type TestDb } from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { launchItem } from '../../items/launch.js';
import { addScormPackage } from '../../scorm/index.js';
import { saveCourseModules } from '../index.js';

const { attempts, courseItems } = schema;

// The in-process database has one connection. These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 20;
const DONE = { completed: true, progress: 1, totalTimeSeconds: 0 };

it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('learning while an author changes the course', { timeout: 120_000 }, () => {
  let pg: RealPostgres;
  let db: TestDb;
  let org: string;

  beforeAll(async () => {
    pg = await openRealPostgres(url ?? '', 'course_modules_learning');
    db = pg.db as unknown as TestDb;
    org = await seedOrganisation(db);
  });

  afterAll(async () => {
    await pg.close();
  });

  const actor = () => ({ id: null, organisationId: org, requestId: null });
  const upload = ({ courseId }: InModules, itemId: string) =>
    addScormPackage(db, actor(), newPackage(courseId, { target: { itemId } }));

  /** Leaves only the first item in the course. */
  const keepFirst = ({ courseId, module, items }: InModules, revision: number) => {
    const kept = { id: items[0], title: 'Kept', description: null };
    const modules = [{ id: module.id, title: 'Module', items: [kept] }];
    return saveCourseModules(db, actor(), { courseId, revision, modules });
  };

  it('opens an item and keeps it, or finds it gone', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const who = await seedInModules(db, org, [{}, {}]);
      const itemId = who.items[1];
      const [launched, saved] = await Promise.all([
        launchItem(db, { ...who, itemId }),
        keepFirst(who, 0),
      ]);
      expect(saved.status).toBe('saved');
      const [item] = await db.select().from(courseItems).where(eq(courseItems.id, itemId));
      const made = await db.$count(attempts, eq(attempts.itemId, itemId));
      // An item someone opened is hidden with what they did; one nobody opened is deleted.
      expect([launched.status, item?.removedAt instanceof Date, made]).toEqual(
        launched.status === 'launched' ? ['launched', true, 1] : ['item_not_found', false, 0],
      );
    }
  });

  it('never opens an item as one kind while it becomes another', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const who = await seedInModules(db, org, [LINK_CONTENT]);
      const [itemId] = who.items;
      const [launched, added] = await Promise.all([
        launchItem(db, { ...who, itemId }),
        upload(who, itemId),
      ]);
      const [item] = await db.select().from(courseItems).where(eq(courseItems.id, itemId));
      const opened = launched.status === 'launched' ? launched.item?.kind : launched.status;
      expect([opened, item.kind]).toEqual([item.kind, added.status === 'added' ? 'scorm' : 'link']);
    }
  });

  it('finishes the course when the last package ends as the other item is taken out', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const who = await seedInModules(db, org, [SCORM_ITEM, {}]);
      await upload(who, who.items[0]);
      const { tokenHash } = await launchScorm(db, who, { itemId: who.items[0] });
      const [saved] = await Promise.all([
        keepFirst(who, 1),
        commitCounting(db, tokenHash, {}, DONE),
      ]);
      expect(saved.status).toBe('saved');
      const ofCourse = and(eq(attempts.enrolmentId, who.id), isNull(attempts.itemId));
      const [row] = await db.select().from(attempts).where(ofCourse);
      expect(row.progress).toBe(1);
      expect(await finishedAt(db, who.id)).toBeInstanceOf(Date);
    }
  });
});
