import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, type OpenTestDb } from './test-db.js';
import * as schema from '../schema.js';

interface Tenant {
  organisationId: string;
  userId: string;
  courseId: string;
}

interface EnrolmentInput {
  organisationId: string;
  userId: string;
  courseId: string;
}

const FOREIGN_KEY_VIOLATION = '23503';
const UNIQUE_VIOLATION = '23505';

let close: OpenTestDb['close'];
let db: OpenTestDb['db'];

beforeAll(async () => {
  ({ db, close } = await openTestDb());
});

afterAll(async () => {
  await close();
});

async function seedOrgWithUserAndCourse(name: string): Promise<Tenant> {
  const [org] = await db.insert(schema.organisations).values({ name }).returning();
  const [user] = await db
    .insert(schema.users)
    .values({ organisationId: org.id, externalId: `${name}-sub`, email: `${name}@example.test` })
    .returning();
  const [course] = await db
    .insert(schema.courses)
    .values({ organisationId: org.id, title: `${name} course` })
    .returning();
  return { organisationId: org.id, userId: user.id, courseId: course.id };
}

function enrol(input: EnrolmentInput) {
  return db.insert(schema.enrolments).values(input).returning();
}

// Drizzle wraps driver errors, so the SQLSTATE may sit on the error or on its cause.
async function sqlStateOf(action: Promise<unknown>): Promise<string | undefined> {
  try {
    await action;
    return undefined;
  } catch (err) {
    const { code, cause } = err as { code?: string; cause?: { code?: string } };
    return code ?? cause?.code;
  }
}

async function enrolmentsOfUser(userId: string) {
  return db.select().from(schema.enrolments).where(eq(schema.enrolments.userId, userId));
}

describe('enrolments keep one organisation', () => {
  const cases: {
    name: string;
    build: (a: Tenant, b: Tenant) => EnrolmentInput;
    expected: string | undefined;
  }[] = [
    {
      name: 'accepts a user and course from the same organisation',
      build: (a) => a,
      expected: undefined,
    },
    {
      name: 'rejects a course from another organisation',
      build: (a, b) => ({ ...a, courseId: b.courseId }),
      expected: FOREIGN_KEY_VIOLATION,
    },
    {
      name: 'rejects a user from another organisation',
      build: (a, b) => ({ ...b, userId: a.userId }),
      expected: FOREIGN_KEY_VIOLATION,
    },
  ];

  for (const { name, build, expected } of cases) {
    it(name, async () => {
      const a = await seedOrgWithUserAndCourse(`${name}-a`);
      const b = await seedOrgWithUserAndCourse(`${name}-b`);

      expect(await sqlStateOf(enrol(build(a, b)))).toBe(expected);
    });
  }

  it('rejects a second enrolment of the same user in the same course', async () => {
    const tenant = await seedOrgWithUserAndCourse('duplicate');
    await enrol(tenant);

    expect(await sqlStateOf(enrol(tenant))).toBe(UNIQUE_VIOLATION);
  });

  it('removes enrolments when their organisation is deleted', async () => {
    const tenant = await seedOrgWithUserAndCourse('cascade');
    await enrol(tenant);

    await db.delete(schema.organisations).where(eq(schema.organisations.id, tenant.organisationId));

    expect(await enrolmentsOfUser(tenant.userId)).toHaveLength(0);
  });
});
