import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders } from './migrations-up-to.js';
import {
  reasonOf,
  MIGRATIONS_FOLDER,
  openTestDb,
  type OpenTestDb,
  type TestDb,
} from './test-db.js';

const LAST_SHIPPED_BEFORE = '0001_dizzy_omega_red';

async function addOrganisation(db: TestDb): Promise<string> {
  const result = await db.execute(
    sql`insert into organisations (name) values ('before') returning id`,
  );
  return (result.rows[0] as { id: string }).id;
}

interface OldPerson {
  externalId: string;
  email: string;
  role: string;
}

function addOldPerson(db: TestDb, organisationId: string, person: OldPerson) {
  return db.execute(
    sql`insert into users (organisation_id, external_id, email, role)
        values (${organisationId}, ${person.externalId}, ${person.email}, ${person.role})`,
  );
}

const upgrade = (db: TestDb) => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

let t: OpenTestDb;

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_SHIPPED_BEFORE));
});

afterEach(async () => {
  await t.close();
});

afterAll(() => {
  removeMigrationFolders();
});

describe('upgrading a database that already has people', () => {
  it('keeps each person, lower-cases the email and marks them active', async () => {
    const org = await addOrganisation(t.db);
    await addOldPerson(t.db, org, {
      externalId: 'sub-1',
      email: 'Ada@Example.Test',
      role: 'admin',
    });

    await upgrade(t.db);

    const people = await t.db.execute(
      sql`select external_id, email, status, source, deactivated_at from users`,
    );
    expect(people.rows).toEqual([
      {
        external_id: 'sub-1',
        email: 'ada@example.test',
        status: 'active',
        source: 'manual',
        deactivated_at: null,
      },
    ]);
  });

  it('turns every role except learner into an organisation-wide role row', async () => {
    const org = await addOrganisation(t.db);
    const roles = ['learner', 'author', 'manager', 'admin'];
    for (const role of roles) {
      await addOldPerson(t.db, org, { externalId: role, email: `${role}@example.test`, role });
    }

    await upgrade(t.db);

    const copied = await t.db.execute(
      sql`select u.external_id, r.role, r.org_unit_id, r.source, r.organisation_id = ${org} as same_org
          from role_assignments r join users u on u.id = r.user_id order by r.role`,
    );
    expect(copied.rows).toEqual(
      ['admin', 'author', 'manager'].map((role) => ({
        external_id: role,
        role,
        org_unit_id: null,
        source: 'manual',
        same_org: true,
      })),
    );
    const columns = await t.db.execute(
      sql`select 1 from information_schema.columns where table_name = 'users' and column_name = 'role'`,
    );
    expect(columns.rows).toEqual([]);
  });

  it('stops with a written reason when two people would share an email', async () => {
    const org = await addOrganisation(t.db);
    await addOldPerson(t.db, org, {
      externalId: 'sub-1',
      email: 'Ada@example.test',
      role: 'learner',
    });
    await addOldPerson(t.db, org, {
      externalId: 'sub-2',
      email: 'ada@example.test',
      role: 'learner',
    });

    expect(await reasonOf(upgrade(t.db))).toContain('share an email');
  });

  it('stops with a written reason when one sign-in id is on two people', async () => {
    const [first, second] = [await addOrganisation(t.db), await addOrganisation(t.db)];
    await addOldPerson(t.db, first, {
      externalId: 'sub-1',
      email: 'a@example.test',
      role: 'learner',
    });
    await addOldPerson(t.db, second, {
      externalId: 'sub-1',
      email: 'b@example.test',
      role: 'learner',
    });

    expect(await reasonOf(upgrade(t.db))).toContain('share a sign-in id');
  });

  it('leaves the database as it was when it stops', async () => {
    const org = await addOrganisation(t.db);
    await addOldPerson(t.db, org, {
      externalId: 'sub-1',
      email: 'Ada@example.test',
      role: 'admin',
    });
    await addOldPerson(t.db, org, {
      externalId: 'sub-2',
      email: 'ada@example.test',
      role: 'learner',
    });

    expect(await reasonOf(upgrade(t.db))).toContain('share an email');

    const people = await t.db.execute(sql`select email, role from users order by external_id`);
    expect(people.rows).toEqual([
      { email: 'Ada@example.test', role: 'admin' },
      { email: 'ada@example.test', role: 'learner' },
    ]);
  });
});
