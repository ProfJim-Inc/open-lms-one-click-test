import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { testApp } from '../../__tests__/test-app.js';
import { overUnits, type Access, type Api } from '../route.js';

const Ok = z.object({ ok: z.boolean() });
const ok = () => ({ ok: true });
const SHARED = 'public, max-age=60';

type CacheRule = 'no-store' | typeof SHARED;

const declare =
  (access: Access, cacheControl?: CacheRule, path = '/thing') =>
  (api: Api) => {
    api.route({ method: 'get', path, access, response: Ok, cacheControl, handler: ok });
  };

describe('a route cached as public', () => {
  it.each<[string, Access]>([
    ['any signed-in person', 'signed-in'],
    ['the holders of a permission', 'people.read'],
    ['the holders of a permission over a unit', overUnits('people.read')],
  ])('is refused when it is declared for %s', (_, access) => {
    expect(() => testApp(declare(access, SHARED))).toThrow(
      'GET /thing: only a public route can be cached as public',
    );
  });

  it('is not listed or served once refused', async () => {
    const { app, api } = testApp((a) => {
      expect(() => declare('signed-in', SHARED)(a)).toThrow();
    });

    expect(api.routes).toEqual([]);
    expect((await request(app).get('/thing')).status).toBe(404);
  });

  it('is served with the rule when nobody has to sign in', async () => {
    const { app, api } = testApp(declare('public', SHARED));

    const res = await request(app).get('/thing');

    expect(api.routes).toEqual([{ method: 'get', path: '/thing', access: 'public' }]);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(SHARED);
  });
});

describe('a route that is never stored', () => {
  it.each<[string, Access]>([
    ['a public route', 'public'],
    ['a signed-in route', 'signed-in'],
    ['a route behind a permission', 'people.read'],
  ])('is declared and answers no-store for %s', async (_, access) => {
    const { app } = testApp(declare(access, 'no-store'));

    const res = await request(app).get('/thing');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('is what a signed-in route answers when it names no rule', async () => {
    const { app } = testApp(declare('signed-in'));
    expect((await request(app).get('/thing')).headers['cache-control']).toBe('no-store');
  });
});
