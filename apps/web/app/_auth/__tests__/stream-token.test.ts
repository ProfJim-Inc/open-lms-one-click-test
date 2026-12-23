// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../../proxy';
import { streamToken } from '../stream-token';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '../token-cookies';

const jar = new Map<string, string>();
const set = vi.fn<(name: string, value: string) => void>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set,
  }),
}));
const TOKENS = { access_token: 'new.a.b', refresh_token: 'refresh-2', expires_in: 300 };
const keycloak = vi.fn<typeof fetch>();
const written = () => Object.fromEntries(set.mock.calls.map(([name, value]) => [name, value]));

beforeEach(() => {
  jar.clear();
  set.mockReset();
  keycloak.mockReset();
  vi.stubGlobal('fetch', keycloak);
  vi.stubEnv('LMS_WEB_URL', 'https://lms.example.test');
  vi.stubEnv('OIDC_ISSUER', 'https://id.example.test/realms/lms');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the token of a route that passes a file on', () => {
  it('is the one in the cookie while it lasts', async () => {
    jar.set(ACCESS_TOKEN_COOKIE, 'old.a.b').set(REFRESH_TOKEN_COOKIE, 'r0');
    expect(await streamToken()).toEqual({ kind: 'token', token: 'old.a.b' });
    expect(keycloak).not.toHaveBeenCalled();
  });

  it('is renewed once for parts sent side by side, for the browser too', async () => {
    jar.set(REFRESH_TOKEN_COOKIE, 'r1');
    keycloak.mockResolvedValueOnce(Response.json(TOKENS));
    const all = await Promise.all([streamToken(), streamToken(), streamToken()]);
    expect(all).toEqual(Array(3).fill({ kind: 'token', token: 'new.a.b' }));
    expect(keycloak).toHaveBeenCalledTimes(1);
    expect(written()).toMatchObject({
      [ACCESS_TOKEN_COOKIE]: 'new.a.b',
      [REFRESH_TOKEN_COOKIE]: 'refresh-2',
    });
  });

  it('tells a session that ended from a sign-in server that is away', async () => {
    expect(await streamToken()).toEqual({ kind: 'signed_out' });
    jar.set(REFRESH_TOKEN_COOKIE, 'r2');
    keycloak.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }));
    expect(await streamToken()).toEqual({ kind: 'signed_out' });
    jar.set(REFRESH_TOKEN_COOKIE, 'r3');
    keycloak.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect(await streamToken()).toEqual({ kind: 'auth_unavailable' });
    expect(set).not.toHaveBeenCalled();
  });
});

describe('what the proxy runs before', () => {
  const runs = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

  it.each(['/', '/admin', '/learner-api/me/courses', '/admin-api/video-uploads/u1/complete'])(
    'runs before %s',
    (path) => expect(runs(path)).toBe(true),
  );

  it.each([
    '/admin-api/video-uploads/u1/parts/7',
    '/admin-api/courses/c1/package/scorm',
    '/auth/callback',
    '/health',
  ])('leaves out %s', (path) => expect(runs(path)).toBe(false));
});
