import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ErrorBody, permissionsOf } from '@open-lms/contracts';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { type Principal } from '../../auth/principal.js';
import { allows } from '../../http/access.js';
import { type RouteInfo } from '../../http/route.js';
import { testLaunchKey } from '../../__tests__/launch-key.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const AUDITOR: Principal = {
  ...PERSON,
  roles: ['auditor'],
  permissions: permissionsOf(['auditor']),
};

// No database: a refused request never gets as far as asking for one.
const app = createApp({
  authenticate: signedInAs(AUDITOR),
  launchKey: (await testLaunchKey()).key,
});
const routes = app.locals.routes as RouteInfo[];
const nameOf = ({ method, path }: RouteInfo): string => `${method} ${path}`;
const forEveryone = ({ access }: RouteInfo): boolean =>
  access === 'public' || access === 'signed-in';
const writes = routes.filter(({ method }) => method !== 'get');
const staffWrites = writes.filter((route) => !forEveryone(route));

describe('an auditor', () => {
  it('is tried on every route that writes and asks for a permission', () => {
    expect(staffWrites.length).toBeGreaterThan(40);
  });

  it.each(staffWrites.map((route) => [nameOf(route), route] as const))(
    'is refused: %s',
    async (_name, { method, path }) => {
      const res = await request(app)[method](path.replace(/:\w+/g, ID));
      expect(res.status).toBe(403);
      expect(ErrorBody.parse(res.body).error.code).toBe('forbidden');
    },
  );

  // A write anyone may make is about their own learning, or proved by the token in an invite link.
  it('writes only what everyone may: their own learning and the first password of an invite', () => {
    const open = writes.filter((route) => allows(route.access, AUDITOR));
    expect(open.map(nameOf)).toEqual(writes.filter(forEveryone).map(nameOf));
    expect(open.filter(({ path }) => !path.startsWith('/me/')).map(nameOf)).toEqual([
      'post /invites/open/:token/password',
    ]);
  });

  // Opening another page of the admin area to an auditor means adding its route here on purpose.
  it('reads people, teams, groups, progress and the audit log', () => {
    const open = routes.filter(
      (route) => route.method === 'get' && !forEveryone(route) && allows(route.access, AUDITOR),
    );
    expect(open.map(({ path }) => path).sort()).toEqual([
      '/admin/learners/:userId/profile',
      '/admin/overview',
      '/audit-events',
      '/audit-events/export',
      '/groups',
      '/groups/:id',
      '/groups/:id/members',
      '/org-units',
      '/org-units/:id',
      '/org-units/:id/members',
      '/people',
      '/people/:id',
      '/people/:id/groups',
      '/progress/courses',
      '/progress/courses/:courseId/learners',
      '/progress/learning-paths',
      '/progress/learning-paths/:pathId',
      '/progress/learning-paths/:pathId/learners',
      '/progress/people/:id/courses',
      '/progress/summary',
      '/progress/units',
    ]);
  });
});
