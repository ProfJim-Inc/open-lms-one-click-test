import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { testApp } from '../../__tests__/test-app.js';
import { shapesOf } from '../route-shapes.js';

const Ok = z.object({ ok: z.boolean() });
const ok = () => ({ ok: true });

describe('the shapes of a route', () => {
  it('are kept beside its entry in the list', () => {
    const params = z.object({ id: z.guid() });
    const query = z.object({ limit: z.coerce.number().default(20) });
    const body = z.object({ name: z.string() });
    const { api } = testApp((a) =>
      a.route({
        method: 'post',
        path: '/units/:id/members',
        access: 'people.manage',
        params,
        query,
        body,
        response: Ok,
        status: 201,
        handler: ok,
      }),
    );

    expect(shapesOf(api.routes[0])).toMatchObject({ params, query, body, response: Ok });
    expect(shapesOf(api.routes[0])?.status).toBe(201);
  });

  it('include every status a status function can answer', () => {
    const { api } = testApp((a) =>
      a.route({
        method: 'get',
        path: '/ready',
        access: 'public',
        response: Ok,
        status: (result) => (result.ok ? 200 : 503),
        statuses: [200, 503],
        handler: ok,
      }),
    );

    expect(shapesOf(api.routes[0])?.statuses).toEqual([200, 503]);
  });

  it('include the failures the handler says it answers', () => {
    const { api } = testApp((a) =>
      a.route({
        method: 'get',
        path: '/people/:id',
        access: 'people.read',
        response: Ok,
        errors: ['not_found'],
        handler: ok,
      }),
    );

    expect(shapesOf(api.routes[0])?.errors).toEqual(['not_found']);
  });

  it('are missing for an entry the helper did not make', () => {
    expect(shapesOf({ method: 'get', path: '/made-up', access: 'public' })).toBeUndefined();
  });

  it('leave the entry itself as method, path and access', () => {
    const { api } = testApp((a) =>
      a.route({ method: 'get', path: '/open', access: 'public', response: Ok, handler: ok }),
    );

    expect(Object.keys(api.routes[0])).toEqual(['method', 'path', 'access']);
  });
});
