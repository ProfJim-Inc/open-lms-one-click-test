import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ErrorBody } from '@open-lms/contracts';
import { testApp } from '../../__tests__/test-app.js';
import { ApiError } from '../../errors.js';
import { type Authenticate } from '../route.js';

const Echo = z.object({ name: z.string() });
const Empty = z.object({});
const noToken: Authenticate = () =>
  Promise.reject(new ApiError('unauthenticated', 'Sign in to continue'));

const withEcho = (authenticate?: Authenticate, fail?: () => never) =>
  testApp((api) => {
    api.route({
      method: 'post',
      path: '/echo',
      access: 'signed-in',
      body: Echo,
      response: Echo,
      handler: ({ body }) => body,
    });
    api.route({
      method: 'get',
      path: '/items/:id',
      access: 'public',
      response: Empty,
      handler: () => fail?.() ?? {},
    });
  }, authenticate);

const badJson = (app: ReturnType<typeof withEcho>['app'], path = '/echo') =>
  request(app).post(path).set('content-type', 'application/json').send('{"name": ');

describe('errors about the request', () => {
  it('answers an unknown path in the error shape', async () => {
    const res = await request(withEcho().app).get('/nowhere');

    expect(res.status).toBe(404);
    expect(ErrorBody.parse(res.body).error).toMatchObject({
      code: 'not_found',
      requestId: res.headers['x-request-id'],
    });
  });

  it('answers 400 for a body that is not JSON', async () => {
    const res = await badJson(withEcho().app);
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('bad_json');
  });

  it('keeps the text of a body that is not JSON out of the log and the answer', async () => {
    const { app, logged } = withEcho();

    const res = await request(app)
      .post('/echo')
      .set('content-type', 'application/json')
      .send('{"name": ada@example.test');

    expect(res.status).toBe(400);
    expect(JSON.stringify([logged, res.body])).not.toContain('ada@');
  });

  it('answers 400 with a fixed reason for a body in an encoding it cannot read', async () => {
    const { app, logged } = withEcho();

    const res = await request(app)
      .post('/echo')
      .set('content-type', 'application/json; charset=klingon')
      .send('{"name":"a"}');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(logged[0]).toMatchObject({ error: 'the body could not be read: charset.unsupported' });
  });

  it('answers 413 for a body over the limit', async () => {
    const res = await request(withEcho().app)
      .post('/echo')
      .send({ name: 'x'.repeat(1_200_000) });

    expect(res.status).toBe(413);
    expect(ErrorBody.parse(res.body).error.code).toBe('payload_too_large');
  });

  it('answers 400 naming the body when it is not sent as JSON', async () => {
    const res = await request(withEcho().app)
      .post('/echo')
      .set('content-type', 'text/plain')
      .send('name=Ada');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'validation_failed',
      details: [{ path: 'body', message: expect.stringContaining('application/json') }],
    });
  });

  it('answers 400 for a path that cannot be decoded', async () => {
    const res = await request(withEcho().app).get('/items/%E0%A4%A');
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('validation_failed');
  });

  it('does not read the body of a caller who is not let in', async () => {
    const res = await badJson(withEcho(noToken).app);
    expect(res.status).toBe(401);
  });

  it('does not read the body sent to an unknown path', async () => {
    const res = await badJson(withEcho().app, '/nowhere');
    expect(res.status).toBe(404);
  });

  it('checks a HEAD request like the GET it stands for', async () => {
    const { app } = testApp(
      (api) =>
        api.route({
          method: 'get',
          path: '/mine',
          access: 'signed-in',
          response: Empty,
          handler: () => ({}),
        }),
      noToken,
    );
    expect((await request(app).head('/mine')).status).toBe(401);
  });
});

describe('errors from inside', () => {
  const failingWith = (thrown: unknown) =>
    withEcho(undefined, () => {
      throw thrown;
    });

  it('answers 500, not 400, when a service a handler calls fails with a 4xx status', async () => {
    const upstream = Object.assign(new Error('rate limited by upstream'), { status: 429 });
    const { app, logged } = failingWith(upstream);

    const res = await request(app).get('/items/1');

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal');
    expect(logged[0]).toMatchObject({ level: 'error', error: 'rate limited by upstream' });
  });

  it('logs why a query failed, and never the query or the values in it', async () => {
    const refused = Object.assign(new Error('connect ECONNREFUSED 10.0.0.5:5432'), {
      code: 'ECONNREFUSED',
    });
    const failedQuery = Object.assign(
      new Error(
        'Failed query: update "users" set "external_id" = $1\nparams: sub-1,ada@example.test',
      ),
      { query: 'update "users" set "external_id" = $1', params: ['sub-1', 'ada@example.test'] },
      { cause: refused },
    );
    const { app, logged } = failingWith(failedQuery);

    await request(app).get('/items/1');

    expect(logged[0]).toMatchObject({
      level: 'error',
      error: 'database query failed <- ECONNREFUSED',
      stack: expect.stringContaining('at '),
    });
    expect(JSON.stringify(logged)).not.toContain('ada@example.test');
    expect(JSON.stringify(logged)).not.toContain('external_id');
  });

  it.each([
    ['a value Postgres refused', { code: '22P02' }, 'database query failed <- 22P02'],
    [
      'a broken constraint',
      { code: '23505', constraint: 'users_org_email_unique' },
      'database query failed <- 23505 users_org_email_unique',
    ],
  ])('logs only the code of %s, never the message that quotes it', async (_case, extra, line) => {
    const fromPostgres = Object.assign(
      new Error('invalid input syntax for type uuid: "ada@example.test"'),
      { severity: 'ERROR', ...extra },
    );
    const failedQuery = Object.assign(new Error('Failed query: select 1\nparams: '), {
      query: 'select 1',
      params: [],
      cause: fromPostgres,
    });
    const { app, logged } = failingWith(failedQuery);

    await request(app).get('/items/1');

    expect(logged[0].error).toBe(line);
  });

  it.each(['55P03', '40P01', '40001'])(
    'answers 409, not 500, when Postgres stopped a write to let another through (%s)',
    async (code) => {
      const fromPostgres = Object.assign(new Error('canceling statement due to lock timeout'), {
        severity: 'ERROR',
        code,
      });
      const failedQuery = Object.assign(new Error('Failed query: select 1\nparams: '), {
        query: 'select 1',
        params: [],
        cause: fromPostgres,
      });
      const { app, logged } = failingWith(failedQuery);

      const res = await request(app).get('/items/1');

      expect(res.status).toBe(409);
      expect(ErrorBody.parse(res.body).error.code).toBe('conflict');
      expect(logged[0]).toMatchObject({ level: 'info', error: `database query failed <- ${code}` });
    },
  );

  it('logs only the code of a Postgres error that reaches it unwrapped', async () => {
    const fromPostgres = Object.assign(new Error('Key (email)=(ada@example.test) already exists'), {
      severity: 'ERROR',
      code: '23505',
    });
    const { app, logged } = failingWith(fromPostgres);
    await request(app).get('/items/1');
    expect(logged[0].error).toBe('23505');
  });

  it('answers 500 when a handler fails with an error shaped like a request fault', async () => {
    const fromSdk = Object.assign(new Error('bad request to a service'), {
      type: 'invalid_request_error',
      status: 400,
    });
    const { app } = failingWith(fromSdk);
    expect((await request(app).get('/items/1')).status).toBe(500);

    const decode = failingWith(new URIError('URI malformed'));
    expect((await request(decode.app).get('/items/1')).status).toBe(500);
  });

  it('answers 500 when something that is not an error is thrown', async () => {
    const { app, logged } = failingWith('plain text');
    const res = await request(app).get('/items/1');
    expect(res.status).toBe(500);
    expect(logged[0]).toMatchObject({ level: 'error', error: 'plain text' });
  });

  it('stops following causes that point at each other', async () => {
    const a = new Error('a');
    const b = new Error('b', { cause: a });
    a.cause = b;
    const { app, logged } = failingWith(a);
    await request(app).get('/items/1');
    expect(logged[0].error).toBe('a <- b <- a <- b <- a');
  });
});

describe('the request id', () => {
  it('gives every answer one', async () => {
    const res = await request(withEcho().app).post('/echo').send({ name: 'a' });
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('keeps the id a proxy already set', async () => {
    const res = await request(withEcho().app).get('/nowhere').set('x-request-id', 'edge-123_abc');
    expect(res.headers['x-request-id']).toBe('edge-123_abc');
    expect(res.body.error.requestId).toBe('edge-123_abc');
  });

  it.each(['has space', 'x'.repeat(65), '<script>', ''])(
    'replaces the unsafe id %j',
    async (id) => {
      const res = await request(withEcho().app).get('/nowhere').set('x-request-id', id);
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    },
  );
});

describe('a handler', () => {
  it('is not run for a request the helper turned away', async () => {
    const handler = vi.fn(() => ({}));
    const { app } = testApp((api) =>
      api.route({
        method: 'post',
        path: '/x',
        access: 'signed-in',
        body: Echo,
        response: Empty,
        handler,
      }),
    );
    await badJson(app, '/x');
    expect(handler).not.toHaveBeenCalled();
  });
});
