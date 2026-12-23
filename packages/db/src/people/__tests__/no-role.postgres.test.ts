import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { wholeOrganisation } from '../../unit-scope.js';
import { listPeople } from '../read.js';
import { type PeopleFilter, type PersonStatus } from '../types.js';

const { organisations, orgUnits, roleAssignments, users } = schema;

// The in-process database is one build of Postgres. This runs the same filter on the server's.
const url = process.env.TEST_POSTGRES_URL;

describe.skipIf(!url)('people who hold no role, on real Postgres', { timeout: 120_000 }, () => {
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;
  let org: string;

  const person = async (displayName: string, status: PersonStatus = 'invited') => {
    const email = `${crypto.randomUUID()}@example.test`;
    const values = { organisationId: org, email, displayName, status };
    const gone = status === 'deactivated' ? { deactivatedAt: new Date() } : {};
    const [row] = await db
      .insert(users)
      .values({ ...values, ...gone })
      .returning();
    return row.id;
  };
  const names = async (filter: Partial<PeopleFilter>) =>
    (await listPeople(db, wholeOrganisation(org), { limit: 50, ...filter })).people.map(
      (found) => found.displayName,
    );

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: url, max: 2 });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const [made] = await db.insert(organisations).values({ name: crypto.randomUUID() }).returning();
    org = made.id;
    const [team] = await db
      .insert(orgUnits)
      .values({ organisationId: org, kind: 'team', name: 'Sales' })
      .returning();
    await person('Learner invited');
    await person('Learner active', 'active');
    await person('Learner gone', 'deactivated');
    const role = { organisationId: org, role: 'manager' };
    await db.insert(roleAssignments).values({ ...role, userId: await person('Manager') });
    await db
      .insert(roleAssignments)
      .values({ ...role, userId: await person('Team manager'), orgUnitId: team.id });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('lists the people nobody gave a role, and not one whose only role is over a unit', async () => {
    expect(await names({ noRole: true })).toEqual([
      'Learner active',
      'Learner gone',
      'Learner invited',
    ]);
  });

  it.each([
    ['invited', 'Learner invited'],
    ['active', 'Learner active'],
    ['deactivated', 'Learner gone'],
  ] as const)('filters by the status %s on its own', async (status, expected) => {
    expect(await names({ noRole: true, status })).toEqual([expected]);
  });

  it('leaves the list by role as it was', async () => {
    expect(await names({ role: 'manager' })).toEqual(['Manager']);
  });
});
