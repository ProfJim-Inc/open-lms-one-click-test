import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedEnrolment } from '../../../__tests__/course-seeds.js';
import { SCORM_ITEM } from '../../../__tests__/module-seeds.js';
import { openRealPostgres, type RealPostgres } from '../../../__tests__/real-postgres.js';
import { commitCounting, launchScorm, seedScormPackage } from '../../../__tests__/scorm-seeds.js';
import { seedOrganisation, type TestDb } from '../../../__tests__/test-db.js';
import { listKeptResults } from '../../scores.js';

const url = process.env.TEST_POSTGRES_URL;

it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('a second round, on real Postgres', { timeout: 60_000 }, () => {
  let pg: RealPostgres;
  let db: TestDb;

  beforeAll(async () => {
    pg = await openRealPostgres(url ?? '', 'scorm_retake');
    db = pg.db as unknown as TestDb;
  });

  afterAll(() => pg.close());

  it('changes the finished result only once it has one of its own', async () => {
    const organisationId = await seedOrganisation(db);
    const who = await seedEnrolment(db, organisationId, { ...SCORM_ITEM, title: 'Fire safety' });
    await seedScormPackage(db, organisationId, who.courseId);
    const kept = async () => (await listKeptResults(db, organisationId, [who.id]))[0].scorm;
    const passed = { success: 'passed', scoreRaw: 90, scoreScaled: 0.9 } as const;
    const failed = { success: 'failed', scoreRaw: 60, scoreScaled: 0.6 } as const;

    const first = await launchScorm(db, who);
    const done = { completed: true, settled: true };
    await commitCounting(db, first.tokenHash, { finish: true }, { ...passed, ...done });
    const second = await launchScorm(db, who);
    const halfWay = { scoreRaw: 25, scoreScaled: 0.25 };
    await commitCounting(db, second.tokenHash, {}, halfWay);
    expect(await kept()).toEqual(passed);
    await commitCounting(db, second.tokenHash, { from: 1 }, { ...failed, ...done });
    expect(await kept()).toEqual(failed);
  });
});
