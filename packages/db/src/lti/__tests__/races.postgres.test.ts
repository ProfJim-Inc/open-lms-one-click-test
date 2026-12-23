import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { unnamed } from '../../__tests__/course-seeds.js';
import { ltiPolicy, seedLtiTool } from '../../__tests__/lti-seeds.js';
import { seedActor } from '../../__tests__/people.js';
import { MIGRATIONS_FOLDER, seedOrganisation, type TestDb } from '../../__tests__/test-db.js';
import { createCourse } from '../../courses/authoring.js';
import * as schema from '../../schema.js';
import { rotatePlatformKey, storeFirstPlatformKey } from '../platform-keys.js';
import { removeLtiTool } from '../tools.js';

const { courses, ltiPlatformKeys } = schema;

// The in-process database has one connection. These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;
const AT_ONCE = 8;
const ROUNDS = 20;

const newKey = () => {
  const kid = crypto.randomUUID();
  return { kid, publicJwk: { kty: 'RSA', kid }, sealedPrivateKey: `v1.test.${kid}` };
};

describe.skipIf(!url)('LTI at the same moment, on real Postgres', { timeout: 120_000 }, () => {
  // A database of its own: platform keys are the install's, and no other file may migrate it.
  const name = `lti_${crypto.randomUUID().replaceAll('-', '')}`;
  let admin: pg.Client;
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;
  let seeds: TestDb;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`create database ${name}`);
    const own = new URL(url as string);
    own.pathname = `/${name}`;
    pool = new pg.Pool({ connectionString: own.toString(), max: 2 * AT_ONCE });
    db = drizzle(pool, { schema });
    seeds = db as unknown as TestDb;
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  });

  afterAll(async () => {
    await pool.end();
    // Closed connections take a moment to leave; forcing them out throws where nobody listens.
    const drop = () => admin.query(`drop database if exists ${name}`);
    await vi.waitFor(drop, { timeout: 10_000, interval: 100 });
    await admin.end();
  });

  it('many first uses make one platform key, and many rotations each add one', async () => {
    const made = await Promise.all(
      Array.from({ length: AT_ONCE }, () => storeFirstPlatformKey(db, newKey())),
    );
    expect(new Set(made.map((key) => key.kid)).size).toBe(1);

    const actor = await seedActor(seeds, await seedOrganisation(seeds), 'it_admin');
    const rotated = await Promise.all(
      Array.from({ length: AT_ONCE }, () => rotatePlatformKey(db, actor, ltiPolicy, newKey())),
    );
    expect(rotated.every(Boolean)).toBe(true);
    expect(await db.select().from(ltiPlatformKeys)).toHaveLength(AT_ONCE + 1);
  });

  it('a tool removed while a course is made with it never ends up on the course', async () => {
    const org = await seedOrganisation(seeds);
    const actor = await seedActor(seeds, org, 'it_admin');
    for (let round = 0; round < ROUNDS; round += 1) {
      const tool = await seedLtiTool(seeds, org);
      const [removed, course] = await Promise.all([
        removeLtiTool(db, actor, ltiPolicy, tool.id),
        createCourse(db, unnamed(org), {
          title: 'Coached',
          description: null,
          content: {
            kind: 'lti',
            contentUrl: '',
            completionRule: 'tool_reports',
            ltiToolId: tool.id,
          },
        }),
      ]);
      expect([
        ['removed', false],
        ['in_use', true],
      ]).toContainEqual([removed, course !== undefined]);
      const using = await db
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.ltiToolId, tool.id));
      expect(using).toHaveLength(removed === 'in_use' ? 1 : 0);
    }
  });
});
