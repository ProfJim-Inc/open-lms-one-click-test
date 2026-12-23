import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { finishedAt } from '../../../__tests__/course-item-seeds.js';
import { stored } from '../../../__tests__/course-seeds.js';
import { seedLtiLearner, startedLaunch } from '../../../__tests__/lti-seeds.js';
import { seedItem, seedModule } from '../../../__tests__/module-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../../__tests__/test-db.js';
import { recordLtiScore } from '../../../lti/index.js';
import * as schema from '../../../schema.js';
import { launchItem } from '../launch.js';

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

// A save refuses to divide a course people have started. This says what would hold without that.
it('a late score of the tool a course had does not touch it once it is made of modules', async () => {
  const organisationId = await seedOrganisation(t.db);
  const learner = await seedLtiLearner(t.db, organisationId);
  const { courseId, toolId } = learner;
  const { lineItemId, subject } = await startedLaunch(t.db, learner);
  await t.db
    .update(schema.courses)
    .set({ kind: null, contentUrl: null, completionRule: null, ltiToolId: null, hasModules: true })
    .where(eq(schema.courses.id, courseId));
  const module = await seedModule(t.db, { organisationId, courseId });
  const itemId = await seedItem(t.db, module);
  expect((await launchItem(t.db, { ...learner, itemId })).status).toBe('launched');
  const before = await stored.attemptsOf(t.db, learner.enrolmentId);

  const result = await recordLtiScore(
    t.db,
    { toolId, organisationId },
    {
      lineItemId,
      subject,
      scoreGiven: 10,
      scoreMaximum: 10,
      comment: null,
      timestamp: new Date().toISOString(),
      activityProgress: 'Completed',
      gradingProgress: 'FullyGraded',
      completed: true,
    },
  );

  expect(result).toBe('no_line_item');
  expect(await stored.attemptsOf(t.db, learner.enrolmentId)).toEqual(before);
  expect(await finishedAt(t.db, learner.enrolmentId)).toBeNull();
});
