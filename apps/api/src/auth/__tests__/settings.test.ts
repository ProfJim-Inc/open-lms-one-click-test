import { describe, expect, it, vi } from 'vitest';
import { adminMfaLine, loadVerifierSettings, signInProblem } from '../settings.js';

const ISSUER = 'http://localhost:8080/realms/lms';
const KEYS = 'http://keycloak:8080/realms/lms/protocol/openid-connect/certs';
const BASE = { OIDC_ISSUER: ISSUER, OIDC_AUDIENCE: 'lms-web' };
const answering = (body: unknown, ok = true) =>
  vi.fn(() =>
    Promise.resolve({ ok, status: ok ? 200 : 503, json: () => Promise.resolve(body) }),
  ) as unknown as typeof fetch;

describe('adminMfaLine', () => {
  it('says at start whether admins are asked for a code', () => {
    for (const value of [undefined, '', 'true', 'yes']) {
      expect(adminMfaLine({ REQUIRE_ADMIN_MFA: value })).toMatch(/are asked for/);
    }
    expect(adminMfaLine({ REQUIRE_ADMIN_MFA: 'false' })).toMatch(
      /are not asked for .* because REQUIRE_ADMIN_MFA is false\.$/,
    );
    expect(adminMfaLine({ NODE_ENV: 'development' })).toMatch(/because NODE_ENV is development\.$/);
  });
});

describe('loadVerifierSettings', () => {
  it('cannot learn an issuer on first use, even when startup discovery is allowed', async () => {
    const fetchFn = answering({ issuer: ISSUER });
    await expect(
      loadVerifierSettings({ OIDC_JWKS_URL: KEYS, OIDC_AUDIENCE: 'lms-web' }, fetchFn),
    ).rejects.toThrow(/issuer/i);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('needs no network when the key address is set', async () => {
    const fetchFn = answering({});

    const settings = await loadVerifierSettings({ ...BASE, OIDC_JWKS_URL: KEYS }, fetchFn);

    expect(settings).toEqual({ issuer: ISSUER, jwksUrl: new URL(KEYS), audience: 'lms-web' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reads the key address from the discovery document of the issuer otherwise', async () => {
    const fetchFn = answering({ issuer: 'ignored', jwks_uri: KEYS });

    const settings = await loadVerifierSettings(BASE, fetchFn);

    expect(settings).toEqual({ issuer: ISSUER, jwksUrl: new URL(KEYS), audience: 'lms-web' });
    expect(fetchFn).toHaveBeenCalledWith(
      `${ISSUER}/.well-known/openid-configuration`,
      expect.anything(),
    );
  });

  it('keeps the issuer exactly as set, and does not double the slash when it ends in one', async () => {
    const fetchFn = answering({ jwks_uri: KEYS });

    const settings = await loadVerifierSettings({ ...BASE, OIDC_ISSUER: `${ISSUER}/` }, fetchFn);

    expect(settings.issuer).toBe(`${ISSUER}/`);
    expect(fetchFn).toHaveBeenCalledWith(
      `${ISSUER}/.well-known/openid-configuration`,
      expect.anything(),
    );
  });

  it.each([
    ['the document cannot be fetched', answering({ jwks_uri: KEYS }, false), /503/],
    ['the document has no key address', answering({ issuer: ISSUER }), /jwks_uri/],
    [
      'the key address in it is not a web address',
      answering({ jwks_uri: 'file:///x' }),
      /jwks_uri/,
    ],
  ])('fails with a reason when %s', async (_case, fetchFn, reason) => {
    await expect(loadVerifierSettings(BASE, fetchFn)).rejects.toThrow(reason);
  });
});

describe('signInProblem', () => {
  it('finds nothing wrong with complete settings', () => {
    expect(signInProblem(BASE)).toBeUndefined();
    expect(signInProblem({ OIDC_JWKS_URL: KEYS, OIDC_AUDIENCE: 'lms-web' })).toBeUndefined();
    expect(signInProblem({ ...BASE, OIDC_JWKS_URL: KEYS })).toBeUndefined();
  });
  it('does not apply discovery restrictions to an explicit issuer', () => {
    expect(
      signInProblem({ ...BASE, OIDC_ISSUER: 'http://id.example.test/custom', OIDC_JWKS_URL: KEYS }),
    ).toBeUndefined();
  });

  it.each([
    [{}, 'Sign-in is not set up: set OIDC_ISSUER and OIDC_AUDIENCE'],
    [{ OIDC_ISSUER: '', OIDC_AUDIENCE: 'lms-web' }, 'Sign-in is not set up: set OIDC_ISSUER'],
    [{ OIDC_JWKS_URL: KEYS }, 'Sign-in is not set up: set OIDC_AUDIENCE'],
    [{ OIDC_ISSUER: ISSUER, OIDC_AUDIENCE: '  ' }, 'Sign-in is not set up: set OIDC_AUDIENCE'],
    [{ OIDC_ISSUER: ISSUER }, 'Sign-in is not set up: set OIDC_AUDIENCE'],
    [{ ...BASE, OIDC_ISSUER: 'keycloak:8080/realms/lms' }, 'OIDC_ISSUER is not an http(s) address'],
    [
      { ...BASE, OIDC_ISSUER: 'https://id.example.test/?value' },
      'OIDC_ISSUER must not contain a query, fragment or whitespace',
    ],
    [{ ...BASE, OIDC_JWKS_URL: 'file:///etc/passwd' }, 'OIDC_JWKS_URL is not an http(s) address'],
    [
      { ...BASE, OIDC_JWKS_URL: 'http://user:hunter2@keycloak:8080/certs' },
      'OIDC_JWKS_URL must not hold a username or password',
    ],
    [
      { ...BASE, OIDC_ISSUER: 'http://user@localhost:8080/realms/lms' },
      'OIDC_ISSUER must not hold a username or password',
    ],
  ])('names what is wrong with %j', (env, problem) => {
    expect(signInProblem(env)).toBe(problem);
  });

  it('never repeats an address, which could hold a password', () => {
    const env = { ...BASE, OIDC_JWKS_URL: 'ftp://user:hunter2@keys.example.test/certs' };
    expect(signInProblem(env)).not.toContain('hunter2');
  });

  it('is the reason loading fails, without touching the network', async () => {
    const fetchFn = answering({});
    await expect(loadVerifierSettings({}, fetchFn)).rejects.toThrow('Sign-in is not set up');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
