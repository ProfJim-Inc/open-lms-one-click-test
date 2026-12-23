import { setTimeout as sleep } from 'node:timers/promises';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse } from './course-seeds.js';
import { seedPath } from './learning-paths.js';
import { ancestorFaults } from './org-tree.js';
import { MIGRATIONS_FOLDER, seedPerson, type TestDb } from './test-db.js';
import {
  addUnitMember,
  createUnit,
  deleteUnit,
  giveUnitRole,
  removeUnitMember,
  removeUnitRole,
  updateUnit,
} from './unit-changes.js';
import { faultOf } from '../db-fault.js';
import { createEnrolmentRule } from '../enrolment-rules/index.js';
import { createAssignment } from '../learning-paths/index.js';
import * as schema from '../schema.js';

const { organisations, orgUnits } = schema;

interface HeldTarget {
  organisationId: string;
  unitId: string;
  userId: string;
}

// The in-process database has one connection, so it cannot run two writers at once. These need
// TEST_POSTGRES_URL, a real Postgres and a superuser on it; without it they are skipped.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 20;
const DATABASE_IN_USE = '55006';

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)(
  'two writers on the tree at once, on real Postgres',
  { timeout: 120_000 },
  () => {
    // Its own database, so it shares nothing with other files that run against the same server.
    const database = `org_tree_races_${crypto.randomUUID().replaceAll('-', '')}`;
    let server: pg.Pool;
    let pool: pg.Pool;
    let db: NodePgDatabase<typeof schema>;

    beforeAll(async () => {
      server = new pg.Pool({ connectionString: url, max: 1 });
      await server.query(`create database "${database}"`);
      const own = new URL(url ?? '');
      own.pathname = `/${database}`;
      pool = new pg.Pool({ connectionString: own.toString(), max: 8 });
      db = drizzle(pool, { schema });
      await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    });

    // A closed connection takes a moment to leave the server. Dropping by force would end it with
    // an error nobody listens for, so the drop waits for it instead.
    afterAll(async () => {
      await pool.end();
      for (let tries = 0; ; tries += 1) {
        const failure = await server.query(`drop database if exists "${database}"`).then(
          () => undefined,
          (err: unknown) => err,
        );
        if (failure === undefined) {
          break;
        }
        if (faultOf(failure).code !== DATABASE_IN_USE || tries >= 50) {
          throw failure;
        }
        await sleep(100);
      }
      await server.end();
    });

    const newOrganisation = async (): Promise<string> => {
      const [org] = await db
        .insert(organisations)
        .values({ name: crypto.randomUUID() })
        .returning();
      return org.id;
    };

    const newUnit = async (organisationId: string, parentId?: string): Promise<string> => {
      const [unit] = await db
        .insert(orgUnits)
        .values({ organisationId, kind: 'team', name: crypto.randomUUID(), parentId })
        .returning();
      return unit.id;
    };

    const move = (id: string, parentId: string) =>
      pool.query('update org_units set parent_id = $1 where id = $2', [parentId, id]);

    const parentOf = async (id: string): Promise<string | null> => {
      const { rows } = await pool.query<{ parent_id: string | null }>(
        'select parent_id from org_units where id = $1',
        [id],
      );
      return rows[0].parent_id;
    };

    const faults = () => ancestorFaults(db as unknown as TestDb);

    it('refuses one of two moves, written straight to the table, that together make a loop', async () => {
      const org = await newOrganisation();
      for (let round = 0; round < ROUNDS; round += 1) {
        const a = await newUnit(org);
        const b = await newUnit(org);

        const outcomes = await Promise.allSettled([move(a, b), move(b, a)]);

        const refused = outcomes.flatMap((outcome) =>
          outcome.status === 'rejected' ? [outcome.reason as unknown] : [],
        );
        expect(refused).toHaveLength(1);
        expect(faultOf(refused[0])).toEqual({ code: '23514', constraint: 'org_units_no_loop' });
        expect(
          [await parentOf(a), await parentOf(b)].filter((parent) => parent !== null),
        ).toHaveLength(1);
      }
      expect(await faults()).toEqual([]);
    });

    it('refuses one of two moves made by hand that together make a loop, three units long', async () => {
      const org = await newOrganisation();
      for (let round = 0; round < ROUNDS; round += 1) {
        const a = await newUnit(org);
        const b = await newUnit(org, a);
        const c = await newUnit(org);

        // a > b, and c beside them. Moving a under c and c under b closes the ring a > b > c > a.
        const outcomes = await Promise.all([
          updateUnit(db, org, a, { parentId: c }),
          updateUnit(db, org, c, { parentId: b }),
        ]);

        const refusals = outcomes.flatMap((outcome) =>
          'refused' in outcome ? [outcome.refused] : [],
        );
        expect(refusals).toEqual(['inside_itself']);
      }
      expect(await faults()).toEqual([]);
    });

    it('keeps the ancestors right when a unit is moved while another is added under it', async () => {
      const org = await newOrganisation();
      for (let round = 0; round < ROUNDS; round += 1) {
        const from = await newUnit(org);
        const to = await newUnit(org);
        const moved = await newUnit(org, from);
        await newUnit(org, moved);

        await Promise.all([move(moved, to), newUnit(org, moved), newUnit(org, moved)]);
      }
      expect(await faults()).toEqual([]);
    });

    it('gives a name under one parent to one of two people who ask for it at once', async () => {
      const org = await newOrganisation();
      const parent = await newUnit(org);
      for (let round = 0; round < ROUNDS; round += 1) {
        const input = { name: `Same name ${round}`, kind: 'team' as const, parentId: parent };

        const outcomes = await Promise.all([
          createUnit(db, org, input),
          createUnit(db, org, input),
        ]);

        const refusals = outcomes.flatMap((outcome) =>
          'refused' in outcome ? [outcome.refused] : [],
        );
        expect(refusals).toEqual(['name_taken']);
      }
    });

    it('fails a repeatable-read transaction that began before another move, instead of using its old tree', async () => {
      const org = await newOrganisation();
      const a = await newUnit(org);
      const b = await newUnit(org);
      const early = await pool.connect();
      try {
        await early.query('begin isolation level repeatable read');
        await early.query('select count(*) from org_units');
        await move(a, b);

        const failure = await early
          .query('update org_units set parent_id = $1 where id = $2', [a, b])
          .then(
            () => undefined,
            (err: unknown) => err,
          );

        expect(faultOf(failure).code).toBe('40001');
      } finally {
        await early.query('rollback');
        early.release();
      }
      expect(await parentOf(b)).toBeNull();
      expect(await faults()).toEqual([]);
    });

    it('answers "busy" to a change by hand that began at repeatable read before another move', async () => {
      const org = await newOrganisation();
      const a = await newUnit(org);
      const b = await newUnit(org);

      const outcome = await db.transaction(
        async (tx) => {
          await tx.select({ id: orgUnits.id }).from(orgUnits).limit(1);
          await move(a, b);
          return updateUnit(tx, org, b, { parentId: a });
        },
        { isolationLevel: 'repeatable read' },
      );

      expect(outcome).toEqual({ refused: 'busy' });
    });

    const newPerson = (organisationId: string): Promise<string> =>
      seedPerson(db as unknown as TestDb, organisationId, { status: 'active' });

    // True once another connection waits for a row lock, which is how the write shows it is held up.
    const someoneWaits = async (): Promise<boolean> => {
      const { rows } = await pool.query(
        `select 1 from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`,
      );
      return rows.length > 0;
    };

    it.each([
      ['placing a person', (target: HeldTarget) => addUnitMember(db, target)],
      ['giving a role', (target: HeldTarget) => giveUnitRole(db, { ...target, role: 'manager' })],
    ])(
      '%s waits for a deactivation under way, and is refused once it is done',
      async (_name, give) => {
        const organisationId = await newOrganisation();
        const target = {
          organisationId,
          unitId: await newUnit(organisationId),
          userId: await newPerson(organisationId),
        };
        const other = await pool.connect();
        try {
          await other.query('begin');
          await other.query(
            `update users set status = 'deactivated', deactivated_at = now() where id = $1`,
            [target.userId],
          );
          const outcome = give(target);
          for (let tries = 0; tries < 100 && !(await someoneWaits()); tries += 1) {
            await sleep(50);
          }
          expect(await someoneWaits()).toBe(true);
          await other.query('commit');

          expect(await outcome).toEqual({ refused: 'deactivated' });
        } finally {
          other.release();
        }
        const { rows } = await pool.query(
          `select (select count(*)::int from org_unit_members where user_id = $1) as places,
                  (select count(*)::int from role_assignments where user_id = $1) as roles`,
          [target.userId],
        );
        expect(rows).toEqual([{ places: 0, roles: 0 }]);
      },
    );

    const newTarget = async (): Promise<HeldTarget> => {
      const organisationId = await newOrganisation();
      return {
        organisationId,
        unitId: await newUnit(organisationId),
        userId: await newPerson(organisationId),
      };
    };

    it.each([
      ['placing a person', (target: HeldTarget) => addUnitMember(db, target)],
      ['giving a role', (target: HeldTarget) => giveUnitRole(db, { ...target, role: 'manager' })],
    ])('%s answers "busy" when it and a sync wait for each other', async (_name, give) => {
      const target = await newTarget();
      const sync = await pool.connect();
      try {
        await sync.query('begin');
        // So Postgres ends the change made by hand, never the sync, whichever starts to wait last.
        await sync.query(`set local deadlock_timeout = '60s'`);
        await sync.query('delete from org_units where id = $1', [target.unitId]);
        const outcome = give(target);
        for (let tries = 0; tries < 100 && !(await someoneWaits()); tries += 1) {
          await sleep(50);
        }
        expect(await someoneWaits()).toBe(true);
        await sync.query(
          `update users set status = 'deactivated', deactivated_at = now() where id = $1`,
          [target.userId],
        );

        expect(await outcome).toEqual({ refused: 'busy' });
        await sync.query('commit');
      } finally {
        await sync.query('rollback');
        sync.release();
      }
    });

    it('answers "busy" to all four changes by hand when a sync holds the unit for long', async () => {
      const placed = await newTarget();
      const role = 'manager';
      const added = { ...placed, userId: await newPerson(placed.organisationId) };
      await addUnitMember(db, placed);
      await giveUnitRole(db, { ...placed, role });
      const sync = await pool.connect();
      try {
        await sync.query('begin');
        await sync.query('delete from org_units where id = $1', [placed.unitId]);

        const outcomes = await Promise.all([
          addUnitMember(db, added),
          giveUnitRole(db, { ...added, role }),
          removeUnitMember(db, placed),
          removeUnitRole(db, { ...placed, role }),
        ]);

        expect(outcomes).toEqual(outcomes.map(() => ({ refused: 'busy' })));
      } finally {
        await sync.query('rollback');
        sync.release();
      }
    });

    const untilSomeoneWaits = async (): Promise<void> => {
      for (let tries = 0; !(await someoneWaits()); tries += 1) {
        if (tries > 100) {
          throw new Error('the second writer never waited');
        }
        await sleep(50);
      }
    };

    it('refuses to delete a unit when an enrolment rule is being set on it at that moment', async () => {
      const organisationId = await newOrganisation();
      const unitId = await newUnit(organisationId);
      const courseId = await seedCourse(db as unknown as TestDb, organisationId);
      const rules = await pool.connect();
      try {
        await rules.query('begin');
        await rules.query(
          `insert into enrolment_rules (organisation_id, course_id, kind, org_unit_id)
           values ($1, $2, 'unit', $3)`,
          [organisationId, courseId, unitId],
        );
        const deletion = deleteUnit(db, organisationId, unitId);
        await untilSomeoneWaits();
        await rules.query('commit');

        expect(await deletion).toMatchObject({ refused: 'in_use', inUse: { rules: 1 } });
      } finally {
        await rules.query('rollback');
        rules.release();
      }
      const { rows } = await pool.query('select 1 from enrolment_rules where org_unit_id = $1', [
        unitId,
      ]);
      expect(rows).toHaveLength(1);
    });

    it('sets no enrolment rule on a unit that is being deleted at that moment', async () => {
      const organisationId = await newOrganisation();
      const unitId = await newUnit(organisationId);
      const courseId = await seedCourse(db as unknown as TestDb, organisationId);
      const actor = { organisationId, id: null, requestId: null };
      const target = { kind: 'unit', orgUnitId: unitId, includeDescendants: false } as const;

      // Handed out in an object: a promise returned from the transaction would hold it open.
      const { asked } = await db.transaction(async (tx) => {
        expect(await deleteUnit(tx, organisationId, unitId)).toEqual({ deleted: true });
        const rule = createEnrolmentRule(db, actor, { courseId, target });
        await untilSomeoneWaits();
        return { asked: rule };
      });

      expect(await asked).toEqual({ status: 'target_not_found' });
    });

    it('refuses to delete a unit when a learning path is being given to it at that moment', async () => {
      const organisationId = await newOrganisation();
      const unitId = await newUnit(organisationId);
      const pathId = await seedPath(db as unknown as TestDb, organisationId);
      const paths = await pool.connect();
      try {
        await paths.query('begin');
        await paths.query(
          `insert into learning_path_assignments (organisation_id, path_id, kind, org_unit_id)
           values ($1, $2, 'unit', $3)`,
          [organisationId, pathId, unitId],
        );
        const deletion = deleteUnit(db, organisationId, unitId);
        await untilSomeoneWaits();
        await paths.query('commit');

        expect(await deletion).toMatchObject({ refused: 'in_use', inUse: { paths: 1 } });
      } finally {
        await paths.query('rollback');
        paths.release();
      }
      const left = 'select 1 from learning_path_assignments where org_unit_id = $1';
      expect((await pool.query(left, [unitId])).rows).toHaveLength(1);
    });

    it('gives no learning path to a unit that is being deleted at that moment', async () => {
      const organisationId = await newOrganisation();
      const unitId = await newUnit(organisationId);
      const pathId = await seedPath(db as unknown as TestDb, organisationId);
      const actor = { organisationId, id: null, requestId: null };
      const target = { kind: 'unit', orgUnitId: unitId, includeDescendants: false } as const;

      const { asked } = await db.transaction(async (tx) => {
        expect(await deleteUnit(tx, organisationId, unitId)).toEqual({ deleted: true });
        const given = createAssignment(db, actor, { pathId, target, due: { kind: 'none' } });
        await untilSomeoneWaits();
        return { asked: given };
      });

      expect(await asked).toEqual({ status: 'target_not_found' });
    });
  },
);
