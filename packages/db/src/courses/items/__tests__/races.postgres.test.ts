import { setTimeout as sleep } from 'node:timers/promises';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  finishedAt,
  hideItem,
  saveItems,
  seedInModules,
  type InModules,
} from '../../../__tests__/course-item-seeds.js';
import { seedItem } from '../../../__tests__/module-seeds.js';
import { openRealPostgres, type RealPostgres } from '../../../__tests__/real-postgres.js';
import { seedOrganisation, type TestDb } from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { type Database } from '../../../sign-in.js';
import { saveContentResult } from '../../content-result.js';
import { confirmCompletion } from '../../progress.js';
import { launchItem } from '../launch.js';
import { holdAttempt } from '../total.js';

const { attempts } = schema;

// The in-process database has one connection. These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 20;

it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('items of one course at the same moment', { timeout: 120_000 }, () => {
  let pg: RealPostgres;
  let db: TestDb;
  let org: string;

  beforeAll(async () => {
    pg = await openRealPostgres(url ?? '', 'course_items');
    db = pg.db as unknown as TestDb;
    org = await seedOrganisation(db);
  });

  afterAll(async () => {
    await pg.close();
  });

  async function opened(who: InModules, itemId: string): Promise<string> {
    const result = await launchItem(db, { ...who, itemId });
    if (result.status !== 'launched') {
      throw new Error(`the launch was refused: ${result.status}`);
    }
    return result.attempt.id;
  }

  /** Someone who has opened every item and finished none. */
  async function started(count: number) {
    const who = await seedInModules(
      db,
      org,
      Array.from({ length: count }, () => ({})),
    );
    const open: string[] = [];
    for (const itemId of who.items) {
      open.push(await opened(who, itemId));
    }
    return { who, open };
  }

  const confirm = (on: Database, who: InModules, attemptId: string) =>
    confirmCompletion(on, { ...who, attemptId });

  const courseRow = async (who: InModules) =>
    (
      await db
        .select()
        .from(attempts)
        .where(and(eq(attempts.enrolmentId, who.id), isNull(attempts.itemId)))
    )[0];

  /** Waits until some connection of this database waits for a lock another one holds. */
  async function untilSomeoneWaits() {
    for (let tries = 0; tries < 200; tries += 1) {
      const { rows } = await pg.pool.query<{ waiting: number }>(
        `select count(*)::int as waiting from pg_stat_activity
         where datname = current_database() and wait_event_type = 'Lock'`,
      );
      if (rows[0].waiting > 0) {
        return;
      }
      await sleep(25);
    }
    throw new Error('nobody waited');
  }

  it('the last ones finished at once finish the course', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { who, open } = await started(4);
      const results = await Promise.all(open.map((id) => confirm(db, who, id)));
      expect(results.map(({ status }) => status)).toEqual(['ok', 'ok', 'ok', 'ok']);
      expect(await courseRow(who)).toMatchObject({ progress: 1 });
      expect(await finishedAt(db, who.id)).toBeInstanceOf(Date);
    }
  });

  it('one finished by its content and one by its learner finish the course', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { who, open } = await started(2);
      const reported = db.transaction(async (tx) => {
        await holdAttempt(tx, sql`${open[0]}::uuid`);
        const result = { completed: true, progress: null, totalTimeSeconds: 0 };
        return saveContentResult(tx, open[0], result);
      });
      await Promise.all([reported, confirm(db, who, open[1])]);
      expect(await finishedAt(db, who.id)).toBeInstanceOf(Date);
    }
  });

  it('many opened at once make one row for each and one for the course', async () => {
    const who = await seedInModules(db, org, [{}, {}, {}]);
    await Promise.all([...who.items, ...who.items, ...who.items].map((id) => opened(who, id)));
    const rows = await db.select().from(attempts).where(eq(attempts.enrolmentId, who.id));
    expect(rows.map(({ number }) => number).sort()).toEqual([1, 2, 3, 4]);
    expect(new Set(rows.map(({ itemId }) => itemId))).toEqual(new Set([null, ...who.items]));
  });

  it('a save waits for an item being finished, and then finishes the course', async () => {
    const { who, open } = await started(2);
    let saving: Promise<void> | undefined;
    await db.transaction(async (tx) => {
      await confirm(tx, who, open[0]);
      saving = saveItems(db, who, (save) => hideItem(save, who.items[1]));
      await untilSomeoneWaits();
    });
    await saving;
    expect(await finishedAt(db, who.id)).toBeInstanceOf(Date);
  });

  it('an item finished during a save waits for it, and then finishes the course', async () => {
    const { who, open } = await started(2);
    let confirming: Promise<{ status: string }> | undefined;
    await db.transaction(async (tx) => {
      await saveItems(tx, who, (save) => hideItem(save, who.items[1]));
      confirming = confirm(db, who, open[0]);
      await untilSomeoneWaits();
    });
    expect((await confirming)?.status).toBe('ok');
    expect(await finishedAt(db, who.id)).toBeInstanceOf(Date);
  });

  it('an item taken out at any moment never leaves someone who did the rest unfinished', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { who, open } = await started(2);
      await Promise.all([
        confirm(db, who, open[0]),
        saveItems(db, who, (tx) => hideItem(tx, who.items[1])),
      ]);
      expect(await finishedAt(db, who.id)).toBeInstanceOf(Date);
    }
  });

  it('an item added at any moment either comes too late or is counted', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { who, open } = await started(1);
      let added = '';
      await Promise.all([
        confirm(db, who, open[0]),
        saveItems(db, who, async (tx) => (added = await seedItem(tx, who.module, 1))),
      ]);
      const row = await courseRow(who);
      const finished = await finishedAt(db, who.id);
      expect(row.completedAt).toEqual(finished);
      expect(row.progress).toBe(finished ? 1 : 0.5);
      await confirm(db, who, await opened(who, added));
      expect(await finishedAt(db, who.id)).toBeInstanceOf(Date);
    }
  });

  it('a rule applied while the course is saved ends without a deadlock', async () => {
    const { who, open } = await started(2);
    await confirm(db, who, open[0]);
    const apply = () =>
      pg.pool.query('select enrolment_rules_apply($1, null, null)', [who.organisationId]);
    for (let round = 0; round < ROUNDS; round += 1) {
      await Promise.all([
        apply(),
        saveItems(db, who, (tx) => seedItem(tx, who.module, round + 2)),
        confirm(db, who, open[1]),
        apply(),
      ]);
    }
    const finished = await db
      .select()
      .from(attempts)
      .where(and(eq(attempts.enrolmentId, who.id), isNotNull(attempts.completedAt)));
    expect(finished.filter(({ itemId }) => itemId !== null)).toHaveLength(2);
  });
});
