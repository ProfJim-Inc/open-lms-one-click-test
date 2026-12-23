// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESS_TOKEN_COOKIE, apiBaseUrl, getAccessToken, isRenewalPending } from '../session';
import { REFRESH_TOKEN_COOKIE } from '../token-cookies';

const cookieJar = new Map<string, string>();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));

beforeEach(() => cookieJar.clear());
afterEach(() => vi.unstubAllEnvs());

describe('getAccessToken', () => {
  it('reports signed out when there is no token cookie', async () => {
    expect(await getAccessToken()).toBeNull();
  });

  it('reports signed out when the token cookie is empty', async () => {
    cookieJar.set(ACCESS_TOKEN_COOKIE, '');
    expect(await getAccessToken()).toBeNull();
  });

  it('returns the token from the cookie', async () => {
    cookieJar.set(ACCESS_TOKEN_COOKIE, 'aaa.bbb.ccc');
    expect(await getAccessToken()).toBe('aaa.bbb.ccc');
  });

  it('joins a long token that was kept in two cookies', async () => {
    cookieJar.set(ACCESS_TOKEN_COOKIE, 'aaa.bb');
    cookieJar.set(`${ACCESS_TOKEN_COOKIE}.1`, 'b.ccc');
    expect(await getAccessToken()).toBe('aaa.bbb.ccc');
  });

  it('reports signed out for a value that could break out of the Authorization header', async () => {
    cookieJar.set(ACCESS_TOKEN_COOKIE, 'abc\r\nX-Injected: 1');
    expect(await getAccessToken()).toBeNull();
  });

  it('reports signed out for a value with spaces', async () => {
    cookieJar.set(ACCESS_TOKEN_COOKIE, 'abc def');
    expect(await getAccessToken()).toBeNull();
  });
});

it('tells a sign-in that could not be renewed from being signed out', async () => {
  expect(await isRenewalPending()).toBe(false);
  cookieJar.set(REFRESH_TOKEN_COOKIE, 'r');
  expect(await isRenewalPending()).toBe(true);
  cookieJar.set(ACCESS_TOKEN_COOKIE, 'a');
  expect(await isRenewalPending()).toBe(false);
});

describe('apiBaseUrl', () => {
  it('takes a private host and port without a scheme', () => {
    vi.stubEnv('API_BASE_URL', 'api:10000');
    expect(apiBaseUrl()).toBe('http://api:10000');
  });

  it('uses API_BASE_URL without its trailing slash', () => {
    vi.stubEnv('API_BASE_URL', 'http://api:4000/');
    expect(apiBaseUrl()).toBe('http://api:4000');
  });

  it('falls back to the local API outside production', () => {
    vi.stubEnv('API_BASE_URL', '');
    vi.stubEnv('NODE_ENV', 'development');
    expect(apiBaseUrl()).toBe('http://localhost:4000');
  });

  it('has no fallback in production', () => {
    vi.stubEnv('API_BASE_URL', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(apiBaseUrl()).toBeNull();
  });
});
