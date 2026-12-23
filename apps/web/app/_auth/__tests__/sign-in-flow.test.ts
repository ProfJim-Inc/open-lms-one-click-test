// @vitest-environment node
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as finish } from '../../auth/callback/route';
import { GET as start } from '../../auth/sign-in/route';
import { POST as signOut } from '../../auth/sign-out/route';
import { ATTEMPT_COOKIE } from '../attempt';
import { renewSession } from '../renew';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '../token-cookies';

const WEB = 'https://lms.example.test';
const ISSUER = 'https://id.example.test/realms/lms';
const PRIVATE = 'http://keycloak:8080/realms/lms/protocol/openid-connect';
const TOKENS = {
  access_token: 'aaa.bbb.ccc',
  refresh_token: 'refresh-1',
  expires_in: 300,
  refresh_expires_in: 1800,
};
const keycloak = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', keycloak);
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('LMS_WEB_URL', WEB);
  vi.stubEnv('OIDC_ISSUER', ISSUER);
  vi.stubEnv('OIDC_INTERNAL_ISSUER', 'http://keycloak:8080/realms/lms/');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  keycloak.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function request(path: string, cookies: Record<string, string> = {}, init: object = {}) {
  const cookie = Object.entries(cookies).map(([name, value]) => `${name}=${value}`);
  return new NextRequest(WEB + path, {
    ...init,
    headers: { cookie: cookie.join('; '), 'sec-fetch-site': 'same-origin' },
  });
}

/** Cookies set by a response, with their attributes. */
const setCookies = (response: Response) =>
  Object.fromEntries(
    response.headers.getSetCookie().map((line) => {
      const [pair = '', ...attributes] = line.split('; ');
      const at = pair.indexOf('=');
      return [pair.slice(0, at), { value: pair.slice(at + 1), attributes: attributes.join('; ') }];
    }),
  );

const target = (response: Response) => response.headers.get('location');
const sent = (call = 0) => Object.fromEntries(keycloak.mock.calls[call]?.[1]?.body as never);

function begin(query = '') {
  const response = start(request(`/auth/sign-in${query}`));
  const cookie = setCookies(response)[ATTEMPT_COOKIE];
  const url = new URL(target(response) ?? '');
  return { url, cookie, attempt: { [ATTEMPT_COOKIE]: cookie?.value ?? '' } };
}

describe('signing in', () => {
  it('sends the browser to the public Keycloak with PKCE, and exchanges the code privately', async () => {
    const { url, cookie, attempt } = begin('?returnTo=/admin/people');
    expect(url.origin + url.pathname).toBe(`${ISSUER}/protocol/openid-connect/auth`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'lms-web',
      redirect_uri: `${WEB}/auth/callback`,
      response_type: 'code',
      code_challenge_method: 'S256',
    });
    expect(cookie?.attributes).toMatch(/Path=\/auth;.*Secure; HttpOnly; SameSite=lax/i);

    keycloak.mockResolvedValueOnce(Response.json(TOKENS));
    const state = url.searchParams.get('state');
    const done = await finish(request(`/auth/callback?code=c1&state=${state}`, attempt));
    expect([done.status, target(done)]).toEqual([303, '/admin/people']);
    expect(keycloak.mock.calls[0]?.[0]).toBe(`${PRIVATE}/token`);
    const fields = sent();
    expect(fields).toMatchObject({
      grant_type: 'authorization_code',
      code: 'c1',
      redirect_uri: `${WEB}/auth/callback`,
    });
    const challenge = createHash('sha256').update(fields.code_verifier).digest('base64url');
    expect(url.searchParams.get('code_challenge')).toBe(challenge);

    const cookies = setCookies(done);
    expect(cookies[ACCESS_TOKEN_COOKIE]?.value).toBe('aaa.bbb.ccc');
    expect(cookies[ACCESS_TOKEN_COOKIE]?.attributes).toMatch(/Max-Age=270;.*Secure; HttpOnly/i);
    expect(cookies[REFRESH_TOKEN_COOKIE]?.attributes).toMatch(/Max-Age=1800;.*Secure; HttpOnly/i);
    expect(cookies[ATTEMPT_COOKIE]?.attributes).toMatch(/Max-Age=0/);
  });

  it('passes the chosen provider on to Keycloak, but no email from an address', () => {
    const { url } = begin('?email=ada%40example.test&provider=school');
    expect(url.href).not.toContain('ada');
    expect(url.searchParams.get('kc_idp_hint')).toBe('school');
  });

  it('never returns to another site', async () => {
    const { url, attempt } = begin('?returnTo=/.//evil.example');
    keycloak.mockResolvedValueOnce(Response.json(TOKENS));
    const state = url.searchParams.get('state');
    const done = await finish(request(`/auth/callback?code=c&state=${state}`, attempt));
    expect(target(done)).toBe('/');
  });

  it('keeps the attempt after a failure, for another tab and for trying again', async () => {
    const { url, attempt } = begin('?returnTo=/admin/people');
    const other = await finish(request('/auth/callback?code=c&state=older-tab', attempt));
    expect(setCookies(other)).toEqual({});
    const again = start(request('/auth/sign-in?returnTo=/auth/problem%3Freason%3Dfailed', attempt));
    const next = { [ATTEMPT_COOKIE]: setCookies(again)[ATTEMPT_COOKIE]?.value ?? '' };
    const state = new URL(target(again) ?? '').searchParams.get('state');
    expect(state).not.toBe(url.searchParams.get('state'));
    keycloak.mockResolvedValueOnce(Response.json(TOKENS));
    const done = await finish(request(`/auth/callback?code=c&state=${state}`, next));
    expect(target(done)).toBe('/admin/people');
  });

  it('checks the page to return to again when the cookie comes back', async () => {
    const { url, attempt } = begin();
    const packed = JSON.parse(Buffer.from(attempt[ATTEMPT_COOKIE], 'base64url').toString());
    const changed = JSON.stringify({ ...packed, returnTo: 'https://evil.example/' });
    const cookie = { [ATTEMPT_COOKIE]: Buffer.from(changed).toString('base64url') };
    keycloak.mockResolvedValueOnce(Response.json(TOKENS));
    const state = url.searchParams.get('state');
    expect(target(await finish(request(`/auth/callback?code=c&state=${state}`, cookie)))).toBe('/');
  });

  it('refuses a code this browser did not ask for', async () => {
    const { url, attempt } = begin();
    const state = url.searchParams.get('state');
    for (const [query, cookies] of [
      [`?code=c&state=${state}`, {}],
      ['?code=c&state=other', attempt],
      [`?error=access_denied&state=${state}`, attempt],
      ['?code=c', { [ATTEMPT_COOKIE]: 'not-json' }],
    ] as const) {
      const done = await finish(request(`/auth/callback${query}`, cookies));
      expect(target(done)).toBe('/auth/problem?reason=failed');
      expect(setCookies(done)[ACCESS_TOKEN_COOKIE]).toBeUndefined();
    }
    expect(keycloak).not.toHaveBeenCalled();
  });

  it.each([
    ['a used code', () => Response.json({ error: 'invalid_grant' }, { status: 400 }), 'failed'],
    [
      'a wrong client',
      () => Response.json({ error: 'invalid_client' }, { status: 401 }),
      'unavailable',
    ],
    ['a proxy error page', () => new Response('<html>', { status: 502 }), 'unavailable'],
    [
      'a token too long to keep',
      () => Response.json({ ...TOKENS, access_token: 'a'.repeat(6995) }),
      'failed',
    ],
    [
      'a refresh token too long for one cookie',
      () => Response.json({ ...TOKENS, refresh_token: 'r'.repeat(4096) }),
      'failed',
    ],
  ])('explains %s', async (_name, answer, reason) => {
    const { url, attempt } = begin();
    keycloak.mockResolvedValueOnce(answer());
    const state = url.searchParams.get('state');
    const done = await finish(request(`/auth/callback?code=c&state=${state}`, attempt));
    expect(target(done)).toBe(`/auth/problem?reason=${reason}`);
    expect(setCookies(done)[ACCESS_TOKEN_COOKIE]).toBeUndefined();
  });

  it.each(['OIDC_ISSUER', 'LMS_WEB_URL'])('says so when %s is missing', (name) => {
    vi.stubEnv(name, '');
    expect(target(start(request('/auth/sign-in')))).toBe('/auth/problem?reason=not_configured');
  });

  it('finds the realm at the address of our own Keycloak when no issuer is set', () => {
    vi.stubEnv('OIDC_ISSUER', '');
    vi.stubEnv('KEYCLOAK_PUBLIC_URL', 'https://auth-x.onrender.com/');
    const { origin, pathname } = begin().url;
    expect(origin + pathname).toBe(
      'https://auth-x.onrender.com/realms/lms/protocol/openid-connect/auth',
    );
  });

  it('leaves Secure off on plain http, or the browser would drop the cookies', () => {
    vi.stubEnv('LMS_WEB_URL', 'http://localhost:3000');
    expect(begin().cookie?.attributes).not.toMatch(/secure/i);
  });
});

describe('staying signed in', () => {
  const forwarded = (response: Response) => response.headers.get('x-middleware-request-cookie');

  it('does nothing while the access token lasts, or when nobody is signed in', async () => {
    await renewSession(request('/', { [ACCESS_TOKEN_COOKIE]: 'a', [REFRESH_TOKEN_COOKIE]: 'r' }));
    await renewSession(request('/'));
    expect(keycloak).not.toHaveBeenCalled();
  });

  it('renews once for a page and its parallel requests, and gives each the new token', async () => {
    const access = 'a'.repeat(3500) + 'b';
    keycloak.mockResolvedValueOnce(Response.json({ ...TOKENS, access_token: access }));
    const open = () => renewSession(request('/', { [REFRESH_TOKEN_COOKIE]: 'renew-1' }));
    const responses = await Promise.all([open(), open()]);
    expect(keycloak).toHaveBeenCalledTimes(1);
    expect(sent()).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'renew-1' });
    for (const response of responses) {
      expect(forwarded(response)).toContain(`${ACCESS_TOKEN_COOKIE}.1=b`);
      expect(setCookies(response)[ACCESS_TOKEN_COOKIE]?.value).toHaveLength(3500);
      expect(setCookies(response)[REFRESH_TOKEN_COOKIE]?.value).toBe('refresh-1');
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }
  });

  it('treats an ended sign-in as signed out, without touching a newer one', async () => {
    keycloak.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }));
    const ended = await renewSession(request('/', { [REFRESH_TOKEN_COOKIE]: 'ended', other: '1' }));
    expect(forwarded(ended)).toBe('other=1');
    expect(setCookies(ended)).toEqual({});
  });

  it('keeps the sign-in while Keycloak is away, and asks again next time', async () => {
    const open = () => renewSession(request('/', { [REFRESH_TOKEN_COOKIE]: 'away' }));
    keycloak.mockRejectedValueOnce(new TypeError('fetch failed'));
    const away = await open();
    expect([forwarded(away), setCookies(away)]).toEqual([`${REFRESH_TOKEN_COOKIE}=away`, {}]);
    keycloak.mockResolvedValueOnce(Response.json(TOKENS));
    expect(setCookies(await open())[ACCESS_TOKEN_COOKIE]?.value).toBe('aaa.bbb.ccc');
  });
});

describe('signing out', () => {
  const leave = (cookies = {}) => signOut(request('/auth/sign-out', cookies, { method: 'POST' }));

  it('ends the Keycloak session and removes the cookies', async () => {
    keycloak.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const done = await leave({ [REFRESH_TOKEN_COOKIE]: 'r1' });
    expect(keycloak.mock.calls[0]?.[0]).toBe(`${PRIVATE}/logout`);
    expect(sent()).toMatchObject({ client_id: 'lms-web', refresh_token: 'r1' });
    expect([done.status, target(done)]).toEqual([303, '/']);
    for (const name of [ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE]) {
      expect(setCookies(done)[name]?.attributes).toMatch(/Max-Age=0/);
    }
  });

  it.each([
    ['/admin/people?search=asha', '/admin/people?search=asha'],
    ['https://evil.example/', '/'],
    ['//evil.example', '/'],
    ['/auth/sign-in', '/'],
  ])('comes back to the page the form names when it is ours: %s', async (returnTo, expected) => {
    keycloak.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const form = new NextRequest(`${WEB}/auth/sign-out`, {
      method: 'POST',
      headers: { cookie: `${REFRESH_TOKEN_COOKIE}=r1`, 'sec-fetch-site': 'same-origin' },
      body: new URLSearchParams({ returnTo }),
    });
    expect(target(await signOut(form))).toBe(expected);
  });

  it('is done when the session had already ended', async () => {
    keycloak.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }));
    expect(target(await leave({ [REFRESH_TOKEN_COOKIE]: 'r1' }))).toBe('/');
  });

  it.each([
    ['nothing answered', () => Promise.reject(new TypeError('fetch failed'))],
    ['a proxy refused', () => Promise.resolve(new Response('<html>', { status: 400 }))],
  ])("goes to Keycloak's own page when %s", async (_name, answer) => {
    keycloak.mockImplementationOnce(answer);
    const url = new URL(target(await leave({ [REFRESH_TOKEN_COOKIE]: 'r1' })) ?? '');
    expect(url.origin + url.pathname).toBe(`${ISSUER}/protocol/openid-connect/logout`);
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe(`${WEB}/`);
  });

  it("goes to Keycloak's own page when this browser has no refresh token left", async () => {
    const url = new URL(target(await leave()) ?? '');
    expect(url.origin + url.pathname).toBe(`${ISSUER}/protocol/openid-connect/logout`);
    expect(keycloak).not.toHaveBeenCalled();
  });

  it('ignores a form on another site', async () => {
    const other = new NextRequest(`${WEB}/auth/sign-out`, {
      method: 'POST',
      headers: { cookie: `${REFRESH_TOKEN_COOKIE}=r1`, 'sec-fetch-site': 'cross-site' },
    });
    expect((await signOut(other)).status).toBe(403);
    expect(keycloak).not.toHaveBeenCalled();
  });
});
