import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, LaunchResponse, MyCourseList } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { ageAttempt, seedCourse, VIDEO_CONTENT, type OpenTestDb } from '@open-lms/db/testing';
import { scimClient } from '../../__tests__/scim.js';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const { attempts, enrolments, users } = schema;
const USER = 'urn:ietf:params:scim:schemas:core:2.0:User';
const PATCH = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';
let w: World;
let directory: Awaited<ReturnType<typeof scimClient>>;

beforeAll(async () => {
  w = await openWorld();
  directory = await scimClient({ db: w.db } as OpenTestDb, w.org);
});

afterAll(async () => {
  await w.close();
});

async function progressOf(userId: string) {
  const rows = await w.db.select().from(enrolments).where(eq(enrolments.userId, userId));
  const ids = rows.map((r) => r.id);
  const sittings = await w.db.select().from(attempts).where(inArray(attempts.enrolmentId, ids));
  return { enrolments: rows, attempts: sittings };
}

async function launch(learner: Actor, courseId: string) {
  const res = await learner.call('post', `/me/courses/${courseId}/launch`);
  expect(res.status).toBe(200);
  return LaunchResponse.parse(res.body);
}

/** A signed-in learner with a completed link and a video watched for a minute. */
async function learnerWithProgress() {
  const learner = await w.actor();
  const link = await seedCourse(w.db, w.org, { completionRule: 'on_open' });
  const video = await seedCourse(w.db, w.org, VIDEO_CONTENT);
  for (const courseId of [link, video]) {
    await w.db.insert(enrolments).values({ organisationId: w.org, userId: learner.id, courseId });
  }
  await launch(learner, link);
  const played = await launch(learner, video);
  await ageAttempt(w.db, played.attempt.attemptId, 60);
  const body = { launchId: played.launchId, watchedSeconds: 60, positionSeconds: 60 };
  const reported = await learner.call(
    'post',
    `/me/attempts/${played.attempt.attemptId}/progress`,
    body,
  );
  expect(reported.status).toBe(200);
  return { learner, video, played };
}

describe('a person the directory turns off or removes', () => {
  it('keeps every enrolment, attempt and completion, also once provisioned again', async () => {
    const { learner } = await learnerWithProgress();
    const before = await progressOf(learner.id);
    expect(before.attempts).toHaveLength(2);
    expect(before.enrolments.filter((e) => e.completedAt !== null)).toHaveLength(1);
    expect(before.attempts.find((a) => a.completedAt === null)?.timeSpentSeconds).toBeCloseTo(
      60,
      0,
    );

    const off = { schemas: [PATCH], Operations: [{ op: 'replace', value: { active: false } }] };
    await directory.call('patch', `/Users/${learner.id}`, off).expect(200);
    expect(await progressOf(learner.id)).toEqual(before);

    await directory.call('delete', `/Users/${learner.id}`).expect(204);
    expect(await progressOf(learner.id)).toEqual(before);

    const [{ email }] = await w.db.select().from(users).where(eq(users.id, learner.id));
    const again = await directory.call('post', '/Users', { schemas: [USER], userName: email });
    expect([again.status, again.body.id]).toEqual([201, learner.id]);
    expect(await progressOf(learner.id)).toEqual(before);
    const mine = MyCourseList.parse((await learner.call('get', '/me/courses')).body);
    expect(mine.items.map((c) => c.state).sort()).toEqual(['completed', 'in_progress']);
  });

  it('can no longer launch, report, confirm or read, and nothing is written', async () => {
    const { learner, video, played } = await learnerWithProgress();
    await directory.call('delete', `/Users/${learner.id}`).expect(204);
    await ageAttempt(w.db, played.attempt.attemptId, 60);
    const before = await progressOf(learner.id);
    const attempt = `/me/attempts/${played.attempt.attemptId}`;
    const body = { launchId: played.launchId, watchedSeconds: 120, positionSeconds: 120 };
    const refused = [
      await learner.call('post', `/me/courses/${video}/launch`),
      await learner.call('post', `${attempt}/progress`, body),
      await learner.call('post', `${attempt}/complete`),
      await learner.call('get', `/me/courses/${video}`),
      await learner.call('get', '/me/courses'),
    ];
    const answers = refused.map((r) => [r.status, ErrorBody.parse(r.body).error.code]);
    expect(answers).toEqual(Array(5).fill([403, 'deactivated']));
    expect(await progressOf(learner.id)).toEqual(before);
  });
});
