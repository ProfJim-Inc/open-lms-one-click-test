// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST } from '../../auth/sign-in/route';
import { ATTEMPT_COOKIE, unpackAttempt } from '../attempt';

const WEB = 'https://lms.example.test';
const KEYCLOAK = 'https://id.example.test/realms/lms/protocol/openid-connect/auth';

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('LMS_WEB_URL', WEB);
  vi.stubEnv('OIDC_ISSUER', 'https://id.example.test/realms/lms');
});
afterEach(() => vi.unstubAllEnvs());

const send = (fields: Record<string, string>, site = 'same-origin') =>
  POST(
    new NextRequest(`${WEB}/auth/sign-in`, {
      method: 'POST',
      headers: { 'sec-fetch-site': site },
      body: new URLSearchParams(fields),
    }),
  );

/** The attempt in the cookie, as the way back from Keycloak will read it. */
const attemptIn = (response: Response) =>
  unpackAttempt(
    new RegExp(`${ATTEMPT_COOKIE}=([^;]+)`).exec(response.headers.getSetCookie().join())?.[1],
  );

it('hands a typed email to Keycloak in the body, never in an address', async () => {
  const response = await send({ email: ' ada@example.test ', returnTo: '/admin/people?a=1' });
  const page = await response.text();
  expect([response.status, response.headers.get('location')]).toEqual([200, null]);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(page).toContain(`<form method="post" action="${KEYCLOAK}">`);
  expect(page).toContain('name="login_hint" value="ada@example.test"');
  const attempt = attemptIn(response);
  expect(attempt?.returnTo).toBe('/admin/people?a=1');
  expect(page).toContain(`name="state" value="${attempt?.state}"`);
  expect(page).toContain('name="code_challenge_method" value="S256"');
});

it('writes whatever was typed as text, not as part of the page', async () => {
  const page = await (await send({ email: `"><script>alert('x')</script>&` })).text();
  expect(page).not.toContain('<script>alert');
  expect(page).toContain('value="&#34;&#62;&#60;script&#62;');
});

it('goes on with a plain redirect when no email was typed', async () => {
  const response = await send({ email: '', returnTo: 'https://evil.example/' });
  expect(response.status).toBe(303);
  const address = new URL(response.headers.get('location') ?? '');
  expect(address.origin + address.pathname).toBe(KEYCLOAK);
  expect(address.searchParams.has('login_hint')).toBe(false);
  expect(attemptIn(response)?.returnTo).toBe('/');
});

it('takes the form from our own pages only', async () => {
  expect((await send({ email: 'ada@example.test' }, 'cross-site')).status).toBe(403);
});
