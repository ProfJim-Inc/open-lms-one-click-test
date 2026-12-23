import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError } from '../../errors.js';
import { assignRequestId } from '../request-context.js';
import { createApi, type Authenticate } from '../route.js';
import { PERSON, signedInAs, testApp } from '../../__tests__/test-app.js';

const Ok = z.object({ ok: z.boolean() });
const ok = () => ({ ok: true });
const noToken: Authenticate = () =>
  Promise.reject(new ApiError('unauthenticated', 'Sign in to continue'));

describe('access', () => {
  it('answers a public route without asking who is calling', async () => {
    const authenticate = vi.fn(noToken);
    const { app } = testApp(
      (api) =>
        api.route({ method: 'get', path: '/open', access: 'public', response: Ok, handler: ok }),
      authenticate,
    );

    const res = await request(app).get('/open');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('refuses a signed-in route without a valid token and never runs the handler', async () => {
    const handler = vi.fn(ok);
    const { app } = testApp(
      (api) =>
        api.route({ method: 'get', path: '/mine', access: 'signed-in', response: Ok, handler }),
      noToken,
    );

    const res = await request(app).get('/mine');

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({
      code: 'unauthenticated',
      message: 'Sign in to continue',
    });
    expect(res.headers['www-authenticate']).toBe('Bearer');
    expect(handler).not.toHaveBeenCalled();
  });

  it('hands the handler the person who is calling', async () => {
    const { app } = testApp((api) =>
      api.route({
        method: 'get',
        path: '/mine',
        access: 'signed-in',
        response: z.object({ id: z.string() }),
        handler: ({ principal }) => ({ id: principal.id }),
      }),
    );
    expect((await request(app).get('/mine')).body).toEqual({ id: PERSON.id });
  });

  it('refuses a person without the permission and never runs the handler', async () => {
    const handler = vi.fn(ok);
    const { app } = testApp((api) =>
      api.route({
        method: 'post',
        path: '/people',
        access: 'people.manage',
        response: Ok,
        handler,
      }),
    );

    const res = await request(app).post('/people');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect(handler).not.toHaveBeenCalled();
  });

  it('lets a person with the permission through', async () => {
    const { app } = testApp((api) =>
      api.route({
        method: 'get',
        path: '/people',
        access: 'people.read',
        response: Ok,
        handler: ok,
      }),
    );
    expect((await request(app).get('/people')).status).toBe(200);
  });

  it('checks who is calling before it looks at the input', async () => {
    const { app } = testApp(
      (api) =>
        api.route({
          method: 'post',
          path: '/people',
          access: 'people.read',
          body: z.object({ name: z.string() }),
          response: Ok,
          handler: ok,
        }),
      noToken,
    );
    expect((await request(app).post('/people').send({})).status).toBe(401);
  });
});

describe('input', () => {
  const register = (handler = vi.fn(ok)) => {
    const { app } = testApp((api) =>
      api.route({
        method: 'post',
        path: '/units/:id/members',
        access: 'people.read',
        params: z.object({ id: z.uuid() }),
        query: z.object({ limit: z.coerce.number().int().max(100).default(20) }),
        body: z.object({ name: z.string().min(1) }),
        response: Ok,
        handler,
      }),
    );
    return { app, handler };
  };
  const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a09';

  it('passes the parsed params, query and body to the handler', async () => {
    const { app, handler } = register();

    await request(app).post(`/units/${ID}/members?limit=5`).send({ name: 'Ada', extra: 1 });

    expect(handler).toHaveBeenCalledWith({
      principal: PERSON,
      requestId: expect.any(String),
      raw: expect.objectContaining({ length: expect.any(Number) }),
      params: { id: ID },
      query: { limit: 5 },
      body: { name: 'Ada' },
      raw: expect.anything(),
      log: expect.any(Function),
    });
  });

  it('hands the handler the id of the request, the one the answer carries', async () => {
    const { app, handler } = register();

    const res = await request(app).post(`/units/${ID}/members`).send({ name: 'Ada' });

    expect(handler.mock.calls[0]).toMatchObject([{ requestId: res.headers['x-request-id'] }]);
  });

  it.each([
    ['body', `/units/${ID}/members`, { name: '' }, 'body.name'],
    ['query', `/units/${ID}/members?limit=1000`, { name: 'Ada' }, 'query.limit'],
    ['params', '/units/not-an-id/members', { name: 'Ada' }, 'params.id'],
  ])('answers 400 naming the field when the %s is wrong', async (_part, url, body, path) => {
    const { app, handler } = register();

    const res = await request(app).post(url).send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(res.body.error.details).toEqual([{ path, message: expect.any(String) }]);
    expect(handler).not.toHaveBeenCalled();
  });

  it('reports every wrong field at once', async () => {
    const { app } = register();
    const res = await request(app).post('/units/x/members?limit=abc').send({});
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(['params.id', 'query.limit', 'body.name']);
  });

  it('treats a missing body as an empty one', async () => {
    const { app } = register();
    const res = await request(app).post(`/units/${ID}/members`);
    expect(res.body.error.details).toEqual([{ path: 'body.name', message: expect.any(String) }]);
  });
});

describe('output', () => {
  const Thing = z.object({ id: z.string() });
  type Thing = z.infer<typeof Thing>;
  const thing = { method: 'get', access: 'public', response: Thing } as const;
  const one = (handler: () => unknown, status?: number | ((result: Thing) => number)) =>
    testApp((api) =>
      api.route({
        method: 'get',
        path: '/thing',
        access: 'public',
        response: Thing,
        status,
        handler: handler as () => Thing,
      }),
    );

  it('sends only the fields the response shape names', async () => {
    const { app } = one(() => ({ id: 'a', secret: 'do not send' }));
    expect((await request(app).get('/thing')).body).toEqual({ id: 'a' });
  });

  it('answers 500 without the details when the result does not fit the shape', async () => {
    const { app, logged } = one(() => ({ id: 42 }));

    const res = await request(app).get('/thing');

    expect(res.status).toBe(500);
    expect(res.body.error).toEqual({
      code: 'internal',
      message: 'Something went wrong',
      requestId: res.headers['x-request-id'],
    });
    expect(logged.some((entry) => entry.level === 'error')).toBe(true);
  });

  it('uses the status the route names', async () => {
    const { app } = one(() => ({ id: 'a' }), 201);
    expect((await request(app).get('/thing')).status).toBe(201);
  });

  it('lets the result pick the status', async () => {
    const { app } = one(
      () => ({ id: 'down' }),
      (result) => (result.id === 'down' ? 503 : 200),
    );
    const res = await request(app).get('/thing');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ id: 'down' });
  });

  it('sets the cache rule the route names on a successful answer only', async () => {
    const cacheControl = 'public, max-age=60';
    const { app } = testApp((api) => {
      api.route({ ...thing, path: '/thing', cacheControl, handler: () => ({ id: 'a' }) });
      api.route({ ...thing, path: '/gone', cacheControl, handler: () => ({ id: 42 }) as never });
    });

    expect((await request(app).get('/thing')).headers['cache-control']).toBe('public, max-age=60');
    const failed = await request(app).get('/gone');
    expect(failed.status).toBe(500);
    expect(failed.headers['cache-control']).toBe('no-store');
  });

  it('turns an error the handler throws into the error shape', async () => {
    const { app } = one(() => {
      throw new ApiError('conflict', 'That email is already used', [
        { path: 'body.email', message: 'Already used' },
      ]);
    });

    const res = await request(app).get('/thing');

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'conflict',
      message: 'That email is already used',
      details: [{ path: 'body.email', message: 'Already used' }],
      requestId: res.headers['x-request-id'],
    });
  });

  it('hides what went wrong inside from the caller, and logs it', async () => {
    const { app, logged } = one(() => {
      throw new Error('connection to 10.0.0.5 refused');
    });

    const res = await request(app).get('/thing');

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('10.0.0.5');
    expect(logged).toContainEqual(
      expect.objectContaining({
        level: 'error',
        reqId: res.headers['x-request-id'],
        error: expect.stringContaining('10.0.0.5'),
      }),
    );
  });
});

describe('a refused request', () => {
  it('logs the reason in one line, without a stack, and does not tell the caller', async () => {
    const reason = new Error('"exp" claim timestamp check failed');
    const expired: Authenticate = () =>
      Promise.reject(
        new ApiError('unauthenticated', 'Sign in again', undefined, { cause: reason }),
      );
    const { app, logged } = testApp(
      (api) =>
        api.route({ method: 'get', path: '/mine', access: 'signed-in', response: Ok, handler: ok }),
      expired,
    );

    const res = await request(app).get('/mine');

    expect(JSON.stringify(res.body)).not.toContain('exp');
    expect(logged[0]).toEqual({
      level: 'info',
      msg: 'request failed',
      reqId: res.headers['x-request-id'],
      code: 'unauthenticated',
      error: '"exp" claim timestamp check failed',
    });
  });
});

describe('a route offered as an MCP tool', () => {
  // A tool call runs the route's own steps, so its handler gets the request id an HTTP call gets.
  it('hands the handler the id of the request a tool call comes in on', async () => {
    const handler = vi.fn(ok);
    const app = express();
    app.use(assignRequestId);
    const api = createApi(app, signedInAs(PERSON));
    api.route({
      method: 'get',
      path: '/thing',
      access: 'signed-in',
      response: Ok,
      mcp: { name: 'my_thing', description: 'Shows a thing' },
      handler,
    });
    app.post('/call', async (req, res) => {
      res.json(await api.tools[0]?.run(req, res, { params: {}, query: {} }));
    });

    const res = await request(app).post('/call');

    expect(res.body).toEqual({ ok: true });
    expect(handler.mock.calls[0]).toMatchObject([{ requestId: res.headers['x-request-id'] }]);
  });
});

describe('the list of routes', () => {
  it('records the method, path and access of each route', () => {
    const { api } = testApp((a) => {
      a.route({ method: 'get', path: '/open', access: 'public', response: Ok, handler: ok });
      a.route({
        method: 'post',
        path: '/people',
        access: 'people.manage',
        response: Ok,
        handler: ok,
      });
    }, signedInAs(PERSON));

    expect(api.routes).toEqual([
      { method: 'get', path: '/open', access: 'public' },
      { method: 'post', path: '/people', access: 'people.manage' },
    ]);
  });
});
