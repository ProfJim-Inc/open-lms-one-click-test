import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { permissionsOf, type Role } from '@open-lms/contracts';
import { type Principal } from '../../auth/principal.js';
import { PERSON, signedInAs, testApp } from '../../__tests__/test-app.js';
import { allows, anyOf, overUnits, reachOf } from '../access.js';

const holding = (...roles: Role[]): Principal => ({
  ...PERSON,
  roles,
  permissions: permissionsOf(roles),
});

const EITHER = anyOf('people.read', 'courses.manage');

describe('access open to holders of any one of several permissions', () => {
  it('lets in a holder of the first', () => {
    expect(allows(EITHER, holding('manager'))).toBe(true);
  });

  it('lets in a holder of the last', () => {
    expect(allows(EITHER, holding('author'))).toBe(true);
  });

  it('keeps out a person who holds none of them', () => {
    expect(allows(EITHER, holding())).toBe(false);
  });

  it('is refused at the route like any other missing permission', async () => {
    const handler = vi.fn(() => ({ ok: true }));
    const { app } = testApp(
      (api) =>
        api.route({
          method: 'get',
          path: '/parts',
          access: EITHER,
          response: z.object({ ok: z.boolean() }),
          handler,
        }),
      signedInAs(holding()),
    );

    const res = await request(app).get('/parts');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect(handler).not.toHaveBeenCalled();
  });

  it('records the list in the route table, so a change to it is a change on purpose', () => {
    const { api } = testApp((routes) =>
      routes.route({
        method: 'get',
        path: '/parts',
        access: EITHER,
        response: z.object({}),
        handler: () => ({}),
      }),
    );
    expect(api.routes).toEqual([
      { method: 'get', path: '/parts', access: { anyOf: ['people.read', 'courses.manage'] } },
    ]);
  });
});

describe('any of several rules, some held over units', () => {
  const SALES = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a11';
  const PARTS = anyOf(overUnits('people.read'), overUnits('progress.read'), 'courses.manage');
  const overSales: Principal = {
    ...holding(),
    unitRoles: [
      { orgUnitId: SALES, role: 'manager', permissions: ['people.read', 'progress.read'] },
    ],
  };

  it('lets in a person who holds a rule over a unit only', () => {
    expect(allows(PARTS, overSales)).toBe(true);
  });

  it('hands over the units each unit permission reaches', () => {
    const scope = { organisationId: PERSON.organisationId, units: [SALES] };
    expect(reachOf(PARTS, overSales).scopes).toEqual({
      'people.read': scope,
      'progress.read': scope,
    });
  });

  it('hands the whole organisation to a holder across it', () => {
    const all = { organisationId: PERSON.organisationId, units: 'all' };
    expect(reachOf(PARTS, holding('admin')).scopes).toEqual({
      'people.read': all,
      'progress.read': all,
    });
  });

  it('hands no scope for a rule held nowhere, so that part is not read', () => {
    expect(reachOf(PARTS, holding('author')).scopes).toEqual({});
  });
});
