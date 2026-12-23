import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deactivate, stored } from '../../__tests__/course-seeds.js';
import {
  seedLtiLearner,
  seedLtiTool,
  startedLaunch,
  type LtiLearner,
} from '../../__tests__/lti-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import { attempts, courses, enrolments, ltiResults } from '../../schema.js';
import { findLtiLineItem, listLtiLineItems, recordLtiScore, type ScoreRecord } from '../scores.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

async function launchedLearner() {
  const learner = await seedLtiLearner(t.db, org);
  const launch = await startedLaunch(t.db, learner);
  const scope = { toolId: learner.toolId, organisationId: org };
  const score = (overrides: Partial<ScoreRecord> = {}): ScoreRecord => ({
    lineItemId: launch.lineItemId,
    subject: launch.subject,
    scoreGiven: 7,
    scoreMaximum: 10,
    comment: null,
    timestamp: new Date().toISOString(),
    activityProgress: 'InProgress',
    gradingProgress: 'FullyGraded',
    completed: false,
    ...overrides,
  });
  return { learner, launch, scope, score };
}

const resultOf = async (learner: LtiLearner) =>
  (await t.db.select().from(ltiResults).where(eq(ltiResults.userId, learner.userId)))[0];

describe('line items', () => {
  it('lists the tool’s line item for a launched course, labelled with the course', async () => {
    const { learner, launch, scope } = await launchedLearner();
    const course = await stored.course(t.db, learner.courseId);
    const expected = { id: launch.lineItemId, courseId: learner.courseId, label: course.title };
    expect(await findLtiLineItem(t.db, scope, launch.lineItemId)).toEqual({
      ...expected,
      scoreMaximum: 100,
    });
    expect(
      await listLtiLineItems(t.db, scope, { resourceLinkId: learner.courseId, limit: 10 }),
    ).toEqual([expect.objectContaining(expected)]);
  });

  it('shows another tool or organisation nothing', async () => {
    const { launch, scope } = await launchedLearner();
    const other = await launchedLearner();
    expect(await findLtiLineItem(t.db, other.scope, launch.lineItemId)).toBeUndefined();
    const elsewhere = { ...scope, organisationId: await seedOrganisation(t.db) };
    expect(await findLtiLineItem(t.db, elsewhere, launch.lineItemId)).toBeUndefined();
    expect(await listLtiLineItems(t.db, elsewhere, { limit: 10 })).toEqual([]);
  });

  it('hides a line item once its course launches another tool', async () => {
    const { learner, launch, scope } = await launchedLearner();
    const other = await launchedLearner();
    await t.db
      .update(courses)
      .set({ ltiToolId: other.learner.toolId })
      .where(eq(courses.id, learner.courseId));
    expect(await findLtiLineItem(t.db, scope, launch.lineItemId)).toBeUndefined();
  });
});

describe('recording a score', () => {
  it('keeps the score against the current attempt and moves nothing until complete', async () => {
    const { learner, launch, scope, score } = await launchedLearner();
    expect(await recordLtiScore(t.db, scope, score())).toBe('recorded');
    expect(await resultOf(learner)).toMatchObject({ attemptId: launch.attemptId, scoreGiven: 7 });
    const attempt = await stored.attempt(t.db, launch.attemptId);
    expect(attempt.completedAt).toBeNull();
    expect(attempt.progress).toBe(0);
  });

  it('completes the attempt and the enrolment once, on a completed score', async () => {
    const { learner, launch, scope, score } = await launchedLearner();
    await recordLtiScore(t.db, scope, score({ completed: true, activityProgress: 'Completed' }));
    const first = await stored.attempt(t.db, launch.attemptId);
    expect(first.progress).toBe(1);
    expect(first.completedAt).not.toBeNull();
    const enrolment = await stored.enrolment(t.db, learner.enrolmentId);
    expect(enrolment.completedAt).toEqual(first.completedAt);
    await recordLtiScore(t.db, scope, score({ completed: false }));
    const later = await stored.attempt(t.db, launch.attemptId);
    expect(later.completedAt).toEqual(first.completedAt);
    expect(later.progress).toBe(1);
    expect((await resultOf(learner)).activityProgress).toBe('InProgress');
  });

  it('keeps the first completion times when a later score completes again', async () => {
    const { learner, launch, scope, score } = await launchedLearner();
    const attemptDone = new Date('2026-01-02T10:00:00Z');
    const enrolmentDone = new Date('2026-01-01T10:00:00Z');
    await t.db
      .update(attempts)
      .set({ completedAt: attemptDone, progress: 1 })
      .where(eq(attempts.id, launch.attemptId));
    await t.db
      .update(enrolments)
      .set({ completedAt: enrolmentDone })
      .where(eq(enrolments.id, learner.enrolmentId));
    expect(await recordLtiScore(t.db, scope, score({ completed: true }))).toBe('recorded');
    expect((await stored.attempt(t.db, launch.attemptId)).completedAt).toEqual(attemptDone);
    expect((await stored.enrolment(t.db, learner.enrolmentId)).completedAt).toEqual(enrolmentDone);
  });

  it('ignores a score no newer than the one kept', async () => {
    const { learner, scope, score } = await launchedLearner();
    const at = new Date().toISOString();
    expect(await recordLtiScore(t.db, scope, score({ timestamp: at, scoreGiven: 9 }))).toBe(
      'recorded',
    );
    expect(await recordLtiScore(t.db, scope, score({ timestamp: at, scoreGiven: 1 }))).toBe(
      'stale',
    );
    const earlier = new Date(Date.now() - 60_000).toISOString();
    expect(await recordLtiScore(t.db, scope, score({ timestamp: earlier }))).toBe('stale');
    expect((await resultOf(learner)).scoreGiven).toBe(9);
  });

  it('tells scores a microsecond apart', async () => {
    const { learner, scope, score } = await launchedLearner();
    await recordLtiScore(t.db, scope, score({ timestamp: '2026-12-22T10:00:00.000001Z' }));
    expect(
      await recordLtiScore(
        t.db,
        scope,
        score({ timestamp: '2026-12-22T10:00:00.000002Z', scoreGiven: 3 }),
      ),
    ).toBe('recorded');
    expect((await resultOf(learner)).scoreGiven).toBe(3);
  });

  it('refuses a person the tool does not know, or one another tool knows', async () => {
    const { scope, score } = await launchedLearner();
    const other = await launchedLearner();
    expect(await recordLtiScore(t.db, scope, score({ subject: crypto.randomUUID() }))).toBe(
      'unknown_person',
    );
    expect(await recordLtiScore(t.db, scope, score({ subject: other.launch.subject }))).toBe(
      'unknown_person',
    );
    expect(await recordLtiScore(t.db, scope, score({ subject: 'not an id' }))).toBe(
      'unknown_person',
    );
  });

  it('refuses a score once the course launches another tool', async () => {
    const { learner, scope, score } = await launchedLearner();
    const { id: ltiToolId } = await seedLtiTool(t.db, org);
    await t.db.update(courses).set({ ltiToolId }).where(eq(courses.id, learner.courseId));
    expect(await recordLtiScore(t.db, scope, score())).toBe('no_line_item');
  });

  it('refuses another tool’s line item', async () => {
    const { score } = await launchedLearner();
    const other = await launchedLearner();
    expect(await recordLtiScore(t.db, other.scope, score())).toBe('no_line_item');
  });

  it('refuses a score once the enrolment is removed or the person deactivated', async () => {
    const removed = await launchedLearner();
    await t.db.execute(
      sql`update enrolments set removed_at = now() where id = ${removed.learner.enrolmentId}`,
    );
    expect(await recordLtiScore(t.db, removed.scope, removed.score())).toBe('not_enrolled');
    const gone = await launchedLearner();
    await deactivate(t.db, gone.learner.userId);
    expect(await recordLtiScore(t.db, gone.scope, gone.score())).toBe('not_enrolled');
    expect(await resultOf(gone.learner)).toBeUndefined();
  });
});
