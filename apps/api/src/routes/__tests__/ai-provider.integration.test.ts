import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { loggedApp } from '../../__tests__/logged-app.js';
import { allAudit } from '../../__tests__/people.js';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import { createApp } from '../../app.js';
import { logTo } from '../../http/request-context.js';
import { generateText } from '../../modules/ai-provider/generate-text.js';
import { resealAiKeys, type AiProviders } from '../../modules/ai-provider/settings.js';
import { secretBox } from '../../modules/secrets/secret-box.js';

const PATH = '/admin/ai-provider';
const KEY = 'test-key-0001';
const AZURE = 'https://acme.openai.azure.com';
const installKey = randomBytes(32);
const ANSWER = {
  status: 'completed',
  output: [{ type: 'message', content: [{ type: 'output_text', text: 'Hi' }] }],
};
const send = vi.fn<typeof fetch>();
const ai: AiProviders = { status: 'ready', box: secretBox(installKey), fetch: send };
let t: OpenTestDb;
let signIn: SignIn;
let server: ReturnType<typeof loggedApp>;
let org: string;
let admin: Caller;

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
});
afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});
const serverWith = (aiProviders?: AiProviders) =>
  loggedApp({ db: t.db, authenticate: signIn.authenticate, aiProviders });
beforeEach(async () => {
  await t.db.delete(schema.aiProviderKeys);
  send.mockReset();
  send.mockImplementation(async () => new Response(JSON.stringify(ANSWER)));
  server = serverWith(ai);
  org = await seedOrganisation(t.db);
  admin = await signIn.caller(org, 'it_admin');
});

type Method = 'get' | 'put' | 'post' | 'delete';
const sender = ({ app }: typeof server, method: Method) => {
  const agent = request(app);
  return (url: string) => agent[method](url);
};
const ask = (method: Method, path = '', by = admin, on = server) =>
  sender(on, method)(`${PATH}${path}`).set({ authorization: `Bearer ${by.token}` });
const save = (body: object = { model: 'm1', key: KEY }, provider = 'openai', by = admin) =>
  ask('put', `/${provider}`, by).send(body);
const read = async (by = admin, on = server) => (await ask('get', '', by, on).expect(200)).body;
const rows = () => t.db.select().from(schema.aiProviderKeys);
const authorizationSent = (call = 0) =>
  (send.mock.calls[call][1]?.headers as Record<string, string>).authorization;
const generate = (using = ai, organisationId = org) =>
  generateText({ db: t.db, ai: using }, organisationId, { system: 'Be kind', prompt: 'Hello' });

describe('adding providers and using one', () => {
  it('starts with four providers and no key', async () => {
    const { status, inUse, providers } = await read();
    expect({ status, inUse }).toEqual({ status: 'ready', inUse: null });
    expect(providers).toHaveLength(4);
    expect(providers[3]).toEqual({
      provider: 'azure_openai',
      model: '',
      endpoint: null,
      key: null,
    });
    await expect(generate()).rejects.toMatchObject({ reason: 'not_set_up' });
  });

  it('saves keys, puts one in use, and gives its text to a feature', async () => {
    const saved = await save().expect(200);
    expect(saved.body.inUse).toBe('openai');
    expect(saved.body.providers[0].key).toEqual({
      lastFour: '0001',
      changedAt: expect.any(String),
      changedBy: expect.any(String),
      unreadable: false,
    });
    expect(await generate()).toEqual({ text: 'Hi', provider: 'openai', model: 'm1' });
    expect(authorizationSent()).toBe(`Bearer ${KEY}`);

    await save({ model: 'mine', key: 'test-key-0002', endpoint: `${AZURE}/` }, 'azure_openai');
    expect((await ask('post', '/azure_openai/use').expect(200)).body.inUse).toBe('azure_openai');
    await generate();
    expect(send.mock.calls[1][0]).toBe(`${AZURE}/openai/v1/responses`);

    expect((await ask('delete', '/azure_openai').expect(200)).body.inUse).toBeNull();
    await ask('delete', '/azure_openai').expect(404);
    await expect(generate()).rejects.toMatchObject({ reason: 'not_set_up' });
  });

  it('says why there is no text', async () => {
    await save();
    send.mockImplementation(async () => new Response('{}', { status: 401 }));
    await expect(generate()).rejects.toMatchObject({ reason: 'key_refused' });
    send.mockImplementation(async () => new Response('{"status":"incomplete"}'));
    await expect(generate()).rejects.toMatchObject({ reason: 'no_answer' });
  });

  it.each([
    ['openai', { model: 'm1' }, 'body.key'],
    ['openai', { model: 'm1', key: KEY, endpoint: AZURE }, 'body.endpoint'],
    ['azure_openai', { model: 'm1', key: KEY }, 'body.endpoint'],
    ['azure_openai', { model: 'm1', key: KEY, endpoint: 'https://x.test' }, 'body.endpoint'],
    ['openai', { model: '', key: KEY }, 'body.model'],
  ])('refuses %s with %o', async (provider, body, path) => {
    const { error } = (await save(body, provider).expect(400)).body;
    expect(error.details).toMatchObject([{ path }]);
    expect((await read()).inUse).toBeNull();
  });
});

describe('checking a key', () => {
  const check = (body: object, provider = 'openai') =>
    ask('post', `/${provider}/check`).send(body).expect(200);

  it('tries the one given, or the saved one, and saves nothing', async () => {
    expect((await check({ model: 'm1', key: 'test-key-0009' })).body).toEqual({ result: 'ok' });
    expect(authorizationSent()).toBe('Bearer test-key-0009');
    expect((await read()).providers[0].key).toBeNull();
    await save();
    await check({ model: 'm2' });
    expect(authorizationSent(1)).toBe(`Bearer ${KEY}`);
    expect((await read()).providers[0].model).toBe('m1');
  });

  it('says what is wrong in one of a few words', async () => {
    send.mockImplementation(async () => new Response(`{"error":"${KEY}"}`, { status: 429 }));
    const { text } = await check({ model: 'm1', key: KEY });
    expect(JSON.parse(text)).toEqual({ result: 'limit_reached' });
  });

  it('never sends a saved key to another address', async () => {
    await save({ model: 'm', key: KEY, endpoint: AZURE }, 'azure_openai');
    const moved = { model: 'm', endpoint: 'https://other.openai.azure.com' };
    await ask('post', '/azure_openai/check').send(moved).expect(400);
    await save(moved, 'azure_openai').expect(400);
    expect(send).not.toHaveBeenCalled();
  });
});

it('keeps the key out of answers, logs, the audit log and the plain database', async () => {
  send.mockImplementation(async () => new Response(`{"error":"${KEY}"}`, { status: 401 }));
  const body = { model: 'm1', key: KEY };
  const answers = [
    await save(body),
    await ask('post', '/openai/check').send(body),
    await save({ ...body, model: 'not a model' }),
    await save({ ...body, key: `${KEY} ${KEY}` }),
    await ask('get'),
    await request(server.app)
      .get('/audit-events')
      .set({ authorization: `Bearer ${admin.token}` }),
    await ask('post', '/openai/use'),
    await ask('delete', '/openai'),
  ];
  await save(body);
  await generate().catch((err: Error) =>
    logTo(server.logger)({ level: 'error', msg: err.message }),
  );
  const seen = [answers.map(({ text }) => text), server.lines(), await rows(), await allAudit(t)];
  expect(JSON.stringify(seen)).not.toContain(KEY);
  expect(answers[4].text).not.toContain('sealed');
  expect(answers[4].headers['cache-control']).toBe('no-store');
  expect(JSON.stringify(server.lines())).toContain('ai provider check failed');
});

it('does not open an Azure key whose address was changed in the database', async () => {
  await save({ model: 'm1', key: KEY, endpoint: AZURE }, 'azure_openai').expect(200);
  expect(await generate()).toMatchObject({ text: 'Hi' });
  send.mockClear();
  const endpoint = 'https://elsewhere.openai.azure.com';
  await t.db.update(schema.aiProviderKeys).set({ endpoint });
  await expect(generate()).rejects.toMatchObject({ reason: 'key_unreadable' });
  await ask('post', '/azure_openai/check').send({ model: 'm1', endpoint }).expect(400);
  await resealAiKeys(t.db, { ...ai, box: secretBox(randomBytes(32), installKey) }, () => undefined);
  await expect(generate()).rejects.toMatchObject({ reason: 'key_unreadable' });
  expect(send).not.toHaveBeenCalled();
});

describe('who may use it', () => {
  it('is only someone with platform.manage', async () => {
    await save();
    const ordinary = await signIn.caller(org, 'admin');
    for (const [by, status] of [
      [ordinary, 403],
      [{ userId: '', token: 'none' }, 401],
    ] as const) {
      await ask('get', '', by).expect(status);
      await save({ model: 'm2', key: KEY }, 'openai', by).expect(status);
      await ask('post', '/openai/check', by).send({ model: 'm1' }).expect(status);
      await ask('post', '/openai/use', by).expect(status);
      await ask('delete', '/openai', by).expect(status);
    }
    expect(send).not.toHaveBeenCalled();
    expect((await read()).providers[0].model).toBe('m1');
  });

  it('never reads, uses or removes the key of another organisation', async () => {
    await save();
    const peer = await seedOrganisation(t.db);
    const other = await signIn.caller(peer, 'it_admin');
    expect((await read(other)).providers[0].key).toBeNull();
    await ask('post', '/openai/check', other).send({ model: 'm1' }).expect(400);
    await ask('post', '/openai/use', other).expect(404);
    await ask('delete', '/openai', other).expect(404);
    await expect(generate(ai, peer)).rejects.toMatchObject({ reason: 'not_set_up' });
    // Even its row, moved by hand in the database, does not open for them.
    await t.db.update(schema.aiProviderKeys).set({ organisationId: peer });
    await expect(generate(ai, peer)).rejects.toMatchObject({ reason: 'key_unreadable' });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('an install that is not set up', () => {
  it.each([undefined, { ...ai, status: 'internal_only' as const }])(
    'saves nothing and calls nobody, but still removes a key: %#',
    async (aiProviders) => {
      await save();
      const limited = serverWith(aiProviders);
      const body = { model: 'm2', key: KEY };
      await ask('put', '/openai', admin, limited).send(body).expect(409);
      await ask('post', '/openai/check', admin, limited).send(body).expect(409);
      await expect(generate(aiProviders ?? { status: 'no_install_key' })).rejects.toMatchObject({
        reason: 'not_set_up',
      });
      expect((await read(admin, limited)).status).not.toBe('ready');
      await ask('delete', '/openai', admin, limited).expect(200);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('shows a key that cannot be used in /ready', async () => {
    const readiness = { database: async () => true, storage: async () => true };
    const app = createApp({ db: t.db, readiness, aiProviders: { status: 'bad_install_key' } });
    const { body } = await request(app).get('/ready').expect(200);
    expect(body.checks).toMatchObject({ aiProvider: false });
  });
});

describe('changing the install key', () => {
  it('seals every key again at the start, so the old install key can go', async () => {
    await save();
    const next = randomBytes(32);
    const log = logTo(server.logger);
    await resealAiKeys(t.db, { ...ai, box: secretBox(next, installKey) }, log);
    const after: AiProviders = { ...ai, box: secretBox(next) };
    expect(await generate(after)).toMatchObject({ text: 'Hi' });
    expect((await read(admin, serverWith(after))).providers[0].key.unreadable).toBe(false);
  });

  it('says that a key has to be replaced when nothing opens it', async () => {
    await save();
    const lost: AiProviders = { ...ai, box: secretBox(randomBytes(32)) };
    await resealAiKeys(t.db, lost, logTo(server.logger));
    expect((await read(admin, serverWith(lost))).providers[0].key.unreadable).toBe(true);
    await expect(generate(lost)).rejects.toMatchObject({ reason: 'key_unreadable' });
  });
});
