import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { policy, seedActor } from '../../__tests__/people.js';
import { openRealPostgres, type RealPostgres } from '../../__tests__/real-postgres.js';
import { seedOrganisation, seedUnit, type TestDb } from '../../__tests__/test-db.js';
import { auditEvents, enrolmentRules, enrolments, users } from '../../schema.js';
import { importPeople, takenEmails, type ImportedPerson } from '../import.js';

const url = process.env.TEST_POSTGRES_URL;
const RULES = { people: policy('people'), roles: policy('roles') };
// The most one file may hold.
const MANY = 20_000;

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('importing people on real Postgres', { timeout: 180_000 }, () => {
  let pg: RealPostgres;
  let db: TestDb;

  beforeAll(async () => {
    pg = await openRealPostgres(url ?? '', 'import');
    db = pg.db as unknown as TestDb;
  });

  afterAll(async () => {
    await pg.close();
  });

  const list = (count: number, extra: Partial<ImportedPerson> = {}): ImportedPerson[] =>
    Array.from({ length: count }, (_, n) => ({
      email: `p${n}@example.test`,
      displayName: `Person ${n}`,
      ...extra,
    }));
  const addedIn = async (org: string) =>
    (await db.select().from(users).where(eq(users.organisationId, org))).filter(
      (row) => row.externalId === null,
    ).length;

  it('adds each person once when the button is pressed twice at the same moment', async () => {
    for (let round = 0; round < 10; round += 1) {
      const org = await seedOrganisation(db);
      const actors = [await seedActor(db, org, 'admin'), await seedActor(db, org, 'admin')];
      const people = list(50);
      const files = [people, [...people].reverse()];

      const outcomes = await Promise.all(
        actors.map((actor, n) => importPeople(db, actor, RULES, { people: files[n], existing: 0 })),
      );

      expect(outcomes.map((outcome) => outcome.ok && outcome.added.length).sort()).toEqual([0, 50]);
      expect(await addedIn(org)).toBe(50);
    }
  });

  it(`imports a file of ${MANY} people into a team whose rule gives a course`, async () => {
    const org = await seedOrganisation(db);
    const actor = await seedActor(db, org, 'admin');
    const orgUnitId = await seedUnit(db, org);
    const courseId = await seedCourse(db, org);
    await db
      .insert(enrolmentRules)
      .values({ organisationId: org, courseId, kind: 'unit', orgUnitId });
    const people = list(MANY, { role: 'manager', unitId: orgUnitId });

    const started = Date.now();
    const outcome = await importPeople(db, actor, RULES, { people, existing: 0 });
    const took = Date.now() - started;
    const taken = await takenEmails(
      db,
      org,
      people.map(({ email }) => email),
    );

    expect(outcome.ok && outcome.added.length).toBe(MANY);
    expect(taken.size).toBe(MANY);
    const [{ records }] = await db
      .select({ records: sql<number>`count(*)`.mapWith(Number) })
      .from(auditEvents)
      .where(eq(auditEvents.organisationId, org));
    expect(records).toBe(3 * MANY + 1);
    expect(await db.$count(enrolments, eq(enrolments.courseId, courseId))).toBe(MANY);
    console.info(`${MANY} people imported in ${took} ms`);
  });
});
