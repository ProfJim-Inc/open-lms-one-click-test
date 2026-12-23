import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { openCountingDb, type CountingDb } from '../../__tests__/groups.js';
import { letDuePass, seedAssignment, seedPath } from '../../__tests__/learning-paths.js';
import { seedOrganisation, seedUnit } from '../../__tests__/test-db.js';
import { type UnitScope } from '../../unit-scope.js';
import { listMyPaths } from '../mine.js';
import { listPathLearners, listReportedPaths, pathCounts } from '../report.js';

const PEOPLE = 20_000;
const DONE = PEOPLE * 0.95;
const FEW = 40;

describe(`with ${PEOPLE} people on one path of three courses, 95 in 100 of them done`, () => {
  let t: CountingDb;
  let path: string;
  let someone: string;
  let everyone: UnitScope;
  let few: UnitScope;

  beforeAll(async () => {
    t = await openCountingDb();
    const org = await seedOrganisation(t.db);
    await t.db.execute(
      sql`insert into users (organisation_id, email, status)
          select ${org}::uuid, 'p' || n || '@big.test', 'active' from generate_series(1, ${PEOPLE}) n`,
    );
    const unit = await seedUnit(t.db, org);
    await t.db.execute(
      sql`insert into org_unit_members (organisation_id, org_unit_id, user_id)
          select ${org}::uuid, ${unit}::uuid, id from users order by id desc limit ${FEW}`,
    );
    const courses = [];
    for (const title of ['Safety', 'Privacy', 'Security']) {
      courses.push(await seedCourse(t.db, org, { title, published: true }));
    }
    path = await seedPath(t.db, org, courses);
    const given = await seedAssignment(t.db, org, path, { kind: 'organisation' });
    await letDuePass(t.db, given, new Date(0));
    const done = sql`select id from users order by id limit ${DONE}`;
    await t.db.execute(sql`update enrolments set completed_at = now() where user_id in (${done})`);
    await t.db.execute(sql`vacuum analyze`);
    [{ id: someone }] = (
      await t.db.execute<{ id: string }>(sql`select id from users limit 1`)
    ).rows;
    everyone = { organisationId: org, units: 'all' };
    few = { organisationId: org, units: [unit] };
  }, 180_000);

  afterAll(async () => {
    await t.close();
  });

  // The plans of the statements the call really sent, with the values it sent.
  const plansOf = async (call: () => Promise<unknown>): Promise<string> => {
    t.reset();
    await call();
    return t.plans();
  };
  const learners = (scope: UnitScope, status: 'all' | 'overdue', after?: string) =>
    listPathLearners(t.db, scope, {
      pathId: path,
      status,
      after: after === undefined ? undefined : { due: '1970-01-01T00:00:00.000000Z', id: after },
      limit: 25,
    });

  it('reads a page of the people on it in index order, without sorting them all', async () => {
    for (const after of [undefined, someone]) {
      const plan = await plansOf(() => learners(everyone, 'all', after));
      expect(plan).toContain('learning_path_learners_path_due');
      expect(plan).not.toMatch(/\bSort\b|Seq Scan on (users|enrolments)/);
    }
  });

  it('finds the late ones among the many who are done, each once', async () => {
    const plan = await plansOf(() => learners(everyone, 'overdue'));
    expect(plan).toMatch(/learning_path_learners_path_due.*Index Cond: [^"]*due_at < now\(\)/);

    const seen = new Set<string>();
    let after: string | undefined;
    do {
      const page = await learners(everyone, 'overdue', after);
      page?.items.forEach((item) => seen.add(item.userId));
      after = page?.next?.id;
    } while (after !== undefined);
    expect(seen.size).toBe(PEOPLE - DONE);
  });

  it('answers the manager of a small unit, whose people come last, within seconds', async () => {
    const started = Date.now();

    const page = await learners(few, 'overdue');
    const counts = await pathCounts(t.db, few, path);
    const paths = await listReportedPaths(t.db, few, { limit: 25 });

    expect(Date.now() - started).toBeLessThan(5_000);
    expect(page?.items).toHaveLength(25);
    expect(counts).toMatchObject({ learners: FEW, completed: 0, overdue: FEW });
    expect(paths.items.map((item) => item.id)).toEqual([path]);
  });

  it('counts everyone within seconds', async () => {
    const started = Date.now();
    expect(await pathCounts(t.db, everyone, path)).toMatchObject({
      learners: PEOPLE,
      completed: DONE,
      overdue: PEOPLE - DONE,
    });
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it('finds the paths of one person from the index on the person', async () => {
    const learner = { organisationId: everyone.organisationId, userId: someone };
    const plan = await plansOf(() => listMyPaths(t.db, learner, { limit: 25 }));
    expect(plan).toContain('learning_path_learners_user');
    expect(plan).not.toMatch(/Seq Scan on (learning_path_learners|enrolments)/);
  });
});
