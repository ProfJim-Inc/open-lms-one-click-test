import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hideItem, seedInModules } from '../../__tests__/course-item-seeds.js';
import { seedEnrolment } from '../../__tests__/course-seeds.js';
import { seedLtiLearner, seedLtiTool, startedLaunch } from '../../__tests__/lti-seeds.js';
import { SCORM_ITEM, seedItem, seedModule } from '../../__tests__/module-seeds.js';
import { commitCounting, launchScorm, seedScormPackage } from '../../__tests__/scorm-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import { recordLtiScore } from '../../lti/scores.js';
import * as schema from '../../schema.js';
import { type ScormResult } from '../scorm/index.js';
import { listKeptResults } from '../scores.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const SCORM_COURSE = { ...SCORM_ITEM, title: 'Fire safety' };
const PASSED = { success: 'passed', scoreRaw: 90, scoreScaled: 0.9 } as const;
const FAILED = { success: 'failed', scoreRaw: 20, scoreScaled: 0.2 } as const;

type Learner = Parameters<typeof launchScorm>[1];

async function plays(who: Learner, itemId: string | null, result: Partial<ScormResult>) {
  const { tokenHash } = await launchScorm(t.db, who, { itemId });
  await commitCounting(t.db, tokenHash, {}, result);
}

async function scormLearner() {
  const who = await seedEnrolment(t.db, org, SCORM_COURSE);
  await seedScormPackage(t.db, org, who.courseId);
  return who;
}

const resultsOf = (...ids: string[]) => listKeptResults(t.db, org, ids);

describe('what the content of an enrolment reported', () => {
  it('is that of its course, and of no enrolment that was not asked for', async () => {
    const [one, two] = [await scormLearner(), await scormLearner()];
    await plays(one, null, PASSED);
    await plays(two, null, FAILED);
    expect(await resultsOf(one.id)).toEqual([
      { enrolmentId: one.id, item: null, completedAt: null, scorm: PASSED, cmi5: null, lti: null },
    ]);
    expect(await resultsOf(one.id, two.id)).toHaveLength(2);
    expect(await resultsOf()).toEqual([]);
  });

  it('is not given to another organisation', async () => {
    const who = await scormLearner();
    await plays(who, null, PASSED);
    expect(await listKeptResults(t.db, await seedOrganisation(t.db), [who.id])).toEqual([]);
  });

  it('is nothing before the content is opened, and nothing from an earlier attempt', async () => {
    const who = await scormLearner();
    expect(await resultsOf(who.id)).toEqual([]);
    await plays(who, null, PASSED);
    const again = { organisationId: org, enrolmentId: who.id, number: 2 };
    await t.db.insert(schema.attempts).values(again);
    expect(await resultsOf(who.id)).toEqual([]);
  });

  it('is that of each item of a course made of modules, in the order of the course', async () => {
    const who = await seedInModules(t.db, org, [
      { ...SCORM_ITEM, title: 'Second' },
      { ...SCORM_ITEM, title: 'Third' },
      { ...SCORM_ITEM, title: 'Taken out' },
    ]);
    const { courseId } = who;
    await t.db
      .update(schema.courseModules)
      .set({ position: 1 })
      .where(eq(schema.courseModules.id, who.module.id));
    const before = await seedModule(t.db, { organisationId: org, courseId }, 0);
    const first = await seedItem(t.db, before, 0, { ...SCORM_ITEM, title: 'First' });
    const [second, third, out] = who.items;
    for (const [itemId, result] of [
      [third, FAILED],
      [out, PASSED],
      [first, PASSED],
      [second, FAILED],
    ] as const) {
      await seedScormPackage(t.db, org, courseId, { target: { itemId } });
      await plays(who, itemId, result);
    }
    await hideItem(t.db, out);
    expect(await resultsOf(who.id)).toMatchObject([
      { item: { id: first, title: 'First' }, scorm: PASSED },
      { item: { id: second, title: 'Second' }, scorm: FAILED },
      { item: { id: third, title: 'Third' }, scorm: FAILED },
    ]);
  });

  it('is what an outside tool sent, until the course opens another tool', async () => {
    const who = await seedLtiLearner(t.db, org);
    const { lineItemId, subject } = await startedLaunch(t.db, who);
    const score = {
      scoreGiven: 8,
      scoreMaximum: 10,
      activityProgress: 'Completed',
      gradingProgress: 'Pending',
    };
    const sent = { lineItemId, subject, comment: null, timestamp: new Date().toISOString() };
    const scope = { toolId: who.toolId, organisationId: org };
    await recordLtiScore(t.db, scope, { ...sent, ...score, completed: true });
    const [kept] = await resultsOf(who.enrolmentId);
    expect(kept).toMatchObject({ item: null, scorm: null, cmi5: null, lti: score });
    expect(kept.completedAt).not.toBeNull();

    const { id: ltiToolId } = await seedLtiTool(t.db, org);
    await t.db.update(schema.courses).set({ ltiToolId }).where(eq(schema.courses.id, who.courseId));
    expect(await resultsOf(who.enrolmentId)).toEqual([]);
  });
});
