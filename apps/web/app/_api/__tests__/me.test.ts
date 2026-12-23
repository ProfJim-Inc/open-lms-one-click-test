// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchMe, type MeResult } from '../me';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const BASE = 'http://api.test';
const PERSON = {
  id: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
  organisationId: '9b2f6c1e-1d7a-4a39-8a44-6f6f3a2b7c22',
  email: 'asha.rao@example.org',
  displayName: 'Asha Rao',
  roles: ['it_admin'],
  permissions: ['people.read', 'audit.read'],
};

function answering(status: number, body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return vi.fn(async () => new Response(text, { status, headers }));
}

const failure = (code: string, requestId = 'req-1') => ({
  error: { code, message: `SECRET detail about ${code}`, requestId },
});

const ask = (send: typeof fetch, token: string | null = 'token-abc'): Promise<MeResult> =>
  fetchMe({ token, baseUrl: BASE, fetch: send });

afterEach(() => vi.restoreAllMocks());

describe('fetchMe: an admin role held back', () => {
  it('is passed on only when the API says so', async () => {
    const answer = async (more: object) => {
      const result = await ask(answering(200, { ...PERSON, ...more }));
      return result.kind === 'ok' ? result.me.adminNeedsCode : result;
    };
    expect(await answer({ adminNeedsCode: 'local' })).toBe('local');
    expect(await answer({ adminNeedsCode: 'school' })).toBe('school');
    // A kind this build does not know still means the role is held back.
    expect(await answer({ adminNeedsCode: 'later' })).toBe('local');
    expect(await answer({})).toBeUndefined();
  });
});

describe('fetchMe: the request', () => {
  it('does not call the API without a token, and reports signed out', async () => {
    const send = answering(200, PERSON);
    expect(await ask(send, null)).toEqual({ kind: 'signed_out' });
    expect(send).not.toHaveBeenCalled();
  });

  it('sends the token as a bearer token to /me', async () => {
    const send = answering(200, PERSON);
    await ask(send);
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api.test/me');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer token-abc');
  });

  it('never lets the answer be cached between people', async () => {
    const send = answering(200, PERSON);
    await ask(send);
    const [, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.cache).toBe('no-store');
  });

  it('reports a missing setting, without calling anything, when the API address is not set', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = answering(200, PERSON);
    const result = await fetchMe({ token: 'token-abc', baseUrl: null, fetch: send });
    expect(result).toEqual({
      kind: 'not_configured',
      reference: expect.stringMatching(/^config-[0-9a-f]{8}$/),
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('names the missing setting in the log, under the reference the page shows', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await fetchMe({
      token: 'token-abc',
      baseUrl: null,
      fetch: answering(200, PERSON),
    });
    const reference = result.kind === 'not_configured' ? result.reference : 'none';
    expect(String(log.mock.calls[0]?.[0])).toContain('API_BASE_URL');
    expect(String(log.mock.calls[0]?.[0])).toContain(reference);
  });

  it('gives each missing-setting answer its own reference', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const first = await fetchMe({ token: 'token-abc', baseUrl: null });
    const second = await fetchMe({ token: 'token-abc', baseUrl: null });
    expect(first).not.toEqual(second);
  });

  it('reports signed out without a token, even when the API address is not set', async () => {
    expect(await fetchMe({ token: null, baseUrl: null })).toEqual({ kind: 'signed_out' });
    expect(await fetchMe({ token: null, renewalPending: true, baseUrl: null })).toEqual({
      kind: 'unavailable',
      reason: 'auth',
    });
  });
});

describe('fetchMe: a good answer', () => {
  it('returns the person', async () => {
    expect(await ask(answering(200, PERSON))).toEqual({ kind: 'ok', me: PERSON });
  });

  it('accepts a person with no display name', async () => {
    const result = await ask(answering(200, { ...PERSON, displayName: null }));
    expect(result).toMatchObject({ kind: 'ok', me: { displayName: null } });
  });

  it('drops a permission name this build does not know', async () => {
    const body = { ...PERSON, permissions: ['people.read', 'reports.export'] };
    const result = await ask(answering(200, body));
    expect(result).toMatchObject({ kind: 'ok', me: { permissions: ['people.read'] } });
  });

  it('drops a role name this build does not know', async () => {
    const body = { ...PERSON, roles: ['librarian', 'manager'] };
    const result = await ask(answering(200, body));
    expect(result).toMatchObject({ kind: 'ok', me: { roles: ['manager'] } });
  });

  it('does not treat a prototype member name as a role or permission', async () => {
    const body = { ...PERSON, roles: ['constructor'], permissions: ['__proto__', 'toString'] };
    const result = await ask(answering(200, body));
    expect(result).toMatchObject({ kind: 'ok', me: { roles: [], permissions: [] } });
  });

  it('lists a repeated permission once', async () => {
    const body = { ...PERSON, permissions: ['audit.read', 'audit.read'] };
    const result = await ask(answering(200, body));
    expect(result).toMatchObject({ kind: 'ok', me: { permissions: ['audit.read'] } });
  });

  it('reports a generic error when the body is not a person', async () => {
    const send = answering(200, { hello: 'world' }, { 'x-request-id': 'req-77' });
    expect(await ask(send)).toEqual({ kind: 'error', requestId: 'req-77' });
  });

  it('reports a generic error when the body is not JSON', async () => {
    expect(await ask(answering(200, '<html>proxy page</html>'))).toEqual({
      kind: 'error',
      requestId: null,
    });
  });
});

describe('fetchMe: refusals', () => {
  it('maps 401 unauthenticated to signed out', async () => {
    expect(await ask(answering(401, failure('unauthenticated')))).toEqual({ kind: 'signed_out' });
  });

  it('maps a 401 with no readable body to signed out', async () => {
    expect(await ask(answering(401, ''))).toEqual({ kind: 'signed_out' });
  });

  it.each(['not_registered', 'email_not_verified', 'deactivated', 'forbidden'] as const)(
    'maps 403 %s to its own state',
    async (code) => {
      expect(await ask(answering(403, failure(code)))).toEqual({ kind: code });
    },
  );

  it('maps 503 auth_unavailable to the retry state', async () => {
    expect(await ask(answering(503, failure('auth_unavailable')))).toEqual({
      kind: 'unavailable',
      reason: 'auth',
    });
  });

  it('maps a network failure to the retry state', async () => {
    const send = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await ask(send)).toEqual({ kind: 'unavailable', reason: 'network' });
  });

  it.each([
    ['breaks off', new TypeError('terminated')],
    ['times out', new DOMException('The operation timed out.', 'TimeoutError')],
  ])('maps a body that %s after the headers to the retry state', async (_, reason) => {
    const body = new ReadableStream({ start: (controller) => controller.error(reason) });
    const send = vi.fn(async () => new Response(body, { status: 200 }));
    expect(await ask(send)).toEqual({ kind: 'unavailable', reason: 'network' });
  });

  it('maps a timeout to the retry state', async () => {
    const send = vi.fn(async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError');
    });
    expect(await ask(send)).toEqual({ kind: 'unavailable', reason: 'network' });
  });
});

describe('fetchMe: anything else', () => {
  it('maps 500 internal to a generic error with the request id', async () => {
    expect(await ask(answering(500, failure('internal', 'req-500')))).toEqual({
      kind: 'error',
      requestId: 'req-500',
    });
  });

  it('maps a 403 with a code it does not know to a generic error, not to access', async () => {
    expect(await ask(answering(403, failure('brand_new_code', 'req-9')))).toEqual({
      kind: 'error',
      requestId: 'req-9',
    });
  });

  it.each(['constructor', 'toString', '__proto__'])(
    'maps a 403 whose code is the object member name "%s" to a generic error',
    async (code) => {
      expect(await ask(answering(403, failure(code, 'req-9')))).toEqual({
        kind: 'error',
        requestId: 'req-9',
      });
    },
  );

  it('maps a 403 with no body to a generic error', async () => {
    expect(await ask(answering(403, ''))).toEqual({ kind: 'error', requestId: null });
  });

  it('maps a 503 that is not auth_unavailable to a generic error', async () => {
    expect(await ask(answering(503, '<html>bad gateway</html>'))).toEqual({
      kind: 'error',
      requestId: null,
    });
  });

  it('takes the request id from the header when the body has none', async () => {
    const send = answering(502, 'oops', { 'x-request-id': 'req-from-header' });
    expect(await ask(send)).toEqual({ kind: 'error', requestId: 'req-from-header' });
  });

  it('refuses a request id that is not a short plain reference', async () => {
    const send = answering(500, failure('internal', '<script>alert(1)</script>'));
    expect(await ask(send)).toEqual({ kind: 'error', requestId: null });
  });

  it('never carries the API message into the result', async () => {
    const result = await ask(answering(500, failure('internal')));
    expect(JSON.stringify(result)).not.toContain('SECRET');
  });

  it('never carries the API message into a refusal either', async () => {
    const result = await ask(answering(403, failure('deactivated')));
    expect(JSON.stringify(result)).not.toContain('SECRET');
  });
});

describe('fetchMe: roles held over a unit', () => {
  const UNIT = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03';
  const held = { orgUnitId: UNIT, role: 'manager', permissions: ['people.read', 'progress.read'] };

  it('keeps each role with its unit and what it gives there', async () => {
    const result = await ask(answering(200, { ...PERSON, unitRoles: [held] }));
    expect(result).toMatchObject({ kind: 'ok', me: { unitRoles: [held] } });
  });

  it('drops a permission that cannot be held over a unit, or that this build does not know', async () => {
    const wider = { ...held, permissions: ['people.read', 'roles.manage', 'reports.export'] };
    const result = await ask(answering(200, { ...PERSON, unitRoles: [wider] }));
    expect(result).toMatchObject({
      kind: 'ok',
      me: { unitRoles: [{ permissions: ['people.read'] }] },
    });
  });

  it('leaves the list out when the person holds no role over a unit', async () => {
    const result = await ask(answering(200, { ...PERSON, unitRoles: [] }));
    expect(result).toEqual({ kind: 'ok', me: PERSON });
  });

  it('never adds what a unit role gives to the organisation-wide permissions', async () => {
    const body = { ...PERSON, permissions: [], unitRoles: [held] };
    const result = await ask(answering(200, body));
    expect(result).toMatchObject({ kind: 'ok', me: { permissions: [] } });
  });
});
