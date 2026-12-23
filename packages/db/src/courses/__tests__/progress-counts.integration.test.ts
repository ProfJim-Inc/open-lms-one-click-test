import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { readOverview } from '../../overview/read.js';
import * as schema from '../../schema.js';
import { wholeOrganisation } from '../../unit-scope.js';
import { countCourseProgress } from '../progress-counts.js';

let t: OpenTestDb;
let org: string;
let course: string;
let quiet: string;
let draft: string;
let sales: string;
let support: string;

type NewEnrolment = Partial<typeof schema.enrolments.$inferInsert>;

async function enrolled(values: NewEnrolment = {}, status: 'active' | 'invited' = 'active') {
  const userId = await seedPerson(t.db, org, { status });
  await t.db
    .insert(schema.enrolments)
    .values({ organisationId: org, courseId: course, userId, ...values });
  return userId;
}

// One course with: one finished, one not, one not signed in yet, one finished but removed, and
// one finished but deactivated. A second course with nobody, and an unpublished one with a learner.
beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  course = await seedCourse(t.db, org);
  quiet = await seedCourse(t.db, org);
  draft = await seedCourse(t.db, org, { published: false });
  await enrolled({ courseId: draft });
  sales = await seedUnit(t.db, org, { name: 'Sales' });
  support = await seedUnit(t.db, org, { name: 'Support' });
  const finished = await enrolled({ completedAt: new Date() });
  await enrolled();
  await enrolled({}, 'invited');
  await enrolled({ completedAt: new Date(), removedAt: new Date() });
  const left = await enrolled({ completedAt: new Date() });
  await t.db
    .update(schema.users)
    .set({ status: 'deactivated', deactivatedAt: new Date() })
    .where(eq(schema.users.id, left));
  // Two rows for one person in one unit, as a hand-made place and a synced one give.
  for (const source of ['manual', 'scim']) {
    await t.db
      .insert(schema.orgUnitMembers)
      .values({ organisationId: org, orgUnitId: sales, userId: finished, source });
  }
});

afterAll(async () => {
  await t.close();
});

describe('learners and completions of each course', () => {
  it('counts enrolments that stand, of people not deactivated', async () => {
    const of = await countCourseProgress(t.db, wholeOrganisation(org), [course, quiet]);
    expect(of(course)).toEqual({ learners: 3, completed: 1 });
  });

  it('answers nobody for a course without learners', async () => {
    const of = await countCourseProgress(t.db, wholeOrganisation(org), [course, quiet]);
    expect(of(quiet)).toEqual({ learners: 0, completed: 0 });
  });

  it('counts each person of a unit once, and nobody outside it', async () => {
    const scope = { organisationId: org, units: [sales] };
    const of = await countCourseProgress(t.db, scope, [course]);
    expect(of(course)).toEqual({ learners: 1, completed: 1 });
  });

  it('counts one unit of the scope, and nobody once that unit is outside it', async () => {
    const counted = async (units: 'all' | string[]) =>
      (await countCourseProgress(t.db, { organisationId: org, units }, [course], sales))(course);
    expect(await counted('all')).toEqual({ learners: 1, completed: 1 });
    expect(await counted([sales, support])).toEqual({ learners: 1, completed: 1 });
    expect(await counted([support])).toEqual({ learners: 0, completed: 0 });
  });

  it('tells nothing about a course to a caller of another organisation', async () => {
    const other = wholeOrganisation(await seedOrganisation(t.db));
    const of = await countCourseProgress(t.db, other, [course]);
    expect(of(course)).toEqual({ learners: 0, completed: 0 });
  });

  it('shows the people an unpublished course still has', async () => {
    const of = await countCourseProgress(t.db, wholeOrganisation(org), [draft]);
    expect(of(draft)).toEqual({ learners: 1, completed: 0 });
  });

  it('asks the database nothing for an empty page', async () => {
    const select = vi.spyOn(t.db, 'select');
    await countCourseProgress(t.db, wholeOrganisation(org), []);
    expect(select).not.toHaveBeenCalled();
    select.mockRestore();
  });

  it('adds up to the completion figures of the overview, over published courses', async () => {
    const scope = wholeOrganisation(org);
    const of = await countCourseProgress(t.db, scope, [course, quiet]);
    const { learning } = await readOverview(t.db, {
      organisationId: org,
      days: 30,
      learning: scope,
    });
    expect(learning?.completion).toEqual({
      enrolments: of(course).learners + of(quiet).learners,
      completed: of(course).completed + of(quiet).completed,
    });
  });
});
