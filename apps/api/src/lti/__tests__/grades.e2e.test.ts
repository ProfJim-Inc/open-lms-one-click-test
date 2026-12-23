import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@open-lms/db';
import { seedCourse, stored } from '@open-lms/db/testing';
import { lti } from '@open-lms/standards';
import {
  LMS,
  ltiOptions,
  testTool,
  TOOL,
  formOf,
  type TestTool,
} from '../../__tests__/lti-tool.js';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let world: World;
let tool: TestTool;
let admin: Actor;

beforeAll(async () => {
  tool = await testTool(() => world.server);
  world = await openWorld({ lti: ltiOptions({ fetch: tool.fetch }) });
  admin = await world.actor(['it_admin']);
});

afterAll(async () => {
  await world.close();
});

/** A learner launched into a tool course; what the tool learned from the id_token. */
async function launchedLearner() {
  const registered = await admin.call('post', '/admin/lti/tools', tool.registration());
  const { id: toolId, platform } = registered.body as {
    id: string;
    platform: { clientId: string };
  };
  const courseId = await seedCourse(world.db, world.org, {
    kind: 'lti',
    ltiToolId: toolId,
    contentUrl: `${TOOL}/launch`,
    completionRule: 'tool_reports',
  });
  const learner = await world.actor();
  const [enrolment] = await world.db
    .insert(schema.enrolments)
    .values({ organisationId: world.org, userId: learner.id, courseId })
    .returning();
  const launch = await learner.call('post', `/me/courses/${courseId}/launch`);
  const start = (launch.body as { lti: { launchId: string; startKey: string } }).lti;
  const login = await tool.start(start);
  const { nonce, sent } = tool.authenticate(login);
  const claims = await tool.verifyIdToken(
    formOf((await sent).text).fields.id_token,
    platform.clientId,
    nonce,
  );
  const ags = claims[lti.CLAIMS.ags] as { lineitem: string };
  const attemptId = (launch.body as { attempt: { attemptId: string } }).attempt.attemptId;
  return {
    toolId,
    clientId: platform.clientId,
    courseId,
    enrolmentId: enrolment.id,
    attemptId,
    subject: claims.sub as string,
    lineItem: ags.lineitem,
  };
}

async function tokenFor(clientId: string, scope?: string): Promise<string> {
  const res = await tool.askToken(await tool.assertion(clientId), scope);
  expect(res.status).toBe(200);
  return (res.body as { access_token: string }).access_token;
}

const score = (subject: string, overrides: object = {}) => ({
  userId: subject,
  scoreGiven: 8,
  scoreMaximum: 10,
  activityProgress: 'Completed',
  gradingProgress: 'FullyGraded',
  timestamp: new Date().toISOString(),
  ...overrides,
});

describe('the token endpoint', () => {
  it('issues an hour’s bearer token for a signed assertion, with the scopes it grants', async () => {
    const { clientId } = await launchedLearner();
    const res = await tool.askToken(
      await tool.assertion(clientId),
      `${lti.AGS_SCOPES.score} ${lti.AGS_SCOPES.lineItem} https://example.test/other`,
    );
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      token_type: 'Bearer',
      expires_in: 3600,
      scope: lti.AGS_SCOPES.score,
    });
  });

  it('refuses the same assertion twice', async () => {
    const { clientId } = await launchedLearner();
    const signed = await tool.assertion(clientId);
    expect((await tool.askToken(signed)).status).toBe(200);
    const again = await tool.askToken(signed);
    expect(again.status).toBe(401);
    expect(again.body).toMatchObject({ error: 'invalid_client' });
  });

  it('refuses an assertion for another audience, from an unknown client, or unsigned', async () => {
    const { clientId } = await launchedLearner();
    const elsewhere = await tool.assertion(clientId, {
      aud: 'https://elsewhere.example.test/token',
    });
    expect((await tool.askToken(elsewhere)).status).toBe(401);
    expect((await tool.askToken(await tool.assertion(crypto.randomUUID()))).status).toBe(401);
    expect((await tool.askToken('not.a.jwt')).status).toBe(401);
  });

  it('limits a tool to 30 tokens a minute, counting only requests it signed', async () => {
    const { clientId } = await launchedLearner();
    const forged = await tool.assertion(clientId, { aud: 'https://elsewhere.example.test/token' });
    for (let i = 0; i < 31; i += 1) {
      expect((await tool.askToken(forged)).status).toBe(401);
    }
    for (let i = 0; i < 30; i += 1) {
      expect((await tool.askToken(await tool.assertion(clientId))).status).toBe(200);
    }
    const over = await tool.askToken(await tool.assertion(clientId));
    expect(over.status).toBe(429);
    expect(over.headers['retry-after']).toBe('60');
  });

  it('says which part of a request is wrong', async () => {
    const res = await tool.raw().post('/lti/token').type('form').send({ grant_type: 'password' });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: 'unsupported_grant_type' });
    const unreadable = await tool
      .raw()
      .post('/lti/token')
      .type('form')
      .send(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`p${i}`, 'x'])));
    expect(unreadable.status).toBe(400);
    expect(unreadable.body).toMatchObject({ error: 'invalid_request' });
  });
});

describe('scores', () => {
  it('complete the attempt and the enrolment, and keep the score', async () => {
    const learner = await launchedLearner();
    const token = await tokenFor(learner.clientId);
    const res = await tool.postScore(token, learner.lineItem, score(learner.subject));
    expect(res.status).toBe(204);
    expect((await stored.attempt(world.db, learner.attemptId)).completedAt).not.toBeNull();
    expect((await stored.enrolment(world.db, learner.enrolmentId)).completedAt).not.toBeNull();
    const [result] = await world.db
      .select()
      .from(schema.ltiResults)
      .where(eq(schema.ltiResults.attemptId, learner.attemptId));
    expect(result).toMatchObject({ scoreGiven: 8, scoreMaximum: 10 });
  });

  it('refuse a body that is not JSON, or too large, as the sender’s fault', async () => {
    const learner = await launchedLearner();
    const token = await tokenFor(learner.clientId);
    const post = (body: string) =>
      tool
        .raw()
        .post(`${new URL(learner.lineItem).pathname}/scores`)
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', lti.MEDIA_TYPES.score)
        .send(body);
    const broken = await post('{"scoreGiven":');
    expect(broken.status).toBe(400);
    expect(broken.body).toMatchObject({ error: { code: 'bad_json' } });
    expect((await post(JSON.stringify({ comment: 'x'.repeat(70 * 1024) }))).status).toBe(413);
  });

  it('ignore an older score without failing', async () => {
    const learner = await launchedLearner();
    const token = await tokenFor(learner.clientId);
    await tool.postScore(
      token,
      learner.lineItem,
      score(learner.subject, { activityProgress: 'InProgress' }),
    );
    const older = score(learner.subject, {
      timestamp: new Date(Date.now() - 60_000).toISOString(),
    });
    expect((await tool.postScore(token, learner.lineItem, older)).status).toBe(204);
    expect((await stored.attempt(world.db, learner.attemptId)).completedAt).toBeNull();
  });

  it('are refused when dated ahead, which would shut out every later score', async () => {
    const learner = await launchedLearner();
    const token = await tokenFor(learner.clientId);
    const inMinutes = (minutes: number) =>
      score(learner.subject, { timestamp: new Date(Date.now() + minutes * 60_000).toISOString() });
    const ahead = await tool.postScore(token, learner.lineItem, inMinutes(10));
    expect(ahead.status).toBe(400);
    expect(ahead.body).toEqual({ error: 'timestamp is in the future' });
    expect((await stored.attempt(world.db, learner.attemptId)).completedAt).toBeNull();
    // A clock a little fast is no reason to lose a score.
    expect((await tool.postScore(token, learner.lineItem, inMinutes(2))).status).toBe(204);
    expect((await stored.attempt(world.db, learner.attemptId)).completedAt).not.toBeNull();
  });

  it('need a token with the score scope, and the score media type', async () => {
    const learner = await launchedLearner();
    expect(
      (await tool.postScore('no-such-token', learner.lineItem, score(learner.subject))).status,
    ).toBe(401);
    const reader = await tokenFor(learner.clientId, lti.AGS_SCOPES.lineItemReadOnly);
    expect((await tool.postScore(reader, learner.lineItem, score(learner.subject))).status).toBe(
      403,
    );
    const token = await tokenFor(learner.clientId);
    const asJson = await tool
      .raw()
      .post(`${new URL(learner.lineItem).pathname}/scores`)
      .set('Authorization', `Bearer ${token}`)
      .send(score(learner.subject));
    expect(asJson.status).toBe(415);
  });

  it('are refused for a person the tool does not know, or one no longer enrolled', async () => {
    const learner = await launchedLearner();
    const token = await tokenFor(learner.clientId);
    expect((await tool.postScore(token, learner.lineItem, score('someone-else'))).status).toBe(400);
    await world.db
      .update(schema.enrolments)
      .set({ removedAt: new Date() })
      .where(eq(schema.enrolments.id, learner.enrolmentId));
    expect((await tool.postScore(token, learner.lineItem, score(learner.subject))).status).toBe(
      403,
    );
    expect((await stored.attempt(world.db, learner.attemptId)).completedAt).toBeNull();
  });

  it('cannot reach another tool’s line item', async () => {
    const mine = await launchedLearner();
    const theirs = await launchedLearner();
    const token = await tokenFor(mine.clientId);
    expect((await tool.postScore(token, theirs.lineItem, score(theirs.subject))).status).toBe(404);
  });
});

describe('line items', () => {
  it('lists the course’s line item to a reading token, in the course’s container', async () => {
    const learner = await launchedLearner();
    const token = await tokenFor(learner.clientId, lti.AGS_SCOPES.lineItemReadOnly);
    const list = (contextId: string, query: object = {}) =>
      tool
        .raw()
        .get(`/lti/contexts/${contextId}/line-items`)
        .query(query)
        .set('Authorization', `Bearer ${token}`);
    for (const empty of [
      await list(crypto.randomUUID()),
      await list(learner.courseId, { resource_link_id: crypto.randomUUID() }),
      await list('not-a-course'),
    ]) {
      expect(JSON.parse(empty.text)).toEqual([]);
    }
    const res = await list(learner.courseId, { resource_link_id: learner.courseId });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(lti.MEDIA_TYPES.lineItems);
    expect(JSON.parse(res.text)).toEqual([
      {
        id: learner.lineItem,
        label: expect.any(String),
        scoreMaximum: 100,
        resourceLinkId: learner.courseId,
      },
    ]);
    expect(learner.lineItem.startsWith(`${LMS}/lti/line-items/`)).toBe(true);
  });

  it('stop answering a token once the tool’s key changes', async () => {
    const learner = await launchedLearner();
    const token = await tokenFor(learner.clientId, lti.AGS_SCOPES.lineItemReadOnly);
    const changed = await admin.call('patch', `/admin/lti/tools/${learner.toolId}`, {
      key: { kind: 'jwks_url', url: `${TOOL}/other-jwks` },
    });
    expect(changed.status).toBe(200);
    const res = await tool
      .raw()
      .get(new URL(learner.lineItem).pathname)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });
});
