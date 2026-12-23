import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deactivate } from '../../__tests__/course-seeds.js';
import {
  digest,
  secret,
  seedLtiLearner,
  seedLtiTool,
  startedLaunch,
  TOOL_VALUES,
  type LtiLearner,
} from '../../__tests__/lti-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import { launchCourse } from '../../courses/launch.js';
import { courses, ltiSubjects, ltiTools, users } from '../../schema.js';
import { findPendingLtiLaunch, spendLtiAuth } from '../launch-auth.js';
import { openLtiLaunch, spendLtiStart } from '../launches.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const expire = (launchId: string) =>
  t.db.execute(sql`update lti_launches set expires_at = now() - interval '1 second'
    where id = ${launchId}`);

async function opened() {
  const learner = await seedLtiLearner(t.db, org);
  const launched = await launchCourse(t.db, learner);
  if (launched.status !== 'launched') {
    throw new Error('the course did not launch');
  }
  const start = secret();
  const launch = await openLtiLaunch(t.db, {
    ...learner,
    attemptId: launched.attempt.id,
    startHash: digest(start),
  });
  return { learner, launch, start, attemptId: launched.attempt.id };
}

const spend = (launchId: string, bind: string) =>
  spendLtiAuth(t.db, launchId, digest(bind), TOOL_VALUES.redirectUris[0]);

describe('opening and starting a launch', () => {
  it('gives the person the same subject for a tool every time, and another for another tool', async () => {
    const { learner, launch } = await opened();
    const again = await startedLaunch(t.db, learner);
    expect(again.subject).toBe(launch.subject);
    expect(again.lineItemId).toBe(launch.lineItemId);
    const otherTool = await seedLtiTool(t.db, org);
    await t.db
      .update(courses)
      .set({ ltiToolId: otherTool.id })
      .where(eq(courses.id, learner.courseId));
    const elsewhere = await startedLaunch(t.db, { ...learner, toolId: otherTool.id });
    expect(elsewhere.subject).not.toBe(launch.subject);
    const subjects = await t.db
      .select()
      .from(ltiSubjects)
      .where(eq(ltiSubjects.userId, learner.userId));
    expect(subjects).toHaveLength(2);
  });

  it('spends the start secret once', async () => {
    const { launch, start } = await opened();
    const bind = digest(secret());
    expect(await spendLtiStart(t.db, launch.launchId, digest(start), bind)).toMatchObject({
      launchId: launch.launchId,
      subject: launch.subject,
    });
    expect(await spendLtiStart(t.db, launch.launchId, digest(start), bind)).toBeUndefined();
  });

  it('refuses a wrong start secret or an expired launch', async () => {
    const { launch, start } = await opened();
    const bind = digest(secret());
    expect(await spendLtiStart(t.db, launch.launchId, digest(secret()), bind)).toBeUndefined();
    await expire(launch.launchId);
    expect(await spendLtiStart(t.db, launch.launchId, digest(start), bind)).toBeUndefined();
  });
});

describe('the tool’s sign-in request', () => {
  it('finds a started launch with its tool’s addresses, until it is spent', async () => {
    const learner = await seedLtiLearner(t.db, org);
    const started = await startedLaunch(t.db, learner);
    const [tool] = await t.db.select().from(ltiTools).where(eq(ltiTools.id, learner.toolId));
    expect(await findPendingLtiLaunch(t.db, started.launchId)).toEqual({
      launchId: started.launchId,
      clientId: tool.clientId,
      redirectUris: tool.redirectUris,
      subject: started.subject,
      bindHash: digest(started.bind),
    });
    expect(await spend(started.launchId, started.bind)).toBeDefined();
    expect(await findPendingLtiLaunch(t.db, started.launchId)).toBeUndefined();
  });

  it('does not find a launch once its tool is removed', async () => {
    const learner = await seedLtiLearner(t.db, org);
    const started = await startedLaunch(t.db, learner);
    await t.db
      .update(ltiTools)
      .set({ removedAt: new Date() })
      .where(eq(ltiTools.id, learner.toolId));
    expect(await findPendingLtiLaunch(t.db, started.launchId)).toBeUndefined();
  });

  it('does not find a launch that was opened and never started', async () => {
    const { launch } = await opened();
    expect(await findPendingLtiLaunch(t.db, launch.launchId)).toBeUndefined();
  });

  it('spends the launch once, and only for the browser that started it', async () => {
    const learner = await seedLtiLearner(t.db, org);
    const started = await startedLaunch(t.db, learner);
    expect(await spend(started.launchId, secret())).toBeUndefined();
    const spent = await spend(started.launchId, started.bind);
    expect(spent).toMatchObject({
      courseId: learner.courseId,
      subject: started.subject,
      lineItemId: started.lineItemId,
      targetLinkUri: 'https://tool.example.test/launch?activity=1',
      displayName: 'Ada Lane',
      allowedFields: [],
    });
    expect(await spend(started.launchId, started.bind)).toBeUndefined();
  });

  it('carries the SCIM given and family names when the person has them', async () => {
    const learner = await seedLtiLearner(t.db, org);
    await t.db
      .update(users)
      .set({ scimName: { givenName: 'Ada', familyName: 'Lane' } })
      .where(eq(users.id, learner.userId));
    const started = await startedLaunch(t.db, learner);
    expect(await spend(started.launchId, started.bind)).toMatchObject({
      givenName: 'Ada',
      familyName: 'Lane',
    });
  });
});

describe('a launch that no longer stands', () => {
  const spentAfter = async (change: (learner: LtiLearner) => Promise<unknown>) => {
    const learner = await seedLtiLearner(t.db, org);
    const started = await startedLaunch(t.db, learner);
    await change(learner);
    return spend(started.launchId, started.bind);
  };

  it('is not spent once the person is deactivated', async () => {
    expect(await spentAfter((l) => deactivate(t.db, l.userId))).toBeUndefined();
  });

  it('is not spent once the enrolment is removed', async () => {
    expect(
      await spentAfter((l) =>
        t.db.execute(sql`update enrolments set removed_at = now() where id = ${l.enrolmentId}`),
      ),
    ).toBeUndefined();
  });

  it('is not spent once the course is unpublished', async () => {
    expect(
      await spentAfter((l) =>
        t.db.update(courses).set({ published: false }).where(eq(courses.id, l.courseId)),
      ),
    ).toBeUndefined();
  });

  it('is not spent once the course launches another tool', async () => {
    expect(
      await spentAfter(async (l) => {
        const other = await seedLtiTool(t.db, org);
        await t.db.update(courses).set({ ltiToolId: other.id }).where(eq(courses.id, l.courseId));
      }),
    ).toBeUndefined();
  });

  it('is not spent once it has expired', async () => {
    const learner = await seedLtiLearner(t.db, org);
    const started = await startedLaunch(t.db, learner);
    await expire(started.launchId);
    expect(await findPendingLtiLaunch(t.db, started.launchId)).toBeUndefined();
    expect(await spend(started.launchId, started.bind)).toBeUndefined();
  });

  it('is not spent once the tool gave up the address the token would go to', async () => {
    expect(
      await spentAfter((l) =>
        t.db
          .update(ltiTools)
          .set({ redirectUris: ['https://tool.example.test/new'] })
          .where(eq(ltiTools.id, l.toolId)),
      ),
    ).toBeUndefined();
  });

  it('keeps the address the tool was told at the start, when the course is given another', async () => {
    const spent = await spentAfter((l) =>
      t.db
        .update(courses)
        .set({ contentUrl: 'https://tool.example.test/launch?activity=2' })
        .where(eq(courses.id, l.courseId)),
    );
    expect(spent?.targetLinkUri).toBe('https://tool.example.test/launch?activity=1');
  });

  it('is not spent once the tool is removed', async () => {
    expect(
      await spentAfter((l) =>
        t.db.update(ltiTools).set({ removedAt: new Date() }).where(eq(ltiTools.id, l.toolId)),
      ),
    ).toBeUndefined();
  });
});
