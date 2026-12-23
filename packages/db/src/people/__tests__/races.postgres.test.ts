import { and, eq, isNull } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { policy } from '../../__tests__/people.js';
import { MIGRATIONS_FOLDER } from '../../__tests__/test-db.js';
import { deleteGroupRoleMapping } from '../../group-role-mappings.js';
import * as schema from '../../schema.js';
import { mappingSource } from '../../sign-in-groups.js';
import { findPersonForSignIn, linkPersonToSubject } from '../../sign-in.js';
import { createPerson, updatePerson } from '../edit.js';
import { giveRole, removeRole } from '../roles.js';
import { deactivatePerson } from '../status.js';
import { type Outcome, type PeopleActor, type PeoplePolicy } from '../types.js';

const { organisations, roleAssignments, users } = schema;

// The in-process database has one connection. These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 20;
const unique = (): string => crypto.randomUUID();
const told = (outcome: Outcome): string => (outcome.ok ? 'ok' : outcome.refused);

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('two requests at once, on real Postgres', { timeout: 120_000 }, () => {
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;
  const people = policy('people');
  const roles = policy('roles');
  const anyoneMayManage: PeoplePolicy = { ...people, mayManage: () => true };

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: url, max: 8 });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  });

  afterAll(async () => {
    await pool.end();
  });

  const newOrganisation = async (): Promise<string> => {
    const [org] = await db.insert(organisations).values({ name: unique() }).returning();
    return org.id;
  };
  const invited = async (organisationId: string, email = `${unique()}@example.test`) => {
    const [person] = await db.insert(users).values({ organisationId, email }).returning();
    return person.id;
  };
  const signedIn = async (organisationId: string, ...held: string[]): Promise<PeopleActor> => {
    const [person] = await db
      .insert(users)
      .values({
        organisationId,
        email: `${unique()}@example.test`,
        externalId: unique(),
        status: 'active',
      })
      .returning();
    for (const role of held) {
      await db.insert(roleAssignments).values({ organisationId, userId: person.id, role });
    }
    return { id: person.id, organisationId, requestId: unique() };
  };
  const activeHolders = (organisationId: string, role: string) =>
    db
      .select({ id: users.id })
      .from(users)
      .innerJoin(roleAssignments, eq(roleAssignments.userId, users.id))
      .where(
        and(
          eq(users.organisationId, organisationId),
          eq(users.status, 'active'),
          eq(roleAssignments.role, role),
          isNull(roleAssignments.orgUnitId),
        ),
      );
  // The sign-in must have reached the locked row before the correction commits, or nothing raced.
  const someoneWaitsForALock = async (): Promise<boolean> => {
    for (let tries = 0; tries < 100; tries += 1) {
      const { rows } = await pool.query(
        `select 1 from pg_stat_activity
         where datname = current_database() and wait_event_type = 'Lock'`,
      );
      if (rows.length > 0) {
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return false;
  };
  const rounds = async (round: () => Promise<void>) => {
    for (let n = 0; n < ROUNDS; n += 1) {
      await round();
    }
  };

  it('never lets the last two IT admins both give up the role', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [
        await signedIn(org, 'it_admin', 'admin'),
        await signedIn(org, 'it_admin', 'admin'),
      ];

      const outcomes = await Promise.all([
        removeRole(db, a, roles, a.id, 'it_admin'),
        removeRole(db, b, roles, b.id, 'it_admin'),
      ]);

      expect(outcomes.map(told).sort()).toEqual(['last_holder', 'ok']);
      expect(await activeHolders(org, 'it_admin')).toHaveLength(1);
    });
  });

  it('never lets the last two IT admins be deactivated by two different people', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [await signedIn(org, 'it_admin'), await signedIn(org, 'it_admin')];
      const [first, second] = [await signedIn(org, 'admin'), await signedIn(org, 'admin')];

      const outcomes = await Promise.all([
        deactivatePerson(db, first, anyoneMayManage, a.id),
        deactivatePerson(db, second, anyoneMayManage, b.id),
      ]);

      expect(outcomes.map(told).sort()).toEqual(['last_holder', 'ok']);
      expect(await activeHolders(org, 'it_admin')).toHaveLength(1);
    });
  });

  it('never lets two admins deactivate each other', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [await signedIn(org, 'admin'), await signedIn(org, 'admin')];

      const outcomes = await Promise.all([
        deactivatePerson(db, a, people, b.id),
        deactivatePerson(db, b, people, a.id),
      ]);

      expect(outcomes.map(told).sort()).toEqual(['not_allowed', 'ok']);
      expect(await activeHolders(org, 'admin')).toHaveLength(1);
    });
  });

  it('never lets two admins take the admin role from each other', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [await signedIn(org, 'admin'), await signedIn(org, 'admin')];

      const outcomes = await Promise.all([
        removeRole(db, a, roles, b.id, 'admin'),
        removeRole(db, b, roles, a.id, 'admin'),
      ]);

      expect(outcomes.map(told).sort()).toEqual(['not_allowed', 'ok']);
      expect(await activeHolders(org, 'admin')).toHaveLength(1);
    });
  });

  it('gives a role once when it is given twice at once', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [await signedIn(org, 'admin'), await signedIn(org, 'admin')];
      const target = await invited(org);

      const outcomes = await Promise.all([
        giveRole(db, a, roles, target, 'author'),
        giveRole(db, b, roles, target, 'author'),
      ]);

      expect(outcomes.map(told)).toEqual(['ok', 'ok']);
      const rows = await db
        .select()
        .from(roleAssignments)
        .where(eq(roleAssignments.userId, target));
      const records = await db
        .select()
        .from(schema.auditEvents)
        .where(eq(schema.auditEvents.targetId, target));
      expect(rows).toHaveLength(1);
      expect(records).toHaveLength(1);
    });
  });

  it('adds an email once when it is added twice at once', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [await signedIn(org, 'admin'), await signedIn(org, 'admin')];
      const given = { email: `${unique()}@example.test`, displayName: 'Twice' };

      const outcomes = await Promise.all([
        createPerson(db, a, people, given),
        createPerson(db, b, people, given),
      ]);

      expect(outcomes.map(told).sort()).toEqual(['email_taken', 'ok']);
      expect(await db.select().from(users).where(eq(users.email, given.email))).toHaveLength(1);
    });
  });

  it('gives an email to one person when two are changed to it at once', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [await signedIn(org, 'admin'), await signedIn(org, 'admin')];
      const [one, two] = [await invited(org), await invited(org)];
      const email = `${unique()}@example.test`;

      const outcomes = await Promise.all([
        updatePerson(db, a, people, one, { email }),
        updatePerson(db, b, people, two, { email }),
      ]);

      expect(outcomes.map(told).sort()).toEqual(['email_taken', 'ok']);
      expect(await db.select().from(users).where(eq(users.email, email))).toHaveLength(1);
    });
  });

  const mappingPolicy = { ...roles, mayScope: () => false };
  const itAdminMapping = async (organisationId: string, ...people: PeopleActor[]) => {
    const [{ id }] = await db
      .insert(schema.groupRoleMappings)
      .values({ organisationId, groupPath: `/${unique()}`, role: 'it_admin' })
      .returning();
    for (const { id: userId } of people) {
      await db
        .insert(roleAssignments)
        .values({ organisationId, userId, role: 'it_admin', source: mappingSource(id) });
    }
    return id;
  };

  it('keeps an IT admin when two of them withdraw the mappings the other relies on', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [await signedIn(org, 'admin'), await signedIn(org, 'admin')];
      const first = await itAdminMapping(org, a);
      const both = await itAdminMapping(org, a, b);

      const outcomes = await Promise.all([
        deleteGroupRoleMapping(db, a, mappingPolicy, both),
        deleteGroupRoleMapping(db, b, mappingPolicy, first),
      ]);

      expect(outcomes.filter((outcome) => 'refused' in outcome)).toHaveLength(1);
      expect(await activeHolders(org, 'it_admin')).not.toHaveLength(0);
    });
  });

  it('keeps an IT admin when a role given by hand goes as the mapping behind it does', async () => {
    await rounds(async () => {
      const org = await newOrganisation();
      const [a, b] = [await signedIn(org, 'admin'), await signedIn(org, 'admin', 'it_admin')];
      const mapping = await itAdminMapping(org, a, b);

      await Promise.all([
        deleteGroupRoleMapping(db, a, mappingPolicy, mapping),
        removeRole(db, b, roles, b.id, 'it_admin'),
      ]);

      expect(await activeHolders(org, 'it_admin')).not.toHaveLength(0);
    });
  });

  it('resolves concurrent tokens for one subject with only their own group grants', async () => {
    const organisationId = await newOrganisation();
    const subject = unique();
    await db.insert(users).values({
      organisationId,
      email: `${subject}@example.test`,
      externalId: subject,
      status: 'active',
    });
    await db.insert(schema.groupRoleMappings).values([
      { organisationId, groupPath: '/Authors', role: 'author' },
      { organisationId, groupPath: '/Managers', role: 'manager' },
    ]);
    await rounds(async () => {
      const [author, manager] = await Promise.all([
        findPersonForSignIn(db, subject, ['/Authors']),
        findPersonForSignIn(db, subject, ['/Managers']),
      ]);
      expect(author?.roles).toEqual(['author']);
      expect(manager?.roles).toEqual(['manager']);
    });
  });

  it('cannot grant a role from a mapping being deleted while signing in', async () => {
    const organisationId = await newOrganisation();
    const subject = unique();
    await db.insert(users).values({
      organisationId,
      email: `${subject}@example.test`,
      externalId: subject,
      status: 'active',
    });
    const [mapping] = await db
      .insert(schema.groupRoleMappings)
      .values({ organisationId, groupPath: '/Authors', role: 'author' })
      .returning();

    const deleting = await pool.connect();
    await deleting.query('begin');
    await deleting.query('delete from group_role_mappings where id = $1', [mapping.id]);
    const signingIn = findPersonForSignIn(db, subject, ['/Authors']);
    const waited = await someoneWaitsForALock();
    await deleting.query('commit');
    deleting.release();

    expect(waited).toBe(true);
    expect((await signingIn)?.roles).toEqual([]);
  });

  it('does not link a first sign-in to a person whose email was corrected meanwhile', async () => {
    const org = await newOrganisation();
    const [oldEmail, newEmail] = [`${unique()}@example.test`, `${unique()}@example.test`];
    const person = await invited(org, oldEmail);

    const correcting = await pool.connect();
    await correcting.query('begin');
    await correcting.query('update users set email = $1 where id = $2', [newEmail, person]);
    const linking = linkPersonToSubject(db, { subject: unique(), email: oldEmail });
    const waited = await someoneWaitsForALock();
    await correcting.query('commit');
    correcting.release();

    expect(waited).toBe(true);

    expect(await linking).toBe(false);
    const [row] = await db.select().from(users).where(eq(users.id, person));
    expect(row).toMatchObject({ email: newEmail, externalId: null, status: 'invited' });
  });
});
