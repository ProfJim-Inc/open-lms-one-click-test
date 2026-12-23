// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { fetchUnitRoleHolders, giveUnitRole, removeUnitRole } from '../unit-roles';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const UNIT_ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03';
const USER_ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const GRANT = { role: 'manager', source: 'manual', givenAt: '2026-12-01T09:00:00.000Z' };

const answering = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));
const session = (send: typeof fetch) => ({ token: 't', baseUrl: 'http://api.test', fetch: send });
const request = (send: ReturnType<typeof answering>): [string | undefined, string] => {
  const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
  return [init.method, url];
};

describe('the API for roles over a unit', () => {
  it('lists who holds a role over a unit', async () => {
    const send = answering(200, { items: [], nextCursor: null });
    await fetchUnitRoleHolders(UNIT_ID, 100, session(send));
    expect(request(send)).toEqual(['GET', `http://api.test/org-units/${UNIT_ID}/roles?limit=100`]);
  });

  it('gives and removes manager over a unit', async () => {
    const give = answering(200, GRANT);
    expect(await giveUnitRole(UNIT_ID, 'manager', USER_ID, session(give))).toEqual({
      ok: true,
      data: GRANT,
    });
    const path = `http://api.test/org-units/${UNIT_ID}/roles/manager/people/${USER_ID}`;
    expect(request(give)).toEqual(['PUT', path]);
    const remove = answering(200, { remainingSources: ['scim'] });
    expect(await removeUnitRole(UNIT_ID, 'manager', USER_ID, session(remove))).toEqual({
      ok: true,
      data: { remainingSources: ['scim'] },
    });
    expect(request(remove)).toEqual(['DELETE', path]);
  });

  it('passes a refusal on as the plain reason', async () => {
    const send = answering(409, { error: { code: 'conflict', message: 'x' } });
    expect(await giveUnitRole(UNIT_ID, 'manager', USER_ID, session(send))).toEqual({
      ok: false,
      kind: 'conflict',
    });
  });
});
