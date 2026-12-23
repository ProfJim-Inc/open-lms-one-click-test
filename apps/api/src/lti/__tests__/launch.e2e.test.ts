import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@open-lms/db';
import { deactivate, seedCourse } from '@open-lms/db/testing';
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

/** A registered tool, a published course that launches it, and an enrolled learner. */
async function enrolledLearner() {
  const registered = await admin.call('post', '/admin/lti/tools', tool.registration());
  expect(registered.status).toBe(201);
  const { id: toolId, platform } = registered.body as {
    id: string;
    platform: { clientId: string };
  };
  const courseId = await seedCourse(world.db, world.org, {
    kind: 'lti',
    ltiToolId: toolId,
    contentUrl: `${TOOL}/launch?activity=7`,
    completionRule: 'tool_reports',
  });
  const learner = await world.actor();
  await world.db
    .insert(schema.enrolments)
    .values({ organisationId: world.org, userId: learner.id, courseId });
  return { toolId, clientId: platform.clientId, courseId, learner };
}

async function launched() {
  const setup = await enrolledLearner();
  const res = await setup.learner.call('post', `/me/courses/${setup.courseId}/launch`);
  expect(res.status).toBe(200);
  expect(res.headers['cache-control']).toBe('no-store');
  const start = (res.body as { lti: { startUrl: string; launchId: string; startKey: string } }).lti;
  return { ...setup, start };
}

describe('an LTI launch', () => {
  it('runs the whole flow and hands the tool a signed id_token it can check', async () => {
    const { start, clientId, courseId, learner } = await launched();
    expect(start.startUrl).toBe(`${LMS}/lti/start`);
    const login = await tool.start(start);
    expect(login.url.origin + login.url.pathname).toBe(`${TOOL}/login`);
    expect(Object.fromEntries(login.url.searchParams)).toMatchObject({
      iss: LMS,
      target_link_uri: `${TOOL}/launch?activity=7`,
      lti_message_hint: start.launchId,
      client_id: clientId,
    });
    expect(login.cookie).toMatch(/^lti_bind_[0-9a-f-]{36}=/);
    for (const part of [
      'Path=/lti',
      'Max-Age=300',
      'HttpOnly',
      'Secure',
      'SameSite=None',
      'Partitioned',
    ]) {
      expect(login.setCookie?.split('; ')).toContain(part);
    }

    const { nonce, sent } = tool.authenticate(login);
    const page = await sent;
    expect(page.status).toBe(200);
    expect(page.headers['cache-control']).toBe('no-store');
    expect(page.headers['content-security-policy']).toContain(
      'frame-ancestors https://web.example.test',
    );
    const form = formOf(page.text);
    expect(form.action).toBe(`${TOOL}/launch`);
    expect(form.fields.state).toBe('tool-state-1');

    const claims = await tool.verifyIdToken(form.fields.id_token, clientId, nonce);
    expect(claims[lti.CLAIMS.messageType]).toBe('LtiResourceLinkRequest');
    expect(claims[lti.CLAIMS.resourceLink]).toMatchObject({ id: courseId });
    expect(claims[lti.CLAIMS.ags]).toMatchObject({
      scope: [...lti.SUPPORTED_SCOPES],
      lineitems: `${LMS}/lti/contexts/${courseId}/line-items`,
    });
    expect(claims.sub).toBe(login.url.searchParams.get('login_hint'));
    expect(claims.sub).not.toBe(learner.id);
    // An internal-only install tells a tool nothing about the person but an id.
    expect(claims).not.toHaveProperty('name');
    expect(claims).not.toHaveProperty('email');
    expect(claims[lti.CLAIMS.roles]).toEqual([]);
  });

  it('starts once and is spent once', async () => {
    const { start } = await launched();
    const login = await tool.start(start);
    await expect(tool.start(start)).rejects.toThrow('start answered 400');
    expect((await tool.authenticate(login).sent).status).toBe(200);
    expect((await tool.authenticate(login).sent).status).toBe(400);
  });

  it('is not started by a GET, which any page or prefetch could send', async () => {
    const { start } = await launched();
    const res = await tool
      .raw()
      .get('/lti/start')
      .query({ launch: start.launchId, key: start.startKey });
    expect(res.status).toBe(404);
    await expect(tool.start(start)).resolves.toBeDefined();
  });

  it('refuses a sign-in request from another browser, and still serves the right one', async () => {
    const { start } = await launched();
    const login = await tool.start(start);
    const stranger = await tool.authenticate(login, {}, `lti_bind_${start.launchId}=someone-else`)
      .sent;
    expect(stranger.status).toBe(403);
    expect(stranger.text).not.toContain('id_token');
    expect((await tool.authenticate(login).sent).status).toBe(200);
  });

  it('is not started by a page on another site, which leaves the start key unspent', async () => {
    const { start } = await launched();
    await expect(tool.start(start, 'https://elsewhere.example.test')).rejects.toThrow(
      'start answered 403',
    );
    const unmarked = await tool
      .raw()
      .post('/lti/start')
      .set('Sec-Fetch-Site', 'cross-site')
      .type('form')
      .send({ launch: start.launchId, key: start.startKey });
    expect(unmarked.status).toBe(403);
    expect((await tool.authenticate(await tool.start(start)).sent).status).toBe(200);
  });

  it('keeps two launches started in one browser apart', async () => {
    const first = await launched();
    const second = await launched();
    const one = await tool.start(first.start);
    const two = await tool.start(second.start);
    const jar = `${one.cookie}; ${two.cookie}`;
    expect((await tool.authenticate(two, {}, jar).sent).status).toBe(200);
    expect((await tool.authenticate(one, {}, jar).sent).status).toBe(200);
  });

  it('answers a body it cannot read with a page, not an error', async () => {
    const res = await tool
      .raw()
      .post('/lti/start')
      .type('form')
      .send(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`p${i}`, 'x'])));
    expect(res.status).toBe(400);
    expect(res.type).toBe('text/html');
  });

  it('posts nothing to an address the tool did not register', async () => {
    const { start } = await launched();
    const login = await tool.start(start);
    const res = await tool.authenticate(login, { redirect_uri: 'https://elsewhere.example.test/' })
      .sent;
    expect(res.status).toBe(400);
    expect(res.text).not.toContain('<form');
  });

  it('answers a faulty request to the tool’s own address, with its state', async () => {
    const { start } = await launched();
    const login = await tool.start(start);
    for (const overrides of [{ prompt: 'login' }, { login_hint: 'someone-else' }]) {
      const res = await tool.authenticate(login, overrides).sent;
      const form = formOf(res.text);
      expect(form.action).toBe(`${TOOL}/launch`);
      expect(form.fields).toEqual({ error: 'invalid_request', state: 'tool-state-1' });
    }
    expect((await tool.authenticate(login).sent).status).toBe(200);
  });

  it('is refused once the learner is deactivated after starting', async () => {
    const { start, learner } = await launched();
    const login = await tool.start(start);
    await deactivate(world.db, learner.id);
    const res = await tool.authenticate(login).sent;
    expect(res.status).toBe(403);
    expect(res.text).not.toContain('id_token');
  });

  it('serves the platform keys tools check id_tokens with', async () => {
    const res = await tool.raw().get('/lti/jwks');
    expect(res.status).toBe(200);
    const { keys } = res.body as { keys: Record<string, string>[] };
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(key).toMatchObject({ kty: 'RSA', alg: 'RS256', use: 'sig' });
      expect(key.kid).toMatch(/^[0-9a-f-]{36}$/);
      expect(key).not.toHaveProperty('d');
    }
  });
});
