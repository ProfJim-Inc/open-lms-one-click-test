import { CourseParams } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { testApp } from '../../__tests__/test-app.js';
import { type Access, type Api } from '../route.js';

const Ok = z.object({ ok: z.boolean() });
const ok = () => ({ ok: true });
const FLAG = { name: 'my_thing', description: 'Reads my thing.' };

interface Declared {
  method?: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path?: string;
  access?: Access;
  mcp?: { name: string; description: string };
}

const declare =
  ({ method = 'get', path = '/thing', access = 'signed-in', mcp = FLAG }: Declared) =>
  (api: Api) => {
    api.route({ method, path, access, response: Ok, handler: ok, mcp });
  };

const declareAll =
  (...routes: Declared[]) =>
  (api: Api) => {
    for (const route of routes) {
      declare(route)(api);
    }
  };

describe('the mcp flag', () => {
  it('is kept in the list of routes, and the route is offered as a tool', () => {
    const { api } = testApp(declare({}));
    expect(api.routes).toEqual([{ method: 'get', path: '/thing', access: 'signed-in', mcp: FLAG }]);
    expect(api.tools.map((tool) => tool.mcp.name)).toEqual(['my_thing']);
  });

  it('leaves routes without it out of the tools', () => {
    const { api } = testApp((a) =>
      a.route({ method: 'get', path: '/plain', access: 'signed-in', response: Ok, handler: ok }),
    );
    expect(api.tools).toEqual([]);
  });

  it('is refused on a route that answers with something other than JSON', () => {
    const send = () => Promise.resolve();
    const file = { method: 'get', path: '/file', access: 'signed-in', mcp: FLAG } as const;
    expect(() => testApp((api) => api.route({ ...file, response: Ok, handler: ok, send }))).toThrow(
      'an MCP tool answers with JSON only',
    );
  });

  it.each(['post', 'put', 'patch', 'delete'] as const)('is refused on a %s route', (method) => {
    expect(() => testApp(declare({ method }))).toThrow(/only GET routes/);
  });

  it('is refused on a public route', () => {
    expect(() => testApp(declare({ access: 'public' }))).toThrow(/needs sign-in/);
  });

  it.each(['/units/:unitId/members', '/people/:id'])(
    'is refused on %s, a path with a param',
    (path) => {
      expect(() => testApp(declare({ path }))).toThrow(/path param/);
    },
  );

  it('is allowed on a route that needs a permission', () => {
    expect(() => testApp(declare({ access: 'progress.read' }))).not.toThrow();
  });

  it.each(['ab', 'My_thing', '1thing', 'my-thing', 'my thing', `a${'b'.repeat(64)}`])(
    'refuses the tool name %j',
    (name) => {
      expect(() => testApp(declare({ mcp: { ...FLAG, name } }))).toThrow(/tool name/);
    },
  );

  it.each(['abc', 'get_my_learning_profile', `a${'b'.repeat(63)}`])(
    'accepts the tool name %j',
    (name) => {
      expect(() => testApp(declare({ mcp: { ...FLAG, name } }))).not.toThrow();
    },
  );

  it('rejects a duplicated name on the same route', () => {
    expect(() =>
      testApp((api) =>
        api.route({
          method: 'get',
          path: '/me',
          access: 'signed-in',
          response: Ok,
          handler: ok,
          mcp: [FLAG, FLAG],
        }),
      ),
    ).toThrow(/already used/);
  });

  it('rejects a course path without validated course params', () => {
    expect(() => testApp(declare({ path: '/me/courses/:courseId' }))).toThrow(/path param/);
  });

  it('rejects a query that could shadow the course ID', () => {
    expect(() =>
      testApp((api) =>
        api.route({
          method: 'get',
          path: '/me/courses/:courseId',
          access: 'signed-in',
          params: CourseParams,
          query: z.object({ courseId: z.string() }),
          response: Ok,
          handler: ok,
          mcp: FLAG,
        }),
      ),
    ).toThrow(/path param/);
  });

  it('refuses a tool name two routes share', () => {
    const twice = declareAll({ path: '/one' }, { path: '/two' });
    expect(() => testApp(twice)).toThrow(/already used/);
  });
});
