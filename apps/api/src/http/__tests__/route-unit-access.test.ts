import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { type UnitScope } from '@open-lms/db';
import { type Principal } from '../../auth/principal.js';
import { ApiError } from '../../errors.js';
import { PERSON, signedInAs, testApp } from '../../__tests__/test-app.js';
import { allows, overUnits, type Authenticate } from '../route.js';

const UNIT_A = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a0a';
const UNIT_B = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a0b';

const Scope = z.object({
  organisationId: z.string(),
  units: z.union([z.literal('all'), z.array(z.string())]),
});
const Ok = z.object({ ok: z.boolean() });

const NOBODY: Principal = { ...PERSON, roles: [], permissions: [] };
const manager = (orgUnitId: string) => ({
  orgUnitId,
  role: 'manager',
  permissions: ['people.read' as const, 'progress.read' as const],
});
const overUnit = (...unitIds: string[]): Principal => ({
  ...NOBODY,
  unitRoles: unitIds.map(manager),
});

function scopedApp(principal: Principal, handler = vi.fn((scope: UnitScope) => scope)) {
  const { app, api } = testApp(
    (routes) =>
      routes.route({
        method: 'get',
        path: '/units',
        access: overUnits('people.read'),
        response: Scope,
        handler: ({ scope }) => handler(scope) as z.infer<typeof Scope>,
      }),
    signedInAs(principal),
  );
  return { app, api, handler };
}

describe('a route open to holders over a unit', () => {
  it('hands a holder across the organisation a scope of every unit', async () => {
    const { app } = scopedApp({ ...NOBODY, roles: ['manager'], permissions: ['people.read'] });

    const res = await request(app).get('/units');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ organisationId: PERSON.organisationId, units: 'all' });
  });

  it('hands a holder over units a scope of exactly those units', async () => {
    const { app } = scopedApp(overUnit(UNIT_A, UNIT_B));

    const res = await request(app).get('/units');

    expect(res.body).toEqual({ organisationId: PERSON.organisationId, units: [UNIT_A, UNIT_B] });
  });

  it('prefers the whole organisation when the person holds it both ways', async () => {
    const both = { ...overUnit(UNIT_A), permissions: ['people.read' as const] };
    expect((await request(scopedApp(both).app).get('/units')).body.units).toBe('all');
  });

  it('counts only the units where the role gives this permission', async () => {
    const mixed: Principal = {
      ...NOBODY,
      unitRoles: [
        manager(UNIT_A),
        { orgUnitId: UNIT_B, role: 'other', permissions: ['progress.read'] },
      ],
    };

    const res = await request(scopedApp(mixed).app).get('/units');

    expect(res.body.units).toEqual([UNIT_A]);
  });

  it('lists a unit once when two roles give the permission over it', async () => {
    const twice: Principal = { ...NOBODY, unitRoles: [manager(UNIT_A), manager(UNIT_A)] };
    expect((await request(scopedApp(twice).app).get('/units')).body.units).toEqual([UNIT_A]);
  });

  it('refuses a person who holds it nowhere and never runs the handler', async () => {
    const { app, handler } = scopedApp(NOBODY);

    const res = await request(app).get('/units');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect(handler).not.toHaveBeenCalled();
  });

  it('refuses a person whose unit roles give other permissions only', async () => {
    const other: Principal = {
      ...NOBODY,
      unitRoles: [{ orgUnitId: UNIT_A, role: 'other', permissions: ['progress.read'] }],
    };
    expect((await request(scopedApp(other).app).get('/units')).status).toBe(403);
  });

  it('asks to sign in when there is no token', async () => {
    const noToken: Authenticate = () =>
      Promise.reject(new ApiError('unauthenticated', 'Sign in to continue'));
    const { app } = testApp(
      (routes) =>
        routes.route({
          method: 'get',
          path: '/units',
          access: overUnits('people.read'),
          response: Ok,
          handler: () => ({ ok: true }),
        }),
      noToken,
    );
    expect((await request(app).get('/units')).status).toBe(401);
  });

  it('shows the real rule in the list of routes', () => {
    const { api } = scopedApp(NOBODY);
    expect(api.routes).toEqual([
      { method: 'get', path: '/units', access: { permission: 'people.read', over: 'unit' } },
    ]);
  });
});

describe('a route that takes a plain permission', () => {
  const plain = (principal: Principal) => {
    const handler = vi.fn(() => ({ ok: true }));
    const { app } = testApp(
      (routes) =>
        routes.route({
          method: 'get',
          path: '/people',
          access: 'people.read',
          response: Ok,
          handler,
        }),
      signedInAs(principal),
    );
    return { app, handler };
  };

  it('still refuses a person who holds the permission over a unit only', async () => {
    const { app, handler } = plain(overUnit(UNIT_A));

    const res = await request(app).get('/people');

    expect(res.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it('gets no scope', async () => {
    const seen: unknown[] = [];
    const { app } = testApp((routes) =>
      routes.route({
        method: 'get',
        path: '/people',
        access: 'people.read',
        response: Ok,
        handler: (input) => {
          seen.push(input.scope);
          return { ok: true };
        },
      }),
    );

    await request(app).get('/people');

    expect(seen).toEqual([undefined]);
  });
});

// The list of tools an assistant may call is drawn with this, so it must agree with the route.
describe('whether a person may call a route open to holders over a unit', () => {
  const rule = overUnits('people.read');

  it('is yes for a holder across the organisation and for a holder over a unit', () => {
    expect(allows(rule, { ...NOBODY, permissions: ['people.read'] })).toBe(true);
    expect(allows(rule, overUnit(UNIT_A))).toBe(true);
  });

  it('is no for a person who holds it nowhere, or only other permissions over a unit', () => {
    const otherOnly: Principal = {
      ...NOBODY,
      unitRoles: [{ orgUnitId: UNIT_A, role: 'manager', permissions: ['progress.read'] }],
    };

    expect(allows(rule, NOBODY)).toBe(false);
    expect(allows(rule, otherOnly)).toBe(false);
  });

  it('is still no for a plain permission held over a unit only', () => {
    expect(allows('people.read', overUnit(UNIT_A))).toBe(false);
  });
});
