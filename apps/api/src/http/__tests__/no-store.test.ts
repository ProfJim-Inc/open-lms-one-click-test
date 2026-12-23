import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { testApp } from '../../__tests__/test-app.js';
import { ApiError } from '../../errors.js';
import { type Access, type Api, type Authenticate } from '../route.js';

const Ok = z.object({ ok: z.boolean() });

const declare = (access: Access) => (api: Api) => {
  api.route({ method: 'get', path: '/thing', access, response: Ok, handler: () => ({ ok: true }) });
};

describe('a route that names no cache rule', () => {
  it('sends none when it is public', async () => {
    const res = await request(testApp(declare('public')).app).get('/thing');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBeUndefined();
  });

  it.each<Access>(['signed-in', 'people.read'])('answers no-store for %s', async (access) => {
    const res = await request(testApp(declare(access)).app).get('/thing');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

const noToken: Authenticate = () =>
  Promise.reject(new ApiError('unauthenticated', 'Sign in to continue'));

const failing = (access: Access, authenticate?: Authenticate) =>
  testApp((api) => {
    declare(access)(api);
    api.route({
      method: 'post',
      path: '/thing',
      access,
      body: Ok,
      response: Ok,
      handler: ({ body }) => body,
    });
    api.route({
      method: 'get',
      path: '/broken',
      access,
      response: Ok,
      handler: () => {
        throw new Error('boom');
      },
    });
  }, authenticate).app;

describe('an error', () => {
  it.each<[string, () => request.Test, number]>([
    ['without a token', () => request(failing('signed-in', noToken)).get('/thing'), 401],
    ['without the permission', () => request(failing('people.manage')).get('/thing'), 403],
    [
      'with input that is not valid',
      () => request(failing('signed-in')).post('/thing').send({ ok: 'yes' }),
      400,
    ],
    ['at a path nobody serves', () => request(failing('public')).get('/nowhere'), 404],
    ['from inside a public route', () => request(failing('public')).get('/broken'), 500],
    ['from inside a signed-in route', () => request(failing('signed-in')).get('/broken'), 500],
  ])('%s is not to be stored', async (_what, send, status) => {
    const res = await send();

    expect(res.status).toBe(status);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
